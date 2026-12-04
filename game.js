// Ringsong: game, menus, progression and shop. Uses RS.scenes (scenes.js) and RS.music (music.js).
(() => {
'use strict';
const RS = window.RS, M = RS.music, SC = RS.scenes;
const $ = s => document.querySelector(s);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmt = n => Math.round(n).toLocaleString('en-GB');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOK = '<svg class="tok" aria-hidden="true"><use href="#note"/></svg>';
const star = on => `<svg class="star${on ? ' on' : ''}" aria-hidden="true"><use href="#star${on ? 'On' : ''}"/></svg>`;
const stars3 = n => star(n >= 1) + star(n >= 2) + star(n >= 3);
for (const s of Object.values(SC.list)) { s.pal.aRgb = hexRgb(s.pal.accent); s.pal.a2Rgb = hexRgb(s.pal.accent2); }

// ================= data =================
const RINGS = { glow: { name: 'Glow', price: 0 }, dotted: { name: 'Dotted', price: 200 }, double: { name: 'Double', price: 350 }, comet: { name: 'Comet', price: 500 } };
const TAPS = { tick: { name: 'Tick', price: 0 }, wood: { name: 'Wood', price: 150 }, bubble: { name: 'Bubble', price: 250 }, zap: { name: 'Zap', price: 400 } };
// ---- ring shapes ----
// A shape is the ring's radius at each angle, as a fraction of its size, sampled at NS angles and scaled so the widest point is 1.
const NS = 120;
const polyR = (n, cap, phase = 0) => a => { const seg = TAU / n, x = (((a + phase) % seg) + seg) % seg - seg / 2; return Math.min(cap, Math.cos(Math.PI / n) / Math.cos(x)); };   // cap rounds the corners
const starR = (n, inner, cap) => a => { const b = Math.PI / n, u = (((a + Math.PI / 2) % (2 * b)) + 2 * b) % (2 * b), x = b - Math.abs(u - b), dx = inner * Math.cos(b) - 1, dy = inner * Math.sin(b); return Math.min(cap, dy / (Math.cos(x) * dy - Math.sin(x) * dx)); };
function heartTab() {   // the classic heart curve, measured from a point inside it
  const tab = new Float32Array(NS);
  for (let i = 0; i < 2400; i++) {
    const u = i / 2400 * TAU, x = 16 * Math.sin(u) ** 3, y = -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) - 2;
    const k = Math.round(((Math.atan2(y, x) + TAU) % TAU) / TAU * NS) % NS; tab[k] = Math.max(tab[k], Math.hypot(x, y));
  }
  for (let i = 0; i < NS; i++) if (!tab[i]) tab[i] = (tab[(i + NS - 1) % NS] + tab[(i + 1) % NS]) / 2 || 8;
  return tab;
}
const SHAPES = {
  circle:   { name: 'Circle', price: 0, f: () => 1 },
  squircle: { name: 'Squircle', price: 150, f: a => 1 / Math.pow(Math.cos(a) ** 4 + Math.sin(a) ** 4, .25) },
  hex:      { name: 'Hexagon', price: 250, f: polyR(6, .955) },
  diamond:  { name: 'Diamond', price: 300, f: polyR(4, .86) },
  tri:      { name: 'Triangle', price: 300, f: polyR(3, .72, Math.PI / 2) },
  pebble:   { name: 'Pebble', price: 350, f: a => 1 + .09 * Math.sin(2 * a + 1) + .06 * Math.sin(3 * a) },
  flower:   { name: 'Flower', price: 450, f: a => .82 + .18 * Math.cos(6 * a) },
  gear:     { name: 'Gear', price: 550, f: a => .9 + .1 * clamp(Math.sin(10 * a) * 3, -1, 1) },
  star:     { name: 'Star', price: 600, f: starR(5, .56, .93) },
  heart:    { name: 'Heart', price: 800, tab: heartTab() },
  shifter:  { name: 'Shapeshifter', price: 1500 },   // not a shape of its own: morphs through every shape you own
};
const SHAPE_TAB = {};
for (const [k, s] of Object.entries(SHAPES)) {
  if (!s.f && !s.tab) continue;
  const tab = s.tab || Float32Array.from({ length: NS }, (_, i) => s.f(i / NS * TAU)); let mx = 0;
  for (const v of tab) mx = Math.max(mx, v);
  SHAPE_TAB[k] = tab.map(v => v / mx);
}
// How the target ring moves. f(seconds) -> [x, y, size, turn]: x and y run -1..1 across the room there is, size multiplies, turn is radians.
const MOTIONS = {
  still:   { name: 'still', f: () => [0, 0, 1, 0] },
  breathe: { name: 'breathing', f: t => [0, 0, 1 + .1 * Math.sin(t * 1.7), 0] },
  spin:    { name: 'spinning', f: t => [0, 0, 1, t * .55] },
  bob:     { name: 'bobbing', move: 1, f: t => [0, Math.sin(t * .9), 1, Math.sin(t * .9) * .25] },
  sway:    { name: 'swaying', move: 1, f: t => [Math.sin(t * 1.1), 0, 1, Math.sin(t * 1.1) * .35] },
  orbit:   { name: 'orbiting', move: 1, f: t => [Math.cos(t * .8), Math.sin(t * .8), 1, t * .3] },
  drift:   { name: 'drifting', move: 1, f: t => [Math.sin(t * .7), Math.sin(t * 1.05 + 1), 1 + .06 * Math.sin(t * 2.1), -t * .4] },
};
const GAME_MODES = {
  classic: { name: 'Classic', help: 'Tap when the rings meet' },
  twin:    { name: 'Twin', help: 'Tap the side whose rings meet' },
  bounce:  { name: 'Bounce', help: 'Drag to move the paddle' },
  zen:     { name: 'Zen', help: 'Tap when the rings meet. Nothing ends the run' },
};
// travel: seconds a ring takes to reach the target. perfect/good: timing windows (s).
// gap: minimum seconds between rings. rpm: target rings per minute (fewer if the song has fewer notes).
// reverse: chance a ring shrinks in from outside. dmg: health lost per miss.
// paddle: Bounce paddle width (degrees). ball: Bounce ball speed.
const DIFFS = {
  Easy:   { travel: 1.55, perfect: .060, good: .130, gap: .62, rpm: 45,  reverse: 0,   dmg: 8,  paddle: 80, ball: 250 },
  Normal: { travel: 1.25, perfect: .045, good: .100, gap: .40, rpm: 75,  reverse: .12, dmg: 12, paddle: 62, ball: 310 },
  Hard:   { travel: 1.00, perfect: .035, good: .080, gap: .27, rpm: 115, reverse: .22, dmg: 15, paddle: 48, ball: 380 },
  Insane: { travel: .80,  perfect: .028, good: .065, gap: .17, rpm: 170, reverse: .32, dmg: 22, paddle: 36, ball: 460 },
};
// A level: a composed song plus how its ring behaves. o = { mode, shape, shapes (morphs through these), motion }.
const lv = (title, style, key, bpm, diff, o) => Object.assign({ title, style, key, bpm, diff, mode: 'classic', shape: 'circle', motion: 'still' }, o);
const WORLDS = [
  { scene: 'tide', blurb: 'Major pentatonic: five notes, and none of them clash.', levels: [
    lv('Low tide', 'lofi', 0, 84, 'Easy'), lv('Sea glass', 'lofi', 5, 88, 'Easy', { motion: 'breathe' }),
    lv('Rock pool', 'lofi', 7, 92, 'Normal', { shape: 'pebble' }), lv('Undertow', 'lofi', 3, 88, 'Normal', { shape: 'squircle', motion: 'spin' })] },
  { scene: 'sand', blurb: 'Dorian mode: minor, with one bright note that makes it groove.', levels: [
    lv('Grain', 'house', 2, 116, 'Easy', { shape: 'hex' }), lv('Nodal lines', 'house', 9, 120, 'Normal', { shape: 'hex', motion: 'spin' }),
    lv('Twelve bars', 'blues', 4, 104, 'Normal', { mode: 'bounce' }), lv('Resonance', 'house', 7, 124, 'Hard', { shape: 'tri', motion: 'bob' })] },
  { scene: 'scope', blurb: 'Natural minor, on the four-chord loop behind a thousand anthems.', levels: [
    lv('Phosphor', 'synthwave', 9, 104, 'Normal', { shape: 'diamond', motion: 'spin' }), lv('Sine language', 'synthwave', 4, 108, 'Normal', { mode: 'twin' }),
    lv('Sawtooth', 'synthwave', 2, 112, 'Hard', { shape: 'gear', motion: 'spin' }), lv('Lissajous', 'synthwave', 6, 110, 'Hard', { shapes: ['circle', 'squircle', 'diamond', 'hex'], motion: 'drift' })] },
  { scene: 'sky', blurb: 'Swing, and the ii–V–I: the chord run at the heart of jazz.', levels: [
    lv('Blue hour', 'jazz', 10, 120, 'Normal', { shape: 'flower', motion: 'spin' }), lv('Rooftop', 'jazz', 5, 132, 'Hard', { mode: 'twin', shape: 'squircle' }),
    lv('Last train', 'blues', 3, 112, 'Hard', { mode: 'bounce' }), lv('Neon sign', 'jazz', 0, 140, 'Hard', { shapes: ['star', 'flower', 'hex'], motion: 'sway' })] },
  { scene: 'deep', blurb: 'Lydian mode: major with a raised fourth, so it floats.', levels: [
    lv('Lanternfish', 'dream', 5, 78, 'Normal', { shape: 'pebble', motion: 'breathe' }), lv('Pressure', 'dream', 2, 84, 'Hard', { shape: 'heart', motion: 'bob' }),
    lv('Glow', 'dream', 8, 80, 'Hard', { mode: 'twin', shape: 'hex', motion: 'spin' }), lv('Midnight zone', 'dream', 0, 88, 'Insane', { shapes: ['pebble', 'heart', 'flower', 'circle'], motion: 'drift' })] },
  { scene: 'orrery', blurb: 'Harmonic minor in three-four time. The raised seventh pulls you home.', levels: [
    lv('Clockwork', 'waltz', 9, 144, 'Hard', { shape: 'gear', motion: 'orbit' }), lv('Perihelion', 'waltz', 2, 150, 'Hard', { mode: 'twin', shape: 'star', motion: 'spin' }),
    lv('Red planet', 'andalus', 4, 110, 'Insane', { mode: 'bounce' }), lv('Music of the spheres', 'waltz', 7, 156, 'Insane', { shapes: ['star', 'gear', 'tri', 'diamond', 'heart'], motion: 'orbit' })] },
];
const LEVELS = [];
WORLDS.forEach((w, wi) => w.levels.forEach(l => { l.n = LEVELS.length + 1; l.world = wi; l.spec = { style: l.style, key: l.key, bpm: l.bpm, seed: 'L' + l.n }; l.info = M.describe(l.spec); LEVELS.push(l); }));
const STAR2 = .8, STAR3 = .93;

const DAILY = [40, 60, 80, 110, 140, 180, 300];
const GIFT_MS = 4 * 3600 * 1000, REVIVE_COST = 40;
const QUESTS = [
  { id: 'plays',  ev: 'play',      n: [3, 5],         r: 60,  text: n => `Play ${n} songs` },
  { id: 'perf',   ev: 'perfect',   n: [80, 150, 250], r: 80,  text: n => `Hit ${n} perfects` },
  { id: 'combo',  ev: 'combo',     n: [25, 50, 80],   r: 90,  text: n => `Reach a ${n} combo`, max: true },
  { id: 'clear',  ev: 'clear',     n: [2, 3],         r: 80,  text: n => `Clear ${n} songs` },
  { id: 'stars',  ev: 'star',      n: [2, 4],         r: 100, text: n => `Earn ${n} new stars in Journey` },
  { id: 'gold',   ev: 'gold',      n: [5, 10],        r: 70,  text: n => `Catch ${n} gold rings` },
  { id: 'fever',  ev: 'fever',     n: [2, 4],         r: 70,  text: n => `Start Fever ${n} times` },
  { id: 'bounce', ev: 'bounceHit', n: [40, 80],       r: 70,  text: n => `Return the ball ${n} times in Bounce` },
];
const QUEST_BONUS = 150;
const CALLOUTS = { 10: 'Nice', 25: 'Flowing', 50: 'On fire', 100: 'Unreal', 150: 'Legend', 200: 'Ringmaster' };
const RANKS = ['Busker', 'Session player', 'Soloist', 'Bandleader', 'Headliner', 'Virtuoso', 'Maestro'];
// Purchases are a stub: IAP.purchase() is the one place to wire in real store billing later.
const PRODUCTS = [
  { id: 'notes_s', name: 'Pocketful', notes: 500, price: '£0.99' },
  { id: 'notes_m', name: 'Bagful', notes: 1500, price: '£2.49', tag: 'Most popular' },
  { id: 'notes_l', name: 'Caseful', notes: 4000, price: '£4.99' },
  { id: 'notes_xl', name: 'Truckload', notes: 10000, price: '£9.99', tag: 'Best value' },
  { id: 'starter', name: 'Starter pack', notes: 1200, items: ['comet', 'wood'], price: '£1.99', once: true, desc: '1,200 notes, the Comet ring and Wood taps. One per player.' },
  { id: 'doubler', name: 'Note doubler', price: '£3.99', once: true, desc: 'Earn double notes from every song, for good.' },
];
const IAP = { async purchase(product) { await sleep(700); return { ok: true, product }; } };

// ================= save (per device) =================
const LS = {
  get(k, d) { try { const v = localStorage.getItem('ringsong.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ringsong.' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('ringsong.' + k); } catch {} },
};
const DEFAULT_SAVE = { v: 2, notes: 0, xp: 0, owned: ['tide', 'glow', 'tick', 'circle'], scene: 'tide', ring: 'glow', tap: 'tick', shape: 'circle', mode: 'classic', diff: 'Normal', track: 'g:1',
  settings: { music: .9, sfx: .6, hits: true, haptics: true, motion: true, offset: 0 }, best: {}, journey: {},
  stats: { plays: 0, perfects: 0, maxCombo: 0, earned: 0 }, daily: { last: null, streak: 0 }, quests: { date: null, list: [], bonus: false },
  gift: 0, iap: {}, lastErr: null };
function loadSave() {
  const old = LS.get('save', {}), s = Object.assign(structuredClone(DEFAULT_SAVE), old.v === 2 ? old : {});
  if (old.v !== 2 && old.coins != null) {                          // first version of the game: carry coins and ring styles over
    s.notes = old.coins || 0; s.settings = Object.assign(s.settings, old.settings || {});
    for (const k of old.owned || []) if (RINGS[k] && !s.owned.includes(k)) s.owned.push(k);
  }
  s.settings = Object.assign({}, DEFAULT_SAVE.settings, s.settings); s.stats = Object.assign({}, DEFAULT_SAVE.stats, s.stats);
  if (!SC.list[s.scene]) s.scene = 'tide'; if (!RINGS[s.ring]) s.ring = 'glow'; if (!TAPS[s.tap]) s.tap = 'tick'; if (!DIFFS[s.diff]) s.diff = 'Normal';
  if (!SHAPES[s.shape]) s.shape = 'circle'; if (!GAME_MODES[s.mode]) s.mode = 'classic';
  for (const k of DEFAULT_SAVE.owned) if (!s.owned.includes(k)) s.owned.push(k);
  return s;
}
let save = loadSave();
const persist = () => LS.set('save', save);
const bestKey = (mode, diff, id) => `${mode}|${diff}|${id}`;
const jStars = n => (save.journey[n] && save.journey[n].stars) || 0;
const unlocked = n => n === 1 || jStars(n - 1) > 0;
const nextLevel = () => LEVELS.find(l => !jStars(l.n)) || LEVELS[LEVELS.length - 1];
const totalStars = () => LEVELS.reduce((a, l) => a + jStars(l.n), 0);
function levelInfo(xp) { let level = 1, need = 150; while (xp >= need) { xp -= need; level++; need = 150 + (level - 1) * 70; } return { level, cur: xp, need }; }
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterdayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
const dailyReady = () => save.daily.last !== dayKey();
const streakNow = () => (save.daily.last === dayKey() || save.daily.last === yesterdayKey()) ? save.daily.streak : 0;
const giftReady = () => Date.now() >= save.gift;
// scenes open for free when you reach their world
function syncUnlocks() { WORLDS.forEach(w => { if (unlocked(w.levels[0].n) && !save.owned.includes(w.scene)) save.owned.push(w.scene); }); }
function ensureQuests() {
  const today = dayKey(); if (save.quests.date === today) return;
  const r = M.rng('quests|' + today), pool = QUESTS.map((q, i) => i);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  save.quests = { date: today, bonus: false, list: pool.slice(0, 3).map(i => { const q = QUESTS[i]; return { id: q.id, n: q.n[Math.floor(r() * q.n.length)], prog: 0, claimed: false }; }) };
  persist();
}
function questEvent(ev, amt) {
  if (!amt) return;
  for (const it of save.quests.list) { const q = QUESTS.find(x => x.id === it.id); if (q.ev === ev) it.prog = Math.min(it.n, q.max ? Math.max(it.prog, amt) : it.prog + amt); }
}
const questsClaimable = () => save.quests.list.filter(it => it.prog >= it.n && !it.claimed).length + (save.quests.list.every(it => it.claimed) && !save.quests.bonus ? 1 : 0);

// ================= audio =================
let AC = null, master, musicGain, musicFilter, analyser, sfxGain;
const freq = new Uint8Array(256);
function ensureAudio() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const lim = AC.createDynamicsCompressor();   // limiter: backing + melody + effects can add up past full scale
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .1;
    master = AC.createGain(); master.connect(lim); lim.connect(AC.destination);
    musicGain = AC.createGain(); musicGain.gain.value = save.settings.music;
    musicFilter = AC.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 20000; musicFilter.Q.value = .8;
    analyser = AC.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = .78;
    musicGain.connect(musicFilter); musicFilter.connect(analyser); analyser.connect(master);
    sfxGain = AC.createGain(); sfxGain.gain.value = save.settings.sfx; sfxGain.connect(master);
  }
  if (AC.state === 'suspended' && !(game && game.paused) && !document.hidden) AC.resume();
}
const latency = () => ((AC && (AC.outputLatency || AC.baseLatency)) || 0) + .006;   // + the limiter's look-ahead
function blip(f1, f2, dur, peak, type = 'triangle', when = 0) {
  if (!AC) return;
  const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur * .7);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + dur + .02);
}
function sfxTap(perfect, kind = save.tap, force) {
  if (!save.settings.hits && !force) return;
  const k = perfect ? 1 : .75;
  if (kind === 'wood') { blip(900 * k, 420 * k, .07, .34, 'sine'); blip(1800 * k, 900, .03, .1, 'square'); }
  else if (kind === 'bubble') blip(380 * k, 1300 * k, .1, .3, 'sine');
  else if (kind === 'zap') blip(2400 * k, 240, .12, .15, 'sawtooth');
  else blip(1320 * k, 880 * k, .1, .26);
}
const sfxUi = () => blip(1800, 1400, .04, .08, 'sine');
const sfxCoin = () => { blip(1175, 1175, .09, .16, 'sine'); blip(1760, 1760, .16, .16, 'sine', .07); };
const sfxFanfare = () => [523, 659, 784, 1047].forEach((f, i) => blip(f, f, .22, .2, 'triangle', i * .08));
function sfxMiss() {
  if (!AC) return;
  const t = AC.currentTime, g = AC.createGain(), o = AC.createOscillator();
  o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + .3);
  g.gain.setValueAtTime(.4, t); g.gain.exponentialRampToValueAtTime(.001, t + .4);
  o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + .45);
}
function muffle() {
  if (!AC) return;
  const f = musicFilter.frequency, t = AC.currentTime;
  f.cancelScheduledValues(t); f.setValueAtTime(Math.max(400, f.value), t);
  f.exponentialRampToValueAtTime(420, t + .04); f.setTargetAtTime(20000, t + .3, .22);
}
function resetMusicBus() {
  if (!AC) return; const n = AC.currentTime;
  musicFilter.frequency.cancelScheduledValues(n); musicFilter.frequency.setValueAtTime(20000, n);
  musicGain.gain.cancelScheduledValues(n); musicGain.gain.setValueAtTime(save.settings.music, n);
}
function haptic(ms) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch {} } }

