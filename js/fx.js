// AURA FX: body-tracked particles, echo trails, spider web rings, wings,
// background web grid and pixel-mosaic glitch bursts. All additive, all procedural.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const hash = (n) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

const KIND_BY_AURA = {
  fire: 'fire',
  ice: 'shard',
  ink: 'bolt',
  doodles: 'bolt',
  punk: 'bolt',
  cosmic: 'star',
  glitch: 'square',
  pixel: 'square',
  cyber: 'streak',
  gold: 'spark',
  watercolor: 'blob',
  sense: 'spark',
};

function pt(lm, w, h, mirror) {
  return { x: (mirror ? 1 - lm.x : lm.x) * w, y: lm.y * h };
}

export class AuraFX {
  constructor(isMobile) {
    this.mobile = isMobile;
    this.max = isMobile ? 190 : 520;
    this.p = [];
    this.rings = [];
    this.trail = document.createElement('canvas');
    this.tctx = this.trail.getContext('2d');
    this.trailTick = 0;
  }

  // ------------------------------------------------------------ particles
  _spawn(kind, x, y, speed, cols, fw) {
    if (this.p.length >= this.max) return;
    const color = cols[(Math.random() * cols.length) | 0];
    const base = { x, y, color, kind, rot: rand(0, TAU), vr: rand(-4, 4), life: 1, max: 1, size: 3, vx: 0, vy: 0, g: 0 };
    switch (kind) {
      case 'fire':
        Object.assign(base, { vx: rand(-30, 30), vy: -rand(90, 220), size: rand(3, 8) * (fw / 90), max: rand(0.5, 1.0) });
        base.color = ['#ff9a00', '#ff3b00', '#ffd000', color][(Math.random() * 4) | 0];
        break;
      case 'shard':
        Object.assign(base, { vx: rand(-25, 25), vy: rand(10, 70), size: rand(4, 10) * (fw / 90), max: rand(1, 1.8) });
        base.color = ['#ffffff', '#9ae8ff', color][(Math.random() * 3) | 0];
        break;
      case 'bolt':
        Object.assign(base, { vx: rand(-60, 60), vy: rand(-60, 40), size: rand(8, 18) * (fw / 90), max: rand(0.35, 0.7) });
        base.color = ['#ffffff', color, '#fffbe6'][(Math.random() * 3) | 0];
        break;
      case 'star':
        Object.assign(base, { vx: rand(-20, 20), vy: rand(-40, 10), size: rand(4, 11) * (fw / 90), max: rand(0.9, 1.6) });
        base.color = ['#ffffff', color, '#ffe9a8'][(Math.random() * 3) | 0];
        break;
      case 'square':
        Object.assign(base, { vx: rand(-70, 70), vy: rand(-70, 70), size: rand(4, 14) * (fw / 90), max: rand(0.3, 0.7) });
        base.color = ['#00f0ff', '#ff00aa', color][(Math.random() * 3) | 0];
        break;
      case 'streak':
        Object.assign(base, { y: y - rand(0, 120), vx: 0, vy: rand(260, 480), size: rand(22, 64) * (fw / 90), max: rand(0.7, 1.2) });
        break;
      case 'blob':
        Object.assign(base, { vx: rand(-25, 25), vy: rand(-45, -5), size: rand(10, 26) * (fw / 90), max: rand(0.8, 1.4) });
        base.color = ['#ff4fd8', '#00f0ff', color][(Math.random() * 3) | 0];
        break;
      default:
        Object.assign(base, { vx: rand(-45, 45), vy: rand(-90, -15), size: rand(2, 5) * (fw / 90), max: rand(0.6, 1.2) });
    }
    base.life = base.max;
    base.vx += (Math.random() - 0.5) * speed * 2;
    base.vy += (Math.random() - 0.5) * speed * 2;
    this.p.push(base);
  }

  emitFromPerson(person, w, h, mirror, bass) {
    const u = person.universe;
    const kind = KIND_BY_AURA[u.auraStyle] || 'spark';
    const cols = [u.accent, u.secondary || u.accent, u.emblem || u.accent];
    const prev = person._prev || (person._prev = {});
    const fw = person.faceWidth || 80;
    const list = [];
    if (person.pose) {
      for (const i of JOINTS) {
        const lm = person.pose[i];
        if (lm.visibility !== undefined && lm.visibility < 0.4) continue;
        list.push([i, pt(lm, w, h, mirror)]);
      }
    } else {
      list.push([0, person.headCenter]);
    }
    for (const [i, p] of list) {
      const pv = prev[i];
      const sp = pv ? Math.hypot(p.x - pv.x, p.y - pv.y) : 0;
      prev[i] = { x: p.x, y: p.y };
      const n = 0.16 + Math.min(sp * 0.03, 2.2) + bass * 0.9;
      let count = Math.floor(n);
      if (Math.random() < n - count) count++;
      for (let k = 0; k < count; k++) this._spawn(kind, p.x + rand(-8, 8), p.y + rand(-8, 8), Math.min(sp, 40), cols, fw);
    }
  }

