// POWER ENGINE — hand-controlled particle super powers + body-motion particle painting.
//   ✋ palm   → energy ORB (particles orbit; swing your hand to fling them)
//   ✊ fist   → CHARGE (particles stream in) … open/release → BLAST shockwave + new suit
//   ☝️ point  → LIGHTNING BEAM from your fingertip
//   🤟 web    → THWIP web shot (handled by hook)
//   ✌️ peace  → change the comic LOOK (handled by hook)
//   👐 two open palms → PORTAL between your hands, size = hand distance

import { spiderAudio } from './audio.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const THEMES = [
  { id: 'auto', kind: 'streak', colors: null, g: 0 },
  { id: 'ember', kind: 'streak', colors: ['#ff9a00', '#ff3b00', '#ffd000'], g: -70 },
  { id: 'frost', kind: 'diamond', colors: ['#ffffff', '#9ae8ff', '#6aa8ff'], g: 25 },
  { id: 'pixel', kind: 'square', colors: ['#00f0ff', '#ff00aa', '#ffe600'], g: 0 },
  { id: 'star', kind: 'star', colors: ['#ffffff', '#ffe9a8', '#ff9ae8'], g: -15 },
  { id: 'web', kind: 'cross', colors: ['#ffffff', '#ff2a4b', '#00e5ff'], g: 0 },
];

function rayToEdge(x, y, dx, dy, w, h, margin = 10) {
  let t = 3000;
  if (dx > 0.001) t = Math.min(t, (w - margin - x) / dx);
  else if (dx < -0.001) t = Math.min(t, (margin - x) / dx);
  if (dy > 0.001) t = Math.min(t, (h - margin - y) / dy);
  else if (dy < -0.001) t = Math.min(t, (margin - y) / dy);
  return Math.max(60, t);
}

export class PowerEngine {
  constructor(isMobile, hooks = {}) {
    this.mobile = isMobile;
    this.hooks = hooks; // { web(hand), look(), blast(person,x,y,charge) }
    this.max = isMobile ? 800 : 1700;
    this.p = [];
    this.rings = [];
    this.attractors = [];
    this.beams = [];
    this.orbs = [];
    this.hs = new Map();
    this.themeIdx = 0;
    this.w = 1;
    this.h = 1;
    this.lastCrackle = 0;
  }

  get theme() {
    return THEMES[this.themeIdx];
  }
  cycleTheme() {
    this.themeIdx = (this.themeIdx + 1) % THEMES.length;
    return this.theme;
  }

  // ------------------------------------------------------------------ particles
  _colors(person) {
    const t = this.theme;
    if (t.colors) return t.colors;
    if (person) {
      const u = person.universe;
      return [u.accent, u.secondary || u.accent, u.emblem || u.accent];
    }
    return ['#ff2a4b', '#00e5ff', '#ffe14a'];
  }

  spawn(x, y, vx, vy, life, size, color, kind) {
    if (this.p.length >= this.max) return;
    this.p.push({ x, y, vx, vy, life, max: life, size, color, kind: kind || this.theme.kind, rot: rand(0, TAU), vr: rand(-5, 5) });
  }

