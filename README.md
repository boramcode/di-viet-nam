# Đi Việt Nam

A 12-week Vietnamese course in a website: 24 checkpoints, two a week, from December 26 to March 18.
Plain HTML, CSS and JavaScript. Nothing to install or build.

The course is at <https://boramcode.github.io/di-viet-nam/>. To publish a change, push to `main`; the site updates within a few minutes.

## Run it on your own computer

In this folder, run:

```bash
python3 -m http.server 8791 --bind 127.0.0.1
```

Then open <http://localhost:8791>. Opening `index.html` directly doesn't work, because browsers block pages from loading the lesson files that way.

Progress is saved in the browser you use. To keep phone and laptop the same, turn on sync under Progress → Phone and laptop. It uses one unlisted gist in your GitHub account and a key that can only touch gists. You can also copy a backup by hand there.

## Add to the course

| To change | Edit |
|---|---|
| Dates, busy weeks, stage names | `content/course.json` |
| A lesson, its words, videos or Gemini tasks | `content/units/uNN.json` |
| The trip phrasebook and the facts in the feed | `content/kit.json` |

To add a unit:

1. Copy an existing file, such as `content/units/u16.json`, to `u25.json` and change its `id` and contents.
2. In `content/course.json`, add `"u25"` to a stage's `units` list (or add a new stage), and give it dates under `blocks`.
3. Run `python3 tools/validate.py`. It finds duplicate words, missing fields, bad quiz answers and weeks that are too long.

Inside lesson text, `[[xin chào]]` makes tappable Vietnamese, `**word**` makes bold text and `{name}` becomes your name.

`load` in `course.json` is `normal` or `light`. A light block shows only the essentials. Give a unit a `build` list and the activity “Build on earlier lessons” brings it back in later units by itself. You can also switch any unit to essentials from its own page.

## How the wording was checked

- Every word and phrase was looked up in Google and YouTube search suggestions for Vietnam, and in Wiktionary. Most course words appear in at least one of them.
- Whole sentences rarely appear word for word, so those were checked in three-word pieces and read through for lines that are correct but sound like a textbook.
- Phrases that are understood but formal (`xin chào`, `tạm biệt`, `rất vui được gặp anh`, `tôi`) stay in the course with a note on what people say instead.
- No native speaker has reviewed the course yet.

## Recordings

`audio/` holds a recording for almost every phrase, listed in `audio/manifest.json`:

```json
{"cảm ơn": ["f-1a2b.m4a", "m-3c4d.m4a"], "n:cốc": ["n-5e6f.m4a"]}
```

The text is lowercase with no punctuation. File names start with the voice: `f` and `m` are Southern, `n` is Northern. When you add new words without recordings, the site uses your device's Vietnamese voice, which is usually Northern.

The recordings were made with [VieNeu-TTS v3 Turbo](https://github.com/pnnbao97/VieNeu-TTS) (Apache 2.0), using the preset voices Mỹ Duyên, Thái Sơn and Ngọc Huyền. They are computer-made, not real speakers.

## Put it on a phone

Open <https://boramcode.github.io/di-viet-nam/> on the phone in Safari, tap Share, then Add to Home Screen. The lessons are designed to work offline too, after the first visit. A recording is kept after you play it once. YouTube, Gemini and sync still need a connection.

## Files

- `js/plan.js` builds each day's list from the content and the calendar
- `js/store.js` saves progress and schedules reviews, and `js/sync.js` shares it between devices
- `js/quiz.js`, `js/bites.js`, `js/views.js` are the exercises, activity screens and pages
- `js/viet.js`, `js/pitch.js`, `js/audio.js` handle spelling, tones, pitch and sound
- `js/tonecheck.js` is the tone checker; its rules are `misses` and `advise` in `js/pitch.js`
