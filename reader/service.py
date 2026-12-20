"""SingBack score reader: turns a photo, scan or PDF of sheet music into MusicXML.

POST /read (multipart): `file` = the photo, scan or PDF.
Optional `strict=1` (extra careful: adds a fourth reading and marks more bars), `fast=1` reads once only (no cross-check, so fewer mistakes are caught).
Header X-Api-Key is required when SCORE_READER_KEY is set.

Each page is read three times with homr (https://github.com/liebharc/homr): A = the photo as
taken, B = a cleaned copy (paper found and cropped, shadows and uneven light removed), C = a
second cleaned copy (smaller, darker ink). B is the main reading. Every bar is then checked: its
notes must add up to the time signature, and all readings must agree on every note and rest. A bar that fails either check is marked
"doubtful" so the app can ask the person to check it. Nothing is hidden or silently fixed,
except that a bar of B that does not add up is replaced by another reading's bar that does
(it stays flagged).
"""
import copy, io, os, shutil, subprocess, sys, tempfile, time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except Exception:  # HEIC support is optional
    pass

HOMR = os.environ.get("HOMR_BIN", "homr")
KEY = os.environ.get("SCORE_READER_KEY", "")
MAX_BYTES = int(os.environ.get("MAX_UPLOAD_MB", "40")) * 1024 * 1024
MAX_PAGES = int(os.environ.get("MAX_PAGES", "12"))
ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]

app = FastAPI(title="SingBack score reader")
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["GET", "POST"], allow_headers=["*"])


# ---------- images ----------
def load_pages(data: bytes, name: str) -> list[np.ndarray]:
    """Return one BGR image per page."""
    if data[:4] == b"%PDF" or name.lower().endswith(".pdf"):
        import pypdfium2 as pdfium
        pdf = pdfium.PdfDocument(data)
        pages = []
        try:
            if len(pdf) > MAX_PAGES:
                raise HTTPException(413, f"The PDF has {len(pdf)} pages; the reader takes up to {MAX_PAGES} at a time.")
            for page in pdf:
                rgb = np.array(page.render(scale=300 / 72).to_pil().convert("RGB"))
                pages.append(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
        finally:
            pdf.close()
        return pages
    try:
        im = Image.open(io.BytesIO(data))
        im = ImageOps.exif_transpose(im).convert("RGB")  # phone photos carry their rotation in EXIF
    except Exception:
        raise HTTPException(415, "This file is not a picture or PDF the reader can open.")
    w, h = im.size
    s = min(1.0, 4000 / max(w, h))
    if s < 1:
        im = im.resize((int(w * s), int(h * s)), Image.LANCZOS)
    return [cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)]


