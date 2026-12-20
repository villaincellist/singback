---
title: SingBack score reader
emoji: 🎼
colorFrom: indigo
colorTo: green
sdk: docker
app_port: 7860
pinned: false
---

# SingBack score reader

Reads a photo, scan or PDF of printed sheet music and returns MusicXML for SingBack's
“Photo or PDF of a score” button. SingBack itself is a static site, so this small server
does the reading.

## How it reads
Each page is read three times with [homr](https://github.com/liebharc/homr):
A = the photo as taken, B = a cleaned copy (paper found, shadows and uneven light removed),
C = a darker cleaned copy. B is the main reading. A bar counts as sure only when its notes add
up to the time signature and all three readings found the same notes and rests. Any other bar is
returned as `doubtful`, and SingBack marks it in yellow. Extra careful mode (`strict=1`) adds a
fourth, coarser reading and marks more bars.

Test set (3 pieces rendered as clean scans, phone-style photos and hard photos with tilt,
blur and shadow; 284 bars): standard mode got 278 bars right and left 1 wrong bar unmarked;
extra careful mode left none unmarked on the hard photos. Scans and normal photos were 100% right.
That is a small test, not a promise: always check the yellow bars.

Not read: handwritten music, lyrics, dynamics, slurs, ornaments.

## API
`POST /read`, multipart: `file` (JPEG, PNG, HEIC, WebP, TIFF or PDF up to 40 MB, 12 pages).
Optional form fields `strict=1`, `fast=1`. Header `X-Api-Key` if `SCORE_READER_KEY` is set.

```json
{"ok": true, "musicxml": "<?xml ...>",
 "summary": {"pages": 1, "staves": 4, "bars": 40, "sure": 33, "doubtful": 7, "readers_used": ["A","B","C"], "seconds": 31},
 "bars": [{"page": 1, "staff": 1, "bar": 4, "number": "4", "status": "doubtful", "reasons": ["the readings disagree"]}],
 "pages": [{"page": 1, "ok": true, "bars": 40, "doubtful": 7}]}
```

## Run it
Hugging Face Space: create a Space with the **Docker** SDK and upload the files in this folder.
Locally: `docker build -t singback-reader . && docker run -p 7860:7860 singback-reader`.

Settings (environment variables): `ALLOWED_ORIGINS` (default `*`; set to
`https://villaincellist.github.io` to only serve SingBack), `SCORE_READER_KEY`, `MAX_UPLOAD_MB`, `MAX_PAGES`.

Needs about 3 GB RAM; a photo page takes 15–60 s on 2–4 CPU cores.

Licence: homr is AGPL-3.0 and its model weights CC BY-SA 4.0. Uses homr (https://github.com/liebharc/homr).
