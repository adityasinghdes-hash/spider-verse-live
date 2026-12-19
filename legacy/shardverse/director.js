// DIRECTOR — turns hand gestures, frame windows, and music beats into smooth GPU uniforms + particles.

import { spiderAudio } from './audio.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

export class Director {
  constructor(renderer, frames) {
    this.r = renderer;
    this.frames = frames;
    this.maxP = renderer ? renderer.partMax : 1200;
    this.particles = [];

    this.hue = 0.0;
    this.targetHue = 0.0;
    this.flash = 0.0;
    this.smear = [0, 0];

    this.cracks = []; // { x, y, age, amp, dur }
    this.shocks = []; // { x, y, radius, amp }
    this.handState = new Map();
    this.lastPaletteAt = 0;

    // Pre-allocated uniform arrays (zero GC per frame)
    this.state = {
      time: 0,
      bass: 0,
      mirror: true,
      hue: 0,
      smear: [0, 0],
      decay: 0.91,
      inject: 0.65,
      flash: 0,
      crack: new Float32Array(8),
      shock: new Float32Array(12),
      orb: new Float32Array(8),
      frame: new Float32Array(8),
      fp: new Float32Array(2),
      beam: new Float32Array(8),
      beamA: new Float32Array(2),
      partData: renderer ? renderer.partData : new Float32Array(0),
      partCount: 0,
    };

    frames.onOpen = (f) => {
      spiderAudio.playPortal();
      const cx = f.x + f.w * 0.5;
      const cy = f.y + f.h * 0.5;
      this.burst(cx, cy, 45, 90, 260);
    };
  }

  shiftPalette() {
    this.targetHue = (this.targetHue + 0.19) % 1.0;
    this.flash = Math.max(this.flash, 0.35);
    spiderAudio.playSpiderSense();
  }

  spawnCrack(nx, ny, strength = 1.0) {
    if (this.cracks.length >= 2) this.cracks.shift();
    this.cracks.push({ x: clamp(nx, 0.05, 0.95), y: clamp(ny, 0.05, 0.95), age: 0, amp: strength, dur: 4.5 });
    this.flash = Math.max(this.flash, 0.45 * strength);
    spiderAudio.playBoom?.(0.65 * strength);
  }

  spawnShock(nx, ny, strength = 1.0) {
    if (this.shocks.length >= 3) this.shocks.shift();
    this.shocks.push({ x: clamp(nx, 0.02, 0.98), y: clamp(ny, 0.02, 0.98), radius: 0.02, amp: strength });
    this.flash = Math.max(this.flash, 0.6 * strength);
  }

  shatter(nx, ny, w, h, strength = 1.0) {
    this.spawnCrack(nx, ny, strength);
    this.spawnShock(nx, ny, strength);
    this.burst(nx * w, ny * h, Math.floor(140 * strength), 180, 620);
  }

  spawnParticle(x, y, vx, vy, size, hue, life) {
    if (this.particles.length >= this.maxP) return;
    this.particles.push({ x, y, vx, vy, size, hue, life, max: life });
  }

