// TouchDesigner-Style Spider-Verse VFX Engine
// Renders Multiverse Portals, Universe Auras, Spider-Sense, THWIP Webs, Glitch Strips & Comic Callouts

export class SpiderVFX {
  constructor() {
    this.portals = [];     // Transient entry portals
    this.roomPortal = null; // Optional persistent portal floating in the room (like ref image 5)
    this.webs = [];        // Active THWIP web shots
    this.callouts = [];    // Floating comic book text bursts
    this.glitchBurst = 0;  // Global screen glitch intensity (0..1)
    this.seed = 0;
  }

  triggerGlobalGlitch(strength = 1.0) {
    this.glitchBurst = Math.max(this.glitchBurst, strength);
  }

  spawnEntryPortal(x, y, radius, universe) {
    this.portals.push({
      x,
      y,
      radius: Math.max(95, radius),
      universe,
      bornAt: performance.now(),
      duration: 2700,
      caption: universe.earth,
    });
  }

  toggleRoomPortal(w, h) {
    if (this.roomPortal) {
      this.roomPortal = null;
      return false;
    }
    this.roomPortal = {
      x: w * 0.5,
      y: h * 0.5,
      radius: Math.min(w, h) * 0.27,
      bornAt: performance.now(),
    };
    return true;
  }

  spawnWeb(fromX, fromY, toX, toY, color = '#ffffff', accent = '#ff1e42') {
    this.webs.push({
      fromX,
      fromY,
      toX,
      toY,
      color,
      accent,
      bornAt: performance.now(),
      duration: 1500,
    });
  }

  spawnCallout(x, y, text, color = '#ffe600', accent = '#ff00aa') {
    this.callouts.push({
      x,
      y,
      text,
      color,
      accent,
      angle: (Math.random() - 0.5) * 0.28,
      bornAt: performance.now(),
      duration: 1350,
    });
  }

  /**
   * Draw an authentic Spider-Verse pentagonal/hexagonal Multiverse Portal
   * (inspired directly by the glowing parking-garage portal reference!)
   */
  drawPortal(ctx, x, y, maxRadius, age, duration, colors, caption, time, drawShadow = false) {
    let scale = 1;
    let alpha = 1;
    if (duration > 0) {
      const p = age / duration;
      if (p < 0.14) {
        scale = this._easeOutBack(p / 0.14);
      } else if (p > 0.78) {
        const out = (p - 0.78) / 0.22;
        scale = Math.max(0.01, 1 - out * out);
        alpha = 1 - out;
      }
    } else {
      // Persistent room portal gently breathes
      scale = 0.96 + Math.sin(time * 0.0028) * 0.04;
    }

    const r = maxRadius * scale;
    if (r < 4 || alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Soft realistic floor shadow beneath persistent room portal
    if (drawShadow) {
      ctx.save();
      const shadowGrad = ctx.createRadialGradient(x, y + r * 1.18, r * 0.08, x, y + r * 1.18, r * 0.72);
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(x, y + r * 1.18, r * 0.72, r * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.translate(x, y);

    // Outer ambient glow halo
    const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.25);
    glow.addColorStop(0, (colors.core || '#6b00b8') + 'cc');
    glow.addColorStop(0.55, (colors.inner || '#ff1e42') + '55');
    glow.addColorStop(0.82, (colors.outer || '#ff5e00') + '33');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // 5 nested rotating glowing polygon rings (pentagon/hexagon Spider-Verse style)
    const sides = 5;
    const rings = 5;
    // Stepped comic animation feel (~15fps)
    const steppedT = Math.floor(time / 65) * 0.065;

    for (let i = 0; i < rings; i++) {
      const frac = 1 - i * 0.18;
      const ringR = r * frac;
      const rot = steppedT * (i % 2 === 0 ? 0.65 : -0.85) + i * 0.35;

      ctx.save();
      ctx.rotate(rot);

      // Fill deepest rings with dimensional purple/magenta depth
      this._tracePolygon(ctx, sides, ringR, i * 1.7);
      if (i === 0) {
        ctx.fillStyle = 'rgba(42, 6, 78, 0.55)';
        ctx.fill();
      } else if (i === rings - 1) {
        ctx.fillStyle = '#1b0330';
        ctx.fill();
      }

      // Outer thick glowing stroke
      ctx.strokeStyle = i < 2 ? (colors.outer || '#ff5e00') : i < 4 ? (colors.inner || '#ff0088') : '#d946ef';
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = i === 0 ? 22 : 12;
      ctx.lineWidth = Math.max(3, r * (0.065 - i * 0.008));
      ctx.lineJoin = 'miter';
      ctx.stroke();

      // Hand-drawn sketchy comic white highlight strokes along edges
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 250, 220, 0.88)';
      ctx.lineWidth = Math.max(1.2, r * 0.012);
      this._tracePolygon(ctx, sides, ringR * 0.96, i * 3.1);
      ctx.stroke();

      ctx.restore();
    }

    // Orbiting Spider-Verse dimensional glitch shards & comic sparks
    const shardCount = 12;
    for (let s = 0; s < shardCount; s++) {
      const ang = (s / shardCount) * Math.PI * 2 + steppedT * (s % 2 === 0 ? 0.9 : -0.7);
      const dist = r * (0.85 + ((s * 23) % 10) * 0.042);
      const sx = Math.cos(ang) * dist;
      const sy = Math.sin(ang) * dist;
      const sz = Math.max(4, r * (0.04 + (s % 3) * 0.015));
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang + steppedT);
      ctx.fillStyle = s % 3 === 0 ? '#00f0ff' : s % 3 === 1 ? '#ffe600' : '#ff0088';
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz * 0.65);
      ctx.restore();
    }