// --- menu backing track: a composed loop that plays on every menu screen ---
const MENU_SPEC = { style: 'lofi', key: 3, bpm: 84, seed: 'menu', loop: true };
const menu = { buf: null, src: null, gain: null, t0: 0, spb: 60 / MENU_SPEC.bpm };
async function loadMenu() { try { menu.buf = await M.render(M.compose(MENU_SPEC), 'loop'); startMenu(); } catch (e) { console.error('Menu music failed', e); } }
function startMenu() {
  if (!AC || AC.state !== 'running' || !menu.buf || menu.src || view !== 'home') return;
  const s = AC.createBufferSource(), g = AC.createGain(), n = AC.currentTime;
  s.buffer = menu.buf; s.loop = true; g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(.8, n + 1);
  s.connect(g); g.connect(musicGain); s.start(); menu.src = s; menu.gain = g; menu.t0 = n;
}
function stopMenu() {
  stopPreview(); if (!menu.src) return;
  const n = AC.currentTime; menu.gain.gain.cancelScheduledValues(n); menu.gain.gain.setValueAtTime(menu.gain.gain.value, n); menu.gain.gain.linearRampToValueAtTime(0, n + .25);
  try { menu.src.stop(n + .3); } catch {} menu.src = null;
}
// --- a few seconds of a song when you pick it from the list; the menu track ducks under it ---
let preview = null;
function playPreview(tr) {
  stopPreview(); if (!AC || AC.state !== 'running' || !tr.buffer || view !== 'home' || !menu.src) return;
  const n = AC.currentTime, g = AC.createGain(), at = tr.buffer.duration * .3, srcs = [];
  g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(.75, n + .4); g.gain.setValueAtTime(.75, n + 7); g.gain.linearRampToValueAtTime(0, n + 8); g.connect(musicGain);
  for (const b of [tr.buffer, tr.lead]) if (b) { const s = AC.createBufferSource(); s.buffer = b; s.connect(g); s.start(n, at); s.stop(n + 8.1); srcs.push(s); }
  menu.gain.gain.cancelScheduledValues(n); menu.gain.gain.setTargetAtTime(.1, n, .15);
  preview = { srcs, g, timer: setTimeout(stopPreview, 8000) };
}
function stopPreview() {
  if (!preview) return; clearTimeout(preview.timer);
  const n = AC.currentTime; preview.g.gain.cancelScheduledValues(n); preview.g.gain.setTargetAtTime(0, n, .05);
  for (const s of preview.srcs) { try { s.stop(n + .2); } catch {} }
  if (menu.src) { menu.gain.gain.cancelScheduledValues(n); menu.gain.gain.setTargetAtTime(.8, n, .3); }
  preview = null;
}

// ================= songs =================
const decodeCtx = new OfflineAudioContext(2, 44100, 44100);
const decode = ab => new Promise((res, rej) => decodeCtx.decodeAudioData(ab, res, rej));

// Analysis of your own audio files (runs once per song, result cached).
// 1. Onset envelope from spectral flux: rises on every new note, piano or drums.
// 2. Note onsets: peaks of that envelope, refined to sub-frame time. Rings are placed on these,
//    so charts follow the real music even when the tempo drifts.
// 3. Beat grid (tempo + phase) by autocorrelation and comb search, used for the visual beat pulse.
const AN_V = 4;
const ONSET_BIAS = .013;   // seconds added to detected onset times: raw peaks land ~13 ms early (measured on a synthetic track)
const FFT_N = 1024;
const FFT = (() => {
  const N = FFT_N, rev = new Uint32Array(N), cos = new Float32Array(N / 2), sin = new Float32Array(N / 2), win = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++) { rev[i] = j; let b = N >> 1; while (j & b) { j ^= b; b >>= 1; } j |= b; }
  for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos(TAU * i / N); sin[i] = -Math.sin(TAU * i / N); }
  for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(TAU * i / N);
  const re = new Float32Array(N), im = new Float32Array(N);
  function run() {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) {
      const h = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) for (let k = 0; k < h; k++) {
        const c = cos[k * step], s = sin[k * step], a = i + k, b = a + h;
        const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
  return { re, im, win, run };
})();
async function analyse(buf) {
  const sr = 11025, hop = 256, N = FFT_N, B = N / 2, fps = sr / hop;
  const len = Math.max(N * 2, Math.ceil(buf.duration * sr));
  const oc = new OfflineAudioContext(1, len, sr), src = oc.createBufferSource();
  src.buffer = buf; src.connect(oc.destination); src.start();
  const x = (await oc.startRendering()).getChannelData(0);
  // sf: full-band flux (note onsets). sfLow: bass-band flux below ~250 Hz (beat grid follows kick/bass).
  const F = Math.floor((len - N) / hop), sf = new Float32Array(F), sfLow = new Float32Array(F), prev = new Float32Array(B), { re, im, win } = FFT;
  const LOW_BINS = Math.round(250 / (sr / N));
  for (let f = 0; f < F; f++) {
    const o = f * hop;
    for (let i = 0; i < N; i++) { re[i] = x[o + i] * win[i]; im[i] = 0; }
    FFT.run();
    let s = 0, sl = 0;
    for (let k = 1; k < B; k++) {
      const m = Math.log1p(100 * Math.hypot(re[k], im[k])), d = m - prev[k];
      if (d > 0) { s += d; if (k <= LOW_BINS) sl += d; }
      prev[k] = m;
    }
    sf[f] = f ? s : 0; sfLow[f] = f ? sl : 0;
    if ((f & 2047) === 2047) await new Promise(r => setTimeout(r));   // keep the UI responsive on long songs
  }
  const tOf = f => (f * hop + N / 2) / sr + ONSET_BIAS;
  const ps = new Float64Array(F + 1); for (let f = 0; f < F; f++) ps[f + 1] = ps[f] + sf[f];
  const mean = (a, b) => { a = Math.max(0, a); b = Math.min(F, b); return b > a ? (ps[b] - ps[a]) / (b - a) : 0; };
  const gMean = mean(0, F);
  // note onsets: local maxima clearly above the local average
  const Wl = Math.round(fps * .5), raw = [];
  for (let f = 2; f < F - 2; f++) {
    const v = sf[f], lm = mean(f - Wl, f + Wl + 1);
    if (v <= lm * 1.3 + gMean * .1) continue;
    if (!(v > sf[f - 1] && v >= sf[f + 1] && v >= sf[f - 2] && v >= sf[f + 2])) continue;
    const a = sf[f - 1], c = sf[f + 1], den = a - 2 * v + c, p = den ? clamp(.5 * (a - c) / den, -.5, .5) : 0;
    raw.push({ t: tOf(f + p), v: v - lm });
  }
  const q = (arr, p) => { const s = [...arr].sort((m, n) => m - n); return s[Math.floor((s.length - 1) * p)] || 0; };
  const g95 = q(raw.map(o => o.v), .95) || 1;
  const on = [];
  for (let i = 0, lo = 0, hi = 0; i < raw.length; i++) {
    while (raw[lo].t < raw[i].t - 3) lo++;
    while (hi < raw.length - 1 && raw[hi + 1].t <= raw[i].t + 3) hi++;
    let lmax = 0; for (let j = lo; j <= hi; j++) lmax = Math.max(lmax, raw[j].v);
    const s = .5 * Math.min(1.5, raw[i].v / g95) + .5 * raw[i].v / (lmax || 1);
    on.push(Math.round(raw[i].t * 1000) / 1000, Math.round(s * 1000) / 1000);
  }
  // beat grid: bass-band flux, plus a little full-band so bass-less music (solo piano) still works
  const lowMean = sfLow.reduce((a, b) => a + b, 0) / F || 1, fullW = .25 * lowMean / (gMean || 1);
  const gridEnv = new Float32Array(F); for (let f = 0; f < F; f++) gridEnv[f] = sfLow[f] + fullW * sf[f];
  const gs = new Float64Array(F + 1); for (let f = 0; f < F; f++) gs[f + 1] = gs[f] + gridEnv[f];
  const nv = new Float32Array(F);
  for (let f = 0; f < F; f++) { const a = Math.max(0, f - 8), b = Math.min(F, f + 9); nv[f] = Math.max(0, gridEnv[f] - (gs[b] - gs[a]) / (b - a)); }
  const sm = new Float32Array(F); for (let f = 0; f < F; f++) sm[f] = nv[f] + .5 * ((nv[f - 1] || 0) + (nv[f + 1] || 0));
  const minL = Math.floor(60 * fps / 200), maxL = Math.ceil(60 * fps / 60), acf = new Float32Array(maxL * 2 + 2);
  for (let l = minL; l <= Math.min(maxL * 2, F - 1); l++) { let s = 0; for (let i = 0; i + l < F; i++) s += nv[i] * nv[i + l]; acf[l] = s / (F - l); }
  let bestL = 0, bestS = -1;
  for (let l = minL; l <= maxL; l++) {
    const bpm = 60 * fps / l, w = Math.exp(-.5 * (Math.log2(bpm / 118) / .55) ** 2), s = (acf[l] + .5 * (acf[2 * l] || 0)) * w;
    if (s > bestS) { bestS = s; bestL = l; }
  }
  const coarse = bestL ? 60 * fps / bestL : 120;
  let best = { s: -1, bpm: coarse, ph: 0 };
  for (let bpm = coarse * .95; bpm <= coarse * 1.05; bpm += .02) {
    const per = 60 * fps / bpm;
    for (let ph = 0; ph < per; ph += .5) {
      let s = 0, c = 0; for (let y = ph; y < F; y += per) { s += sm[Math.round(y)] || 0; c++; }
      s /= c; if (s > best.s) best = { s, bpm, ph };
    }
  }
  const per = 60 / best.bpm, offset = ((tOf(best.ph) % per) + per) % per;
  const st = [];
  for (let k = 0; offset + k * per < buf.duration; k++) {
    const f = Math.round(((offset + k * per - ONSET_BIAS) * sr - N / 2) / hop);
    st.push(Math.max(sm[f - 1] || 0, sm[f] || 0, sm[f + 1] || 0));
  }
  const sNorm = q(st, .95) || 1;
  return { v: AN_V, bpm: Math.round(best.bpm * 100) / 100, offset: Math.round(offset * 10000) / 10000, duration: buf.duration,
    on, st: st.map(v => Math.round(v / sNorm * 1000) / 1000) };
}