  burst(x, y, count, minS, maxS) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const s = rand(minS, maxS);
      this.spawnParticle(
        x,
        y,
        Math.cos(a) * s,
        Math.sin(a) * s,
        rand(4, 12),
        (this.hue + rand(-0.15, 0.25) + 1) % 1,
        rand(0.45, 1.15)
      );
    }
  }

  update(dt, now, hands, w, h, bass, mirror) {
    const S = this.state;
    S.time = now * 0.001;
    S.bass = bass;
    S.mirror = mirror;

    // Smooth hue glide
    let dh = this.targetHue - this.hue;
    if (dh > 0.5) dh -= 1;
    if (dh < -0.5) dh += 1;
    this.hue = (this.hue + dh * Math.min(1, dt * 4) + 1) % 1;
    S.hue = this.hue;

    this.flash = Math.max(0, this.flash - dt * 2.2);
    S.flash = this.flash;

    // Reset per-frame slots
    S.orb.fill(0);
    S.beam.fill(0);
    S.beamA.fill(0);

    let orbIdx = 0;
    let beamIdx = 0;
    let targetSmearX = 0;
    let targetSmearY = 0;
    let sweeping = false;
    const attractors = [];
    const seen = new Set();

    for (const hd of hands) {
      if (hd.gesture === 'frame') continue;
      seen.add(hd.id);
      let hs = this.handState.get(hd.id);
      if (!hs) {
        hs = { gesture: hd.gesture, x: hd.x, y: hd.y, vx: 0, vy: 0, charge: 0, lastCrack: 0, seen: now };
        this.handState.set(hd.id, hs);
      }

      const ivx = (hd.x - hs.x) / Math.max(dt, 0.008);
      const ivy = (hd.y - hs.y) / Math.max(dt, 0.008);
      hs.vx += (ivx - hs.vx) * 0.32;
      hs.vy += (ivy - hs.vy) * 0.32;
      hs.x = hd.x;
      hs.y = hd.y;
      hs.seen = now;
      const prevG = hs.gesture;
      hs.gesture = hd.gesture;

      const cx = hd.pts[9].x;
      const cy = hd.pts[9].y;
      const nx = cx / w;
      const ny = cy / h;
      const stable = hd.streak >= 3;

      // Fist release → SHATTER BLAST!
      if (prevG === 'fist' && hd.gesture !== 'fist' && hs.charge > 0.32) {
        const power = clamp(hs.charge / 1.1, 0.45, 1.0);
        this.shatter(nx, ny, w, h, power);
        hs.charge = 0;
      }
      if (hd.gesture !== 'fist') {
        hs.charge = Math.max(0, hs.charge - dt * 2.5);
      }

      if (hd.gesture === 'palm' && stable) {
        // Lens Orb + sweep to smear trails
        const speed = Math.hypot(hs.vx, hs.vy);
        if (speed > 260) {
          sweeping = true;
          targetSmearX += clamp(hs.vx / w, -0.04, 0.04) * 0.35;
          targetSmearY += clamp(hs.vy / h, -0.04, 0.04) * 0.35;
        }
        if (orbIdx < 2) {
          const r = clamp((hd.size / h) * 1.45, 0.06, 0.22);
          S.orb[orbIdx * 4 + 0] = nx;
          S.orb[orbIdx * 4 + 1] = ny;
          S.orb[orbIdx * 4 + 2] = r;
          S.orb[orbIdx * 4 + 3] = 1.0;
          orbIdx++;
        }
        attractors.push({ x: cx, y: cy, r: hd.size * 3.2, pull: 900, swirl: 480 });
        for (let k = 0; k < 5; k++) {
          const a = rand(0, TAU);
          const rr = hd.size * rand(0.9, 1.8);
          this.spawnParticle(
            cx + Math.cos(a) * rr,
            cy + Math.sin(a) * rr,
            -Math.sin(a) * 180 + hs.vx * 0.35,
            Math.cos(a) * 180 + hs.vy * 0.35,
            rand(4, 10),
            (this.hue + rand(0, 0.3)) % 1,
            rand(0.45, 0.95)
          );
        }
      } else if (hd.gesture === 'fist') {
        // Charging core
        hs.charge = Math.min(1.3, hs.charge + dt);
        if (orbIdx < 2) {
          const r = clamp((hd.size / h) * (0.65 + hs.charge * 0.85), 0.04, 0.24);
          S.orb[orbIdx * 4 + 0] = nx;
          S.orb[orbIdx * 4 + 1] = ny;
          S.orb[orbIdx * 4 + 2] = r;
          S.orb[orbIdx * 4 + 3] = 0.65 + hs.charge * 0.35;
          orbIdx++;
        }
        attractors.push({ x: cx, y: cy, r: Math.max(w, h) * 0.34, pull: 1650, swirl: 160 });
        for (let k = 0; k < 6; k++) {
          const a = rand(0, TAU);
          const rr = Math.min(w, h) * rand(0.14, 0.32);
          this.spawnParticle(
            cx + Math.cos(a) * rr,
            cy + Math.sin(a) * rr,
            0,
            0,
            rand(4, 9),
            (this.hue + 0.5 + rand(-0.1, 0.1)) % 1,
            rand(0.4, 0.8)
          );
        }
      } else if (hd.gesture === 'point' && stable) {
        // Prismatic lightning beam + glass crack at fingertip
        const tip = hd.pts[8];
        const base = hd.pts[5];
        const dx = tip.x - base.x;
        const dy = tip.y - base.y;
        const len = Math.hypot(dx, dy) || 1;
        if (beamIdx < 2) {
          S.beam[beamIdx * 4 + 0] = tip.x / w;
          S.beam[beamIdx * 4 + 1] = tip.y / h;
          S.beam[beamIdx * 4 + 2] = dx / len;
          S.beam[beamIdx * 4 + 3] = dy / len;
          S.beamA[beamIdx] = 1.0;
          beamIdx++;
        }
        if (now - hs.lastCrack > 1400) {
          hs.lastCrack = now;
          this.spawnCrack(tip.x / w, tip.y / h, 0.85);
          this.burst(tip.x, tip.y, 45, 100, 340);
        }
        for (let k = 0; k < 3; k++) {
          this.spawnParticle(
            tip.x,
            tip.y,
            (dx / len) * rand(220, 560) + rand(-80, 80),
            (dy / len) * rand(220, 560) + rand(-80, 80),
            rand(4, 9),
            (this.hue + rand(0, 0.25)) % 1,
            rand(0.3, 0.65)
          );
        }
      } else if (hd.gesture === 'peace' && hd.streak >= 4 && now - this.lastPaletteAt > 1600) {
        this.lastPaletteAt = now;
        this.shiftPalette();
        this.burst(cx, cy, 55, 120, 380);
      }
    }

    for (const [id, st] of this.handState) {
      if (!seen.has(id) && now - st.seen > 700) this.handState.delete(id);
    }

    // Smooth smear decay
    this.smear[0] += (targetSmearX - this.smear[0]) * Math.min(1, dt * 8);
    this.smear[1] += (targetSmearY - this.smear[1]) * Math.min(1, dt * 8);
    S.smear[0] = this.smear[0];
    S.smear[1] = this.smear[1];
    S.decay = sweeping ? 0.955 : 0.905;
    S.inject = 0.55 + bass * 0.45;

    // Update glass cracks
    S.crack.fill(0);
    for (const c of this.cracks) {
      c.age += dt;
      if (c.age > c.dur - 1.2) {
        c.amp = Math.max(0, (c.dur - c.age) / 1.2);
      }
    }
    this.cracks = this.cracks.filter((c) => c.age < c.dur && c.amp > 0.01);
    this.cracks.forEach((c, i) => {
      if (i >= 2) return;
      S.crack[i * 4 + 0] = c.x;
      S.crack[i * 4 + 1] = c.y;
      S.crack[i * 4 + 2] = c.age;
      S.crack[i * 4 + 3] = c.amp;
    });

    // Update shockwaves
    S.shock.fill(0);
    for (const sh of this.shocks) {
      sh.radius += dt * 1.15;
      sh.amp = Math.max(0, sh.amp - dt * 1.25);
    }
    this.shocks = this.shocks.filter((sh) => sh.amp > 0.01 && sh.radius < 1.6);
    this.shocks.forEach((sh, i) => {
      if (i >= 3) return;
      S.shock[i * 4 + 0] = sh.x;
      S.shock[i * 4 + 1] = sh.y;
      S.shock[i * 4 + 2] = sh.radius;
      S.shock[i * 4 + 3] = sh.amp;
    });

    // Pack neon-circuit window frames
    S.frame.fill(0);
    S.fp.fill(0);
    this.frames.frames.forEach((f, i) => {
      if (i >= 2) return;
      S.frame[i * 4 + 0] = clamp(f.x / w, 0, 1);
      S.frame[i * 4 + 1] = clamp(f.y / h, 0, 1);
      S.frame[i * 4 + 2] = clamp((f.x + f.w) / w, 0, 1);
      S.frame[i * 4 + 3] = clamp((f.y + f.h) / h, 0, 1);
      S.fp[i] = f.p;

      // Subtle sparks drifting off open window edges
      if (f.p > 0.8 && Math.random() < 0.45) {
        const side = (Math.random() * 4) | 0;
        const t = Math.random();
        const px = side === 2 ? f.x : side === 3 ? f.x + f.w : f.x + f.w * t;
        const py = side === 0 ? f.y : side === 1 ? f.y + f.h : f.y + f.h * t;
        this.spawnParticle(px, py, rand(-40, 40), rand(-50, 20), rand(3, 7), (this.hue + rand(0, 0.4)) % 1, rand(0.4, 0.8));
      }
    });

    // Integrate GPU particles
    const drag = Math.pow(0.965, dt * 60);
    const out = S.partData;
    let count = 0;
    const alive = [];

    for (const q of this.particles) {
      q.life -= dt;
      if (q.life <= 0) continue;
      for (const a of attractors) {
        const dx = a.x - q.x;
        const dy = a.y - q.y;
        const d = Math.hypot(dx, dy);
        if (d < a.r && d > 4) {
          const f = (1 - d / a.r) * dt;
          const nx = dx / d;
          const ny = dy / d;
          q.vx += (nx * a.pull - ny * a.swirl) * f;
          q.vy += (ny * a.pull + nx * a.swirl) * f;
        }
      }
      q.vx *= drag;
      q.vy *= drag;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.x < -40 || q.x > w + 40 || q.y < -40 || q.y > h + 40) continue;

      alive.push(q);
      if (count < this.maxP) {
        const o = count * 5;
        out[o + 0] = q.x;
        out[o + 1] = q.y;
        out[o + 2] = q.size * (0.5 + 0.5 * (q.life / q.max)) * (1 + bass * 0.35);
        out[o + 3] = q.hue;
        out[o + 4] = clamp((q.life / q.max) * 1.5, 0, 1);
        count++;
      }
    }
    this.particles = alive;
    S.partCount = count;

    return S;
  }
}
