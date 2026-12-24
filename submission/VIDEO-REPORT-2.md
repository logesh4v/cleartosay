# ClearToSay demo video, report 2

File: `submission/CLEARTOSAY-DEMO.mp4` (the first cut is kept as `CLEARTOSAY-DEMO-v1.mp4`).
SHA-256 `f4560d8e6424949ef01e5b04ead476d66169a71afa13f3e77ed5c984eb74ad46`. Not uploaded.
Description text for the upload: `submission/VIDEO-DESCRIPTION.md` (starts with
`#AWSAmplifyCompetition`, includes every credit).

## Result (measured on the final file)

| Check | Value |
|---|---|
| Duration | 166.1 s (2:46), under the 3:00 rule |
| Video | H.264 High, 1920x1080, 60 fps, yuv420p, BT.709, CRF 17, 3.9 Mbit/s, 77.6 MB |
| Audio | AAC 192 kbit/s, 48 kHz stereo; -14.1 LUFS integrated, LRA 3.3 LU, true peak -1.9 dBTP |
| Voice over music | voice 17.9 LU above the ducked music during speech; music 10 LU under speech level in pauses |
| Black frames | none (blackdetect, 0.2 s, pixel threshold 0.06) |
| Speech | Amazon Transcribe on the final mix: 1.84% word error rate on 326 words (4 more are "Meena" heard as "Mina", which a recogniser cannot know) |
| Frames | 9,967 rendered, 0 missing; contact sheet `video/v2/contact-sheet.jpg`; full report `video/v2/qa-report.json` |

## How it was made

Everything is reproducible from `submission/video/v2/`:

1. `tts.mjs`: one Amazon Polly call per line (generative voice Arjun, en-IN, rate 88%). Each line
   is checked with Amazon Transcribe; up to three takes, keeping the one heard exactly as written.
   30 lines, 130 s of speech, 149 words a minute (the Skill DNA sample runs at 146).
2. `record.mjs`: the real app at https://preview-h2hs--cleartosay.amplify.app, one end-to-end run
   (paste, HOLD, fix, CLEAR, Publish once, both refusals), captured as a DevTools screencast of a
   1440x1800 window at a forced device scale of 2 (2880x3600 frames). Sign-in happens in an
   unrecorded context; the account email is blurred. The server paths are warmed first with calls
   that deliver nothing. The take used: checks 2.4 s and 3.4 s, publish 6.7 s, refusals 1.2 s and
   5.1 s, all shown in real time. One idle stretch of 1.3 s with nothing on screen was cut.
3. `plan.mjs`: places every line, times the caption phrases from Transcribe's word timings, and
   builds the camera moves and highlight rings from the element boxes the recorder saved.
4. `compose/` + `render.mjs`: an HTML compositor draws each of the 9,967 frames as a pure function
   of time (fractional transforms, so no zoom jitter), six headless Chromium workers, 106 s.
5. `mix.mjs`: narration at its positions, music ducked under the voice with its own ending lined
   up with the video's end, soft clicks on the recorded button presses, two-pass loudness
   normalisation. `finish.mjs`: the x264 encode and every check above.

## Choices, with the evidence

- **Voice.** The owner asked for a casual, neat voice like the two sample videos. Transcribe on the
  samples: Skill DNA 146 wpm with no pauses over 0.6 s; Ezhuthu 139 wpm with 24 pauses. Comparing
  each sample's voice with 12 Polly voices (MFCC distance and median pitch), Ezhuthu is closest to
  Arjun generative on three of four clips and second on the fourth (distance 14-19, pitch 89-97 Hz
  against Arjun's 86 Hz). Skill DNA matched no Polly voice closely (nearest distance about 20). The
  generative engine is Polly's most conversational. The earlier video's Kajal neural was the least
  clear of the voices tested (11% word errors on a test passage).
- **Music.** "Dreamer" by Kevin MacLeod, CC BY 4.0 (piano and light percussion, steady loudness,
  LRA 6). Chosen from 15 CC BY candidates by measured loudness range, brightness and onset rate.
  Apple Loops were not used because GarageBand is no longer installed and its licence could not be
  read for this machine.
- **Photos.** Real photos with free licences from Wikimedia Commons: CC0 (Jay Wennington), CC BY 2.0
  (Phil Roeder), CC BY-SA 4.0 (LAMBGRABUSAM 73820T ONFAT, blurred background). No identifiable person
  is shown as Meena. Credits on each photo, on the close card and in the description.
- **Numbers.** Every number is sourced in `VIDEO-SCRIPT.md`. The test-result scene uses the
  23 Dec 2026 re-run of the 112-case comparison after the FIX-ROUND-3 extractor fixes
  (`compare/RESULT-64.md`, run 2): Nova alone 60/64 false CLEAR, Nova + code 0/64, false HOLD 17/48
  (run 1: 20/48). The live page, README and article now quote the same run.

## App change made for the video

`app-gen3/web/publish.ts` `tampered()` now changes the last number of the draft, so "Change the text
after the check" on the two-fact post sends "Hall B has 800 seats." instead of "230 January".
Deployed (`8lbe5kg25u`, then `4m9kcis0gx` with the 17-of-48 page text); e2e unaffected.

## Side effects

- Real deliveries to the shared synthetic test receiver during this work: four recording takes,
  one delivery each. Three takes were not used: frames at 1440 px (emulated scale), a window too
  short for the last panel, and a slow take where a check took 5.8 s.
- About 25 checks of the judge account's daily quota of 100. About 1,400 Amazon Nova calls in all
  (about $0.70 at the measured average), most of them in the offline stability tests and the
  112-case re-run; those run on the owner's credentials directly, so the app's monthly cap counts
  only the calls made through the app. Polly: about 14,000 characters ($0.40 or less). Transcribe:
  about 25 minutes of streaming (about $0.60).

## Limits

- I cannot listen. The voice, pacing and mix are judged by Transcribe, loudness meters and the
  voice-match numbers above, not by ear. Please listen once before uploading; switching voice or
  music is one setting each (`script.json` voice, `mix.mjs <music file>`).
- The cold open is a synthetic story on real stock photos, labelled "Synthetic scenario" on screen.
- The app footage shows a synthetic test team and one shared test receiver, as the app does.