// Rings go on notes: strongest notes first, skipping any closer than the difficulty's gap,
// until the difficulty's rings-per-minute target is reached. Deterministic per song + difficulty,
// so scores stay comparable. A few rings are gold and pay out notes.
function buildChart(an, D, seed) {
  const r = M.rng(seed), cand = [];
  for (let i = 0; i < an.on.length; i += 2) {
    const t = an.on[i];
    if (t >= 1 && t <= an.duration - .3) cand.push({ t, s: an.on[i + 1] });
  }
  const target = Math.round(D.rpm * an.duration / 60);
  cand.sort((a, b) => b.s - a.s);
  const buckets = new Map(), kept = [];
  for (const c of cand) {
    if (kept.length >= target) break;
    const k = Math.floor(c.t / D.gap);
    let ok = true;
    for (let j = k - 1; j <= k + 1 && ok; j++) for (const o of buckets.get(j) || []) if (Math.abs(o.t - c.t) < D.gap) { ok = false; break; }
    if (!ok) continue;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(c); kept.push(c);
  }
  kept.sort((a, b) => a.t - b.t);
  return kept.map(c => ({ t: c.t, rev: r() < D.reverse, gold: r() < .06, judged: false, res: null, fade: 1 }));
}

// --- imported songs live in IndexedDB on the device ---
const idb = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('ringsong', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
      r.onsuccess = () => { this.db = r.result; res(r.result); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('songs', mode); const q = fn(t.objectStore('songs')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); },
  all() { return this.tx('readonly', s => s.getAll()); },
  put(rec) { return this.tx('readwrite', s => s.put(rec)); },
  del(id) { return this.tx('readwrite', s => s.delete(id)); },
};

// library: composed Journey songs (kind 'gen'), files in ./music (kind 'folder'), imported files (kind 'import')
const library = LEVELS.map(l => ({ id: 'g:' + l.n, kind: 'gen', level: l, title: l.title, artist: '', status: 'idle' }));
let folderState = 'none';   // none | empty | ok
const trackOf = l => library[l.n - 1];
const visibleTracks = () => library.filter(tr => tr.kind !== 'gen' || tr.level.n === 1 || jStars(tr.level.n) > 0);
const curTrack = () => visibleTracks().find(x => x.id === save.track) || library[0];
const fromRec = rec => ({ id: rec.id, title: rec.title, artist: rec.artist, kind: 'import', blob: rec.blob, status: 'idle' });
function parseName(name) {
  const base = name.replace(/\.[^.]+$/, ''), i = base.indexOf(' - ');
  return i > 0 ? { artist: base.slice(0, i).trim(), title: base.slice(i + 3).trim() } : { artist: '', title: base };
}
// composed songs are big in memory, so only the three most recent stay rendered
const genLoaded = [];
function touchGen(tr) {
  const i = genLoaded.indexOf(tr); if (i >= 0) genLoaded.splice(i, 1); genLoaded.push(tr);
  while (genLoaded.length > 3) {
    const old = genLoaded.find(x => x !== tr && x !== curTrack() && !(game && game.tr === x)); if (!old) break;
    genLoaded.splice(genLoaded.indexOf(old), 1); old.buffer = old.lead = null; old.status = 'idle'; old.promise = null;
  }
}
function ensureTrack(tr) {
  if (tr.status === 'ready') { if (tr.kind === 'gen') touchGen(tr); return Promise.resolve(tr); }
  if (tr.promise) return tr.promise;
  tr.status = 'loading'; renderSongBits();
  tr.promise = (async () => {
    if (tr.kind === 'gen') {
      const song = M.compose(tr.level.spec);
      tr.buffer = await M.render(song, 'back'); tr.lead = await M.render(song, 'lead'); tr.an = song.an; touchGen(tr);
    } else {
      if (tr.kind === 'folder') { const r = await fetch(tr.url); if (!r.ok) throw new Error('HTTP ' + r.status); tr.buffer = await decode(await r.arrayBuffer()); }
      else tr.buffer = await decode(await tr.blob.arrayBuffer());
      const key = 'an.' + tr.id, cached = LS.get(key, null);
      if (cached && cached.v === AN_V && Math.abs(cached.duration - tr.buffer.duration) < .05) tr.an = cached;
      else { tr.an = await analyse(tr.buffer); LS.set(key, tr.an); }
    }
    tr.status = 'ready'; renderSongBits(); return tr;
  })().catch(err => {
    console.error('Song failed to load', tr.title, err);
    tr.status = 'error'; tr.promise = null; renderSongBits(); toast(`"${tr.title}" could not be loaded`); throw err;
  });
  return tr.promise;
}
async function loadLibrary() {
  for (const url of ['music/index.json', 'music/tracks.json']) {
    try {
      const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) continue;
      const list = await r.json(); let n = 0;
      for (const it of list) {
        if (!it || !it.file) continue; n++;
        library.push({ id: 'f:' + it.file, title: it.title || it.file, artist: it.artist || '', kind: 'folder',
          url: 'music/' + it.file.split('/').map(encodeURIComponent).join('/'), status: 'idle' });
      }
      folderState = n ? 'ok' : 'empty'; break;
    } catch {}
  }
  try { for (const rec of await idb.all()) library.push(fromRec(rec)); } catch {}
  renderHome(); ensureTrack(curTrack()).catch(() => {});
}
function selectTrack(id, withPreview) {
  save.track = id; persist(); pending = null;
  const tr = curTrack(); renderHome();
  ensureTrack(tr).then(() => { if (curTrack() !== tr) return; renderHome(); if (withPreview) playPreview(tr); }).catch(() => {});
}
async function importFiles(files) {
  let added = 0, last = null;
  for (const file of files) {
    if (!file.type.startsWith('audio/') && !/\.(mp3|ogg|oga|wav|m4a|aac|flac|webm)$/i.test(file.name)) continue;
    const { artist, title } = parseName(file.name);
    const rec = { id: 'i:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title, artist, blob: file, added: Date.now() };
    try { await idb.put(rec); } catch { toast('Saved for this session only'); }
    const tr = fromRec(rec); library.push(tr); last = tr; added++;
  }
  if (!added) { toast('No audio files found'); return; }
  toast(`Added ${added} song${added > 1 ? 's' : ''}`);
  selectTrack(last.id, true); renderSongSheet(); renderMe();
}
async function deleteImport(id) {
  try { await idb.del(id); } catch {}
  LS.del('an.' + id);
  const i = library.findIndex(x => x.id === id); if (i >= 0) library.splice(i, 1);
  if (save.track === id) selectTrack('g:1');
  renderMe(); renderSongSheet();
}

// ================= canvas & layout =================
const app = $('#app'), cv = $('#cv'), ctx = cv.getContext('2d'), hero = $('#hero');
let W = 0, H = 0, DPR = 1, view = 'home', tab = 'play', pending = null;
const L = { cx: 0, cy: 0, R: 100 }; let LT = { cx: 0, cy: 0, R: 100 }, snapped = false;
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); W = app.clientWidth; H = app.clientHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  computeLayout();
}
function computeLayout() {
  if (view === 'game') LT = { cx: W / 2, cy: H * .52, R: Math.min(W * .36, H * .26) };
  else if (tab === 'play') {
    const r = hero.getBoundingClientRect(), a = app.getBoundingClientRect();
    LT = { cx: r.left - a.left + r.width / 2, cy: r.top - a.top + r.height / 2, R: Math.max(54, Math.min(r.width * .33, r.height * .33)) };
  } else LT = { cx: W / 2, cy: H * .45, R: Math.min(W * .36, H * .24) };
  if (!snapped) { Object.assign(L, LT); snapped = true; }
  $('#judge').style.top = (LT.cy + LT.R * 1.5) + 'px';
  $('#callout').style.top = (LT.cy - LT.R * 1.95) + 'px';
  $('#ready').style.top = (LT.cy - LT.R * .5 - 12) + 'px';
}
new ResizeObserver(resize).observe(app);

// scene: the animated background. Its palette colours the whole interface.
let sceneId = null, sceneState = {};
function setScene(id) {
  if (id === sceneId) return;
  sceneId = id; sceneState = {};
  const p = SC.list[id].pal, s = document.documentElement.style;
  s.setProperty('--bg', p.bg); s.setProperty('--bg2', p.bg2); s.setProperty('--accent', p.accent); s.setProperty('--accent2', p.accent2);
  document.querySelector('meta[name=theme-color]').setAttribute('content', p.bg);
}
const fx = { cx: 0, cy: 0, R: 100, bass: 0, high: 0, beat: 0, beatTick: false, hitTick: false, flash: 0, fever: 0, freq };

// soft-body wobble on the target ring
const N = 120, disp = new Float32Array(N), dvel = new Float32Array(N);
function stepRing(dt) {
  for (let i = 0; i < N; i++) { const l = disp[(i - 1 + N) % N], r = disp[(i + 1) % N]; dvel[i] += (-240 * disp[i] - 6 * dvel[i] + 900 * (l + r - 2 * disp[i])) * dt; }
  for (let i = 0; i < N; i++) disp[i] += dvel[i] * dt;
}
function kickRing(amount, at) {
  for (let i = 0; i < N; i++) {
    if (at == null) dvel[i] += amount * (.7 + Math.random() * .6);
    else { let d = Math.abs(i - at); d = Math.min(d, N - d); dvel[i] += amount * Math.exp(-d * d / 40); }
  }
}

// ================= game =================
let game = null, drag = null;
const keys = {};
const LEAD_BASE = .22;
const mult = c => c >= 60 ? 4 : c >= 30 ? 3 : c >= 10 ? 2 : 1;
function songTime() { return AC.currentTime - game.startAt - latency(); }