    // Floating handwritten comic captions around the portal rim (like "SHOULD I JUMP IN!?")
    const labels = duration === 0
      ? ['SHOULD I JUMP IN !?', 'MULTIVERSE RIFT', 'SHOULD I !?']
      : [caption || 'ANOMALY!', 'MULTIVERSE!'];

    ctx.font = `700 ${Math.max(13, Math.floor(r * 0.12))}px "Bangers", cursive`;
    ctx.textAlign = 'center';
    labels.forEach((lbl, idx) => {
      const ang = -Math.PI * 0.68 + idx * 1.25 + Math.sin(steppedT + idx) * 0.08;
      const lx = Math.cos(ang) * r * 1.12;
      const ly = Math.sin(ang) * r * 1.12;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang + Math.PI * 0.5);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#09070f';
      ctx.strokeText(lbl, 0, 0);
      ctx.fillStyle = '#ffe600';
      ctx.fillText(lbl, 0, 0);
      ctx.restore();
    });

    ctx.restore();
  }

  /**
   * Draw behind-the-person Spider-Verse surrounding effects!
   * Because we composite segmented people ON TOP of this layer,
   * these bursts appear *behind* the person in the live room!
   */
  drawPersonAura(ctx, person, w, h, mirror, time) {
    const { headCenter, faceWidth, universe } = person;
    if (!headCenter || !faceWidth) return;

    const cx = headCenter.x;
    const cy = headCenter.y + faceWidth * 0.85;
    const baseR = faceWidth * 2.15;
    const steppedT = Math.floor(time / 80); // 12.5fps Spider-Verse stepped motion

    ctx.save();
    ctx.translate(cx, cy);

    if (universe.auraStyle === 'doodles') {
      // Miles Morales style: bursting orange/white hand-drawn comic lightning & doodles (Image 1)
      const count = 10;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.sin(steppedT * 0.2 + i) * 0.08;
        const dist = baseR * (0.72 + ((i * 37) % 10) * 0.05);
        const x1 = Math.cos(ang) * (baseR * 0.42);
        const y1 = Math.sin(ang) * (baseR * 0.42);
        const x2 = Math.cos(ang) * dist;
        const y2 = Math.sin(ang) * dist;

        // Jagged comic lightning bolt
        const midX = (x1 + x2) * 0.5 + Math.cos(ang + 1.57) * 16 * (i % 2 === 0 ? 1 : -1);
        const midY = (y1 + y2) * 0.5 + Math.sin(ang + 1.57) * 16 * (i % 2 === 0 ? 1 : -1);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(midX, midY);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ff6a00' : '#ff1e42';
        ctx.lineWidth = i % 2 === 0 ? 3.5 : 2.2;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Small sketchy comic crowns / stars at tips
        if (i % 3 === 0) {
          ctx.fillStyle = '#ffe600';
          ctx.beginPath();
          ctx.arc(x2, y2, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (universe.auraStyle === 'cyber') {
      // Spider-Man 2099: glowing violet/red holographic hexagons (Image 2)
      for (let i = 0; i < 3; i++) {
        const r = baseR * (0.68 + i * 0.19);
        ctx.save();
        ctx.rotate((steppedT * 0.04) * (i % 2 === 0 ? 1 : -1));
        this._tracePolygon(ctx, 6, r, 0);
        ctx.strokeStyle = i === 0 ? '#ff1738' : '#a855f7';
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.5 - i * 0.5;
        ctx.globalAlpha = 0.55 - i * 0.12;
        ctx.stroke();
        ctx.restore();
      }
    } else if (universe.auraStyle === 'mumbattan') {
      // Pavitr Prabhakar: golden mandala rays & vibrant Mumbattan burst (Image 4)
      const rays = 14;
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + steppedT * 0.025;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * baseR * 0.45, Math.sin(ang) * baseR * 0.45);
        ctx.lineTo(Math.cos(ang) * baseR * 0.96, Math.sin(ang) * baseR * 0.96);
        ctx.strokeStyle = i % 2 === 0 ? '#ffd000' : '#00d4ff';
        ctx.lineWidth = i % 2 === 0 ? 3 : 2;
        ctx.globalAlpha = 0.6;
        ctx.stroke();
      }
    } else if (universe.auraStyle === 'watercolor') {
      // Spider-Gwen: soft glowing magenta/cyan comic rings
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + steppedT * 0.04;
        const bx = Math.cos(ang) * baseR * 0.72;
        const by = Math.sin(ang) * baseR * 0.72;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 46, 166, 0.35)' : 'rgba(0, 240, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(bx, by, faceWidth * (0.28 + (i % 3) * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (universe.auraStyle === 'punk') {
      // Spider-Punk: chaotic yellow/magenta zine spikes & soundwave rings
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.75 + Math.sin(steppedT) * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ff0099';
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.92, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Classic Peter: crisp halftone comic speed-lines
      const rays = 12;
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + (steppedT % 2) * 0.08;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * baseR * 0.62, Math.sin(ang) * baseR * 0.62);
        ctx.lineTo(Math.cos(ang) * baseR * 0.98, Math.sin(ang) * baseR * 0.98);
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 36, 56, 0.55)' : 'rgba(0, 229, 255, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    ctx.restore();
    void w;
    void h;
    void mirror;
  }

  /**
   * Draw Iconic Spider-Sense Squiggly Lines around a person's head (Image 3!)
   */
  drawSpiderSense(ctx, headCenter, faceWidth, time, intensity = 1) {
    if (!headCenter || intensity <= 0.05) return;
    const steppedT = Math.floor(time / 70);
    const angles = [-2.55, -2.05, -1.08, -0.58];

    ctx.save();
    ctx.translate(headCenter.x, headCenter.y);
    ctx.globalAlpha = Math.min(1, intensity);

    angles.forEach((ang, idx) => {
      const startR = faceWidth * 0.72;
      const len = faceWidth * 0.46;

      // Draw twice: magenta chromatic offset + bold black ink squiggle
      [
        { color: '#ff007f', dx: 3, dy: 2, lw: 4.5 },
        { color: '#09080f', dx: 0, dy: 0, lw: 4.0 },
      ].forEach((pass) => {
        ctx.save();
        ctx.translate(pass.dx, pass.dy);
        ctx.rotate(ang);
        ctx.beginPath();
        const steps = 8;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const x = startR + t * len;
          const wave = Math.sin(t * Math.PI * 3.5 + steppedT * 1.4 + idx) * (faceWidth * 0.055) * (1 - t * 0.4);
          if (s === 0) ctx.moveTo(x, wave);
          else ctx.lineTo(x, wave);
        }
        ctx.strokeStyle = pass.color;
        ctx.lineWidth = pass.lw;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      });
    });

    ctx.restore();
  }

  /**
   * Floating Spider-Verse comic nameplate above each person
   */
  drawPersonBadge(ctx, person) {
    const { headCenter, faceWidth, universe } = person;
    if (!headCenter || !faceWidth) return;

    const x = headCenter.x;
    const y = Math.max(46, headCenter.y - faceWidth * 1.05);
    const label = `${universe.earth} • ${universe.name}`;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.04);

    ctx.font = '700 15px "Bangers", cursive';
    const textW = ctx.measureText(label).width;
    const padX = 11;
    const boxW = textW + padX * 2;
    const boxH = 24;

    // Chromatic comic drop shadow
    ctx.fillStyle = universe.accent;
    ctx.fillRect(-boxW / 2 + 3, -boxH / 2 + 3, boxW, boxH);

    // Dark ink box
    ctx.fillStyle = 'rgba(10, 8, 20, 0.88)';
    ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);

    // Text
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

  /**
   * Render all active portals (layered BEHIND people)
   */
  renderBackPortals(ctx, time) {
    const now = performance.now();

    // Persistent room portal
    if (this.roomPortal) {
      this.drawPortal(
        ctx,
        this.roomPortal.x,
        this.roomPortal.y,
        this.roomPortal.radius,
        now - this.roomPortal.bornAt,
        0,
        { outer: '#ff5e00', inner: '#ff0088', core: '#5b00b8' },
        'SHOULD I JUMP IN !?',
        time,
        true
      );
    }

    // Transient person entry portals
    this.portals = this.portals.filter((p) => now - p.bornAt < p.duration);
    for (const p of this.portals) {
      this.drawPortal(
        ctx,
        p.x,
        p.y,
        p.radius,
        now - p.bornAt,
        p.duration,
        {
          outer: p.universe.portalOuter,
          inner: p.universe.portalInner,
          core: p.universe.portalCore,
        },
        p.caption,
        time,
        false
      );
    }
  }

  /**
   * Render foreground VFX: THWIP webs, comic callouts, and global multiverse glitch slices
   */
  renderForeground(ctx, w, h, time) {
    const now = performance.now();

    // 1. THWIP Webs
    this.webs = this.webs.filter((wb) => now - wb.bornAt < wb.duration);
    for (const wb of this.webs) {
      const p = (now - wb.bornAt) / wb.duration;
      const shootProgress = Math.min(1, p / 0.16);
      const alpha = p > 0.65 ? 1 - (p - 0.65) / 0.35 : 1;

      const curX = wb.fromX + (wb.toX - wb.fromX) * shootProgress;
      const curY = wb.fromY + (wb.toY - wb.fromY) * shootProgress;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Main dual-strand web line with comic outline
      ctx.strokeStyle = '#0a0912';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(wb.fromX, wb.fromY);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.strokeStyle = wb.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(wb.fromX, wb.fromY);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      // Web splat at impact point once landed
      if (shootProgress >= 0.98) {
        this._drawWebSplat(ctx, wb.toX, wb.toY, 44, wb.color);
      }
      ctx.restore();
    }

    // 2. Comic Book Callouts (THWIP!, ANOMALY!, YOU'RE LIKE ME!)
    this.callouts = this.callouts.filter((c) => now - c.bornAt < c.duration);
    for (const c of this.callouts) {
      const p = (now - c.bornAt) / c.duration;
      const pop = p < 0.15 ? this._easeOutBack(p / 0.15) : 1;
      const alpha = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
      const floatY = -p * 34;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y + floatY);
      ctx.rotate(c.angle);
      ctx.scale(pop, pop);

      ctx.font = '700 32px "Bangers", cursive';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Chromatic shadow
      ctx.fillStyle = c.accent;
      ctx.fillText(c.text, 4, 4);
      ctx.fillStyle = '#00f0ff';
      ctx.fillText(c.text, -3, -2);

      // Ink stroke + bright fill
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#09080f';
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);
      ctx.restore();
    }

    // 3. Global Multiverse Glitch Slices
    if (this.glitchBurst > 0.02) {
      const slices = Math.floor(8 * this.glitchBurst) + 2;
      ctx.save();
      for (let i = 0; i < slices; i++) {
        const sy = Math.random() * h;
        const sh = 6 + Math.random() * 28;
        const dx = (Math.random() - 0.5) * 48 * this.glitchBurst;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 240, 255, 0.22)' : 'rgba(255, 0, 128, 0.22)';
        ctx.fillRect(0, sy, w, sh);
        ctx.drawImage(ctx.canvas, 0, sy, w, sh, dx, sy, w, sh);
      }
      ctx.restore();
      this.glitchBurst *= 0.84;
    }

    void time;
  }

  _drawWebSplat(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const spokes = 8;
    for (let i = 0; i < spokes; i++) {
      const ang = (i / spokes) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      ctx.stroke();
    }
    [0.4, 0.72].forEach((frac) => {
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const ang = (i / spokes) * Math.PI * 2;
        const px = Math.cos(ang) * r * frac;
        const py = Math.sin(ang) * r * frac;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });
    ctx.restore();
  }

  _tracePolygon(ctx, sides, r, jitterSeed) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const j = jitterSeed ? Math.sin(i * 12.7 + jitterSeed) * (r * 0.025) : 0;
      const px = Math.cos(ang) * (r + j);
      const py = Math.sin(ang) * (r + j);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  _easeOutBack(x) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }
}
