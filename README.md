# Ringsong

A rhythm game for phones, built as plain HTML and JavaScript so it can be tested in a browser first.
A ring grows towards a target ring. Tap when the two meet.

## Run it

```sh
node serve.mjs
```

Then open http://localhost:5173. Node 18 or newer, no install step and no dependencies.

`serve.mjs` is a small static server. It also lists the files in `music/` and `art/` so the game can find them.

## What is in it

- **Modes**: Classic, Twin (two rings, tap left or right), Bounce (keep a ball inside the ring with a paddle), Zen (nothing ends the run).
- **Journey**: 24 levels in 6 worlds. Every level's song is composed in the browser from music theory: a mode, a chord progression, swing or straight time, 4/4 or 3/4.
- **Your own songs**: put audio files in `music/` named `Artist - Title.mp3`, or add them from the device in Settings. The game finds the notes in the audio and places rings on them.
- **Rings**: ten shapes, shapes that morph mid-song, and rings that spin, bob, sway, orbit and drift.
- **Scenes**: 19 animated backgrounds that react to the music.
- **Progress**: notes (the currency), daily reward, quests, player level, a shop for scenes, ring shapes and tap sounds.

## Files

| File | What it holds |
|---|---|
| `index.html` | Markup and CSS |
| `game.js` | Game loop, modes, menus, save data, shop, quests, ring shapes |
| `music.js` | Song composer and a small software synth that renders the songs |
| `scenes.js`, `scenes2.js` | The animated backgrounds |
| `serve.mjs` | Local server |
| `music/` | Audio files the game can play |
| `art/` | Optional painted backdrops: `art/<scene id>.jpg` is drawn behind that scene |

## Status

A prototype. In-app purchases are a stub: `IAP.purchase()` in `game.js` grants the items and takes no payment.
Save data lives in the browser's local storage.

## Music credits

The bundled tracks are by Kevin MacLeod (incompetech.com), licensed under
[Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). See `music/CREDITS.txt`.