  update(dt) {
    for (const q of this.p) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.vr * dt;
    }
    this.p = this.p.filter((q) => q.life > 0);
  }

  drawParticles(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const q of this.p) {
      const a = Math.max(0, Math.min(1, (q.life / q.max) * 1.5));
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      ctx.strokeStyle = q.color;
      const s = q.size;
      switch (q.kind) {
        case 'square':
          ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
          break;
        case 'streak':
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(q.x, q.y - s);
          ctx.stroke();
          break;
        case 'blob':
          ctx.globalAlpha = a * 0.35;
          ctx.beginPath();
          ctx.arc(q.x, q.y, s, 0, TAU);
          ctx.fill();
          break;
        case 'shard':
          ctx.save();
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot);
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.45, 0);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.45, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        case 'star':
          ctx.save();
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot * 0.3);
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const r = k % 2 === 0 ? s : s * 0.28;
            const an = (k / 8) * TAU;
            const px = Math.cos(an) * r;
            const py = Math.sin(an) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        case 'bolt':
          ctx.save();
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot);
          ctx.lineWidth = 2.6;
          ctx.lineJoin = 'miter';
          ctx.beginPath();
          ctx.moveTo(-s * 0.5, -s * 0.2);
          ctx.lineTo(-s * 0.1, -s * 0.1);
          ctx.lineTo(-s * 0.2, s * 0.15);
          ctx.lineTo(s * 0.2, 0);
          ctx.lineTo(s * 0.1, s * 0.25);
          ctx.lineTo(s * 0.5, s * 0.1);
          ctx.stroke();
          ctx.restore();
          break;
        default:
          ctx.beginPath();
          ctx.arc(q.x, q.y, s * 0.6, 0, TAU);
          ctx.fill();
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ web rings
  spawnRing(x, y, r0, r1, c1, c2, dur = 900) {
    if (this.rings.length > 14) this.rings.shift();
    this.rings.push({ x, y, r0, r1, c1, c2, born: performance.now(), dur });
  }

  drawRings(ctx, now) {
    this.rings = this.rings.filter((r) => now - r.born < r.dur);
    for (const r of this.rings) {
      const t = (now - r.born) / r.dur;
      const e = 1 - Math.pow(1 - t, 3);
      const rad = r.r0 + (r.r1 - r.r0) * e;
      this.drawWebRing(ctx, r.x, r.y, rad, r.c1, r.c2, now, (1 - t) * 0.95, 1);
    }
  }

  /** A glowing spider-web ring (spokes + sagging web rings + orbiting sparks). */
  drawWebRing(ctx, x, y, r, c1, c2, time, alpha = 1, spin = 1) {
    if (r < 6) return;
    const t = Math.floor(time / 55) * 0.055 * spin; // "animated on 2s" stepping
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;

    const glow = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.25);
    glow.addColorStop(0, 'rgba(0,0,0,0)');
    glow.addColorStop(0.7, `${c1}55`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, TAU);
    ctx.fill();

    ctx.rotate(t * 0.7);
    const spokes = 10;
    ctx.lineCap = 'round';
    ctx.strokeStyle = c1;
    ctx.shadowColor = c1;
    ctx.shadowBlur = 14;
    ctx.lineWidth = Math.max(1.5, r * 0.028);
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.14, Math.sin(a) * r * 0.14);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    for (const f of [0.34, 0.58, 0.8]) {
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a0 = (i / spokes) * TAU;
        const a1 = ((i + 1) / spokes) * TAU;
        const x0 = Math.cos(a0) * r * f;
        const y0 = Math.sin(a0) * r * f;
        const x1 = Math.cos(a1) * r * f;
        const y1 = Math.sin(a1) * r * f;
        const mx = Math.cos((a0 + a1) / 2) * r * f * 0.88;
        const my = Math.sin((a0 + a1) / 2) * r * f * 0.88;
        if (i === 0) ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(mx, my, x1, y1);
      }
      ctx.stroke();
    }
    // outer bold ring
    ctx.strokeStyle = c2;
    ctx.shadowColor = c2;
    ctx.lineWidth = Math.max(2.5, r * 0.06);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();

    // orbiting sparks
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - t * 1.6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(2, r * 0.035), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ background web grid
  drawWebGrid(ctx, cx, cy, size, color, bass, time) {
    const t = Math.floor(time / 90);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.1 + bass * 0.35;
    ctx.lineWidth = 1.5;
    const spokes = 14;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TAU + t * 0.006;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * size * 0.5, cy + Math.sin(a) * size * 0.5);
      ctx.lineTo(cx + Math.cos(a) * size * 2.6, cy + Math.sin(a) * size * 2.6);
      ctx.stroke();
    }
    for (const f of [0.9, 1.35, 1.9, 2.5]) {
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a0 = (i / spokes) * TAU + t * 0.006;
        const a1 = ((i + 1) / spokes) * TAU + t * 0.006;
        const r = size * f * (1 + bass * 0.06);
        const mx = cx + Math.cos((a0 + a1) / 2) * r * 0.9;
        const my = cy + Math.sin((a0 + a1) / 2) * r * 0.9;
        if (i === 0) ctx.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
        ctx.quadraticCurveTo(mx, my, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ pixel mosaic glitch burst
  drawPixelBurst(ctx, tiny, w, h, cx, cy, r, time, cA, cB) {
    if (!tiny) return;
    const seed = Math.floor(time / 110);
    const tw = tiny.width;
    const th = tiny.height;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < 22; i++) {
      const hs = hash(seed * 31 + i);
      const a = hash(seed * 17 + i * 3) * TAU;
      const d = r * (0.95 + hash(seed + i * 7) * 1.1);
      const bw = 24 + hash(i * 5 + seed) * 54;
      const bh = 14 + hash(i * 9 + seed) * 34;
      const bx = cx + Math.cos(a) * d - bw / 2;
      const by = cy + Math.sin(a) * d - bh / 2;
      if (bx < -bw || by < -bh || bx > w || by > h) continue;
      const ox = (hs - 0.5) * 0.12;
      const sx = Math.max(0, Math.min(tw - 4, ((bx / w) + ox) * tw));
      const sy = Math.max(0, Math.min(th - 3, (by / h) * th));
      ctx.globalAlpha = 0.85;
      ctx.drawImage(tiny, sx, sy, 4 + hs * 6, 3 + hs * 4, bx, by, bw, bh);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = hs > 0.5 ? cA : cB;
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ wings (back-layer)
  drawWings(ctx, person, w, h, mirror, time) {
    const pose = person.pose;
    if (!pose) return;
    let a = pt(pose[11], w, h, mirror);
    let b = pt(pose[12], w, h, mirror);
    if (a.x > b.x) [a, b] = [b, a];
    const sd = Math.hypot(b.x - a.x, b.y - a.y);
    if (sd < 24) return;
    const u = person.universe;
    const wl = pt(pose[15], w, h, mirror);
    const wr = pt(pose[16], w, h, mirror);
    const up = Math.max(0, Math.min(1, (Math.min(a.y, b.y) - Math.min(wl.y, wr.y)) / (sd * 1.4)));
    const flap = Math.sin(time / 380 + person.id) * 0.06;
    const spread = 0.8 + up * 0.35 + flap;

    for (const side of [-1, 1]) {
      const o = side === -1 ? a : b;
      const tips = [];
      for (let k = 0; k < 4; k++) {
        const ang = -Math.PI / 2 + side * (0.38 + k * 0.5) * spread;
        const len = sd * (3.3 - k * 0.45);
        tips.push({ x: o.x + Math.cos(ang) * len, y: o.y + Math.sin(ang) * len, ang });
      }
      // membrane
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(tips[0].x, tips[0].y);
      for (let k = 1; k < tips.length; k++) {
        const p0 = tips[k - 1];
        const p1 = tips[k];
        const mx = (p0.x + p1.x) / 2 + (o.x - (p0.x + p1.x) / 2) * 0.28;
        const my = (p0.y + p1.y) / 2 + (o.y - (p0.y + p1.y) / 2) * 0.28;
        ctx.quadraticCurveTo(mx, my, p1.x, p1.y);
      }
      ctx.closePath();
      const g = ctx.createRadialGradient(o.x, o.y, sd * 0.2, o.x, o.y, sd * 3.4);
      g.addColorStop(0, u.accent);
      g.addColorStop(1, '#3a0510');
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
      // ribs
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#09080f';
      ctx.lineWidth = Math.max(4, sd * 0.1);
      for (const tp of tips) {
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        const cxp = o.x + (tp.x - o.x) * 0.5 + Math.cos(tp.ang + Math.PI / 2) * sd * 0.35 * side;
        const cyp = o.y + (tp.y - o.y) * 0.5 + Math.sin(tp.ang + Math.PI / 2) * sd * 0.35 * side;
        ctx.quadraticCurveTo(cxp, cyp, tp.x, tp.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------ echo trail
  updateTrail(tint, w, h, mirrorNow) {
    const tw = Math.max(2, Math.floor(w / (this.mobile ? 3 : 2)));
    const th = Math.max(2, Math.floor(h / (this.mobile ? 3 : 2)));
    if (this.trail.width !== tw || this.trail.height !== th) {
      this.trail.width = tw;
      this.trail.height = th;
    }
    const c = this.tctx;
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = 'rgba(0,0,0,0.13)';
    c.fillRect(0, 0, tw, th);
    this.trailTick++;
    if (tint && this.trailTick % 3 === 0) {
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.6;
      c.drawImage(tint, 0, 0, tw, th);
      c.globalAlpha = 1;
    }
    void mirrorNow;
  }

  drawTrail(ctx, w, h, bass) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 + bass * 0.4;
    ctx.drawImage(this.trail, 0, -8, w, h);
    ctx.restore();
  }
}