function startGame(level) {
  const tr = level ? trackOf(level) : curTrack();
  if (tr.status !== 'ready') {
    if (tr.status === 'error') { toast('This song could not be loaded'); return; }
    pending = { tr, level }; toast(tr.kind === 'gen' ? 'Composing the song…' : 'Getting the song ready…');
    ensureTrack(tr).then(() => { if (pending && pending.tr === tr && view === 'home') startGame(level); }).catch(() => { pending = null; });
    return;
  }
  pending = null; ensureAudio(); stopMenu(); closeSheets();
  if (tr.kind === 'gen') touchGen(tr);
  const diff = level ? level.diff : save.diff, mode = level ? level.mode : save.mode, D = DIFFS[diff];
  game = { mode, diff, D, tr, level, an: tr.an, score: 0, combo: 0, maxCombo: 0, health: 100, p: 0, g: 0, m: 0, errs: [],
    notes: mode !== 'bounce' ? buildChart(tr.an, D, tr.id + '|' + diff) : [], next: 0, active: [], over: false, paused: false, revived: false,
    beatIdx: -1, fever: 0, feverT: 0, gold: 0, tally: { perfect: 0, gold: 0, fever: 0, bounceHit: 0 }, floats: [],
    paddle: -Math.PI / 2, paddleTarget: -Math.PI / 2, ball: null, respawn: 1.1, trail: [], srcs: [] };
  if (mode === 'twin') { const lr = M.rng(tr.id + '|lanes'); let lane = 0; for (const n of game.notes) { if (lr() < .55) lane ^= 1; n.lane = lane; } }   // which of the two rings each note belongs to
  game.shapes = mode === 'bounce' ? ['circle'] : level ? (level.shapes || [level.shape]) : ownedShapes();
  game.motion = mode === 'bounce' ? 'still' : level ? level.motion : save.settings.motion ? { Easy: 'still', Normal: 'breathe', Hard: 'spin', Insane: 'drift' }[diff] : 'still';
  resetMusicBus();
  const now = AC.currentTime; game.startAt = now + .9;
  const src = AC.createBufferSource(); src.buffer = tr.buffer; src.connect(musicGain); src.start(game.startAt); game.srcs.push(src);
  if (tr.lead) {   // the melody is its own stem: it sits low in the mix and swells whenever you hit
    const ls = AC.createBufferSource(), lg = AC.createGain(); ls.buffer = tr.lead; lg.gain.value = mode !== 'bounce' ? LEAD_BASE : 1;
    ls.connect(lg); lg.connect(musicGain); ls.start(game.startAt); game.srcs.push(ls); game.leadGain = lg;
  }
  src.onended = () => { if (game && game.srcs[0] === src && !game.over) finish(true); };
  setScene(level ? WORLDS[level.world].scene : save.scene);
  $('#hudSong').textContent = level ? `Level ${level.n}, ${tr.title}` : `${tr.title}, ${diff}`;
  $('#hudHelp').textContent = GAME_MODES[mode].help; $('.health').classList.toggle('hidden', mode === 'zen');
  showView('game'); renderHud();
}
function stopSong() { if (!game) return; for (const s of game.srcs) { s.onended = null; try { s.stop(); } catch {} } }
function pauseGame() { if (!game || game.over || game.paused) return; game.paused = true; AC.suspend(); $('#pause').classList.remove('hidden'); }
function resumeGame() { if (!game) return; $('#pause').classList.add('hidden'); game.paused = false; AC.resume(); }
function quitGame() {
  stopSong(); clearInterval(reviveTimer); game = null; drag = null;
  for (const id of ['#pause', '#results', '#revive']) $(id).classList.add('hidden');
  resetMusicBus(); setScene(save.scene); showView('home');
  if (AC && AC.state === 'suspended') AC.resume().then(startMenu);
}
function replay(level) { quitGame(); startGame(level); }

function judgeText(text, color) {
  const j = $('#judge'); j.textContent = text; j.style.color = color;
  j.classList.remove('show'); void j.offsetWidth; j.classList.add('show');
}
function callout(text) { const c = $('#callout'); c.textContent = text; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); }
let popT = 0, flash = 0, shake = 0, beatPulse = 0;
const sparks = [];
function burst(x, y, n, rgb, speed = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = (50 + Math.random() * 200) * (L.R / 150) * speed;
    sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, rgb });
  }
}
function swell(up) {
  if (!game.leadGain || game.mode === 'bounce') return;
  const g = game.leadGain.gain, n = AC.currentTime; g.cancelScheduledValues(n);
  if (up) { g.setTargetAtTime(1, n, .008); g.setTargetAtTime(LEAD_BASE, n + .45, .2); } else { g.setTargetAtTime(.04, n, .01); g.setTargetAtTime(LEAD_BASE, n + .5, .2); }
}
function registerHit(perfect, x, y, onRing, note) {
  const g = game, pal = SC.list[sceneId].pal, T = targets[(note && note.lane) || 0]; g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo);
  g.score += (perfect ? 2 : 1) * mult(g.combo) * (g.feverT > 0 ? 2 : 1); perfect ? (g.p++, g.tally.perfect++) : g.g++;
  g.health = Math.min(100, g.health + (perfect ? 3 : 1.5));
  if (g.feverT <= 0) { g.fever += perfect ? .06 : .03; if (g.fever >= 1) { g.fever = 0; g.feverT = 8; g.tally.fever++; callout('Fever ×2'); sfxFanfare(); haptic(60); } }
  if (note && note.gold) { g.gold++; g.tally.gold++; g.floats.push({ text: '+5 ♪', x: T.x, y: T.y - T.R * .25, life: 1 }); sfxCoin(); }
  if (CALLOUTS[g.combo]) { callout(CALLOUTS[g.combo]); [660, 880, 1320].forEach((f, i) => blip(f, f, .1, .12, 'sine', i * .05)); }
  swell(true); sfxTap(perfect); haptic(perfect ? 12 : 8);
  judgeText(perfect ? 'Perfect' : 'Good', perfect ? 'var(--accent)' : '#fff');
  popT = 1; flash = perfect ? 1 : .6; fx.hitTick = true;
  const rgb = note && note.gold ? '255,210,63' : g.feverT > 0 ? pal.a2Rgb : pal.aRgb;
  if (onRing) { kickRing(perfect ? 110 : 70); for (let i = 0; i < (perfect ? 34 : 18); i++) { const a = Math.random() * TAU, rr = T.R * shp[Math.floor(a / TAU * NS) % NS]; burst(T.x + Math.cos(a + T.rot) * rr, T.y + Math.sin(a + T.rot) * rr, 1, rgb); } }
  else burst(x, y, perfect ? 22 : 12, rgb, 1.2);
  renderHud();
}
function registerMiss() {
  const g = game; g.combo = 0; g.m++; if (g.mode !== 'zen') g.health -= g.D.dmg; if (g.feverT <= 0) g.fever = Math.max(0, g.fever - .25);
  swell(false); sfxMiss(); muffle(); haptic(40); if (!RM) shake = 1;
  judgeText('Miss', '#ff7d93'); kickRing(-60, Math.random() * N | 0); renderHud();
  if (g.health <= 0) { if (!g.revived && save.notes >= REVIVE_COST) offerRevive(); else failGame(); }
}
// --- out of health: one chance per run to pay notes and carry on ---
let reviveTimer = 0;
function offerRevive() {
  const g = game; g.paused = true; g.health = 0; AC.suspend(); renderHud();
  let left = 5; $('#reviveCount').textContent = left; $('#reviveCost').textContent = REVIVE_COST; $('#revive').classList.remove('hidden');
  clearInterval(reviveTimer);
  reviveTimer = setInterval(() => { if (--left <= 0) endRevive(false); else $('#reviveCount').textContent = left; }, 1000);
}
function endRevive(accept) {
  clearInterval(reviveTimer); $('#revive').classList.add('hidden');
  const g = game; if (!g) return;
  if (accept) {
    save.notes -= REVIVE_COST; persist(); g.revived = true; g.health = 60;
    const until = songTime() + 1.5;                                  // breathing room: skip rings in the next second and a half
    for (const n of g.active) if (!n.judged) { n.judged = true; n.res = 'skip'; n.fade = 0; }
    while (g.next < g.notes.length && g.notes[g.next].t < until) g.next++;
    if (g.ball) { g.ball = null; g.respawn = 1; }
    g.paused = false; AC.resume(); renderHud(); callout('Back in');
  } else { g.paused = false; AC.resume().then(() => game === g && failGame()); }
}
function failGame() {
  const g = game; g.over = true; g.health = 0; renderHud();
  const n = AC.currentTime;
  try {   // tape-stop: the song slows and fades out
    for (const s of g.srcs) { s.onended = null; s.playbackRate.cancelScheduledValues(n); s.playbackRate.setValueAtTime(1, n); s.playbackRate.linearRampToValueAtTime(.2, n + 1.3); s.stop(n + 1.35); }
    musicGain.gain.cancelScheduledValues(n); musicGain.gain.setValueAtTime(musicGain.gain.value, n); musicGain.gain.linearRampToValueAtTime(0, n + 1.3);
  } catch {}
  setTimeout(() => game === g && showResults(false), 1400);
}
function finish(complete) { if (!game || game.over) return; game.over = true; showResults(complete); }

function tapClassic(lane) {   // lane: 0 or 1 in Twin (left or right ring), otherwise null
  const g = game; if (!g || g.over || g.paused) return;
  const jt = songTime() - save.settings.offset / 1000;
  let best = null, bd = 1e9;
  for (const n of g.active) if (!n.judged && (lane == null || n.lane === lane)) { const d = Math.abs(jt - n.t); if (d < bd) { bd = d; best = n; } }
  if (!best) return;
  if (bd <= g.D.good) {
    const err = jt - best.t; best.judged = true; best.res = 'hit'; best.fade = 1; g.errs.push(err);
    registerHit(Math.abs(err) <= g.D.perfect, 0, 0, true, best);
  } else if (bd <= g.D.good * 1.8 && jt < best.t) { best.judged = true; best.res = 'miss'; best.fade = 1; registerMiss(); }
}
function updateGame(dt) {
  const g = game; if (g.paused) return;
  const t = songTime();
  $('#ready').textContent = t < -.05 ? 'Ready' : '';
  $('#progFill').style.width = clamp(t / g.tr.buffer.duration * 100, 0, 100) + '%';
  if (t > 0) {
    const bi = Math.floor((t - g.an.offset) / (60 / g.an.bpm));
    if (bi !== g.beatIdx) { g.beatIdx = bi; if ((g.an.st[bi] || 0) > .5 && !g.over) { beatPulse = 1; fx.beatTick = true; kickRing(18); } }
  }
  if (g.over) return;
  if (g.feverT > 0) { g.feverT -= dt; if (g.feverT <= 0) renderHud(); }
  if (g.mode !== 'bounce') {
    const D = g.D, jt = t - save.settings.offset / 1000;
    while (g.next < g.notes.length && g.notes[g.next].t - D.travel <= t) g.active.push(g.notes[g.next++]);
    for (const n of g.active) {
      if (n.judged) n.fade -= dt * 3;
      else if (jt > n.t + D.good) { n.judged = true; n.res = 'miss'; n.fade = 1; registerMiss(); if (g.over || g.paused) return; }
    }
    g.active = g.active.filter(n => !n.judged || n.fade > 0);
  } else updateBounce(dt);
}
function updateBounce(dt) {
  const g = game, T = L.R, S = L.R / 150, br = Math.max(5, 7 * S), half = g.D.paddle * Math.PI / 360;
  if (keys.ArrowLeft || keys.KeyA) g.paddleTarget -= 4.8 * dt;
  if (keys.ArrowRight || keys.KeyD) g.paddleTarget += 4.8 * dt;
  g.paddle += (g.paddleTarget - g.paddle) * Math.min(1, dt * 24);
  if (!g.ball) {
    g.respawn -= dt;
    if (g.respawn <= 0 && songTime() > 0) { const a = Math.random() * TAU, sp = g.D.ball * S; g.ball = { x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, speed: sp, out: false }; g.trail.length = 0; }
    return;
  }
  const b = g.ball;
  for (let k = 0; k < 4; k++) {
    b.x += b.vx * dt / 4; b.y += b.vy * dt / 4;
    const d = Math.hypot(b.x, b.y);
    if (!b.out && d + br >= T) {
      const a = Math.atan2(b.y, b.x), diff = angDiff(a, g.paddle);
      if (Math.abs(diff) <= half + br / T) {
        const rel = clamp(diff / half, -1, 1), inward = a + Math.PI + rel * .95;
        b.speed = Math.min(b.speed * 1.03, g.D.ball * S * 2.2);
        b.vx = Math.cos(inward) * b.speed; b.vy = Math.sin(inward) * b.speed;
        b.x = Math.cos(a) * (T - br - .5); b.y = Math.sin(a) * (T - br - .5);
        kickRing(55, Math.round(((a % TAU) + TAU) % TAU / TAU * N) % N); g.tally.bounceHit++;
        registerHit(Math.abs(rel) < .35, L.cx + b.x, L.cy + b.y, false, null);
      } else b.out = true;
    }
    if (b.out && d > T + br * 5) { g.ball = null; g.respawn = .8; registerMiss(); return; }
  }
  g.trail.push({ x: b.x, y: b.y }); if (g.trail.length > 14) g.trail.shift();
}

