# SingBack

A solfège ear-training and sight-singing app for students and teachers. Runs in the browser on iPhone, Android and desktop. No accounts, nothing uploaded: results stay on the device.

**Play it:** https://villaincellist.github.io/singback/

## Practice modes
- **Echo Chain / Sing it**: hear a pattern, then sing it, tap it on a ladder or piano, or type it. 10 trials with statistics, live staff.
- **Intervals**: unison to 10ths, melodic or harmonic, treble or bass clef; hear, read or sing. A familiar song hint for each interval.
- **Chords**: major, minor, diminished, augmented, sus4 and five kinds of 7th chord, with or without inversions; hear, read or sing them.
- **Sight-singing**: short generated melodies at 4 levels, with key chords, a count-in and a moving cursor. The microphone checks each note, or students check themselves.
- **Open a score**: paste a link or open a file (MusicXML, .mxl, MIDI, ABC) to see the melody on a staff with solfège, the chords (as written, worked out from the parts, or suggested for a bare melody), a harmony staff and a bar-by-bar chord chart with Roman numerals. Play it back, transpose it, sight-sing it. Recordings of one voice (mp3, m4a, wav) or singing into the microphone become a draft melody.

## Playback and scoring
- A bar at the bottom of every screen has **▶ Play** (hear the current notes again), **■ Stop** (silence everything right away; during the listening phase it jumps straight to your turn) and a **− / +** volume control (0–200%, remembered on the device).
- Echo Chain lines up what you sing or tap with the pattern: a missed, wrong or extra note only costs that note, and the notes after it still count. Chord singing skips ahead the same way.

## Tools
- **Interval songs**: the song list, playable, with a box for your own songs.
- **Teacher mode**: create a class, make an assignment, get an 8-character class code (and QR/link). Students type the code and their name; at the end they send their result back as a link, which files itself under the class when the teacher opens it. Class results export to CSV and PDF.
- **Progress and export**: every session, as a printable PDF report or CSV spreadsheet.

## Limits
- Streaming links (YouTube, Spotify and similar) are not supported: their audio is locked and extracting it breaks their terms.
- PDF scores are images; export MusicXML from your notation app instead.
- Recordings work best with one voice or instrument; results are drafts.
- The microphone needs the https address and permission in the browser.

## Files
`index.html` (core app, Echo Chain, Intervals) and `js/`: `notation.js` (staff drawing), `pitch.js` (microphone), `records.js` (export), `songs.js`, `chords.js`, `sight.js`, `teacher.js`, `score.js` (file import and harmony). `samples/` holds example scores.

## YouTube links and listening to music

- Paste a YouTube link in **Open a score**: the video plays inside SingBack, its title is read, and free score libraries (The Session, IMSLP, MuseScore, abcnotation) are searched for the piece. Folk tunes from The Session open directly.
- **Listen while it plays / Listen to music playing**: the microphone listens to any music (YouTube, Spotify, a CD, a live piano) and SingBack writes down a draft: key, tempo, chords every half bar, and the loudest tune line. Up to 3 minutes.
- Recordings of a full song can be opened as files with "Recordings you open are: a full song".
- SingBack never copies audio out of YouTube or other streaming services.
