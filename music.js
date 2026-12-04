// Ringsong music engine. Composes songs from music theory, then renders them to audio.
//
//   compose(spec) -> song   spec = { style, key (0-11, C = 0), bpm, seed, seconds?, loop? }
//   render(song, part)      part = 'back' (everything but the melody), 'lead' (melody only), 'loop' (seamless loop of everything)
//   describe(spec)          key, chords and metre as text, without composing
//
// How a song is built:
//   - A style fixes the mode (scale), the metre, the swing and a set of chord progressions in roman numerals.
//   - Chords are voiced inside one fixed octave window, so each voice moves as little as possible between chords.
//   - The melody is two short motifs. Each motif is a rhythm plus a contour in scale steps. When a motif
//     returns over a new chord it is re-fitted: strong beats snap to chord tones, weak beats stay passing tones.
//   - Phrases follow a form (AABA and friends). Inner phrases end on a tone of the current chord,
//     the last phrase ends on the tonic.
//   - Melody notes are returned with exact times, so the game places rings on them without analysing audio.
//     Drum hits are returned too, as weaker notes, so harder difficulties have more to tap.
//
// Audio is rendered by a small software synth below (plain sample loops). Web Audio's offline renderer
// was measured at about 11 s per song here, because its cost grows with the number of nodes.
(() => {
'use strict';
const RS = window.RS = window.RS || {};
const TAU = Math.PI * 2, SR = 44100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

const NOTE_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonic: [0, 2, 3, 5, 7, 8, 11], phrygian: [0, 1, 4, 5, 7, 8, 10], pentatonic: [0, 2, 4, 7, 9], blues: [0, 3, 5, 6, 7, 10],
};
const MODE_NAMES = { major: 'major', minor: 'minor', dorian: 'Dorian', lydian: 'Lydian', harmonic: 'harmonic minor', phrygian: 'Phrygian dominant', pentatonic: 'major pentatonic', blues: 'blues' };

// Roman numerals are read against the major scale: upper case = major chord, lower case = minor, b lowers the root.
const ROMAN = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };
function parseChord(sym) {
  const m = /^([b#]?)([ivIV]+)(maj7|7|dim)?$/.exec(sym), upper = m[2] === m[2].toUpperCase(), q = m[3];
  const root = (ROMAN[m[2].toLowerCase()] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0) + 12) % 12;
  const iv = q === 'maj7' ? [0, 4, 7, 11] : q === '7' ? (upper ? [0, 4, 7, 10] : [0, 3, 7, 10]) : q === 'dim' ? [0, 3, 6] : upper ? [0, 4, 7] : [0, 3, 7];
  return { sym, root, iv };
}

// beats = beats per bar, div = steps per beat (4 = sixteenths, 3 = triplets for swing, 2 = eighths).
// Drum and chord patterns are one bar long, one character per step.
const STYLES = {
  lofi: { mode: 'pentatonic', home: 'Imaj7', beats: 4, div: 4, swing: .14, dens: .9,
    prog: ['Imaj7 vi7 ii7 V7', 'Imaj7 iii7 vi7 V7', 'IVmaj7 V7 iii7 vi7'], bridge: ['IVmaj7 iii7 ii7 V7'],
    kick: 'x.....x...x.....', snare: '....x.......x...', snareV: 'R', hat: 'x.x.x.x.x.x.x.x.',
    bass: 'lofi', bassV: 'sub', comp: { v: 'keys', pat: 'x.....x.........' }, pad: 1, lead: 'bell' },
  house: { mode: 'dorian', home: 'i7', beats: 4, div: 4,
    prog: ['i7 IV7', 'i7 bVII IV7 i7'], bridge: ['bVI bVII i7 i7'],
    kick: 'x...x...x...x...', snare: '....x.......x...', snareV: 'C', hat: '..x...x...x...x.', hatV: 'O',
    bass: 'offbeat', bassV: 'sawb', comp: { v: 'stab', pat: '...x..x....x..x.' }, pad: 1, pump: 1, lead: 'pluck' },
  blues: { mode: 'blues', home: 'I7', beats: 4, div: 3, phraseBars: 12,
    prog: ['I7 IV7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7'],
    kick: 'x.....x.....', snare: '...x.....x..', snareV: 'S', hat: 'x.xx.xx.xx.x',
    bass: 'shuffle', bassV: 'sub', comp: { v: 'keys', pat: 'x....x...x..' }, lead: 'pluck' },
  synthwave: { mode: 'minor', home: 'i', beats: 4, div: 4,
    prog: ['i bVI bIII bVII', 'i bVII bVI bVII'], bridge: ['bVI bVII i i', 'iv bVII bIII bVI'],
    kick: 'x...x...x...x...', snare: '....x.......x...', snareV: 'S', hat: 'x.x.x.x.x.x.x.x.',
    bass: 'eighths', bassV: 'sawb', comp: { v: 'pluck', pat: 'x.x.x.x.x.x.x.x.', arp: 1 }, pad: 1, pump: 1, lead: 'saw' },
  jazz: { mode: 'major', home: 'Imaj7', beats: 4, div: 3,
    prog: ['ii7 V7 Imaj7 VI7', 'Imaj7 vi7 ii7 V7'], bridge: ['iii7 VI7 ii7 V7', 'IVmaj7 iv7 iii7 VI7'],
    kick: 'x.....x.....', kickVel: .45, snare: '...x.....x..', snareV: 'R', hat: 'x..x.xx..x.x', hatV: 'D',
    bass: 'walk', bassV: 'sub', comp: { v: 'keys', pat: 'x....x......' }, lead: 'keys', fill: 0 },
  dream: { mode: 'lydian', home: 'Imaj7', beats: 4, div: 4, dens: .75,
    prog: ['Imaj7 II', 'Imaj7 II vi7 II'], bridge: ['vi7 II Imaj7 Imaj7'],
    kick: 'x.........x.....', snare: '........x.......', snareV: 'C', hat: 'x...x...x...x...',
    bass: 'half', bassV: 'sub', comp: { v: 'bell', pat: 'x...x...x...x...', arp: 1 }, pad: 1, lead: 'keys', fill: 0 },
  waltz: { mode: 'harmonic', home: 'i', beats: 3, div: 2,
    prog: ['i iv V7 i', 'i bVI iv V7'], bridge: ['bIII bVII i V7', 'iv i V7 i'],
    kick: 'x.....', snare: '..x.x.', snareV: 'R', hat: '......',
    bass: 'waltz', bassV: 'sub', comp: { v: 'keys', pat: '..x.x.' }, lead: 'bell', fill: 0 },
  andalus: { mode: 'phrygian', home: 'I', beats: 4, div: 4,
    prog: ['iv bIII bII I'], bridge: ['bII I bII I', 'iv iv bIII bII'],
    kick: 'x..x..x...x.x...', snare: '....x.......x.x.', snareV: 'C', hat: 'x.x.x.x.x.x.x.x.',
    bass: 'tresillo', bassV: 'sawb', comp: { v: 'pluck', pat: 'x..x..x.x..x..x.' }, lead: 'pluck' },
};
// One beat of melody rhythm: [steps that sound within the beat, weight].
const CELLS = {
  4: [[[0], 3], [[0, 2], 3], [[2], 1], [[], 1], [[0, 3], .6], [[0, 2, 3], .4]],
  3: [[[0], 3], [[0, 2], 3], [[2], 1], [[], 1], [[0, 1, 2], .3]],
  2: [[[0], 3], [[0, 1], 2.2], [[], .7], [[1], .5]],
};

function describe(spec) {
  const S = STYLES[spec.style], r = rng('song|' + spec.seed), prog = S.prog[Math.floor(r() * S.prog.length)];
  return {
    key: `${NOTE_NAMES[spec.key]} ${MODE_NAMES[S.mode]}`, bpm: spec.bpm, metre: `${S.beats}/4`, swung: S.div === 3 || !!S.swing,
    chords: prog.split(' ').map(s => s.replace(/b/g, '♭').replace('dim', '°')).join(' – '),
  };
}

function compose(spec) {
  const S = STYLES[spec.style], rnd = rng('song|' + spec.seed), pick = a => a[Math.floor(rnd() * a.length)];
  const progA = pick(S.prog).split(' ').map(parseChord), progB = pick(S.bridge || S.prog).split(' ').map(parseChord);
  const { beats, div } = S, spb = 60 / spec.bpm, stepDur = spb / div, barSteps = beats * div, barDur = beats * spb, loop = !!spec.loop;
  const phraseBars = S.phraseBars || 8, key = spec.key, tonic = 60 + key - (key > 6 ? 12 : 0);
  const scalePcs = MODES[S.mode].map(x => (x + key) % 12);
  const form = loop ? ['A'] : ({ 2: 'AA', 3: 'ABA', 4: 'AABA', 5: 'AABAA' })[clamp(Math.round((spec.seconds || 70) / (phraseBars * barDur)), 2, 5)].split('');
  const introBars = loop ? 0 : beats === 3 ? 4 : 2, t0 = loop ? 0 : .12;

  const bars = [];
  for (let b = 0; b < introBars; b++) bars.push({ sec: 'intro', chord: progA[b % progA.length], k: b });
  form.forEach((f, ph) => { const prog = f === 'A' ? progA : progB; for (let k = 0; k < phraseBars; k++) bars.push({ sec: f, chord: prog[k % prog.length], ph, k }); });
  const bodyBars = bars.length;
  if (!loop) bars.push({ sec: 'outro', chord: parseChord(S.home), k: 0 });

  const T = (bar, step) => t0 + bar * barDur + step * stepDur + (S.swing && step % 2 ? S.swing * stepDur : 0);
  const ev = [], add = (v, t, m, d, vel, extra) => ev.push(Object.assign({ v, t, m, d, vel }, extra));
  const pcs = c => c.iv.map(i => (key + c.root + i) % 12);
  const win = (pc, lo) => lo + (((pc - lo) % 12) + 12) % 12;          // the one pitch of that class inside [lo, lo + 12)
  const voicing = c => pcs(c).map(pc => win(pc, 53)).sort((a, b) => a - b);
  const bassOf = c => win((key + c.root) % 12, 33);
  const drumHits = new Map();                                         // time (ms) -> strength, for the chart
  const hit = (t, s) => { const k = Math.round(t * 1000); if ((drumHits.get(k) || 0) < s) drumHits.set(k, s); };

  // ---- drums, chords, bass ----
  bars.forEach((bar, bi) => {
    const c = bar.chord, next = (bars[bi + 1] || bars[loop ? 0 : bi]).chord, v = voicing(c), r = bassOf(c);
    const quiet = bar.sec === 'intro' && bi < introBars - 1, lift = bar.sec === 'B' || (form.length > 2 && bar.ph === form.length - 1);
    if (bar.sec === 'outro') {
      v.forEach(m => add(S.pad ? 'pad' : 'keys', T(bi, 0), m, barDur * 1.6, .9));
      add(S.bassV, T(bi, 0), r, barDur * 1.4, .9); add('K', T(bi, 0), 0, 0, .9);
      return;
    }
    if (S.pad) v.forEach(m => add('pad', T(bi, 0), m, barDur, quiet ? .7 : 1));
    let arpI = 0;
    for (let s = 0; s < barSteps; s++) {
      const t = T(bi, s);
      if (S.hat[s] === 'x') { add(S.hatV || 'H', t, 0, 0, (s % div ? .6 : 1) * (lift ? 1.1 : .9)); if (!quiet && s % div === 0) hit(t, .2); }
      if (S.comp.pat[s] === 'x') {
        if (S.comp.arp) { const n = v.length, i = arpI++ % (2 * n - 2); add(S.comp.v, t, v[i < n ? i : 2 * n - 2 - i] + 12, stepDur * 2, .7); }
        else v.forEach(m => add(S.comp.v, t, m + (S.comp.v === 'stab' ? 12 : 0), spb * .9, .8));
      }
      if (quiet) continue;
      if (S.kick[s] === 'x') { add('K', t, 0, 0, S.kickVel || 1); if (S.pump) add('pump', t); hit(t, .4); }
      if (S.snare[s] === 'x') { add(S.snareV, t, 0, 0, 1); hit(t, .36); }
    }
    if (!loop && S.fill !== 0 && bar.sec !== 'intro' && bar.k === phraseBars - 1)
      for (let s = barSteps - div; s < barSteps; s++) add(S.snareV === 'R' ? 'R' : 'S', T(bi, s), 0, 0, .5 + .5 * (s - barSteps + div) / div);
    if (quiet) return;
    const B = (s, m, d, vel) => add(S.bassV, T(bi, s), m, d * .92, vel || 1), fifth = r + 7 > 45 ? r - 5 : r + 7;
    switch (S.bass) {
      case 'eighths': for (let s = 0; s < barSteps; s += div / 2) B(s, s === barSteps - div / 2 ? r + 12 : r, spb / 2); break;
      case 'offbeat': for (let b = 0; b < beats; b++) B(b * div + div / 2, r, spb / 2); break;
      // walking bass: root, third, fifth, then a semitone step into the next chord's root
      case 'walk': [r, r + c.iv[1], r + 7, bassOf(next) + (rnd() < .5 ? -1 : 1)].forEach((m, b) => B(b * div, m, spb)); break;
      case 'lofi': B(0, r, spb * 1.5); B(6, fifth, spb * .5, .8); B(8, r, spb * 1.5); if (rnd() < .5) B(14, r + 12, spb * .5, .7); break;
      case 'waltz': B(0, bi % 2 ? fifth : r, spb * 1.2); break;
      case 'shuffle': [0, 7, 9, 7].forEach((iv, b) => { B(b * 3, r + iv, spb * .6); B(b * 3 + 2, r + iv, spb * .3, .8); }); break;
      case 'half': B(0, r, spb * 3.4); B(barSteps - div / 2, fifth, spb / 2, .8); break;
      case 'tresillo': B(0, r, spb * 1.4); B(6, r, spb * 1.4); B(12, fifth, spb * .9); break;
    }
  });

  // ---- melody ----
  const lo = tonic - 3, hi = tonic + 19, scaleNotes = [];
  for (let m = lo - 4; m <= hi + 4; m++) if (scalePcs.includes(m % 12)) scaleNotes.push(m);
  const nearIdx = m => { let bi = 0, bd = 99; scaleNotes.forEach((x, i) => { const d = Math.abs(x - m); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const chordNear = (c, m) => { const p = pcs(c); for (let d = 0; d <= 6; d++) for (const x of [m + d, m - d]) if (p.includes(((x % 12) + 12) % 12)) return x; return m; };
  const dn = S.dens || 1;
  const rhythm = nBars => {
    const out = [], cells = CELLS[div], w = cells.map(([c, wt]) => wt * (c.length === 0 ? 1 / dn : c.length > 1 ? dn : 1)), tot = w.reduce((a, b) => a + b, 0);
    for (let b = 0; b < nBars * beats; b++) {
      let x = rnd() * tot, i = 0; while (i < cells.length - 1 && x >= w[i]) x -= w[i++];
      for (const s of cells[i][0]) out.push(b * div + s);
    }
    if (out[0] !== 0) out.unshift(0);
    return out;
  };
  const motif = nBars => {
    const steps = rhythm(nBars), cont = [0]; let d = 0;
    for (let i = 1; i < steps.length; i++) { d = clamp(d + pick([-2, -1, -1, 1, 1, 2, 0]), -4, 5); cont.push(d); }
    return { steps, cont, n: nBars };
  };
  const lead = [];
  const place = (m, bi0, near) => {
    const base = nearIdx(chordNear(bars[bi0].chord, near));
    m.steps.forEach((st, k) => {
      const bi = bi0 + Math.floor(st / barSteps), s = st % barSteps, beat = Math.floor(s / div), onBeat = s % div === 0;
      const strong = onBeat && (beat === 0 || (beats === 4 && beat === 2));
      let midi = scaleNotes[clamp(base + m.cont[k], 0, scaleNotes.length - 1)];
      if (strong) midi = chordNear(bars[bi].chord, midi);
      while (midi > hi) midi -= 12; while (midi < lo) midi += 12;
      const nextSt = k + 1 < m.steps.length ? m.steps[k + 1] : m.n * barSteps;
      lead.push({ t: T(bi, s), m: midi, d: Math.min((nextSt - st) * stepDur, 2 * spb) * .95, s: (beat === 0 && onBeat ? 1 : strong ? .85 : onBeat ? .7 : .55) + rnd() * .12 });
    });
  };
  const ending = (bi0, near, final) => {
    place(motif(1), bi0, near);
    const prev = lead[lead.length - 1].m;
    lead.push({ t: T(bi0 + 1, 0), m: final ? chordNear({ root: 0, iv: [0] }, prev) : chordNear(bars[bi0 + 1].chord, prev), d: spb * (beats - .5), s: 1.25 });
  };
  const mot = { A: [motif(2), motif(2)], B: [motif(2), motif(2)] };
  form.forEach((f, ph) => {
    const b0 = introBars + ph * phraseBars, near = tonic + (f === 'B' ? 9 : 7), [m1, m2] = mot[f];
    (phraseBars === 12 ? [m1, m1, m2, m2, m1, 0] : [m1, m1, m2, 0]).forEach((m, u) => {
      if (loop && u % 2) return;                                   // menu loop: leave every other two bars empty
      m ? place(m, b0 + u * 2, near) : ending(b0 + u * 2, near, ph === form.length - 1);
    });
  });
  lead.forEach(n => add('lead', n.t, n.m, n.d, loop ? .6 : 1, { k: S.lead, lead: 1 }));

  // ---- what the game taps: melody notes, plus drum hits that do not sit on a melody note ----
  const duration = loop ? bodyBars * barDur : t0 + bars.length * barDur + 2.4;
  const taps = lead.map(n => ({ t: n.t, s: n.s }));
  for (const [ms, s] of drumHits) { const t = ms / 1000; if (!lead.some(n => Math.abs(n.t - t) < .07)) taps.push({ t, s: s + rnd() * .1 }); }
  taps.sort((a, b) => a.t - b.t);
  const on = [], st = [];
  for (const n of taps) on.push(Math.round(n.t * 1000) / 1000, Math.round(n.s * 1000) / 1000);
  for (let i = 0; i < bars.length * beats; i++) st.push(i % beats ? .7 : 1);
  return { spec, events: ev, duration, loop, spb, info: describe(spec), melody: lead.length,
    an: { v: 'gen', bpm: spec.bpm, offset: t0, duration, on, st } };
}

// ================= software synth =================
const SINE = 0, TRI = 1, SAW = 2;
// One note: one or two oscillators -> optional 2-pole lowpass -> envelope, added to `dst` (and to the reverb send).
// Envelope is either held (a, hold, rel) or struck (a, then decay to silence over d seconds).
function note(dst, snd, t, o) {
  const i0 = Math.round(t * SR); if (i0 >= dst.length || i0 < 0) return;
  const held = o.hold != null, holdN = held ? Math.max(o.a, o.hold) * SR : 0, relN = held ? Math.max(1, o.rel * SR) : 1, aN = Math.max(1, o.a * SR);
  const len = Math.min(dst.length - i0, Math.ceil(held ? holdN + relN : aN + o.d * SR)), dk = held ? 1 : Math.pow(.0001, 1 / (o.d * SR));
  const det = o.det || 0, inc1 = o.f * Math.pow(2, -det / 1200) / SR, inc2 = det ? o.f * Math.pow(2, det / 1200) / SR : 0;
  const gOf = c => 1 - Math.exp(-TAU * Math.min(c, SR * .45) / SR), g0 = o.cut ? gOf(o.cut) : 1, g1 = o.cut2 ? gOf(o.cut2) : g0, gN = o.cutT ? o.cutT * SR : 1;
  const type = o.type, peak = o.peak, send = o.send || 0, filt = !!o.cut, sweep = !!o.cut2;
  let p1 = 0, p2 = .37, l1 = 0, l2 = 0, env = 1, g = g0;
  for (let i = 0; i < len; i++) {
    let s = type === SINE ? Math.sin(TAU * p1) : type === TRI ? 4 * Math.abs(p1 - .5) - 1 : 2 * p1 - 1;
    p1 += inc1; if (p1 >= 1) p1 -= 1;
    if (inc2) { s += type === SINE ? Math.sin(TAU * p2) : type === TRI ? 4 * Math.abs(p2 - .5) - 1 : 2 * p2 - 1; p2 += inc2; if (p2 >= 1) p2 -= 1; }
    if (filt) { if (sweep) g = i < gN ? g0 + (g1 - g0) * (i / gN) : g1; l1 += g * (s - l1); l2 += g * (l1 - l2); s = l2; }
    let e;
    if (held) e = i < aN ? i / aN : i < holdN ? 1 : 1 - (i - holdN) / relN;
    else if (i < aN) e = i / aN; else { e = env; env *= dk; }
    const v = s * e * peak; dst[i0 + i] += v; if (send) snd[i0 + i] += v * send;
  }
}
// Filtered noise burst. hp = true: bright hiss (hats). hp = false: mid band (snare, clap).
function noise(dst, snd, t, d, hp, peak, send) {
  const i0 = Math.round(t * SR); if (i0 >= dst.length || i0 < 0) return;
  const len = Math.min(dst.length - i0, Math.ceil(d * SR)), dk = Math.pow(.0001, 1 / (d * SR));
  let last = 0, a = 0, b = 0, env = 1;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1; let s;
    if (hp) { s = (w - last) * .7; last = w; } else { a += .35 * (w - a); b += .1 * (w - b); s = (a - b) * 2; }
    const v = s * env * peak; env *= dk; dst[i0 + i] += v; if (send) snd[i0 + i] += v * send;
  }
}
function kickDrum(dst, t, v) {
  const i0 = Math.round(t * SR); if (i0 >= dst.length || i0 < 0) return;
  const len = Math.min(dst.length - i0, Math.ceil(.3 * SR)), dk = Math.pow(.0001, 1 / (.3 * SR)), sweepN = .13 * SR, ratio = 42 / 150;
  let ph = 0, env = 1;
  for (let i = 0; i < len; i++) {
    ph += 150 * Math.pow(ratio, Math.min(1, i / sweepN)) / SR;
    dst[i0 + i] += Math.sin(TAU * ph) * env * Math.min(1, i / 90) * .76 * v; env *= dk;
  }
}
function voices(dry, snd, pad) {
  const C = .55, Ld = 1.3;   // level of the chord instruments and of the melody
  const bell = (t, m, v, k, send) => { const f = mtof(m); for (const [r, a, d] of [[1, .26, 1.1], [2.76, .07, .5], [5.4, .03, .25]]) note(dry, snd, t, { f: f * r, type: SINE, a: .003, d, peak: a * v * k, send }); };
  const keys = (t, m, d, v, k, send) => { const f = mtof(m); note(dry, snd, t, { f, type: TRI, a: .004, d: Math.max(.5, d * 1.6), peak: .3 * v * k, send }); note(dry, snd, t, { f: f * 2, type: SINE, a: .004, d: .25, peak: .08 * v * k, send }); };
  const pluck = (t, m, v, k, send, d) => note(dry, snd, t, { f: mtof(m), type: SAW, a: .003, d, cut: 3200, cut2: 500, cutT: .22, peak: .3 * v * k, send });
  return {
    pad(t, m, d, v) { note(pad, snd, t, { f: mtof(m), type: SAW, det: 7, cut: 1100, a: .3, hold: d, rel: .6, peak: .075 * v, send: .5 }); },
    keys(t, m, d, v) { keys(t, m, d, v, C, .5); },
    stab(t, m, d, v) { note(dry, snd, t, { f: mtof(m), type: SAW, det: 6, cut: 2400, a: .003, d: .16, peak: .11 * v * C, send: .35 }); },
    pluck(t, m, d, v) { pluck(t, m, v, C, .45, .28); },
    bell(t, m, d, v) { bell(t, m, v, C, .35); },
    lead(t, m, d, v, kind) {
      if (kind === 'bell') return bell(t, m, v * 1.5, Ld, .45);
      if (kind === 'keys') return keys(t, m, d, v * 1.3, Ld, .45);
      if (kind === 'pluck') return pluck(t, m, v * 1.5, Ld, .45, .5);
      const f = mtof(m); note(dry, snd, t, { f, type: SAW, det: 8, cut: 2600, a: .012, hold: d, rel: .12, peak: .2 * v * Ld, send: .45 }); note(dry, snd, t, { f: f / 2, type: SINE, a: .012, hold: d, rel: .12, peak: .1 * v * Ld });
    },
    sub(t, m, d, v) { const f = mtof(m); note(dry, snd, t, { f, type: SINE, a: .01, hold: d * .8, rel: .12, peak: .4 * v }); note(dry, snd, t, { f: f * 2, type: TRI, a: .01, hold: d * .6, rel: .1, peak: .055 * v }); },
    sawb(t, m, d, v) { const f = mtof(m); note(dry, snd, t, { f, type: SAW, cut: 420, a: .005, hold: d * .8, rel: .08, peak: .5 * v }); note(dry, snd, t, { f, type: SINE, a: .005, hold: d * .8, rel: .08, peak: .2 * v }); },
    K(t, m, d, v) { kickDrum(dry, t, v); },
    S(t, m, d, v) { noise(dry, snd, t, .17, false, .5 * v, .08); note(dry, snd, t, { f: 180, type: TRI, a: .001, d: .1, peak: .25 * v }); },
    C(t, m, d, v) { for (let i = 0; i < 3; i++) noise(dry, snd, t + i * .011, i === 2 ? .15 : .03, false, .42 * v, .1); },
    R(t, m, d, v) { noise(dry, snd, t, .03, true, .2 * v, .08); note(dry, snd, t, { f: 480, type: TRI, a: .001, d: .045, peak: .2 * v, send: .08 }); },
    H(t, m, d, v) { noise(dry, snd, t, .045, true, .15 * v, .04); },
    O(t, m, d, v) { noise(dry, snd, t, .22, true, .12 * v, .06); },
    D(t, m, d, v) { noise(dry, snd, t, .3, true, .08 * v, .08); },
  };
}
// Small room reverb: four damped comb filters into two allpass filters. The right channel uses
// slightly longer delays than the left, which gives the stereo width. Writes into outL / outR.
function reverb(send, outL, outR) {
  const n = send.length;
  [outL, outR].forEach((out, ch) => {
    for (const D0 of [1116, 1188, 1277, 1356]) {
      const D = D0 + ch * 23, buf = new Float32Array(D); let idx = 0, store = 0;
      for (let i = 0; i < n; i++) { const y = buf[idx]; store = y * .75 + store * .25; buf[idx] = send[i] + store * .86; if (++idx === D) idx = 0; out[i] += y; }
    }
    for (const A0 of [556, 441]) {
      const D = A0 + ch * 23, buf = new Float32Array(D); let idx = 0;
      for (let i = 0; i < n; i++) { const b = buf[idx], x = out[i]; out[i] = b - x; buf[idx] = x + b * .5; if (++idx === D) idx = 0; }
    }
  });
}
const WET = .09;
async function render(song, part) {
  const loop = part === 'loop', one = Math.ceil(song.duration * SR), n = loop ? one * 2 : one;
  const dry = new Float32Array(n), snd = new Float32Array(n), pad = new Float32Array(n), V = voices(dry, snd, pad);
  const events = loop ? song.events : song.events.filter(e => !!e.lead === (part === 'lead'));
  // A loop is rendered twice over and the second pass kept, so note and reverb tails wrap round cleanly.
  const passes = loop ? [0, song.duration] : [0];
  let tick = performance.now();
  for (const off of passes) for (const e of events) {
    if (e.v !== 'pump') V[e.v](e.t + off, e.m, e.d, e.vel, e.k);
    if (performance.now() - tick > 24) { await new Promise(r => setTimeout(r)); tick = performance.now(); }   // let the game keep drawing
  }
  // side-chain: the pad ducks under every kick and swells back
  const pumpN = Math.round(song.spb * .5 * SR);
  for (const off of passes) for (const e of events) if (e.v === 'pump') {
    const i0 = Math.round((e.t + off) * SR);
    for (let i = 0; i < pumpN && i0 + i < n; i++) pad[i0 + i] *= .3 + .7 * (i / pumpN);
  }
  for (let i = 0; i < n; i++) dry[i] += pad[i];
  const L = pad.fill(0), R = new Float32Array(n);                   // the pad buffer is reused for the left channel
  reverb(snd, L, R);
  await new Promise(r => setTimeout(r));
  let peak = 0, eDry = 0, eWet = 0;
  for (let i = 0; i < n; i++) {
    const w = L[i] * WET; eDry += dry[i] * dry[i]; eWet += w * w;
    L[i] = dry[i] + w; R[i] = dry[i] + R[i] * WET; const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > peak) peak = a; if (b > peak) peak = b;
  }
  song.stats = Object.assign(song.stats || {}, { [part]: { peak: +peak.toFixed(3), dryRms: +Math.sqrt(eDry / n).toFixed(4), wetRms: +Math.sqrt(eWet / n).toFixed(4) } });   // for tuning the mix
  // Backing and melody are rendered separately but must keep their balance, so the melody reuses the backing's level.
  if (part !== 'lead') song.gain = peak > .85 ? .85 / peak : 1;
  const gain = song.gain || 1, out = new AudioBuffer({ length: one, numberOfChannels: 2, sampleRate: SR }), from = loop ? one : 0;
  const cl = out.getChannelData(0), cr = out.getChannelData(1);
  for (let i = 0; i < one; i++) { cl[i] = clamp(L[from + i] * gain, -1, 1); cr[i] = clamp(R[from + i] * gain, -1, 1); }
  return out;
}

RS.music = { compose, render, describe, rng, STYLES, MODES, NOTE_NAMES };
})();