// ================= results =================
function countUp(el, to, ms, pre = '') {
  const t0 = performance.now();
  (function step(now) { const k = RM ? 1 : clamp((now - t0) / ms, 0, 1); el.textContent = pre + fmt(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })(t0);
}
function showResults(complete) {
  const g = game; if (!g) return;
  const lvl = g.level, total = g.p + g.g + g.m, acc = total ? (g.p + g.g * (g.mode !== 'bounce' ? .5 : 1)) / total : 0;
  const grade = !complete ? 'F' : acc >= .97 ? 'S' : acc >= .9 ? 'A' : acc >= .8 ? 'B' : acc >= .65 ? 'C' : 'D';
  const stars = lvl && complete ? 1 + (acc >= STAR2) + (acc >= STAR3) : 0, newStars = lvl ? Math.max(0, stars - jStars(lvl.n)) : 0;
  const questBefore = save.quests.list.map(it => it.prog);
  questEvent('play', 1); questEvent('clear', complete ? 1 : 0); questEvent('star', newStars); questEvent('combo', g.maxCombo);
  for (const k of Object.keys(g.tally)) questEvent(k, g.tally[k]);
  let isNew = false;
  if (lvl) {
    const prev = save.journey[lvl.n] || { stars: 0, score: 0 }; isNew = complete && g.score > prev.score;
    if (complete) save.journey[lvl.n] = { stars: Math.max(prev.stars, stars), score: Math.max(prev.score, g.score) };
    syncUnlocks();
  } else {
    const key = bestKey(g.mode, g.diff, g.tr.id), prev = save.best[key]; isNew = g.score > 0 && (!prev || g.score > prev.score);
    if (isNew) save.best[key] = { score: g.score, grade, acc: Math.round(acc * 100) };
  }
  const before = levelInfo(save.xp); save.xp += Math.floor(g.score / 2) + (complete ? 30 : 5) + newStars * 10;
  const after = levelInfo(save.xp); let levelNotes = 0;
  for (let l = before.level + 1; l <= after.level; l++) levelNotes += 40 + l * 10;
  const notes = Math.floor((Math.floor(g.score / 4) + (complete ? 15 : 0) + g.gold * 5 + newStars * 25) * (save.iap.doubler ? 2 : 1) * (g.mode === 'zen' ? .5 : 1)) + levelNotes;   // Zen cannot be failed, so it pays half
  save.notes += notes; save.stats.earned += notes; save.stats.plays++; save.stats.perfects += g.p; save.stats.maxCombo = Math.max(save.stats.maxCombo, g.maxCombo);
  let hint = '';
  if (g.mode !== 'bounce' && g.errs.length >= 8) {
    const mean = Math.round(g.errs.reduce((a, b) => a + b, 0) / g.errs.length * 1000); save.lastErr = mean;
    if (Math.abs(mean) >= 25) hint = `You tapped about ${Math.abs(mean)} ms ${mean > 0 ? 'late' : 'early'}. Settings can correct for that.`;
  }
  if (lvl && complete && stars < 3) hint = `${Math.round((stars < 2 ? STAR2 : STAR3) * 100)}% accuracy earns ${stars < 2 ? 'two' : 'three'} stars. You got ${Math.round(acc * 100)}%.`;
  persist();

  $('#resKicker').textContent = lvl ? `Level ${lvl.n}` : `${g.diff}, ${GAME_MODES[g.mode].name}`;
  $('#resTitle').textContent = complete ? g.tr.title : 'Out of health';
  const rs = $('#resStars');
  if (lvl) { rs.innerHTML = stars3(stars); [...rs.children].forEach((s, i) => { s.style.animationDelay = (.25 + i * .28) + 's'; }); for (let i = 0; i < stars; i++) setTimeout(() => blip(700 + i * 260, 700 + i * 260, .18, .18, 'sine'), 250 + i * 280); }
  else rs.innerHTML = `<span class="grade">${grade}</span>`;
  countUp($('#resScore'), g.score, 900);
  $('#resNew').classList.toggle('hidden', !isNew);
  $('#resStats').innerHTML = (g.mode !== 'bounce' ? [['Perfect', g.p], ['Good', g.g], ['Miss', g.m]] : [['Returns', g.p + g.g], ['Miss', g.m], ['Accuracy', Math.round(acc * 100) + '%']])
    .map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('') + `<div style="grid-column:span 3"><b>${g.maxCombo}</b><span>Best combo${g.mode !== 'bounce' ? `, ${Math.round(acc * 100)}% accuracy` : ''}</span></div>`;
  countUp($('#resNotes'), notes, 1100, '+');
  const xb = $('#resXp'); xb.style.transition = 'none'; xb.style.width = (after.level > before.level ? 0 : before.cur / before.need * 100) + '%';
  requestAnimationFrame(() => requestAnimationFrame(() => { xb.style.transition = ''; xb.style.width = (after.cur / after.need * 100) + '%'; }));
  $('#resXpTxt').textContent = `Level ${after.level}`;
  $('#resLevel').textContent = after.level > before.level ? `You reached level ${after.level}. That is ${fmt(levelNotes)} bonus notes.` : '';
  $('#resLevel').classList.toggle('hidden', after.level === before.level);
  $('#resQuests').innerHTML = save.quests.list.map((it, i) => it.prog > questBefore[i] ? (() => { const q = QUESTS.find(x => x.id === it.id);
    return `<div><span>${q.text(it.n)}</span><span>${it.prog >= it.n ? 'Done' : `${fmt(it.prog)} of ${fmt(it.n)}`}</span><div class="bar"><i style="width:${it.prog / it.n * 100}%"></i></div></div>`; })() : '').join('');
  $('#resHint').textContent = hint; $('#resHint').classList.toggle('hidden', !hint);
  const nx = $('#resNext'), nl = lvl && complete && LEVELS[lvl.n];
  nx.classList.toggle('hidden', !nl); if (nl) { nx.textContent = `Play level ${nl.n}: ${nl.title}`; nx.onclick = () => replay(nl); }
  $('#retryBtn').onclick = () => replay(lvl || null);
  $('#results').classList.remove('hidden');
  if (after.level > before.level || stars === 3) sfxFanfare();
  renderWallet();
}

// ================= wallet, rewards, purchases =================
let shownNotes = save.notes;
function renderWallet() {
  const el = $('#noteCount'), from = shownNotes, to = save.notes, t0 = performance.now(); shownNotes = to;
  if (from === to || RM) { el.textContent = fmt(to); return; }
  (function step(now) { const k = clamp((now - t0) / 700, 0, 1); el.textContent = fmt(from + (to - from) * k); if (k < 1 && shownNotes === to) requestAnimationFrame(step); })(t0);
}
// notes fly from wherever they were earned into the wallet
function flyNotes(fromEl) {
  const w = $('#wallet').getBoundingClientRect(), f = fromEl.getBoundingClientRect(), a = app.getBoundingClientRect();
  if (!w.width || !f.width || RM) return;
  const x0 = f.left - a.left + f.width / 2 - 12, y0 = f.top - a.top + f.height / 2 - 12, dx = w.left - a.left + 14 - x0, dy = w.top - a.top + 6 - y0;
  for (let i = 0; i < 7; i++) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.innerHTML = '<use href="#note"/>';
    el.style.left = (x0 + (Math.random() - .5) * 50) + 'px'; el.style.top = (y0 + (Math.random() - .5) * 30) + 'px';
    $('#flyLayer').appendChild(el);
    el.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { transform: 'translate(0,-18px) scale(1.15)', opacity: 1, offset: .25 }, { transform: `translate(${dx}px,${dy}px) scale(.6)`, opacity: 1 }],
      { duration: 650, delay: i * 55, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'backwards' }).onfinish = () => { el.remove(); const wl = $('#wallet'); wl.classList.remove('bump'); void wl.offsetWidth; wl.classList.add('bump'); };
  }
}
function grant(n, fromEl) {
  save.notes += n; save.stats.earned += n; persist(); sfxCoin();
  if (fromEl) { flyNotes(fromEl); setTimeout(renderWallet, RM ? 0 : 600); } else renderWallet();
  renderBadges();
}
function showReward(title, amount, text) {
  return new Promise(res => {
    $('#rewardTitle').textContent = title; $('#rewardAmt').textContent = '+' + fmt(amount); $('#rewardText').textContent = text || '';
    $('#rewardText').classList.toggle('hidden', !text); $('#reward').classList.remove('hidden'); sfxFanfare();
    $('#rewardBtn').onclick = () => { grant(amount, $('#rewardBtn')); $('#reward').classList.add('hidden'); res(); };
  });
}
async function claimDaily() {
  if (!dailyReady()) return;
  const streak = save.daily.last === yesterdayKey() ? save.daily.streak + 1 : 1, amount = DAILY[(streak - 1) % 7];
  save.daily = { last: dayKey(), streak }; persist();
  await showReward(`Day ${streak} reward`, amount, streak > 1 ? `${streak} days in a row. Come back tomorrow for more.` : 'Come back tomorrow to start a streak.');
  refreshMeta();
}
async function claimGift() {
  if (!giftReady()) return;
  save.gift = Date.now() + GIFT_MS; persist();
  await showReward('Free gift', 30 + Math.floor(Math.random() * 13) * 5, 'Another one is ready in four hours.');
  refreshMeta();
}
let buying = null;
function openBuy(p) {
  buying = p; $('#buyName').textContent = p.name; $('#buyDesc').textContent = p.desc || `${fmt(p.notes)} notes`;
  const b = $('#buyBtn'); b.disabled = false; b.textContent = `Buy for ${p.price}`; openSheet('#buySheet');
}
async function confirmBuy() {
  const p = buying, b = $('#buyBtn'); if (!p) return;
  b.disabled = true; b.textContent = 'Processing…';
  const res = await IAP.purchase(p); if (!res.ok) { toast('The purchase did not go through'); b.disabled = false; b.textContent = `Buy for ${p.price}`; return; }
  if (p.once) save.iap[p.id] = true;
  for (const it of p.items || []) if (!save.owned.includes(it)) save.owned.push(it);
  persist(); closeSheets(); toast(`Bought ${p.name}`);
  if (p.notes) grant(p.notes, $('#shopBody')); else sfxFanfare();
  renderShop();
}
function buyItem(id, price, name, equip) {
  if (save.notes < price) { toast(`You need ${fmt(price - save.notes)} more notes`); shopTab = 'notes'; renderShop(); return; }
  save.notes -= price; save.owned.push(id); equip(); persist(); renderWallet(); sfxFanfare(); toast(`${name} is yours`); renderShop();
}

// ================= generated art =================
// Everything here is drawn from data: shape icons from the shape tables, cover art from the song's id,
// scene thumbnails by running the real scene for a few frames.
const shapePts = (id, sc = 1, ox = 0) => {
  const tab = SHAPE_TAB[id]; let s = '';
  for (let i = 0; i < NS; i += 2) { const a = i / NS * TAU; s += `${(ox + Math.cos(a) * tab[i] * sc).toFixed(3)},${(Math.sin(a) * tab[i] * sc).toFixed(3)} `; }
  return s;
};
function shapeSvg(id) {
  const ids = id === 'shifter' ? ['circle', 'hex', 'star'] : [id];
  return `<svg class="shape" viewBox="-1.2 -1.2 2.4 2.4" aria-hidden="true">${ids.map((k, i) => `<polygon points="${shapePts(k, 1 - i * .3)}"/>`).join('')}</svg>`;
}
function lineSvg(k) {
  const c = { glow: '<circle r=".9"/>', dotted: '<circle r=".9" stroke-dasharray=".01 .33" stroke-width=".2"/>', double: '<circle r=".98" stroke-width=".08"/><circle r=".76" stroke-width=".08"/>',
    comet: '<circle r=".9" stroke-opacity=".3" stroke-width=".07"/><circle r=".9" stroke-dasharray="1.2 .685" stroke-width=".16"/>' }[k];
  return `<svg class="shape" viewBox="-1.2 -1.2 2.4 2.4" aria-hidden="true">${c}</svg>`;
}
// a pile of notes, bigger for bigger amounts
const PILES = [[[13, 10, 0]], [[5, 13, -14], [21, 13, 14], [13, 5, 0]], [[1, 15, -18], [25, 15, 18], [7, 7, -8], [19, 7, 8], [13, 14, 0]],
  [[-1, 17, -20], [27, 17, 20], [4, 9, -12], [22, 9, 12], [8, 17, -6], [18, 17, 6], [13, 3, 0], [13, 12, 0]]];
const packSvg = (i, extra = '') => `<svg class="pack" viewBox="0 0 48 44" aria-hidden="true">${PILES[i].map(([x, y, r]) => `<use href="#note" x="${x}" y="${y}" width="22" height="22" transform="rotate(${r} ${x + 11} ${y + 11})"/>`).join('')}${extra}</svg>`;
// cover art for a song: four arcs on a two-colour ground, fixed by the song's id
function cover(tr) {
  const r = M.rng('cover|' + tr.id), h = Math.floor(r() * 360), h2 = (h + 50 + Math.floor(r() * 90)) % 360; let arcs = '';
  for (let i = 0; i < 4; i++) {
    const rad = 5.5 + i * 5, len = (.3 + r() * .5) * TAU * rad;
    arcs += `<circle cx="24" cy="24" r="${rad}" fill="none" stroke="${i % 2 ? `hsl(${h2} 95% 72%)` : '#fff'}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} 300" transform="rotate(${Math.floor(r() * 360)} 24 24)"/>`;
  }
  return `<svg viewBox="0 0 48 48" aria-hidden="true" style="background:linear-gradient(140deg,hsl(${h} 62% 30%),hsl(${h2} 70% 13%))">${arcs}<circle cx="24" cy="24" r="1.8" fill="#fff"/></svg>`;
}
// painted backdrops: a file in ./art named after a scene (tide.jpg) is drawn behind that scene's animation
const art = {}, thumbs = {};
async function loadArt() {
  try {
    const r = await fetch('art/index.json', { cache: 'no-store' }); if (!r.ok) return;
    for (const f of await r.json()) {
      const id = f.replace(/\.[^.]+$/, ''); if (!SC.list[id]) continue;
      const im = new Image(); im.onload = () => { art[id] = im; delete thumbs[id]; }; im.src = 'art/' + encodeURIComponent(f);
    }
  } catch {}
}
// a still of a scene: the scene runs for 70 frames off screen with a made-up beat, then the canvas is kept as an image
function sceneThumb(id) {
  if (thumbs[id]) return thumbs[id];
  const c = document.createElement('canvas'), w = 320, h = 200, x = c.getContext('2d'), st = {}, fq = new Uint8Array(256);
  c.width = w; c.height = h;
  for (let i = 0; i < 256; i++) fq[i] = Math.max(0, 190 - i * 1.4 + 50 * Math.sin(i * .7));
  const f = { cx: w / 2, cy: h / 2, R: 30, bass: .45, high: .4, beat: 0, beatTick: false, hitTick: false, flash: 0, fever: 0, freq: fq };
  SC.util.cur.art = art[id] || null;
  for (let i = 0; i < 70; i++) {
    f.beatTick = i % 9 === 0; f.hitTick = i % 23 === 5; f.beat = f.beatTick ? 1 : f.beat * .8; f.flash = f.hitTick ? 1 : f.flash * .8; SC.util.cur.t = 20 + i * .05;
    x.save(); SC.list[id].draw(x, w, h, 20 + i * .05, .05, f, st); x.restore();
  }
  return thumbs[id] = c.toDataURL('image/jpeg', .82);
}
async function fillThumbs(root) {
  for (const el of [...root.querySelectorAll('[data-thumb]')]) {
    if (!thumbs[el.dataset.thumb]) await sleep(8);                  // spread the work over a few frames
    if (el.isConnected) el.style.backgroundImage = `url(${sceneThumb(el.dataset.thumb)})`;
  }
}