def clean(img: np.ndarray) -> np.ndarray:
    """Find the paper, flatten uneven light and shadows, keep ink dark."""
    try:
        from homr.autocrop import autocrop
        img = autocrop(img)
    except Exception:
        pass
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    k = max(31, (min(g.shape) // 20) | 1)
    bg = cv2.morphologyEx(g, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    flat = cv2.divide(g, bg, scale=255)
    flat = cv2.fastNlMeansDenoising(flat, None, 7, 7, 21)
    lo, hi = np.percentile(flat, 1), np.percentile(flat, 99)
    flat = np.clip((flat.astype(np.float32) - lo) * 255.0 / max(1.0, hi - lo), 0, 255).astype(np.uint8)
    return cv2.cvtColor(flat, cv2.COLOR_GRAY2BGR)


def darker(img: np.ndarray) -> np.ndarray:
    """Second cleaned copy: smaller, with thicker and darker ink."""
    c = clean(img)
    if c.shape[1] > 2600:  # only shrink big photos; small ones lose too much detail
        c = cv2.resize(c, None, fx=0.75, fy=0.75, interpolation=cv2.INTER_AREA)
    if c.shape[1] > 1800:
        c = cv2.erode(c, np.ones((2, 2), np.uint8))
    lut = np.array([255 * (i / 255) ** 1.8 for i in range(256)], np.uint8)
    return cv2.LUT(c, lut)


def coarse(img: np.ndarray) -> np.ndarray:
    """Extra-careful mode only: a much smaller, heavier copy. It disagrees more often,
    which marks more bars, but it also catches mistakes the other readings share."""
    c = clean(img)
    c = cv2.resize(c, None, fx=0.75, fy=0.75, interpolation=cv2.INTER_AREA)
    return cv2.erode(c, np.ones((2, 2), np.uint8))


def run_homr(img: np.ndarray, work: str, tag: str) -> str | None:
    path = os.path.join(work, tag + ".png")
    cv2.imwrite(path, img)
    r = subprocess.run([HOMR, "--no-title", path], capture_output=True, text=True, timeout=600)
    out = os.path.join(work, tag + ".musicxml")
    if r.returncode != 0 or not os.path.exists(out):
        sys.stderr.write(f"homr {tag} failed: {r.stderr[-2000:]}\n")
        return None
    with open(out, encoding="utf-8") as f:
        return f.read()


# ---------- bar checks ----------
def bar_events(measure: ET.Element, divisions: int):
    """Notes and rests of one bar as comparable tuples, plus how long the bar lasts."""
    ev, pos, end, last_start = [], 0, 0, 0
    for el in measure:
        if el.tag == "attributes":
            d = el.find("divisions")
            if d is not None and d.text:
                divisions = int(d.text)
        elif el.tag == "backup":
            pos -= int(el.findtext("duration", "0"))
        elif el.tag == "forward":
            pos += int(el.findtext("duration", "0"))
        elif el.tag == "note":
            dur = int(el.findtext("duration", "0") or 0)
            chord = el.find("chord") is not None
            start = last_start if chord else pos
            if el.find("rest") is not None:
                what = "rest"
            else:
                p = el.find("pitch")
                what = (p.findtext("step"), int(float(p.findtext("alter", "0"))), int(p.findtext("octave", "0"))) if p is not None else "?"
            if el.find("grace") is None:
                ev.append((Fraction(start, divisions), what, Fraction(dur, divisions)))
            if not chord:
                last_start = pos
                pos += dur
            end = max(end, start + dur)
    return sorted(ev, key=str), Fraction(end, divisions), divisions


def score_bars(xml: str):
    """{(part, bar index): info} for a homr MusicXML string."""
    root = ET.fromstring(xml)
    out = {}
    for pi, part in enumerate(root.findall("part")):
        divisions, beats, beat_type = 1, 4, 4
        measures = part.findall("measure")
        for mi, m in enumerate(measures):
            a = m.find("attributes")
            if a is not None:
                t = a.find("time")
                if t is not None and t.findtext("beats"):
                    try:
                        beats, beat_type = int(t.findtext("beats").split("+")[0]), int(t.findtext("beat-type"))
                    except ValueError:
                        pass
            ev, length, divisions = bar_events(m, divisions)
            expect = Fraction(beats * 4, beat_type)
            whole_rest = len(ev) == 1 and ev[0][1] == "rest"
            fits = length == expect or whole_rest or (mi in (0, len(measures) - 1) and 0 < length < expect)
            out[(pi, mi)] = {"events": ev, "fits": fits, "number": m.get("number", str(mi + 1)), "el": m}
    return root, out


def check_page(xml_main: str | None, others: list[str], fast: bool):
    """Swap broken bars of the main reading, and mark doubtful bars.

    A bar is "ok" only when its notes add up to the time signature and every other
    reading found exactly the same notes and rests in it."""
    if xml_main is None:
        if not others:
            return None, []
        xml_main, others = others[0], others[1:]
    root, bars_main = score_bars(xml_main)
    other = [score_bars(x)[1] for x in others]
    usable = [o for o in other if set(o) == set(bars_main)]
    parts = root.findall("part")
    flags = []
    for (pi, mi), b in sorted(bars_main.items()):
        reasons = []
        if not b["fits"]:
            alt = next((o[(pi, mi)] for o in usable if o[(pi, mi)]["fits"]), None)
            if alt is not None:
                parent = parts[pi]
                idx = list(parent).index(b["el"])
                parent.remove(b["el"])
                parent.insert(idx, copy.deepcopy(alt["el"]))
                reasons.append("notes did not add up to the time signature; replaced with another reading")
                b = alt
            else:
                reasons.append("notes do not add up to the time signature")
        if not reasons and any(o[(pi, mi)]["events"] != b["events"] for o in usable):
            reasons.append("the readings disagree")
        if not fast and len(usable) < len(other):
            reasons.append("one reading found a different number of bars")
        if not fast and not other:
            reasons.append("only one reading worked")
        flags.append({"staff": pi + 1, "bar": mi + 1, "number": b["number"],
                      "status": "doubtful" if reasons else "ok", "reasons": reasons})
    return ET.tostring(root, encoding="unicode", xml_declaration=True), flags


# ---------- page merge ----------
def merge_pages(xmls: list[str], work: str) -> str:
    if len(xmls) == 1:
        return xmls[0]
    from homr.relieur import process_concat
    paths = []
    for i, x in enumerate(xmls):
        p = os.path.join(work, f"page{i:03d}.musicxml")
        with open(p, "w", encoding="utf-8") as f:
            f.write(x)
        paths.append(p)
    m, _, _ = process_concat(paths)
    return ET.tostring(m, encoding="unicode", xml_declaration=True)


def read_bytes(data: bytes, name: str, fast: bool, strict: bool = False) -> dict:
    t0 = time.time()
    pages = load_pages(data, name)
    work = tempfile.mkdtemp(prefix="read-")
    try:
        page_results, xmls, all_bars, offset = [], [], [], {}
        for n, img in enumerate(pages):
            with ThreadPoolExecutor(3) as ex:
                fb = ex.submit(run_homr, clean(img), work, f"p{n}b")
                rest = [] if fast else [ex.submit(run_homr, img, work, f"p{n}a"), ex.submit(run_homr, darker(img), work, f"p{n}c")]
                if strict and not fast:
                    rest.append(ex.submit(run_homr, coarse(img), work, f"p{n}d"))
                xml_b, others = fb.result(), [x for x in (f.result() for f in rest) if x]
            xml, flags = check_page(xml_b, others, fast)
            if xml is None:
                page_results.append({"page": n + 1, "ok": False})
                continue
            xmls.append(xml)
            for f in flags:
                base = offset.get(f["staff"], 0)
                all_bars.append({**f, "page": n + 1, "bar": f["bar"] + base})
            counts = {}
            for f in flags:
                counts[f["staff"]] = max(counts.get(f["staff"], 0), f["bar"])
            for s, c in counts.items():
                offset[s] = offset.get(s, 0) + c
            page_results.append({"page": n + 1, "ok": True, "bars": len(flags),
                                 "doubtful": sum(f["status"] == "doubtful" for f in flags)})
        if not xmls:
            return {"ok": False, "error": "No music staves were found. Try a flatter, brighter photo of the whole page.",
                    "pages": page_results}
        doubtful = sum(b["status"] == "doubtful" for b in all_bars)
        return {"ok": True, "musicxml": merge_pages(xmls, work),
                "summary": {"pages": len(pages), "staves": len({b["staff"] for b in all_bars}), "bars": len(all_bars),
                            "sure": len(all_bars) - doubtful, "doubtful": doubtful,
                            "readers_used": ["B"] if fast else ["A", "B", "C"] + (["D"] if strict else []), "seconds": round(time.time() - t0, 1)},
                "bars": all_bars, "pages": page_results}
    finally:
        shutil.rmtree(work, ignore_errors=True)


@app.get("/")
def health():
    return {"ok": True, "service": "SingBack score reader", "reads": ["jpeg", "png", "heic", "webp", "tiff", "pdf"]}


@app.post("/read")
async def read(file: UploadFile = File(...), fast: str = Form("0"), strict: str = Form("0"), x_api_key: str | None = Header(None)):
    if KEY and x_api_key != KEY:
        raise HTTPException(401, "Wrong or missing key.")
    data = await file.read(MAX_BYTES + 1)
    name = file.filename or ""
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"The file is larger than {MAX_BYTES // 1048576} MB.")
    import anyio
    return await anyio.to_thread.run_sync(read_bytes, data, name, fast == "1", strict == "1")
