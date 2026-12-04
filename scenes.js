// Ringsong scenes: animated backgrounds drawn on the game canvas.
// Each scene is { name, pal, draw(ctx, W, H, t, dt, fx, st) }.
//   fx: { cx, cy, R, bass, high, beat, beatTick, hitTick, flash, fever, freq }
//       cx/cy/R = ring centre and radius; bass/high/beat/flash/fever are 0..1;
//       beatTick/hitTick are true for the one frame a beat or a hit happens; freq = spectrum bytes.
//   st: empty object the scene may keep its own state in (reset when the scene changes).
(() => {
'use strict';
const RS = window.RS = window.RS || {}, TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
// Set by the game before every draw: a painted backdrop for the scene being drawn (or null), and the clock.
const cur = { art: null, t: 0 };
function sky(ctx, W, H, stops) {
  if (cur.art) {   // painted backdrop: cover the screen, a little oversized so it can drift, dimmed so text stays readable
    const im = cur.art, s = Math.max(W / im.width, H / im.height) * 1.06, w = im.width * s, h = im.height * s;
    ctx.drawImage(im, (W - w) / 2 + Math.sin(cur.t * .07) * W * .025, (H - h) / 2 + Math.cos(cur.t * .05) * H * .012, w, h);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, W, H); return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, H);
  for (const [p, c] of stops) g.addColorStop(p, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// counts beats and steps st.k through `n` patterns, one step every `every` beats
function cycle(st, fx, n, every) {
  if (st.k == null) { st.k = 0; st.beats = 0; }
  if (fx.beatTick && ++st.beats % every === 0) st.k = (st.k + 1) % n;
  return st.k;
}
function dots(st, n) { return st.dots || (st.dots = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), p: rand(0, TAU), s: rand(.6, 1.9) }))); }

function fish(ctx, x, y, ang, L, t, col) {
  const w = Math.sin(t * 5 + x * .01) * .35;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = col; ctx.globalAlpha = .78;
  ctx.beginPath(); ctx.ellipse(0, 0, L, L * .36, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-L * .8, 0);
  ctx.quadraticCurveTo(-L * 1.5, L * (w - .1), -L * 1.9, L * (w + .55));
  ctx.quadraticCurveTo(-L * 1.5, L * w, -L * 1.9, L * (w - .55));
  ctx.quadraticCurveTo(-L * 1.5, L * (w + .1), -L * .8, 0); ctx.fill();
  ctx.restore();
}