// ================= UI =================
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2400);
}
function showView(v) {
  view = v;
  $('#home').classList.toggle('hidden', v !== 'home'); $('#hud').classList.toggle('hidden', v !== 'game');
  if (v === 'home') { refreshMeta(); setTab(tab); startMenu(); }
  computeLayout();
}
function setTab(t) {
  tab = t;
  for (const b of $('#tabbar').children) b.classList.toggle('on', b.dataset.tab === t);
  for (const p of document.querySelectorAll('#home .page')) p.classList.toggle('on', p.id === 'page-' + t);
  ({ play: renderHome, journey: renderJourney, quests: renderQuests, shop: renderShop, me: renderMe })[t]();
  computeLayout();
}
function setSeg(el, v) {
  const bs = [...el.querySelectorAll('button')], i = Math.max(0, bs.findIndex(b => b.dataset.v === v));
  el.style.setProperty('--n', bs.length); el.style.setProperty('--i', i); bs.forEach((b, j) => b.classList.toggle('on', j === i));
}
function renderChips(el, value, onPick) {
  el.innerHTML = Object.keys(DIFFS).map(k => `<button class="chip${k === value ? ' on' : ''}" data-v="${k}">${k}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('.chip'); if (b) { sfxUi(); onPick(b.dataset.v); } };
}
let sheet = null;
function openSheet(sel) { closeSheets(); sheet = sel; $('#sheetBack').classList.remove('hidden'); requestAnimationFrame(() => $(sel).classList.add('open')); }
function closeSheets() { if (!sheet) return; $(sheet).classList.remove('open'); $('#sheetBack').classList.add('hidden'); sheet = null; }

function renderTop() {
  const li = levelInfo(save.xp), C = 2 * Math.PI * 19, arc = `${li.cur / li.need * C} ${C}`;
  $('#lvlNum').textContent = li.level; $('#lvlArc').style.strokeDasharray = arc;
  $('#meLvl').textContent = li.level; $('#meArc').style.strokeDasharray = arc;
  const s = streakNow(); $('#streakNum').textContent = s; $('#streakChip').classList.toggle('cold', !s);
}
function renderBadges() {
  const q = $('#tabbar [data-tab=quests]'), j = $('#tabbar [data-tab=journey]');
  q.classList.toggle('dot', dailyReady() || giftReady() || questsClaimable() > 0); j.classList.toggle('dot', totalStars() === 0);
}
function renderGift() {
  const b = $('#giftBtn'), ready = giftReady(), mins = Math.max(1, Math.ceil((save.gift - Date.now()) / 60000)), h = Math.floor(mins / 60), m = mins % 60;
  const txt = h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  b.classList.toggle('ready', ready); b.innerHTML = `<svg viewBox="0 0 24 24"><use href="#gift"/></svg>${ready ? 'Gift' : h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`}`;
  const row = $('#giftRow');
  if (row) row.innerHTML = `<div class="grow"><div class="lbl">${ready ? 'Your gift is ready' : 'Next gift in ' + txt}</div><div class="note">A handful of notes, every four hours.</div></div><button class="btn gold" id="giftRowBtn" ${ready ? '' : 'disabled'}>Open</button>`;
}
function refreshMeta() { ensureQuests(); syncUnlocks(); renderTop(); renderWallet(); renderBadges(); renderGift(); if (tab === 'quests') renderQuests(); }
const initials = tr => tr.kind === 'gen' ? tr.level.n : (tr.title.match(/[A-Za-z0-9]/) || ['♪'])[0].toUpperCase();
function trackSub(tr) {
  if (tr.status === 'loading') return tr.kind === 'gen' ? 'Composing…' : 'Finding the notes…';
  if (tr.status === 'error') return 'Could not load';
  if (tr.kind === 'gen') return `${tr.level.info.key}, ${tr.level.bpm} bpm`;
  const who = tr.artist || (tr.kind === 'import' ? 'Your file' : 'Music folder');
  return tr.an ? `${who}, ${Math.round(tr.an.bpm)} bpm` : who;
}
function renderSongBits() {
  const tr = curTrack();
  $('#scTitle').textContent = tr.title; $('#scSub').textContent = trackSub(tr); $('#scArt').innerHTML = cover(tr);
  if (sheet === '#songSheet') renderSongSheet();
  if (sheet === '#levelSheet' && sheetLevel) { const t = trackOf(sheetLevel); $('#lvPlay').textContent = pending && pending.tr === t && t.status === 'loading' ? 'Composing…' : 'Play'; }
}
function renderHome() {
  setSeg($('#modeSeg'), save.mode);
  renderChips($('#diffChips'), save.diff, v => { save.diff = v; persist(); renderHome(); });
  renderSongBits();
  const b = save.best[bestKey(save.mode, save.diff, curTrack().id)];
  $('#homeBest').textContent = b ? `Best ${fmt(b.score)} on ${save.diff}` : `No score yet on ${save.diff}`;
}

// --- journey ---
let sheetLevel = null;
// the icon on a level's node is the ring you will be matching: its shape, two of them for Twin, a ball for Bounce
function levelGlyph(l) {
  const body = l.mode === 'bounce' ? '<circle r=".96"/><circle class="dot" r=".17" cx=".42" cy="-.36"/>'
    : l.mode === 'twin' ? [-.56, .56].map(ox => `<polygon points="${shapePts(l.shape, .52, ox)}"/>`).join('')
    : `<polygon points="${shapePts((l.shapes || [l.shape])[0])}"/>`;
  return `<svg class="nshape" viewBox="-1.15 -1.15 2.3 2.3" aria-hidden="true">${body}</svg>`;
}
const ringText = l => l.mode === 'bounce' ? 'a circle with a paddle' : `${l.shapes ? 'changes shape' : SHAPES[l.shape].name.toLowerCase()}, ${MOTIONS[l.motion].name}`;
function renderJourney() {
  const nl = nextLevel();
  $('#jLead').textContent = `${totalStars()} of ${LEVELS.length * 3} stars. Every song here is composed from a piece of music theory.`;
  $('#jContinue').textContent = `Play level ${nl.n}: ${nl.title}`;
  $('#worlds').innerHTML = WORLDS.map(w => {
    const sc = SC.list[w.scene], pal = sc.pal, open = unlocked(w.levels[0].n), got = w.levels.reduce((a, l) => a + jStars(l.n), 0);
    const nodes = w.levels.map((l, i) => {
      const un = unlocked(l.n), cur = l === nl && un;
      return `<button class="node${cur ? ' cur' : ''}${un ? '' : ' lock'}" style="left:${12.5 + 25 * i}%;top:${i % 2 ? 66 : 30}px" data-n="${l.n}" aria-label="Level ${l.n}, ${esc(l.title)}${un ? '' : ', locked'}">
        ${levelGlyph(l)}${un ? `<b>${l.n}</b>` : '<svg class="lk" viewBox="0 0 24 24"><use href="#lock"/></svg>'}<span class="st">${un ? stars3(jStars(l.n)) : ''}</span></button>`;
    }).join('');
    return `<section class="world${open ? '' : ' locked'}" style="--wa:${pal.accent};--wb:${pal.bg2};--wc:${pal.bg}">
      <div class="banner" data-thumb="${w.scene}"><h3>${sc.name}</h3><span class="wstars">${star(true)}${got}/12</span></div>
      <p class="blurb">${open ? w.blurb : `Clear level ${w.levels[0].n - 1} to open this world.`}</p>
      <div class="path"><svg viewBox="0 0 320 96" preserveAspectRatio="none"><path d="M40 30C80 30 80 66 120 66S160 30 200 30 240 66 280 66"/></svg>${nodes}</div></section>`;
  }).join('');
  fillThumbs($('#worlds'));
}
function openLevel(l) {
  if (!unlocked(l.n)) { toast(`Clear level ${l.n - 1} first`); return; }
  sheetLevel = l; const j = save.journey[l.n], i = l.info;
  $('#lvArt').innerHTML = cover(trackOf(l));
  $('#lvKicker').textContent = `Level ${l.n} of ${LEVELS.length}, ${SC.list[WORLDS[l.world].scene].name}`;
  $('#lvTitle').textContent = l.title;
  $('#lvTheory').innerHTML = `<b>${i.key}</b>, ${l.bpm} bpm in ${i.metre}${i.swung ? ', swung' : ''}<br>Chords: <b>${i.chords}</b><br>${GAME_MODES[l.mode].name} mode, ${l.diff} difficulty<br>Ring: <b>${ringText(l)}</b>`;
  $('#lvGoals').innerHTML = [['Clear the song', 1], [`${STAR2 * 100}% accuracy`, 2], [`${STAR3 * 100}% accuracy`, 3]].map(([t, n]) => `<div>${star(jStars(l.n) >= n)}<span>${t}</span></div>`).join('');
  $('#lvBest').textContent = j ? `Your best: ${fmt(j.score)}` : ''; $('#lvPlay').textContent = 'Play';
  openSheet('#levelSheet'); ensureTrack(trackOf(l)).catch(() => {});
}
$('#worlds').onclick = e => { const b = e.target.closest('.node'); if (b) { sfxUi(); openLevel(LEVELS[b.dataset.n - 1]); } };
$('#jContinue').onclick = () => { sfxUi(); openLevel(nextLevel()); };
$('#lvPlay').onclick = () => { if (sheetLevel) { startGame(sheetLevel); renderSongBits(); } };

// --- quests ---
function renderQuests() {
  const ready = dailyReady(), s = streakNow(), next = ready ? (save.daily.last === yesterdayKey() ? s : 0) : s - 1;   // index of today's tile
  $('#days').innerHTML = DAILY.map((n, i) => { const pos = ((next % 7) + 7) % 7, done = i < pos || (!ready && i === pos);
    return `<div class="day${done ? ' done' : ''}${ready && i === pos ? ' today' : ''}"><span>Day ${i + 1}</span>${packSvg(i < 3 ? 0 : i < 6 ? 1 : 2)}<b>${n}</b></div>`; }).join('');
  const cd = $('#claimDaily'); cd.disabled = !ready; cd.textContent = ready ? `Collect day ${(next % 7) + 1}` : 'Collected. Back tomorrow';
  $('#questList').innerHTML = save.quests.list.map((it, i) => { const q = QUESTS.find(x => x.id === it.id), done = it.prog >= it.n;
    return `<div class="row quest"><div><div class="lbl">${q.text(it.n)}</div><div class="note">${fmt(it.prog)} of ${fmt(it.n)}</div></div>
      <div class="bar"><i style="width:${it.prog / it.n * 100}%"></i></div>
      <button class="btn ${done && !it.claimed ? 'gold' : ''}" data-q="${i}" ${done && !it.claimed ? '' : 'disabled'}>${it.claimed ? 'Collected' : `${TOK}${q.r}`}</button></div>`; }).join('');
  const all = save.quests.list.every(it => it.claimed);
  $('#questBonus').innerHTML = `<div class="row"><div class="grow"><div class="lbl">Finish all three</div><div class="note">A bonus for clearing the day's quests.</div></div>
    <button class="btn ${all && !save.quests.bonus ? 'gold' : ''}" id="bonusBtn" ${all && !save.quests.bonus ? '' : 'disabled'}>${save.quests.bonus ? 'Collected' : `${TOK}${QUEST_BONUS}`}</button></div>`;
  renderGift();
}
$('#claimDaily').onclick = claimDaily;
$('#page-quests').addEventListener('click', e => {
  const qb = e.target.closest('[data-q]');
  if (qb) { const it = save.quests.list[qb.dataset.q], q = QUESTS.find(x => x.id === it.id); if (it.prog < it.n || it.claimed) return; it.claimed = true; save.xp += 20; grant(q.r, qb); refreshMeta(); return; }
  if (e.target.closest('#bonusBtn') && !save.quests.bonus && save.quests.list.every(it => it.claimed)) { save.quests.bonus = true; grant(QUEST_BONUS, $('#bonusBtn')); refreshMeta(); return; }
  if (e.target.closest('#giftRowBtn')) claimGift();
});

// --- shop ---
let shopTab = 'notes';
const PACK_ART = { notes_s: [0], notes_m: [1], notes_l: [2], notes_xl: [3], starter: [2, '<use href="#starOn" x="30" y="-2" width="18" height="18"/>'], doubler: [1, '<text x="29" y="13">×2</text>'] };
function renderShop() {
  setSeg($('#shopSeg'), shopTab);
  const own = new Set(save.owned), body = $('#shopBody');
  const cost = (k, inUse, price, lockText) => own.has(k) ? (inUse ? 'In use' : 'Tap to use') : lockText ? `${TOK}${fmt(price)} or ${lockText}` : `${TOK}${fmt(price)}`;
  const card = (k, on, art, name, sub) => `<button class="card${on ? ' on' : ''}${own.has(k) ? '' : ' locked'}" data-item="${k}">${art}<div class="name">${name}</div><div class="sub">${sub}</div></button>`;
  if (shopTab === 'notes') {
    body.className = 'list';
    body.innerHTML = PRODUCTS.map(p => { const had = p.once && save.iap[p.id];
      return `<div class="row" style="position:relative">${p.tag ? `<span class="tag">${p.tag}</span>` : ''}${packSvg(...PACK_ART[p.id])}
        <div class="grow"><div class="lbl">${p.name}</div><div class="note">${p.desc || fmt(p.notes) + ' notes'}</div></div>
        <button class="btn ${had ? '' : 'gold'}" data-p="${p.id}" ${had ? 'disabled' : ''}>${had ? 'Owned' : p.price}</button></div>`; }).join('') +
      '<p class="note">Purchases are switched off in this test build. Buying here grants the items without taking payment.</p>';
  } else if (shopTab === 'scenes') {
    const worldAt = Object.fromEntries(WORLDS.map(w => [w.scene, w.levels[0].n]));
    body.className = 'grid';
    body.innerHTML = Object.entries(SC.list).sort((a, b) => a[1].price - b[1].price).map(([k, sc]) =>
      card(k, save.scene === k, `<div class="swatch thumb" data-thumb="${k}" style="background-color:${sc.pal.bg2}"></div>`, sc.name, cost(k, save.scene === k, sc.price, worldAt[k] > 1 ? `reach level ${worldAt[k]}` : ''))).join('');
    fillThumbs(body);
  } else if (shopTab === 'rings') {
    body.className = 'list';
    body.innerHTML = `<h3>Shape</h3><div class="grid three">${Object.entries(SHAPES).map(([k, s]) => card(k, save.shape === k, `<div class="swatch art-shape">${shapeSvg(k)}</div>`, s.name, cost(k, save.shape === k, s.price))).join('')}</div>
      <h3>Line</h3><div class="grid three">${Object.entries(RINGS).map(([k, r]) => card(k, save.ring === k, `<div class="swatch art-shape">${lineSvg(k)}</div>`, r.name, cost(k, save.ring === k, r.price))).join('')}</div>
      <p class="note">Your shape and line are used in free play. Journey levels choose their own shape.</p>`;
  } else {
    body.className = 'list';
    body.innerHTML = Object.entries(TAPS).map(([k, t]) => `<div class="row"><button class="btn" data-hear="${k}" aria-label="Hear ${t.name}">Hear</button>
      <div class="grow"><div class="lbl">${t.name}</div><div class="note">The sound each hit makes.</div></div>
      <button class="btn ${own.has(k) ? (save.tap === k ? '' : 'primary') : 'gold'}" data-item="${k}" ${save.tap === k ? 'disabled' : ''}>${own.has(k) ? (save.tap === k ? 'In use' : 'Use') : `${TOK}${t.price}`}</button></div>`).join('');
  }
}
$('#shopSeg').onclick = e => { const b = e.target.closest('button'); if (b) { sfxUi(); shopTab = b.dataset.v; renderShop(); } };
$('#shopBody').onclick = e => {
  const hear = e.target.closest('[data-hear]'); if (hear) { sfxTap(true, hear.dataset.hear, true); return; }
  const pb = e.target.closest('[data-p]'); if (pb) { openBuy(PRODUCTS.find(p => p.id === pb.dataset.p)); return; }
  const it = e.target.closest('[data-item]'); if (!it) return;
  const k = it.dataset.item, owned = save.owned.includes(k);
  const [name, price, equip] = SC.list[k] ? [SC.list[k].name, SC.list[k].price, () => { save.scene = k; setScene(k); }]
    : SHAPES[k] ? [SHAPES[k].name, SHAPES[k].price, () => { save.shape = k; }]
    : RINGS[k] ? [RINGS[k].name, RINGS[k].price, () => { save.ring = k; }] : [TAPS[k].name, TAPS[k].price, () => { save.tap = k; }];
  if (owned) { equip(); persist(); sfxUi(); if (TAPS[k]) sfxTap(true, k, true); renderShop(); } else buyItem(k, price, name, equip);
};
$('#buyBtn').onclick = confirmBuy; $('#buyCancel').onclick = closeSheets;

// --- you: level, scores, settings ---
let meTab = 'scores', scoreMode = save.mode, scoreDiff = save.diff;
function folderHint() {
  if (location.protocol === 'file:') return 'To load songs from the music folder, run "node serve.mjs" and open http://localhost:5173.';
  if (folderState === 'empty') return 'The music folder is empty. Add files named "Artist - Title.mp3" and reload.';
  if (folderState === 'none') return 'No music folder found.';
  return 'Songs in the music folder are listed automatically.';
}
function renderMe() {
  renderTop();
  const li = levelInfo(save.xp), s = save.settings;
  $('#meTitle').textContent = `Level ${li.level}, ${RANKS[Math.min(RANKS.length - 1, Math.floor((li.level - 1) / 3))]}`;
  $('#meXp').style.width = (li.cur / li.need * 100) + '%'; $('#meXpTxt').textContent = `${fmt(li.need - li.cur)} XP to level ${li.level + 1}`;
  $('#statLine').innerHTML = [['Songs played', save.stats.plays], ['Perfects', save.stats.perfects], ['Best combo', save.stats.maxCombo], ['Stars', totalStars()], ['Day streak', streakNow()], ['Notes earned', save.stats.earned]]
    .map(([k, v]) => `<div><b>${fmt(v)}</b><span>${k}</span></div>`).join('');
  setSeg($('#meSeg'), meTab); $('#meScores').classList.toggle('hidden', meTab !== 'scores'); $('#meSettings').classList.toggle('hidden', meTab !== 'settings');
  setSeg($('#scoreModeSeg'), scoreMode);
  renderChips($('#scoreDiffChips'), scoreDiff, v => { scoreDiff = v; renderMe(); });
  const rows = visibleTracks().map(tr => ({ tr, b: save.best[bestKey(scoreMode, scoreDiff, tr.id)] })).sort((a, b) => (b.b ? b.b.score : 0) - (a.b ? a.b.score : 0));
  $('#scoreList').innerHTML = rows.map(({ tr, b }) => `<div class="row"><div class="art"><span>${b ? b.grade : '–'}</span></div>
    <div class="grow"><div class="t1">${esc(tr.title)}</div><div class="note">${b ? b.acc + '% accuracy' : 'Not played yet'}</div></div><div class="lbl">${b ? fmt(b.score) : ''}</div></div>`).join('');
  $('#sMusic').value = s.music; $('#vMusic').textContent = Math.round(s.music * 100) + '%';
  $('#sSfx').value = s.sfx; $('#vSfx').textContent = Math.round(s.sfx * 100) + '%';
  $('#tHits').classList.toggle('on', s.hits); $('#tHaptics').classList.toggle('on', s.haptics); $('#tMotion').classList.toggle('on', s.motion);
  $('#sOffset').value = s.offset; $('#vOffset').textContent = (s.offset > 0 ? '+' : '') + s.offset + ' ms';
  $('#offsetNote').textContent = save.lastErr == null ? 'Play a Classic song first.' : `Last game you tapped ${Math.abs(save.lastErr)} ms ${save.lastErr >= 0 ? 'late' : 'early'}.`;
  $('#autoOffset').disabled = save.lastErr == null;
  $('#importList').innerHTML = library.filter(x => x.kind === 'import').map(tr => `<div class="row"><div class="grow"><div class="t1">${esc(tr.title)}</div><div class="note">${esc(tr.artist || 'Your file')}</div></div>
    <button class="btn danger" data-del="${esc(tr.id)}">Delete</button></div>`).join('');
  $('#folderNote').textContent = folderHint();
}
$('#meSeg').onclick = e => { const b = e.target.closest('button'); if (b) { sfxUi(); meTab = b.dataset.v; renderMe(); } };
$('#scoreModeSeg').onclick = e => { const b = e.target.closest('button'); if (b) { scoreMode = b.dataset.v; renderMe(); } };
$('#sMusic').oninput = e => { save.settings.music = +e.target.value; if (AC && !game) musicGain.gain.value = save.settings.music; persist(); renderMe(); };
$('#sSfx').oninput = e => { save.settings.sfx = +e.target.value; if (AC) sfxGain.gain.value = save.settings.sfx; persist(); renderMe(); };
$('#sSfx').onchange = () => sfxTap(true, save.tap, true);
$('#tHits').onclick = () => { save.settings.hits = !save.settings.hits; persist(); renderMe(); };
$('#tHaptics').onclick = () => { save.settings.haptics = !save.settings.haptics; persist(); renderMe(); haptic(20); };
$('#tMotion').onclick = () => { save.settings.motion = !save.settings.motion; persist(); renderMe(); };
$('#sOffset').oninput = e => { save.settings.offset = +e.target.value; persist(); renderMe(); };
$('#autoOffset').onclick = () => {
  if (save.lastErr == null) return;
  save.settings.offset = clamp(save.settings.offset + save.lastErr, -200, 200); save.lastErr = null; persist(); renderMe();
  toast(`Timing offset set to ${save.settings.offset} ms`);
};
$('#importList').onclick = e => { const b = e.target.closest('[data-del]'); if (b && confirm('Delete this song from the game?')) deleteImport(b.dataset.del); };
$('#resetAll').onclick = () => {
  if (!confirm('Reset notes, unlocks, levels, scores and settings? Your own songs are kept.')) return;
  save = structuredClone(DEFAULT_SAVE); persist(); shownNotes = 0; setScene(save.scene); refreshMeta(); renderMe(); toast('Progress reset');
};

// --- song sheet ---
function renderSongSheet() {
  $('#songList').innerHTML = visibleTracks().map(tr => {
    const b = save.best[bestKey(save.mode, save.diff, tr.id)];
    return `<button class="song-row${tr.id === save.track ? ' on' : ''}" data-id="${esc(tr.id)}"><span class="cov">${cover(tr)}</span>
      <div class="grow"><div class="t1">${esc(tr.title)}</div><div class="t2">${esc(trackSub(tr))}</div></div><span class="sc">${b ? fmt(b.score) : ''}</span></button>`;
  }).join('');
  $('#sheetNote').textContent = 'Clear Journey levels to add their songs here. ' + folderHint() + (library.some(tr => tr.artist === 'Kevin MacLeod') ? ' Music by Kevin MacLeod (incompetech.com), licensed CC BY 4.0.' : '');
}
$('#songCard').onclick = () => { sfxUi(); renderSongSheet(); openSheet('#songSheet'); };
$('#sheetBack').onclick = closeSheets;
$('#songList').onclick = e => { const r = e.target.closest('.song-row'); if (!r) return; sfxUi(); selectTrack(r.dataset.id, true); closeSheets(); };
$('#addSongs').onclick = () => $('#fileIn').click();
$('#addSongs2').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importFiles(f); };

// --- home controls ---
$('#tabbar').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.tab !== tab) { sfxUi(); pending = null; setTab(b.dataset.tab); } };
$('#modeSeg').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.v !== save.mode) { sfxUi(); save.mode = b.dataset.v; persist(); renderHome(); } };
hero.onclick = () => startGame(null);
$('#tapHint').onclick = () => startGame(null);
$('#lvlBtn').onclick = () => { sfxUi(); meTab = 'scores'; setTab('me'); };
$('#streakChip').onclick = () => { sfxUi(); setTab('quests'); };
$('#wallet').onclick = () => { sfxUi(); shopTab = 'notes'; setTab('shop'); };
$('#giftBtn').onclick = () => { if (giftReady()) claimGift(); else { sfxUi(); setTab('quests'); } };
$('#pauseBtn').onclick = e => { e.stopPropagation(); pauseGame(); };
$('#resumeBtn').onclick = resumeGame;
$('#restartBtn').onclick = () => replay(game && game.level);
$('#quitBtn').onclick = quitGame;
$('#homeBtn').onclick = () => { const wasLevel = game && game.level; quitGame(); if (wasLevel) setTab('journey'); };
$('#reviveBtn').onclick = () => endRevive(true);
$('#reviveNo').onclick = () => endRevive(false);
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.blur(); });

