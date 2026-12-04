// Ringsong scenes, second set. Same contract as scenes.js: { name, price, pal, draw(ctx, W, H, t, dt, fx, st) }.
(() => {
'use strict';
const { list, util } = window.RS.scenes, { sky, cycle, dots, rand, fish, cur } = util, TAU = Math.PI * 2;
// cur.art is a painted backdrop for the scene being drawn, when one exists in ./art. sky() draws it in
// place of the gradient, and the scene then leaves out the scenery the painting already shows.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function glow(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
// fills everything below the line y = fn(x)
function ridge(ctx, W, H, fn, step = 10) {
  ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W + step; x += step) ctx.lineTo(x, fn(x)); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
function stars(ctx, st, W, H, t, n, frac) { if (cur.art) return; for (const p of dots(st, n)) { ctx.fillStyle = `rgba(255,255,255,${.12 + .4 * Math.sin(t * 1.2 + p.p) ** 2})`; ctx.fillRect(p.x * W, p.y * H * frac, p.s, p.s); } }

// Flying through space: stars streak past faster with the bass, past a ringed planet.
list.starfield = { name: 'Starfield', price: 500, pal: { bg: '#04050f', bg2: '#1b1c4b', accent: '#8fd3ff', accent2: '#ff8de1' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#04050f'], [1, '#12103a']]);
    if (!cur.art) { glow(ctx, W * .2 + Math.sin(t * .1) * 30, H * .25, W * .75, '120,70,220', .17); glow(ctx, W * .85, H * .68, W * .65, '40,160,200', .13); }
    const S = st.s || (st.s = Array.from({ length: 160 }, () => ({ x: rand(-1, 1), y: rand(-1, 1), z: Math.random() })));
    const sp = (.1 + fx.bass * .45 + fx.fever * .5) * dt, f = Math.max(W, H) * .5; ctx.lineCap = 'round';
    for (const s of S) {
      const z0 = s.z; s.z -= sp;
      const x1 = fx.cx + s.x / s.z * f, y1 = fx.cy + s.y / s.z * f;
      if (s.z < .04 || x1 < -20 || x1 > W + 20 || y1 < -20 || y1 > H + 20) { s.z = 1; s.x = rand(-1, 1); s.y = rand(-1, 1); continue; }
      ctx.strokeStyle = `rgba(210,230,255,${(1 - s.z) * .9})`; ctx.lineWidth = (1 - s.z) * 2 + .4;
      ctx.beginPath(); ctx.moveTo(fx.cx + s.x / z0 * f, fx.cy + s.y / z0 * f); ctx.lineTo(x1, y1); ctx.stroke();
    }
    if (cur.art) return;
    const px = W * .15, py = H * .82, pr = Math.min(W, H) * .15;
    ctx.lineWidth = pr * .11; ctx.strokeStyle = 'rgba(255,200,240,.4)';
    ctx.beginPath(); ctx.ellipse(px, py, pr * 1.9, pr * .5, -.35, Math.PI, TAU); ctx.stroke();
    const pg = ctx.createRadialGradient(px - pr * .4, py - pr * .4, pr * .1, px, py, pr); pg.addColorStop(0, '#ffc9a8'); pg.addColorStop(.6, '#c8588f'); pg.addColorStop(1, '#3b1a5c');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(px, py, pr * 1.9, pr * .5, -.35, 0, Math.PI); ctx.stroke();
  } };

// Black hole: the play ring is the event horizon. Matter spirals in, faster the closer it gets.
list.horizon = { name: 'Event horizon', price: 2000, pal: { bg: '#070308', bg2: '#3a1408', accent: '#ffb347', accent2: '#ff5e3a' },
  draw(ctx, W, H, t, dt, fx, st) {
    ctx.fillStyle = '#050206'; ctx.fillRect(0, 0, W, H); stars(ctx, st, W, H, t, 70, 1);
    glow(ctx, fx.cx, fx.cy, fx.R * 3, '255,110,40', .2 + fx.beat * .08);
    const P = st.p || (st.p = Array.from({ length: 280 }, () => ({ r: rand(1.47, 3.5), a: rand(0, TAU), w: rand(.6, 2.3) })));
    ctx.lineCap = 'round';
    for (const p of P) {
      const sp = 1.1 / Math.pow(p.r, 1.5) * (1 + fx.fever * .8); p.a += sp * dt; p.r -= dt * .012; if (p.r < 1.46) p.r = 3.5;
      const heat = clamp((3.5 - p.r) / 2, 0, 1);
      ctx.strokeStyle = `rgba(255,${Math.round(110 + heat * 130)},${Math.round(40 + heat * 160)},${.2 + heat * .5 + fx.bass * .2})`; ctx.lineWidth = p.w;
      ctx.beginPath(); ctx.arc(fx.cx, fx.cy, p.r * fx.R, p.a - .22 - sp * .5, p.a); ctx.stroke();
    }
  } };

// Spiral galaxy turning slowly behind the ring.
list.spiral = { name: 'Spiral', price: 1400, pal: { bg: '#04050f', bg2: '#1a2152', accent: '#a9b8ff', accent2: '#ffd9a0' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#03040c'], [1, '#0b0f2a']]); stars(ctx, st, W, H, t, 60, 1);
    const P = st.p || (st.p = Array.from({ length: 1000 }, (_, i) => { const r = Math.pow(Math.random(), .6);
      return { r, a: (i % 2) * Math.PI + r * 5.5 + rand(-.4, .4) * (1.25 - r), s: rand(.8, 2.1), c: r < .22 ? '255,225,180' : Math.random() < .5 ? '169,184,255' : '255,255,255' }; }));
    const rot = t * .07 * (1 + fx.fever), A = Math.max(W, H) * .64, ca = Math.cos(.5), sa = Math.sin(.5), lit = .7 + fx.bass * .7;
    glow(ctx, fx.cx, fx.cy, fx.R * 2.2, '255,220,170', .2);
    for (const p of P) {
      const ex = Math.cos(p.a + rot) * p.r * A, ey = Math.sin(p.a + rot) * p.r * A * .55;
      ctx.fillStyle = `rgba(${p.c},${(.22 + .5 * (1 - p.r)) * lit})`; ctx.fillRect(fx.cx + ex * ca - ey * sa, fx.cy + ex * sa + ey * ca, p.s, p.s);
    }
  } };

// Coral reef: a school of fish that scatters on every hit, swaying weed, bubbles.
list.reef = { name: 'Reef', price: 600, pal: { bg: '#04283a', bg2: '#0d6a78', accent: '#ffd166', accent2: '#ff7f6a' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#0b6a80'], [.5, '#06425a'], [1, '#032434']]);
    for (let k = 0; k < 4; k++) { const x = W * (.12 + k * .26) + Math.sin(t * .25 + k * 2) * 24; ctx.beginPath(); ctx.moveTo(x - 16, 0); ctx.lineTo(x + 22, 0); ctx.lineTo(x + 150, H); ctx.lineTo(x - 60, H); ctx.closePath(); ctx.fillStyle = `rgba(160,240,255,${.04 + fx.bass * .03})`; ctx.fill(); }
    const C = st.c || (st.c = Array.from({ length: 6 }, (_, i) => ({ x: rand(0, 1), w: rand(30, 70), h: rand(26, 60), c: i % 2 ? '#b3476a' : '#d9735a' })));
    if (!cur.art) for (const c of C) { ctx.fillStyle = c.c; ctx.globalAlpha = .75; ctx.beginPath(); ctx.ellipse(c.x * W, H + 6, c.w, c.h, 0, Math.PI, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(c.x * W + c.w * .6, H + 6, c.w * .6, c.h * .7, 0, Math.PI, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    const Wd = st.w || (st.w = Array.from({ length: 11 }, () => ({ x: rand(0, 1), h: rand(.12, .3), p: rand(0, TAU) })));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const w of Wd) {
      ctx.beginPath(); ctx.moveTo(w.x * W, H);
      for (let s = 1; s <= 7; s++) ctx.lineTo(w.x * W + Math.sin(t * 1.2 + w.p + s * .7) * s * 3.2, H - w.h * H * s / 7);
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(14,92,74,.9)'; ctx.stroke();
    }
    st.sc = Math.max(0, (st.sc || 0) - dt * 1.4); if (fx.hitTick) st.sc = 1;
    const cxs = W * (.5 + .32 * Math.sin(t * .23)), cys = H * (.42 + .22 * Math.sin(t * .31 + 1)), head = Math.atan2(.22 * .31 * Math.cos(t * .31 + 1) * H, .32 * .23 * Math.cos(t * .23) * W);
    const F = st.f || (st.f = Array.from({ length: 26 }, (_, i) => ({ ox: rand(-80, 80), oy: rand(-46, 46), p: rand(0, TAU), c: i % 3 ? '#ffd166' : '#ff9a5a' })));
    for (const f of F) { const k = 1 + st.sc * 1.5; fish(ctx, cxs + f.ox * k + Math.sin(t * 2 + f.p) * 6, cys + f.oy * k + Math.cos(t * 1.7 + f.p) * 5, head + Math.sin(t * 3 + f.p) * .16, 8, t + f.p, f.c); }
    ctx.lineWidth = 1.2;
    for (const p of dots(st, 24)) { p.y -= dt * .05 * p.s; if (p.y < -.02) p.y = 1.02; ctx.strokeStyle = `rgba(220,250,255,${.25 + fx.high * .4})`; ctx.beginPath(); ctx.arc((p.x + Math.sin(t + p.p) * .01) * W, p.y * H, p.s * 2, 0, TAU); ctx.stroke(); }
  } };

// A whale and her calf cross the deep; her song rings out on the beat.
function whalePath(ctx, wag) {
  ctx.beginPath(); ctx.moveTo(-.46, 0);
  ctx.bezierCurveTo(-.2, -.11, .2, -.17, .44, -.07); ctx.bezierCurveTo(.53, -.03, .53, .05, .45, .075); ctx.bezierCurveTo(.2, .15, -.15, .1, -.46, 0);
  ctx.moveTo(-.44, 0); ctx.quadraticCurveTo(-.56, -.02 + wag, -.66, -.11 + wag * 1.6); ctx.quadraticCurveTo(-.58, wag, -.66, .1 + wag * 1.6); ctx.quadraticCurveTo(-.54, .03 + wag, -.44, 0);
  ctx.moveTo(.2, .1); ctx.quadraticCurveTo(.12, .24, 0, .27); ctx.quadraticCurveTo(.1, .16, .08, .11);
}
list.whale = { name: 'Whale song', price: 1200, pal: { bg: '#030b24', bg2: '#0d2f6e', accent: '#8fe3ff', accent2: '#c2a8ff' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#0b2c6b'], [.5, '#04143a'], [1, '#020818']]);
    for (let k = 0; k < 3; k++) { const x = W * (.2 + k * .3) + Math.sin(t * .2 + k * 2) * 30; ctx.beginPath(); ctx.moveTo(x - 20, 0); ctx.lineTo(x + 20, 0); ctx.lineTo(x + 140, H); ctx.lineTo(x - 70, H); ctx.closePath(); ctx.fillStyle = `rgba(143,227,255,${.035 + fx.bass * .03})`; ctx.fill(); }
    const u = (t / 44) % 1, len = Math.max(W * .95, 260), x = -len * .7 + u * (W + len * 1.4), y = H * .34 + Math.sin(t * .4) * 22, wag = Math.sin(t * 1.5) * .035;
    const body = (bx, by, L, a) => { ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(t * .4) * .05); ctx.scale(L, L); whalePath(ctx, wag); ctx.fillStyle = `rgba(44,96,178,${a})`; ctx.fill(); ctx.restore(); };
    body(x - len * .32, y + len * .2, len * .38, .55); body(x, y, len, .7 + fx.flash * .12);
    const R = st.r || (st.r = []);
    if (fx.beatTick) R.push({ x: x + len * .5, y: y, r: 8, life: 1 });
    ctx.lineWidth = 1.6;
    for (let i = R.length - 1; i >= 0; i--) { const p = R[i]; p.r += dt * 130; p.life -= dt * .55; if (p.life <= 0) { R.splice(i, 1); continue; } ctx.strokeStyle = `rgba(194,168,255,${p.life * .45})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, -.7, .7); ctx.stroke(); }
    for (const p of dots(st, 50)) { p.y -= dt * .01 * p.s; if (p.y < -.02) p.y = 1.02; ctx.fillStyle = `rgba(200,235,255,${.14 + .4 * fx.high})`; ctx.fillRect((p.x + Math.sin(t * .3 + p.p) * .015) * W, p.y * H, p.s, p.s); }
  } };

// Night meadow: fireflies blink on their own, then all together on the beat.
list.meadow = { name: 'Fireflies', price: 700, pal: { bg: '#06140f', bg2: '#15402c', accent: '#e8ff8a', accent2: '#7dffb0' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#040b17'], [.6, '#0a2018'], [1, '#0c2a1a']]); stars(ctx, st, W, H, t, 50, .5);
    if (!cur.art) {
      glow(ctx, W * .78, H * .13, 80, '243,240,208', .3); ctx.fillStyle = '#f3f0d0'; ctx.beginPath(); ctx.arc(W * .78, H * .13, 19, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0a2219'; ridge(ctx, W, H, x => H * .72 + Math.sin(x * .008 + 1) * 26);
      ctx.fillStyle = '#071a13'; ridge(ctx, W, H, x => H * .82 + Math.sin(x * .013) * 18);
    }
    const G = st.g || (st.g = Array.from({ length: 80 }, () => ({ x: rand(0, 1), h: rand(40, 130), p: rand(0, TAU) })));
    ctx.lineCap = 'round'; ctx.lineWidth = 2.6;
    G.forEach((b, i) => { ctx.strokeStyle = i % 2 ? '#0b3220' : '#0f4429'; ctx.beginPath(); ctx.moveTo(b.x * W, H); ctx.quadraticCurveTo(b.x * W, H - b.h * .6, b.x * W + Math.sin(t * 1.3 + b.p) * b.h * .18 + fx.bass * 8, H - b.h); ctx.stroke(); });
    st.sync = Math.max(0, (st.sync || 0) - dt * 2.5); if (fx.beatTick) st.sync = 1;
    const F = st.f || (st.f = Array.from({ length: 46 }, () => ({ x: rand(.03, .97), y: rand(.2, .92), p: rand(0, TAU), sp: rand(.6, 1.6) })));
    F.forEach((f, i) => {
      const x = (f.x + Math.sin(t * .21 * f.sp + f.p) * .06) * W, y = (f.y + Math.cos(t * .17 * f.sp + f.p * 2) * .05) * H;
      const b = Math.max(Math.max(0, Math.sin(t * f.sp * 1.4 + f.p)) ** 3, i % 3 ? 0 : st.sync);
      if (b < .03) return; glow(ctx, x, y, 11, '232,255,138', b * .55); ctx.fillStyle = `rgba(250,255,210,${b})`; ctx.fillRect(x - 1, y - 1, 2.2, 2.2);
    });
  } };

// Sky lanterns rise over a lake. A new one is released on every hit.
list.lanterns = { name: 'Lanterns', price: 1000, pal: { bg: '#0b0a26', bg2: '#3a1d4f', accent: '#ffb35c', accent2: '#ff7a7a' },
  draw(ctx, W, H, t, dt, fx, st) {
    const hz = H * .74;
    sky(ctx, W, H, [[0, '#070720'], [.55, '#1d1440'], [.735, '#5a2a4a'], [.742, '#1a1030'], [1, '#080614']]); stars(ctx, st, W, H, t, 60, .6);
    const Ls = st.l || (st.l = Array.from({ length: 18 }, () => ({ x: rand(.04, .96), y: Math.random(), s: rand(.5, 1.4), p: rand(0, TAU) })));
    if (fx.hitTick) { const l = Ls[(st.i = ((st.i || 0) + 1) % Ls.length)]; l.y = .99; l.x = rand(.3, .7); }
    for (const l of Ls) {
      l.y -= dt * .013 * l.s * (1 + fx.fever); if (l.y < -.08) { l.y = 1; l.x = rand(.04, .96); }
      const X = l.x * W + Math.sin(t * .4 + l.p) * 10 * l.s, Y = l.y * hz, w = 8 * l.s, h = 11 * l.s;
      ctx.fillStyle = 'rgba(255,170,80,.09)'; ctx.beginPath(); ctx.ellipse(X, hz + (hz - Y) * .32 + 6, w * 1.3, h * 2.6, 0, 0, TAU); ctx.fill();
      glow(ctx, X, Y, 26 * l.s, '255,170,80', .32 + fx.beat * .1);
      ctx.fillStyle = 'rgba(255,196,120,.96)'; ctx.beginPath(); ctx.moveTo(X - w * .7, Y - h); ctx.lineTo(X + w * .7, Y - h); ctx.lineTo(X + w, Y + h * .6); ctx.lineTo(X - w, Y + h * .6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,245,210,.95)'; ctx.fillRect(X - w * .35, Y + h * .25, w * .7, h * .3);
    }
  } };

// Blossom branch at dusk; petals fall, and the beat sends a gust through them.
const bez = (p0, p1, p2, p3, u) => { const v = 1 - u; return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3; };
list.blossom = { name: 'Blossom', price: 900, pal: { bg: '#1b0d1f', bg2: '#5c2a4d', accent: '#ffb7d5', accent2: '#ffe6a7' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#1a0c22'], [.6, '#4a2145'], [1, '#8a4a62']]);
    if (!cur.art) this.branch(ctx, W, H, st);
    st.gust = Math.max(0, (st.gust || 0) - dt * .12); if (fx.beatTick) st.gust = .09;
    const P = st.p || (st.p = Array.from({ length: 58 }, () => ({ x: Math.random(), y: Math.random(), s: rand(.7, 1.6), p: rand(0, TAU) })));
    for (const p of P) {
      p.y += dt * .05 * p.s; p.x -= dt * (.015 + st.gust) * p.s; if (p.y > 1.04 || p.x < -.05) { p.y = p.x < -.05 ? Math.random() : -.03; p.x = p.x < -.05 ? 1.04 : Math.random() * 1.1; }
      ctx.fillStyle = 'rgba(255,196,222,.85)'; ctx.beginPath(); ctx.ellipse((p.x + Math.sin(t * .9 + p.p) * .02) * W, p.y * H, 4.2 * p.s, 2.1 * p.s, t * 1.3 * p.s + p.p, 0, TAU); ctx.fill();
    }
  },
  branch(ctx, W, H, st) {
    glow(ctx, W * .25, H * .2, W * .6, '255,170,200', .14);
    const bx = [W + 10, W * .7, W * .62, W * .3], by = [H * .05, H * .1, H * .2, H * .16];
    ctx.lineCap = 'round'; ctx.strokeStyle = '#180912';
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx[0], by[0]); ctx.bezierCurveTo(bx[1], by[1], bx[2], by[2], bx[3], by[3]); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W * .66, H * .14); ctx.quadraticCurveTo(W * .6, H * .26, W * .48, H * .28); ctx.moveTo(W * .82, H * .08); ctx.quadraticCurveTo(W * .8, H * .02, W * .68, H * .01); ctx.stroke();
    const B = st.b || (st.b = Array.from({ length: 24 }, () => ({ u: Math.random(), dx: rand(-16, 16), dy: rand(-14, 20), s: rand(2.6, 4.2) })));
    for (const b of B) {
      const x = bez(bx[0], bx[1], bx[2], bx[3], b.u) + b.dx, y = bez(by[0], by[1], by[2], by[3], b.u) + b.dy;
      ctx.fillStyle = 'rgba(255,183,213,.95)'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + Math.cos(k * 1.257) * b.s, y + Math.sin(k * 1.257) * b.s, b.s * .75, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffe6a7'; ctx.beginPath(); ctx.arc(x, y, b.s * .45, 0, TAU); ctx.fill();
    }
  } };

// Desert at sundown: dunes sliding past in layers, a low sun, birds heading home.
list.dunes = { name: 'Dunes', price: 800, pal: { bg: '#1a0b2e', bg2: '#8a3b2a', accent: '#ffc46b', accent2: '#ff7d5a' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#140a2e'], [.45, '#5c2350'], [.7, '#e0603a'], [1, '#ffb35c']]); stars(ctx, st, W, H, t, 40, .35);
    const sx = W * .5, sy = H * .66, sr = Math.min(W, H) * .2; glow(ctx, sx, sy, sr * 2.6, '255,200,120', .35 + fx.bass * .1);
    const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr); sg.addColorStop(0, '#fff0b8'); sg.addColorStop(1, '#ff8f4a'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(30,10,30,.8)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const x = (t * 22 + i * 95) % (W + 60) - 30, y = H * .3 + i * 20 + Math.sin(t * 2 + i) * 4, f = Math.sin(t * 7 + i) * 4; ctx.beginPath(); ctx.moveTo(x - 7, y - f); ctx.quadraticCurveTo(x - 3, y - 3, x, y); ctx.quadraticCurveTo(x + 3, y - 3, x + 7, y - f); ctx.stroke(); }
    const COL = ['#7a2f3a', '#4f1d33', '#2e1226', '#170915'], BASE = [.66, .74, .82, .9], AMP = [18, 26, 34, 44], SPD = [4, 8, 14, 24], FQ = [.006, .0075, .009, .011];
    for (let k = 0; k < 4; k++) { const off = t * SPD[k] * (1 + fx.fever); ctx.fillStyle = COL[k]; ridge(ctx, W, H, x => H * BASE[k] + Math.sin((x + off) * FQ[k]) * AMP[k] + Math.sin((x + off) * FQ[k] * 2.3 + 1) * AMP[k] * .35); }
    ctx.strokeStyle = `rgba(255,210,150,${.1 + fx.bass * .3})`; ctx.lineWidth = 1;
    for (const p of dots(st, 40)) { p.x += dt * .25 * p.s; if (p.x > 1.05) p.x = -.05; const y = H * (.7 + p.y * .3); ctx.beginPath(); ctx.moveTo(p.x * W, y); ctx.lineTo(p.x * W + 14 * p.s, y - 1); ctx.stroke(); }
  } };

// Rain on glass: city lights out of focus, each one pulsing with a slice of the music.
list.rain = { name: 'Rainlight', price: 800, pal: { bg: '#070b14', bg2: '#1d2a44', accent: '#9fd0ff', accent2: '#ffb38a' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#060913'], [1, '#141d33']]);
    const B = st.b || (st.b = Array.from({ length: 28 }, (_, i) => ({ x: Math.random(), y: rand(.15, 1), r: rand(16, 58), p: rand(0, TAU), band: 3 + Math.floor(rand(0, 90)), c: ['255,179,138', '159,208,255', '255,120,150', '255,225,150'][i % 4] })));
    for (const b of B) {
      const x = (b.x + Math.sin(t * .1 + b.p) * .02) * W, y = b.y * H, a = .05 + fx.freq[b.band] / 255 * .17 + fx.fever * .04;
      ctx.fillStyle = `rgba(${b.c},${a})`; ctx.beginPath(); ctx.arc(x, y, b.r, 0, TAU); ctx.fill(); ctx.strokeStyle = `rgba(${b.c},${a * 1.3})`; ctx.lineWidth = 1.2; ctx.stroke();
    }
    const R = st.r || (st.r = Array.from({ length: 95 }, () => ({ x: rand(-.1, 1.1), y: Math.random(), l: rand(14, 34), s: rand(1.1, 2) })));
    ctx.strokeStyle = 'rgba(175,208,255,.3)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.beginPath();
    for (const r of R) { r.y += dt * r.s; r.x += dt * r.s * .1; if (r.y > 1.05) { r.y = -.05; r.x = rand(-.1, 1.1); } ctx.moveTo(r.x * W, r.y * H); ctx.lineTo(r.x * W - r.l * .1, r.y * H - r.l); }
    ctx.stroke();
    const S = st.sp || (st.sp = []);
    if (fx.hitTick) for (let i = 0; i < 3; i++) S.push({ x: rand(0, W), y: H * rand(.86, .99), r: 2, life: 1 });
    for (let i = S.length - 1; i >= 0; i--) { const s = S[i]; s.r += dt * 60; s.life -= dt * 1.5; if (s.life <= 0) { S.splice(i, 1); continue; } ctx.strokeStyle = `rgba(190,220,255,${s.life * .5})`; ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * .3, 0, 0, TAU); ctx.stroke(); }
  } };

// Lava lamp: slow blobs of light that swell with the bass and merge where they overlap.
list.lava = { name: 'Lava lamp', price: 1200, pal: { bg: '#170408', bg2: '#5a1020', accent: '#ff9f5a', accent2: '#ff4d8d' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#12030a'], [1, '#3a0a18']]);
    const B = st.b || (st.b = Array.from({ length: 10 }, (_, i) => ({ x: rand(.08, .92), p: rand(0, TAU), r: rand(.16, .34), sp: rand(.5, 1.3), c: i % 2 ? '255,90,130' : '255,150,70' })));
    ctx.globalCompositeOperation = 'lighter';
    for (const b of B) glow(ctx, W * (b.x + .07 * Math.sin(t * .3 + b.p * 2)), H * (.5 + .47 * Math.sin(t * b.sp * .25 * (1 + fx.fever * .5) + b.p)), b.r * W * (1 + fx.bass * .3 + fx.beat * .06), b.c, .5);
    ctx.globalCompositeOperation = 'source-over';
  } };

// Mountains under a winter moon; the snow leans into the wind on every beat.
list.snow = { name: 'Snowfall', price: 700, pal: { bg: '#070d1f', bg2: '#22345c', accent: '#d8ecff', accent2: '#9fb8ff' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#060b1c'], [.7, '#1c2c52'], [1, '#31466f']]); stars(ctx, st, W, H, t, 70, .55);
    if (!cur.art) { glow(ctx, W * .22, H * .15, 110, '220,235,255', .3); ctx.fillStyle = '#eef4ff'; ctx.beginPath(); ctx.arc(W * .22, H * .15, 24, 0, TAU); ctx.fill(); }
    const M = st.m || (st.m = [0, 1, 2].map(() => Array.from({ length: 16 }, () => Math.random())));
    const COL = ['#2a3b63', '#1a2847', '#0e1830'], BASE = [.62, .73, .85], AMP = [.2, .17, .13];
    if (!cur.art) M.forEach((pts, k) => {
      const fn = x => { const u = clamp(x / W, 0, .9999) * (pts.length - 1), i = Math.floor(u), f = u - i; return H * (BASE[k] - AMP[k] * (pts[i] + (pts[i + 1] - pts[i]) * f)); };
      ctx.fillStyle = COL[k]; ridge(ctx, W, H, fn, 6);
      ctx.strokeStyle = 'rgba(225,238,255,.22)'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath(); for (let x = 0; x <= W; x += 6) x ? ctx.lineTo(x, fn(x)) : ctx.moveTo(x, fn(x)); ctx.stroke();
    });
    st.gust = Math.max(0, (st.gust || 0) - dt * .1); if (fx.beatTick) st.gust = .07;
    for (const p of dots(st, 130)) {
      p.y += dt * (.05 + .035 * p.s) * (1 + fx.fever); p.x += dt * (.012 + st.gust) * p.s; if (p.y > 1.03) { p.y = -.03; p.x = Math.random(); } if (p.x > 1.03) p.x = -.03;
      ctx.fillStyle = `rgba(240,247,255,${.45 + .25 * p.s / 2})`; ctx.fillRect((p.x + Math.sin(t * .8 + p.p) * .012) * W, p.y * H, p.s * 1.4, p.s * 1.4);
    }
  } };

// Kaleidoscope: six beads mirrored eight ways around the ring, each sized by a slice of the music.
list.kaleido = { name: 'Kaleidoscope', price: 1600, pal: { bg: '#0a0612', bg2: '#2d1650', accent: '#7df9ff', accent2: '#ff6bd6' },
  draw(ctx, W, H, t, dt, fx, st) {
    sky(ctx, W, H, [[0, '#0a0612'], [1, '#1c0f38']]); glow(ctx, fx.cx, fx.cy, fx.R * 3.2, '125,90,255', .14 + fx.beat * .05);
    const COL = ['125,249,255', '255,107,214', '255,214,102', '170,140,255'], sym = 8, spin = t * .08 * (1 + fx.fever);
    for (let i = 0; i < 6; i++) {
      const d = fx.R * (1.62 + i * .5) + Math.sin(t * .6 + i) * 18, phi = Math.sin(t * .3 + i * 1.3) * .36, size = 4 + fx.freq[6 + i * 14] / 255 * 13, c = COL[i % 4];
      ctx.lineWidth = 1.4; ctx.strokeStyle = `rgba(${c},.32)`; ctx.fillStyle = `rgba(${c},.75)`;
      for (let k = 0; k < sym; k++) {
        const a = k / sym * TAU + spin * (i % 2 ? -1 : 1), x1 = fx.cx + Math.cos(a + phi) * d, y1 = fx.cy + Math.sin(a + phi) * d, x2 = fx.cx + Math.cos(a - phi) * d, y2 = fx.cy + Math.sin(a - phi) * d;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.moveTo(x, y - size); ctx.lineTo(x + size, y); ctx.lineTo(x, y + size); ctx.lineTo(x - size, y); ctx.closePath(); ctx.fill(); }
      }
    }
  } };

// prices of the first set (world scenes also open for free when you reach their world)
for (const [k, p] of Object.entries({ tide: 0, sand: 400, scope: 600, sky: 800, deep: 1000, orrery: 1200 })) list[k].price = p;
})();