const list = {
  // Rock pool seen from above: light bands, ripples on every beat, two koi circling the ring.
  tide: {
    name: 'Tidepool', pal: { bg: '#031720', bg2: '#0c4a4f', accent: '#7ff0d8', accent2: '#ff8fa3' },
    draw(ctx, W, H, t, dt, fx, st) {
      sky(ctx, W, H, [[0, '#031720'], [.55, '#07313c'], [1, '#0c4a4f']]);
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const y0 = H * (.08 + k * .17);
        ctx.beginPath();
        for (let x = -20; x <= W + 20; x += 20) {
          const y = y0 + Math.sin(x * .011 + t * .5 + k * 1.7) * 26 + Math.sin(x * .023 - t * .35 + k) * 14;
          x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.lineWidth = 16 + 8 * Math.sin(t * .6 + k);
        ctx.strokeStyle = `rgba(127,240,216,${.035 + fx.bass * .045 + fx.fever * .02})`; ctx.stroke();
      }
      const rip = st.rip || (st.rip = []);
      if (fx.beatTick) rip.push({ x: rand(0, W), y: rand(0, H), r: 4, life: 1 });
      if (fx.hitTick) rip.push({ x: fx.cx, y: fx.cy, r: fx.R * 1.15, life: 1, big: 1 });
      for (let i = rip.length - 1; i >= 0; i--) {
        const p = rip[i]; p.r += (p.big ? 230 : 55) * dt; p.life -= dt * (p.big ? 1.2 : .45);
        if (p.life <= 0) { rip.splice(i, 1); continue; }
        for (let j = 0; j < 2; j++) {
          const rr = p.r - j * 12; if (rr <= 0) continue;
          ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.lineWidth = 1.5;
          ctx.strokeStyle = `rgba(190,255,240,${p.life * (j ? .12 : .28)})`; ctx.stroke();
        }
      }
      const koi = st.koi || (st.koi = [{ a: 0, c: '#ff8fa3', s: 1 }, { a: 3.3, c: '#f4fbf7', s: -1 }]);
      for (const k of koi) {
        k.a += dt * .22 * k.s * (1 + fx.fever);
        const rad = fx.R * (1.78 + .12 * Math.sin(t * .7 + k.a));
        fish(ctx, fx.cx + Math.cos(k.a) * rad, fx.cy + Math.sin(k.a) * rad * 1.15, k.a + k.s * Math.PI / 2, 13 + fx.R * .06, t, k.c);
      }
      for (const p of dots(st, 46)) {
        p.y -= dt * .008 * p.s; if (p.y < -.02) p.y = 1.02;
        ctx.fillStyle = `rgba(200,255,235,${.18 + .5 * fx.high * (.5 + .5 * Math.sin(t * 3 + p.p))})`;
        ctx.fillRect((p.x + Math.sin(t * .4 + p.p) * .02) * W, p.y * H, p.s, p.s);
      }
    },
  },

  // Chladni plate: sand shaken by the music settles on the still lines of a vibrating plate.
  // The plate changes its vibration pattern every sixteen beats and the sand flows to the new figure.
  sand: {
    name: 'Sand plate', pal: { bg: '#0f1016', bg2: '#2a2c38', accent: '#ffcb77', accent2: '#f2e2ba' },
    draw(ctx, W, H, t, dt, fx, st) {
      const g = ctx.createRadialGradient(fx.cx, fx.cy, 0, fx.cx, fx.cy, Math.max(W, H) * .8);
      g.addColorStop(0, '#23252f'); g.addColorStop(1, '#0b0c11'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const PAT = [[3, 5], [2, 7], [4, 6], [5, 7], [3, 8], [1, 6], [4, 9], [6, 7]];
      const [n, m] = PAT[cycle(st, fx, PAT.length, 16)];
      // The plate is a square a little taller than the screen, centred on the ring. Grains start inside the visible part.
      const P = Math.max(W, H) * .56, PI = Math.PI;
      if (!st.p || st.W !== W || st.H !== H) {
        st.W = W; st.H = H; st.p = new Float32Array(3200);
        const xa = (W / 2 - W * .5) / (2 * P) + .5 - W / (4 * P), xr = W / (2 * P), ya = .5 - H / (4 * P), yr = H / (2 * P);
        for (let i = 0; i < st.p.length; i += 2) { st.p[i] = Math.min(1, Math.max(0, xa + Math.random() * xr)); st.p[i + 1] = Math.min(1, Math.max(0, ya + Math.random() * yr)); }
      }
      const p = st.p, x0 = W / 2 - P, y0 = H / 2 - P, k = Math.min(1, dt * 60);
      const shake = (.003 + fx.bass * .02 + fx.flash * .012 + fx.fever * .008) * k, grit = .0022 * k, pull = .00022 * k;
      ctx.fillStyle = 'rgba(242,226,186,.8)';
      for (let i = 0; i < p.length; i += 2) {
        let x = p[i], y = p[i + 1];
        const cnx = Math.cos(n * PI * x), cmy = Math.cos(m * PI * y), cmx = Math.cos(m * PI * x), cny = Math.cos(n * PI * y);
        const f = cnx * cmy - cmx * cny, j = shake * Math.abs(f) + grit;
        // slide down the slope of f squared towards a still line, plus a random shake that is stronger where the plate moves more
        x += (Math.random() - .5) * j - pull * f * PI * (m * Math.sin(m * PI * x) * cny - n * Math.sin(n * PI * x) * cmy);
        y += (Math.random() - .5) * j - pull * f * PI * (n * cmx * Math.sin(n * PI * y) - m * cnx * Math.sin(m * PI * y));
        p[i] = x = x < 0 ? -x : x > 1 ? 2 - x : x; p[i + 1] = y = y < 0 ? -y : y > 1 ? 2 - y : y;
        ctx.fillRect(x0 + x * 2 * P, y0 + y * 2 * P, 1.8, 1.8);
      }
    },
  },

  // Oscilloscope: a Lissajous curve whose two frequencies sit at a musical interval
  // (3:2 is a fifth, 4:3 a fourth, 5:4 a major third, 2:1 an octave).
  scope: {
    name: 'Scope', pal: { bg: '#03100b', bg2: '#0c3a26', accent: '#7dffb0', accent2: '#ffd166' },
    draw(ctx, W, H, t, dt, fx, st) {
      sky(ctx, W, H, [[0, '#020b08'], [1, '#062217']]);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(125,255,176,.055)'; ctx.beginPath();
      for (let x = (fx.cx % 40); x < W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (let y = (fx.cy % 40); y < H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      const RATIO = [[3, 2], [4, 3], [5, 4], [2, 1], [5, 3], [3, 1]];
      const [a, b] = RATIO[cycle(st, fx, RATIO.length, 8)];
      const A = Math.min(W, H) * (.45 + fx.bass * .08), ph = t * .35;
      ctx.lineJoin = 'round';
      for (const [lw, al] of [[9, .07], [2, .5]]) {
        ctx.beginPath();
        for (let i = 0; i <= 360; i++) {
          const u = i / 360 * TAU, x = fx.cx + Math.sin(a * u + ph) * A, y = fx.cy + Math.sin(b * u) * A * 1.3;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.lineWidth = lw; ctx.strokeStyle = `rgba(125,255,176,${al * (.55 + fx.beat * .3 + fx.fever * .25)})`; ctx.stroke();
      }
      const sy = (t * 90) % (H + 120) - 60, sg = ctx.createLinearGradient(0, sy - 60, 0, sy);
      sg.addColorStop(0, 'rgba(125,255,176,0)'); sg.addColorStop(1, 'rgba(125,255,176,.06)');
      ctx.fillStyle = sg; ctx.fillRect(0, sy - 60, W, 60);
    },
  },

  // City at dusk. Every building is an equaliser bar: its windows light from the ground up with the music.
  sky: {
    name: 'Skyline', pal: { bg: '#140c33', bg2: '#8a3a6e', accent: '#ffb86b', accent2: '#ff5fa2' },
    draw(ctx, W, H, t, dt, fx, st) {
      sky(ctx, W, H, [[0, '#120a30'], [.45, '#472064'], [.76, '#b9426d'], [1, '#ff9a6b']]);
      for (const p of dots(st, 40)) { ctx.fillStyle = `rgba(255,255,255,${.2 + .3 * Math.sin(t * 1.3 + p.p) ** 2})`; ctx.fillRect(p.x * W, p.y * H * .45, p.s, p.s); }
      const mx = W * .8, my = H * .15, mg = ctx.createRadialGradient(mx, my, 0, mx, my, 70);
      mg.addColorStop(0, 'rgba(255,233,201,.5)'); mg.addColorStop(1, 'rgba(255,233,201,0)'); ctx.fillStyle = mg; ctx.fillRect(mx - 70, my - 70, 140, 140);
      ctx.fillStyle = '#ffe9c9'; ctx.beginPath(); ctx.arc(mx, my, 22, 0, TAU); ctx.fill();
      if (!st.L || st.W !== W) {
        st.W = W;
        st.L = [.44, .34, .24].map((hf, li) => {
          const b = []; let x = 0;
          while (x < W * 2) { const w = rand(26, 58) + li * 8; b.push({ x, w, h: H * hf * rand(.55, 1), band: 3 + Math.floor(rand(0, 90)) }); x += w + rand(2, 10); }
          return { b, span: x };
        });
      }
      const COL = ['#3b1d5e', '#271240', '#140a25'], SPEED = [3, 7, 14];
      st.L.forEach((layer, li) => {
        const off = (t * SPEED[li]) % layer.span;
        for (const b of layer.b) {
          let x = b.x - off; if (x + b.w < 0) x += layer.span; if (x > W) continue;
          const top = H - b.h; ctx.fillStyle = COL[li]; ctx.fillRect(x, top, b.w, b.h);
          if (!li) continue;
          const cols = Math.max(1, Math.floor((b.w - 8) / 9)), rows = Math.floor(b.h / 12), lit = Math.round(rows * (fx.freq[b.band] / 255) * (1 + fx.fever * .3));
          for (let r = 0; r < rows; r++) {
            ctx.fillStyle = r < lit ? (li === 2 ? 'rgba(255,208,140,.9)' : 'rgba(255,150,190,.5)') : 'rgba(255,255,255,.035)';
            for (let c = 0; c < cols; c++) ctx.fillRect(x + 5 + c * 9, H - 10 - r * 12, 5, 7);
          }
        }
      });
    },
  },

  // Midnight zone: jellyfish that pulse on the beat, light shafts and drifting marine snow.
  deep: {
    name: 'The deep', pal: { bg: '#020617', bg2: '#0b2a6b', accent: '#9db4ff', accent2: '#5ee7ff' },
    draw(ctx, W, H, t, dt, fx, st) {
      sky(ctx, W, H, [[0, '#051440'], [.5, '#030a26'], [1, '#01030c']]);
      for (let k = 0; k < 3; k++) {
        const x = W * (.2 + k * .3) + Math.sin(t * .2 + k * 2) * 30;
        ctx.beginPath(); ctx.moveTo(x - 20, 0); ctx.lineTo(x + 20, 0); ctx.lineTo(x + 130, H); ctx.lineTo(x - 70, H); ctx.closePath();
        ctx.fillStyle = `rgba(94,231,255,${.03 + fx.bass * .03})`; ctx.fill();
      }
      const J = st.j || (st.j = Array.from({ length: 7 }, (_, i) => ({ x: rand(.06, .94), y: Math.random(), s: rand(16, 36), p: rand(0, TAU), c: ['157,180,255', '94,231,255', '255,157,226'][i % 3] })));
      for (const j of J) {
        const pulse = Math.max(.5 + .5 * Math.sin(t * 1.6 + j.p), fx.beat);
        j.y -= dt * (.012 + pulse * .02) * (1 + fx.fever); if (j.y < -.15) { j.y = 1.12; j.x = rand(.06, .94); }
        const x = j.x * W + Math.sin(t * .5 + j.p) * 12, y = j.y * H, bw = j.s * (1 - .2 * pulse), bh = j.s * (.72 + .18 * pulse);
        ctx.strokeStyle = `rgba(${j.c},.34)`; ctx.lineWidth = 1.2;
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath(); ctx.moveTo(x + k * bw * .4, y);
          for (let s = 1; s <= 6; s++) ctx.lineTo(x + k * bw * .4 + Math.sin(t * 2 + j.p + s * .8 + k) * s * 1.6, y + s * j.s * .3);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.ellipse(x, y, bw, bh, 0, Math.PI, TAU);
        ctx.quadraticCurveTo(x + bw * .5, y + bh * .25, x, y + bh * .08); ctx.quadraticCurveTo(x - bw * .5, y + bh * .25, x - bw, y); ctx.closePath();
        ctx.fillStyle = `rgba(${j.c},${.16 + pulse * .12 + fx.flash * .2})`; ctx.fill();
        ctx.strokeStyle = `rgba(${j.c},.75)`; ctx.lineWidth = 1.4; ctx.stroke();
      }
      for (const p of dots(st, 44)) {
        p.y -= dt * .014 * p.s; if (p.y < -.02) p.y = 1.02;
        ctx.fillStyle = `rgba(220,235,255,${.12 + .3 * fx.high})`; ctx.fillRect((p.x + Math.sin(t * .3 + p.p) * .015) * W, p.y * H, p.s, p.s);
      }
    },
  },

  // Music of the spheres: planets whose orbit speeds sit at interval ratios
  // (unison, major third, fourth, fifth, octave), so they line up like a chord.
  orrery: {
    name: 'Orrery', pal: { bg: '#07040f', bg2: '#33204f', accent: '#ffcf6b', accent2: '#ff8fb1' },
    draw(ctx, W, H, t, dt, fx, st) {
      sky(ctx, W, H, [[0, '#07040f'], [1, '#1d1133']]);
      for (const p of dots(st, 90)) { ctx.fillStyle = `rgba(255,255,255,${.12 + .4 * Math.sin(t * 1.2 + p.p) ** 2})`; ctx.fillRect(p.x * W, p.y * H, p.s, p.s); }
      const RATIO = [1, 5 / 4, 4 / 3, 3 / 2, 2], TILT = -.35, ct = Math.cos(TILT), sn = Math.sin(TILT);
      RATIO.forEach((ratio, k) => {
        const rx = fx.R * (1.55 + k * .36), ry = rx * .42;
        ctx.beginPath(); ctx.ellipse(fx.cx, fx.cy, rx, ry, TILT, 0, TAU); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,207,107,.17)'; ctx.stroke();
        const a = t * .28 * ratio * (1 + fx.fever * .6) + k * 1.3, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
        const x = fx.cx + ex * ct - ey * sn, y = fx.cy + ex * sn + ey * ct, pr = 3 + k * .9 + fx.beat * 1.6, col = k % 2 ? '255,143,177' : '255,207,107';
        const pg = ctx.createRadialGradient(x, y, 0, x, y, pr * 4); pg.addColorStop(0, `rgba(${col},.45)`); pg.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = pg; ctx.fillRect(x - pr * 4, y - pr * 4, pr * 8, pr * 8);
        ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(x, y, pr, 0, TAU); ctx.fill();
      });
      const C = st.c || (st.c = []);
      if (fx.hitTick && fx.flash > .9 && C.length < 4) { const a = rand(.2, .9); C.push({ x: rand(-40, W * .5), y: rand(-30, H * .3), vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, life: 1 }); }
      for (let i = C.length - 1; i >= 0; i--) {
        const c = C[i]; c.x += c.vx * dt; c.y += c.vy * dt; c.life -= dt * .9; if (c.life <= 0) { C.splice(i, 1); continue; }
        const g = ctx.createLinearGradient(c.x, c.y, c.x - c.vx * .16, c.y - c.vy * .16);
        g.addColorStop(0, `rgba(255,240,210,${c.life})`); g.addColorStop(1, 'rgba(255,240,210,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x - c.vx * .16, c.y - c.vy * .16); ctx.stroke();
      }
    },
  },
};

RS.scenes = { list, util: { sky, cycle, dots, rand, fish, cur } };
})();