  burst(x, y, n, speedMin, speedMax, colors, sizeMul = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(speedMin, speedMax);
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.5, 1.3), rand(2, 5) * sizeMul, colors[(Math.random() * colors.length) | 0]);
    }
  }

  addRing(x, y, r0, r1, color, dur = 700) {
    if (this.rings.length > 10) this.rings.shift();
    this.rings.push({ x, y, r0, r1, color, born: performance.now(), dur });
  }

  // ------------------------------------------------------------------ main update
  update(dt, now, hands, people, w, h, bass) {
    this.w = w;
    this.h = h;
    this.attractors.length = 0;
    this.beams.length = 0;
    this.orbs.length = 0;
    const theme = this.theme;
    const seen = new Set();

    // two-hand portal?
    const open = hands.filter((hd) => hd.gesture === 'palm' && hd.streak >= 3);
    let portalIds = null;
    if (open.length >= 2) {
      open.sort((a, b) => b.size - a.size);
      const A = open[0];
      const B = open[1];
      const d = Math.hypot(A.x - B.x, A.y - B.y);
      if (d > (A.size + B.size) * 0.9) {
        portalIds = new Set([A.id, B.id]);
        const cx = (A.x + B.x) / 2;
        const cy = (A.y + B.y) / 2;
        const r = d / 2;
        const col = this._colors(A.person || B.person);
        this.orbs.push({ x: cx, y: cy, r, col, portal: true });
        this.attractors.push({ x: cx, y: cy, k: 700, swirl: 520, r: r * 1.6 });
        const cnt = Math.min(10, Math.floor(dt * 600));
        for (let i = 0; i < cnt; i++) {
          const a = rand(0, TAU);
          this.spawn(cx + Math.cos(a) * r, cy + Math.sin(a) * r, -Math.sin(a) * 260, Math.cos(a) * 260, rand(0.6, 1.1), rand(2, 4.5), col[(Math.random() * 3) | 0]);
        }
      }
    }

    for (const hd of hands) {
      seen.add(hd.id);
      let s = this.hs.get(hd.id);
      if (!s) {
        s = { gesture: hd.gesture, x: hd.x, y: hd.y, vx: 0, vy: 0, charge: 0, lastWeb: 0, lastLook: 0, seen: now };
        this.hs.set(hd.id, s);
      }
      const ivx = (hd.x - s.x) / Math.max(dt, 0.008);
      const ivy = (hd.y - s.y) / Math.max(dt, 0.008);
      s.vx += (ivx - s.vx) * 0.35;
      s.vy += (ivy - s.vy) * 0.35;
      s.x = hd.x;
      s.y = hd.y;
      s.seen = now;
      const prev = s.gesture;
      s.gesture = hd.gesture;
      const col = this._colors(hd.person);
      const c = hd.pts[9];
      const stable = hd.streak >= 3;
      const inPortal = portalIds && portalIds.has(hd.id);

      // --- fist release → BLAST
      if (prev === 'fist' && hd.gesture !== 'fist' && s.charge > 0.35) {
        const ch = clamp(s.charge / 1.3, 0.25, 1);
        const n = Math.floor(120 + ch * 260);
        this.burst(c.x, c.y, n, 260, 520 + ch * 900, col, 1.2);
        this.addRing(c.x, c.y, hd.size * 0.5, hd.size * (4 + ch * 5), col[0], 650);
        this.addRing(c.x, c.y, hd.size * 0.3, hd.size * (3 + ch * 3.5), '#ffffff', 520);
        spiderAudio.playBoom?.(ch);
        this.hooks.blast?.(hd.person, c.x, c.y, ch);
      }
      if (hd.gesture !== 'fist') s.charge = Math.max(0, s.charge - dt * 2);

      if (inPortal) continue;

      if (hd.gesture === 'palm' && stable) {
        const r = hd.size * 0.9;
        this.orbs.push({ x: c.x, y: c.y, r, col, portal: false });
        this.attractors.push({ x: c.x, y: c.y, k: 900, swirl: 420, r: r * 2.6, keepOut: r * 0.55 });
        const cnt = Math.floor(clamp(dt * (260 + bass * 500), 1, 14));
        for (let i = 0; i < cnt; i++) {
          const a = rand(0, TAU);
          const rr = r * rand(1.1, 1.9);
          this.spawn(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr, -Math.sin(a) * 240 + s.vx * 0.5, Math.cos(a) * 240 + s.vy * 0.5, rand(0.7, 1.4), rand(2, 4.5), col[(Math.random() * 3) | 0]);
        }
      } else if (hd.gesture === 'fist') {
        s.charge = Math.min(1.5, s.charge + dt);
        const R = Math.max(w, h) * 0.32;
        this.orbs.push({ x: c.x, y: c.y, r: hd.size * (0.45 + s.charge * 0.7) * (1 + Math.sin(now / 55) * 0.05), col, portal: false, charging: true });
        this.attractors.push({ x: c.x, y: c.y, k: 1500, swirl: 120, r: R });
        const cnt = Math.floor(clamp(dt * 380, 1, 12));
        for (let i = 0; i < cnt; i++) {
          const a = rand(0, TAU);
          const rr = R * rand(0.5, 1);
          this.spawn(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr, 0, 0, rand(0.6, 1.1), rand(2, 4), col[(Math.random() * 3) | 0]);
        }
      } else if (hd.gesture === 'point' && stable) {
        const tip = hd.pts[8];
        const base = hd.pts[5];
        let dx = tip.x - base.x;
        let dy = tip.y - base.y;
        const L = Math.hypot(dx, dy) || 1;
        dx /= L;
        dy /= L;
        const len = rayToEdge(tip.x, tip.y, dx, dy, w, h);
        this.beams.push({ x0: tip.x, y0: tip.y, dx, dy, len, col, size: hd.size });
        const cnt = Math.floor(clamp(dt * 180, 1, 7));
        for (let i = 0; i < cnt; i++) {
          const t = rand(0, 1) < 0.5 ? rand(0, len) : len;
          const a = rand(0, TAU);
          this.spawn(tip.x + dx * t, tip.y + dy * t, Math.cos(a) * rand(80, 260), Math.sin(a) * rand(80, 260), rand(0.25, 0.6), rand(1.5, 3.5), col[(Math.random() * 3) | 0]);
        }
        if (now - this.lastCrackle > 420) {
          this.lastCrackle = now;
          spiderAudio.playGlitch?.();
        }
      } else if (hd.gesture === 'web' && stable && now - s.lastWeb > 750) {
        s.lastWeb = now;
        this.hooks.web?.(hd);
      } else if (hd.gesture === 'peace' && hd.streak >= 4 && now - s.lastLook > 1800) {
        s.lastLook = now;
        this.hooks.look?.(hd);
        this.burst(c.x, c.y, 60, 120, 420, col, 1);
      }
    }
    for (const [id, st] of this.hs) if (!seen.has(id) && now - st.seen > 700) this.hs.delete(id);

    // body-motion painting: moving limbs shed particles (no ambient clutter)
    for (const person of people) {
      if (!person.pose) continue;
      const prevPos = person._pp || (person._pp = {});
      const col = this._colors(person);
      for (const i of [0, 15, 16, 13, 14, 27, 28]) {
        const lm = person.pose[i];
        if (lm.visibility !== undefined && lm.visibility < 0.45) continue;
        const x = lm.x * w;
        const y = lm.y * h;
        const pv = prevPos[i];
        prevPos[i] = { x, y };
        if (!pv) continue;
        // pose coords are in raw camera space; main passes mirrored via person.mx
        const sp = Math.hypot(x - pv.x, y - pv.y);
        if (sp < 7) continue;
        const cnt = Math.min(5, Math.floor(sp * 0.12));
        const sx = person.mirrorX ? w - x : x;
        for (let k = 0; k < cnt; k++) {
          this.spawn(sx + rand(-6, 6), y + rand(-6, 6), rand(-60, 60) + (sx - (person.mirrorX ? w - pv.x : pv.x)) * 6, rand(-60, 40) + (y - pv.y) * 6, rand(0.4, 0.9), rand(2, 4.5), col[(Math.random() * 3) | 0]);
        }
      }
    }

    // beat bursts from the people (music-driven, restrained)
    // (called by main via burstFromPeople on beat)

    // integrate
    const drag = Math.pow(0.986, dt * 60);
    const g = theme.g;
    for (const q of this.p) {
      q.life -= dt;
      for (const a of this.attractors) {
        const dx = a.x - q.x;
        const dy = a.y - q.y;
        const d = Math.hypot(dx, dy);
        if (d < a.r && d > 2) {
          const f = (1 - d / a.r) * a.k * dt;
          let nx = dx / d;
          let ny = dy / d;
          if (a.keepOut && d < a.keepOut) {
            nx = -nx;
            ny = -ny;
          }
          q.vx += nx * f + -ny * a.swirl * dt * (1 - d / a.r);
          q.vy += ny * f + nx * a.swirl * dt * (1 - d / a.r);
        }
      }
      q.vy += g * dt;
      q.vx *= drag;
      q.vy *= drag;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.vr * dt;
    }
    this.p = this.p.filter((q) => q.life > 0 && q.x > -80 && q.x < w + 80 && q.y > -80 && q.y < h + 80);
  }

  burstFromPeople(people, w, h, mirror, strength = 1) {
    for (const p of people) {
      if (!p.pose) continue;
      const a = p.pose[11];
      const b = p.pose[12];
      const cx = ((mirror ? 1 - a.x : a.x) + (mirror ? 1 - b.x : b.x)) * 0.5 * w;
      const cy = (a.y + b.y) * 0.5 * h;
      const size = Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
      const col = this._colors(p);
      this.burst(cx, cy, Math.floor(26 * strength), 120, 360, col, 0.9);
      this.addRing(cx, cy, size * 0.4, size * 2.4, col[0], 800);
    }
  }

  // ------------------------------------------------------------------ drawing
  draw(ctx, now, bass) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // rings
    this.rings = this.rings.filter((r) => now - r.born < r.dur);
    for (const r of this.rings) {
      const t = clamp((now - r.born) / r.dur, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(2, (1 - t) * 10);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, TAU);
      ctx.stroke();
    }

    // orbs / portals
    for (const o of this.orbs) {
      const grd = ctx.createRadialGradient(o.x, o.y, o.r * 0.05, o.x, o.y, o.r * 1.15);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(0.25, o.col[0]);
      grd.addColorStop(0.7, `${o.col[1]}66`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = o.portal ? 0.55 : 0.95;
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 1.15 * (1 + bass * 0.1), 0, TAU);
      ctx.fill();
      this._webRing(ctx, o.x, o.y, o.r * (o.portal ? 1 : 1.05), o.col[0], o.col[1], now, o.portal ? 0.95 : 0.8);
    }

    // beams
    for (const b of this.beams) {
      const segs = Math.max(6, Math.floor(b.len / 26));
      const seed = Math.floor(now / 55);
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * b.len;
        const amp = i === 0 || i === segs ? 0 : 13 * (0.6 + 0.4 * Math.sin(seed + i * 1.7));
        const off = (Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453 % 1) * amp * 2 - amp;
        pts.push([b.x0 + b.dx * t - b.dy * off, b.y0 + b.dy * t + b.dx * off]);
      }
      const path = () => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      };
      ctx.lineJoin = 'miter';
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = b.col[0];
      ctx.lineWidth = 22;
      path();
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = b.col[1];
      ctx.lineWidth = 6;
      path();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      path();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x0, b.y0, 9, 0, TAU);
      ctx.fill();
    }

    // particles
    for (const q of this.p) {
      const a = clamp((q.life / q.max) * 1.6, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      ctx.strokeStyle = q.color;
      const s = q.size;
      switch (q.kind) {
        case 'square':
          ctx.fillRect(q.x - s, q.y - s, s * 2, s * 2);
          break;
        case 'diamond':
          ctx.save();
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot);
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.8);
          ctx.lineTo(s, 0);
          ctx.lineTo(0, s * 1.8);
          ctx.lineTo(-s, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        case 'star':
          ctx.save();
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot * 0.4);
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const r = k % 2 === 0 ? s * 2.2 : s * 0.7;
            const an = (k / 8) * TAU;
            k === 0 ? ctx.moveTo(Math.cos(an) * r, Math.sin(an) * r) : ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        case 'cross':
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(q.x - s * 1.6, q.y);
          ctx.lineTo(q.x + s * 1.6, q.y);
          ctx.moveTo(q.x, q.y - s * 1.6);
          ctx.lineTo(q.x, q.y + s * 1.6);
          ctx.stroke();
          break;
        default: {
          ctx.lineWidth = Math.max(1.4, s * 0.9);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(q.x - q.vx * 0.045, q.y - q.vy * 0.045);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  _webRing(ctx, x, y, r, c1, c2, time, alpha) {
    if (r < 6) return;
    const t = Math.floor(time / 55) * 0.055;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.7);
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.strokeStyle = c1;
    ctx.lineWidth = Math.max(1.5, r * 0.025);
    const spokes = 10;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.14, Math.sin(a) * r * 0.14);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    for (const f of [0.36, 0.62, 0.84]) {
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a0 = (i / spokes) * TAU;
        const a1 = ((i + 1) / spokes) * TAU;
        const mx = Math.cos((a0 + a1) / 2) * r * f * 0.88;
        const my = Math.sin((a0 + a1) / 2) * r * f * 0.88;
        if (i === 0) ctx.moveTo(Math.cos(a0) * r * f, Math.sin(a0) * r * f);
        ctx.quadraticCurveTo(mx, my, Math.cos(a1) * r * f, Math.sin(a1) * r * f);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = c2;
    ctx.lineWidth = Math.max(2.5, r * 0.06);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}