// first touch unlocks audio (browsers need a user gesture)
app.addEventListener('pointerdown', () => { ensureAudio(); if (view === 'home') { if (AC.state === 'running') startMenu(); else AC.resume().then(startMenu); } }, true);

// --- game input ---
const hud = $('#hud');
function aimMouse(e) { const a = app.getBoundingClientRect(); game.paddleTarget = game.paddle + angDiff(Math.atan2(e.clientY - a.top - L.cy, e.clientX - a.left - L.cx), game.paddle); }
hud.addEventListener('pointerdown', e => {
  if (e.target.closest('button') || !game || game.over || game.paused) return;
  e.preventDefault();
  if (game.mode !== 'bounce') tapClassic(game.mode === 'twin' ? (e.clientX - app.getBoundingClientRect().left < W / 2 ? 0 : 1) : null);
  else { drag = { id: e.pointerId, x: e.clientX, p: game.paddleTarget }; if (e.pointerType === 'mouse') aimMouse(e); }
});
hud.addEventListener('pointermove', e => {
  if (!game || game.mode !== 'bounce' || game.paused) return;
  if (e.pointerType === 'mouse') aimMouse(e);
  else if (drag && drag.id === e.pointerId) game.paddleTarget = drag.p + (e.clientX - drag.x) / W * TAU * .85;
});
const endDrag = e => { if (drag && drag.id === e.pointerId) drag = null; };
hud.addEventListener('pointerup', endDrag); hud.addEventListener('pointercancel', endDrag);
addEventListener('keydown', e => {
  keys[e.code] = true;
  const reviving = !$('#revive').classList.contains('hidden');
  if (view === 'game' && game) {
    if (reviving) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { game.paused ? resumeGame() : pauseGame(); return; }
    if (game.paused || game.over) return;
    const left = ['KeyF', 'KeyD', 'KeyZ', 'ArrowLeft'].includes(e.code), right = ['KeyJ', 'KeyK', 'KeyX', 'ArrowRight'].includes(e.code), any = e.code === 'Space' || e.code === 'Enter';
    if ((left || right || any) && game.mode !== 'bounce') { e.preventDefault(); if (!e.repeat) { ensureAudio(); tapClassic(game.mode === 'twin' && !any ? (left ? 0 : 1) : null); } }
  } else if (view === 'home' && tab === 'play' && !sheet && $('#reward').classList.contains('hidden') && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
    e.preventDefault(); ensureAudio(); startGame(null);
  } else if (e.code === 'Escape') closeSheets();
});
addEventListener('keyup', e => { keys[e.code] = false; });
document.addEventListener('visibilitychange', () => {
  if (!AC) return;
  if (document.hidden) { if (game && !game.over && !game.paused) pauseGame(); else if (!game) AC.suspend(); }
  else if (!game) AC.resume();
});

