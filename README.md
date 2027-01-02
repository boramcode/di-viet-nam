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

Each video needs `lang`, which the site shows under its title: `en` (taught in English), `mix` (Vietnamese conversations explained in English), `sub` (all in Vietnamese, English on screen) or `cc` (all in Vietnamese, English subtitles switched on). Optional: `words` to know first, `parts` as `[start second, label]` buttons, and `k`, a letter that keeps its watched mark when other videos around it change. Read what's said before adding one. Clips in the feed (`shorts` in `content/kit.json`) end with the first checkpoint they suit.

Inside lesson text, `[[xin chào]]` makes tappable Vietnamese, `**word**` makes bold text and `{name}` becomes your name.

`load` in `course.json` is `normal` or `light`. A light block shows only the essentials. A late checkpoint keeps its full load. Give a unit a `build` list and the activity “Build on earlier lessons” brings it back in later units by itself. You can also switch any unit to essentials from its own page.

A lesson with a `topic` and a `g` pattern (such as `"g": "thing + của + owner"`) appears on Practice → Grammar and in its quiz. The topics are the six in `GRAM` in `js/views.js`. Add `"core": true` if a light week should keep the lesson.

## Quiet mode

"I can't talk right now" on Today, or **Can't talk** at the top of any activity, turns off speaking on that device until 4 am.

- Speaking activities (`shadow`, `say`, `gemini` and `mission`) wait in a list on Today, and a checkpoint can be passed without them. Whatever is left when it's passed is saved in `later`, which syncs between devices.
- `shadow`, `say` and `gemini` each have a silent version at `#hush-…`: build your replies from word tiles, pick the right tone marks, or type to Gemini. Finishing one never marks the spoken one as done.
- A mission that needs no talking gets `"quiet": true` in its unit file.

## When someone gets stuck

**Help** at the top of every activity searches every word and lesson without leaving the page. **I'm stuck, show me** on a question gives the answer and brings the question back later in the same quiz.

**Hard** on a question, a new word or a card in the feed saves it in `S.hard` without counting as a miss. It comes back the next day, then more often than usual, and leaves the list after three right answers on different days. Cards keep their place in the normal reviews with shorter gaps. Everything else joins the reviews by its own key (`keyOf` in `js/quiz.js`). **Too hard for now** on a video skips it and saves it on the same list. The list is under Practice → Marked as hard and syncs between devices.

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

The text is lowercase with no punctuation. File names start with the voice: `f` is the Southern woman, `m` the Southern man and `n` the Northern woman. Every word and phrase plays in `f`, so there's one pronunciation to copy. `m` is only for one side of a conversation. His lines were picked to match hers in tone, and `js/audio.js` plays them at 88% speed because he talks faster. When you add new words without recordings, the site uses your device's Vietnamese voice, which is usually Northern.

The recordings were made with [VieNeu-TTS v3 Turbo](https://github.com/pnnbao97/VieNeu-TTS) (Apache 2.0), using the preset voices Mỹ Duyên, Thái Sơn and Ngọc Huyền. They are computer-made, not real speakers.

Every recording was checked by software in January 2027, in three ways:

1. **Words:** Apple's Vietnamese dictation (`DictationTranscriber`, `vi_VN`) wrote down what it heard, and that was compared with the text. It also understood 12 of 13 recordings of real people. It corrects small mistakes inside longer phrases by itself, and it fails on many phrases with *ở*, so those were checked in pieces.
2. **Tones:** each syllable was lined up with its sound, and its pitch was compared with how the same voice says that tone everywhere else.
3. **First consonants:** each one was compared with how the same voice says every other consonant.

Recordings that failed were made again several times, and the take that did best on all three was kept. The voice program reads some short words as English: *to* became "too", *be* "bee" and *may* the month. For words like those, give it the Vietnamese sounds through `phoneme_dict`, for example `{'to': 't̪ˈɔ'}`. When you trim a new recording, leave about 80 ms around it, or a quiet *m*, *n* or *ng* at the start gets cut off. A replaced recording needs a new file name, because phones keep old ones.

## Real people

`content/real.json` says where a real Southern teacher says each word: `clips` maps a word to up to three `[YouTube id, start second, end second, place]`, `by` names each channel, and `voice` lists the videos where the teacher isn't on camera. Clips with a teacher on camera come first. Leave out videos with AI-made voices or characters. `place` is 1, 2 or 3 when the word comes near the start, middle or end of a longer clip. Keys are written like the ones in `audio/manifest.json`. The seconds come from YouTube's automatic captions, so a clip can be slightly off.

A phrase with no clip of its own falls back to its longest parts. Words marked "Sounds wrong" are kept in the learner's progress and listed on the Real people page.

## Put it on a phone

Open <https://boramcode.github.io/di-viet-nam/> on the phone in Safari, tap Share, then Add to Home Screen. The lessons are designed to work offline too, after the first visit. A recording is kept after you play it once. YouTube, Gemini and sync still need a connection.

## Files

- `js/plan.js` builds each day's list from the content and the calendar
- `js/store.js` saves progress and schedules reviews, and `js/sync.js` shares it between devices
- `js/quiz.js`, `js/bites.js`, `js/views.js` are the exercises, activity screens and pages
- `js/person.js` is the "Hear a person" box
- `js/viet.js`, `js/pitch.js`, `js/audio.js` handle spelling, tones, pitch and sound
- `js/tonecheck.js` is the tone checker; its rules are `misses` and `advise` in `js/pitch.js`