// ================= drawing =================
let bass = 0, high = 0, homeBeat = -1, attractLast = 0;
function readSpectrum(t) {
  const live = AC && AC.state === 'running' && (menu.src || (game && !game.paused));
  if (live) analyser.getByteFrequencyData(freq);
  else for (let i = 0; i < freq.length; i++) freq[i] = Math.max(0, 70 + 45 * Math.sin(t * 2.1 + i * .23) * Math.cos(t * 1.3 + i * .07) - i * .5);
  let b = 0, h = 0; for (let i = 1; i < 7; i++) b += freq[i]; for (let i = 60; i < 110; i++) h += freq[i];
  bass += (b / (6 * 255) - bass) * .25; high += (h / (50 * 255) - high) * .25;
}
// The ring's current shape: its radius at each of NS angles, blended between two shapes while it morphs.
const shp = new Float32Array(NS).fill(1);
function setShape(ids, pos) {   // pos counts beats: the shape changes every 16 and takes a beat and a half to morph
  const n = ids.length, seg = Math.max(0, Math.floor(pos / 16)), to = SHAPE_TAB[ids[seg % n]], from = SHAPE_TAB[ids[(seg + n - 1) % n]];
  const k = seg === 0 || n === 1 ? 1 : clamp((pos - seg * 16) / 1.5, 0, 1), e = k * k * (3 - 2 * k);
  for (let i = 0; i < NS; i++) shp[i] = from[i] + (to[i] - from[i]) * e;
}
const ownedShapes = () => save.shape === 'shifter' ? Object.keys(SHAPE_TAB).filter(k => save.owned.includes(k)) : [save.shape];
// Where the target rings are this frame: one, or two side by side in Twin. Incoming rings are drawn
// relative to their target, so however it moves, "the rings meet" still means the same thing.
const targets = [{ x: 0, y: 0, R: 100, rot: 0 }, { x: 0, y: 0, R: 100, rot: 0 }];
let nTargets = 1;
function setTargets(gm, clock) {
  const twin = !!gm && gm.mode === 'twin', mo = MOTIONS[gm ? gm.motion : save.shape === 'circle' ? 'still' : 'spin'], [mx, my, ms, mr] = mo.f(clock);
  const ease = gm ? clamp(clock / 3, 0, 1) : 0;                      // movement eases in over three seconds; the menu ring stays put
  const R = L.R * (twin ? .5 : gm && mo.move ? .8 : 1) * (gm ? 1 + (ms - 1) * ease : ms);
  const roomX = twin ? 0 : Math.max(0, W / 2 - R * 1.5), roomY = gm ? H * .12 : 0;
  nTargets = twin ? 2 : 1;
  for (let k = 0; k < nTargets; k++) {
    const T = targets[k], side = twin ? (k ? 1 : -1) : 0;
    T.R = R; T.rot = side < 0 ? -mr : mr;
    T.x = L.cx + side * W * .245 + mx * roomX * ease; T.y = L.cy + my * roomY * ease * (side < 0 ? -1 : 1);
  }
}
// Path of the current shape around a target. soft = add the ring's wobble. upto = stop part way round (for the Fever meter).
function shapePath(T, sc, soft, t, upto) {
  const n = upto == null ? NS : upto, S = T.R / 150; ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const k = i % NS, a = k / NS * TAU; let rr = T.R * sc * shp[k];
    if (soft) rr += disp[k] * S * .35 + 1.5 * S * (Math.sin(a * 3 + t * 1.1) * .6 + Math.sin(a * 5 - t * .8) * .4);
    const x = T.x + Math.cos(a + T.rot) * rr, y = T.y + Math.sin(a + T.rot) * rr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  if (upto == null) ctx.closePath();
}
function drawMovingRing(T, sc, alpha, close, color, glow, t) {
  const S = Math.max(.75, T.R / 150), lw = (3 + close * 3) * S, per = TAU * T.R * sc;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.shadowColor = glow; ctx.shadowBlur = 6 + close * 22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = s => { shapePath(T, s, false, t); ctx.stroke(); };
  switch (save.ring) {
    case 'dotted': ctx.lineWidth = lw * 1.5; ctx.setLineDash([.1, Math.max(6, per / 56)]); ctx.lineDashOffset = -t * 30; path(sc); break;
    case 'double': ctx.lineWidth = lw * .6; path(Math.max(.01, sc - lw * .9 / T.R)); path(sc + lw * .9 / T.R); break;
    case 'comet':
      ctx.lineWidth = lw * .5; ctx.globalAlpha = alpha * .3; path(sc);
      ctx.globalAlpha = alpha; ctx.lineWidth = lw * 1.2; ctx.setLineDash([per * .2, per * (1 / 3 - .2)]); ctx.lineDashOffset = -t * 2.4 * T.R * sc; path(sc); break;
    default: ctx.lineWidth = lw; path(sc);
  }
  ctx.restore();
}
function draw(t, dt) {
  const pal = SC.list[sceneId].pal, gm = view === 'game' ? game : null, fever = !!gm && gm.feverT > 0, now = gm ? songTime() : 0;
  if (gm) { setShape(gm.shapes, Math.max(0, (now - gm.an.offset) / (60 / gm.an.bpm))); setTargets(gm, Math.max(0, now)); }
  else { setShape(ownedShapes(), t * 1.4); setTargets(null, t); }
  const { cx, cy, R } = L, S = R / 150;
  fx.cx = cx; fx.cy = cy; fx.R = R; fx.bass = bass; fx.high = high; fx.beat = beatPulse; fx.flash = flash; fx.fever = fever ? 1 : 0;
  SC.util.cur.art = art[sceneId] || null; SC.util.cur.t = t;
  SC.list[sceneId].draw(ctx, W, H, RM ? t * .3 : t, dt, fx, sceneState);
  fx.beatTick = fx.hitTick = false; ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'source-over';
  // a soft shadow behind the ring keeps it readable on bright scenes
  const vg = ctx.createRadialGradient(cx, cy, R * .2, cx, cy, R * 2.3);
  vg.addColorStop(0, 'rgba(0,0,0,.36)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (fever) { ctx.fillStyle = `rgba(${pal.a2Rgb},${.05 + .04 * Math.sin(t * 8)})`; ctx.fillRect(0, 0, W, H); }
  const sx = (Math.random() - .5) * shake * 12 * S, sy = (Math.random() - .5) * shake * 12 * S;
  ctx.save(); ctx.translate(sx, sy);
  const T0 = targets[0], bounce = !!gm && gm.mode === 'bounce';
  if (nTargets === 1) {   // spectrum bars around the ring
    const NB = 44; ctx.beginPath();
    for (let j = 0; j < NB; j++) {
      const v = freq[Math.floor(2 + Math.pow(j / NB, 1.5) * 100)] / 255, len = 2 + v * v * T0.R * .28, off = (j + .5) / NB * Math.PI;
      for (const s of [1, -1]) { const a = Math.PI / 2 + s * off, r0 = T0.R * 1.14 + 4 * S; ctx.moveTo(T0.x + Math.cos(a) * r0, T0.y + Math.sin(a) * r0); ctx.lineTo(T0.x + Math.cos(a) * (r0 + len), T0.y + Math.sin(a) * (r0 + len)); }
    }
    const bg = ctx.createLinearGradient(0, T0.y - T0.R * 1.5, 0, T0.y + T0.R * 1.5); bg.addColorStop(0, pal.accent2); bg.addColorStop(1, pal.accent);
    ctx.strokeStyle = bg; ctx.lineWidth = Math.max(2, T0.R * .022); ctx.lineCap = 'round'; ctx.globalAlpha = .9; ctx.stroke(); ctx.globalAlpha = 1;
  }
  // target rings, each with the Fever meter filling the band just outside it
  ctx.lineJoin = 'round';
  for (let k = 0; k < nTargets; k++) {
    const T = targets[k], s = Math.max(.75, T.R / 150);
    shapePath(T, 1.06, true, t); ctx.lineWidth = T.R * .13; ctx.strokeStyle = 'rgba(0,0,0,.34)'; ctx.stroke();
    if (gm && (gm.fever > 0 || fever)) {
      shapePath(T, 1.075, false, t, Math.max(1, Math.round(NS * (fever ? gm.feverT / 8 : gm.fever))));
      ctx.lineWidth = 3.5 * s; ctx.lineCap = 'round'; ctx.strokeStyle = pal.accent2; ctx.shadowColor = pal.accent2; ctx.shadowBlur = fever ? 14 : 4; ctx.stroke(); ctx.shadowBlur = 0;
    }
    shapePath(T, 1, true, t);
    ctx.lineWidth = (2.2 + flash * 2) * s; ctx.strokeStyle = fever ? pal.accent2 : `rgba(255,255,255,${bounce ? .28 : .78 + flash * .22})`;
    ctx.shadowColor = fever ? pal.accent2 : pal.accent; ctx.shadowBlur = 6 + flash * 22 + beatPulse * 8; ctx.stroke(); ctx.shadowBlur = 0;
  }
  if (gm) {
    if (!bounce) {
      const D = gm.D;
      for (const n of gm.active) {
        const T = targets[n.lane || 0], s = Math.max(.75, T.R / 150), p = (now - (n.t - D.travel)) / D.travel, sc = Math.max(.02, n.rev ? 1.65 - .65 * p : .08 + .92 * p);
        if (n.judged) {
          if (n.res === 'hit') { shapePath(T, 1 + (1 - n.fade) * .2, false, t); ctx.lineWidth = 7 * s * n.fade; ctx.strokeStyle = `rgba(${n.gold ? '255,210,63' : pal.aRgb},${n.fade * .8})`; ctx.stroke(); }
          else if (n.res === 'miss') { shapePath(T, sc, false, t); ctx.lineWidth = 3 * s; ctx.strokeStyle = `rgba(255,110,140,${n.fade * .6})`; ctx.stroke(); }
        } else drawMovingRing(T, sc, clamp(p * 4, 0, 1), 1 - Math.min(1, Math.abs(sc - 1) / .55), n.gold ? '#ffd23f' : n.rev ? pal.accent2 : '#fff', n.gold ? '#ffb703' : pal.accent, t);
      }
    } else {
      const half = gm.D.paddle * Math.PI / 360, br = Math.max(5, 7 * S);
      ctx.beginPath(); ctx.arc(cx, cy, R, gm.paddle - half, gm.paddle + half);
      ctx.lineWidth = R * .07; ctx.lineCap = 'round'; ctx.strokeStyle = pal.accent; ctx.shadowColor = pal.accent; ctx.shadowBlur = 18 + flash * 16; ctx.stroke();
      ctx.lineWidth = R * .025; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.shadowBlur = 0;
      gm.trail.forEach((p, i) => { const k = i / gm.trail.length; ctx.beginPath(); ctx.arc(cx + p.x, cy + p.y, br * (.3 + .6 * k), 0, TAU); ctx.fillStyle = `rgba(${pal.aRgb},${k * .3})`; ctx.fill(); });
      if (gm.ball) { ctx.beginPath(); ctx.arc(cx + gm.ball.x, cy + gm.ball.y, br, 0, TAU); ctx.fillStyle = '#fff'; ctx.shadowColor = pal.accent; ctx.shadowBlur = 20; ctx.fill(); ctx.shadowBlur = 0; }
    }
    ctx.font = `700 ${Math.round(15 * S + 4)}px Unbounded, sans-serif`; ctx.textAlign = 'center';
    for (let i = gm.floats.length - 1; i >= 0; i--) {
      const f = gm.floats[i]; f.life -= dt * .9; f.y -= dt * 46; if (f.life <= 0) { gm.floats.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(255,210,63,${Math.min(1, f.life * 2)})`; ctx.fillText(f.text, f.x, f.y);
    }
  } else {
    // attract mode: a ring grows to meet the target every two beats of the menu track
    const mt = menu.src ? AC.currentTime - menu.t0 : t, bi = Math.floor(mt / menu.spb), phase = (mt / menu.spb % 2) / 2;
    if (bi !== homeBeat) { homeBeat = bi; fx.beatTick = true; beatPulse = Math.max(beatPulse, .5); }
    if (phase < attractLast) { flash = Math.max(flash, .7); kickRing(45); fx.hitTick = true; }
    attractLast = phase;
    drawMovingRing(T0, .15 + .85 * phase, Math.min(1, phase * 5), phase, '#fff', pal.accent, t);
  }
  if (!bounce) for (let k = 0; k < nTargets; k++) {
    const T = targets[k], pr = (4.5 + popT * 3 + beatPulse * 1.5) * Math.max(.75, T.R / 150);
    ctx.beginPath(); ctx.arc(T.x, T.y, pr * 2.6, 0, TAU); ctx.fillStyle = `rgba(${pal.aRgb},${.1 + popT * .25})`; ctx.fill();
    ctx.beginPath(); ctx.arc(T.x, T.y, pr, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
  }
  ctx.restore();
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .95; p.vy *= .95; p.life -= dt * 1.6;
    if (p.life <= 0) { sparks.splice(i, 1); continue; }
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.2 * S * p.life + .5, 0, TAU); ctx.fillStyle = `rgba(${p.rgb},${p.life})`; ctx.fill();
  }
}
function renderHud() {
  const g = game; if (!g) return;
  $('#score').textContent = fmt(g.score);
  const m = mult(g.combo) * (g.feverT > 0 ? 2 : 1), me = $('#mult');
  me.textContent = g.feverT > 0 ? `Fever, ×${m}` : m > 1 ? `×${m}` : ''; me.classList.toggle('fever', g.feverT > 0);
  $('#combo').innerHTML = g.combo > 1 ? `${g.combo}<small>combo</small>` : '';
  const hf = $('#healthFill'); hf.style.width = Math.max(0, g.health) + '%'; hf.classList.toggle('low', g.health < 30);
}

// ================= loop =================
let last = performance.now(), metaTick = 0;
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000); last = now; const t = now / 1000;
  readSpectrum(t);
  if (view === 'game' && game) updateGame(dt);
  else if (now - metaTick > 20000) { metaTick = now; renderGift(); renderBadges(); }   // keeps the gift countdown fresh
  const k = Math.min(1, dt * 7);
  L.cx += (LT.cx - L.cx) * k; L.cy += (LT.cy - L.cy) * k; L.R += (LT.R - L.R) * k;
  for (let i = 0; i < 4; i++) stepRing(dt / 4);
  flash = Math.max(0, flash - dt * 2.4); popT = Math.max(0, popT - dt * 5); shake = Math.max(0, shake - dt * 3.5); beatPulse = Math.max(0, beatPulse - dt * 4);
  $('#score').style.transform = `scale(${1 + popT * .1})`;
  draw(t, dt);
  requestAnimationFrame(frame);
}

// ================= boot =================
syncUnlocks(); setScene(save.scene); resize(); refreshMeta(); setTab('play');
requestAnimationFrame(frame);
loadLibrary(); loadMenu(); loadArt();
if (dailyReady()) setTimeout(claimDaily, 600);
window.__ringsong = { library, analyse, buildChart, DIFFS, LEVELS, music: M, get save() { return save; }, get game() { return game; }, get time() { return game ? songTime() : null; }, grant, startGame, targets };   // debug/test hook
})();
