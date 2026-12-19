// FRAME WINDOWS — make an "L" with each hand (📐📐) and the rectangle between them becomes a
// window into the comic world. Outside the frame, reality stays untouched.
// Also created by dragging a finger / mouse on the screen.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

const crook = (h) => ({ x: (h.pts[2].x + h.pts[5].x) / 2, y: (h.pts[2].y + h.pts[5].y) / 2 });

export class FrameManager {
  constructor() {
    this.frames = [];
    this.nextId = 1;
    this.onOpen = null;
  }

  get active() {
    return this.frames.length > 0;
  }

  /** Detect L+L pairs and keep matching frames alive. */
  fromHands(hands, now) {
    const L = hands.filter((h) => h.gesture === 'frame' && h.streak >= 3);
    const pairs = [];
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) pairs.push([Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y), i, j]);
    }
    pairs.sort((a, b) => a[0] - b[0]);
    const used = new Set();
    for (const [, i, j] of pairs) {
      if (used.has(i) || used.has(j)) continue;
      const a = L[i];
      const b = L[j];
      const ca = crook(a);
      const cb = crook(b);
      const minSide = (a.size + b.size) * 0.55;
      if (Math.abs(ca.x - cb.x) < minSide || Math.abs(ca.y - cb.y) < minSide) continue; // not a real rectangle
      used.add(i);
      used.add(j);
      const pad = (a.size + b.size) * 0.2;
      const x0 = Math.min(ca.x, cb.x) - pad;
      const y0 = Math.min(ca.y, cb.y) - pad;
      const x1 = Math.max(ca.x, cb.x) + pad;
      const y1 = Math.max(ca.y, cb.y) + pad;
      this._touch('hands', x0, y0, x1 - x0, y1 - y0, now);
    }
  }

  _touch(source, x, y, w, h, now) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    let f = this.frames.find((fr) => fr.source === source && Math.hypot(fr.tx + fr.tw / 2 - cx, fr.ty + fr.th / 2 - cy) < Math.max(w, h) * 0.8);
    if (!f) {
      f = { id: this.nextId++, source, x, y, w, h, tx: x, ty: y, tw: w, th: h, p: 0, seen: now, until: 0 };
      this.frames.push(f);
      this.onOpen?.(f);
    }
    f.tx = x;
    f.ty = y;
    f.tw = w;
    f.th = h;
    f.seen = now;
    return f;
  }

  /** Manual frame (finger/mouse drag or button). until = ms timestamp, Infinity = hold. */
  setManual(x, y, w, h, now, until) {
    if (w < 40 || h < 40) return;
    const f = this._touch('manual', x, y, w, h, now);
    f.until = until;
  }

  closeManual() {
    for (const f of this.frames) if (f.source === 'manual') f.until = 0;
  }

  hasManual(now) {
    return this.frames.some((f) => f.source === 'manual' && now < f.until);
  }

  update(now, dt) {
    for (const f of this.frames) {
      const alive = f.source === 'hands' ? now - f.seen < 450 : now < f.until;
      f.p = clamp(f.p + (alive ? 1 : -1) * (dt / 0.38), 0, 1);
      const k = 1 - Math.exp(-dt * 16);
      f.x += (f.tx - f.x) * k;
      f.y += (f.ty - f.y) * k;
      f.w += (f.tw - f.w) * k;
      f.h += (f.th - f.h) * k;
      f.alive = alive;
    }
    this.frames = this.frames.filter((f) => f.alive || f.p > 0);
  }

  /** Draw all windows. `comic` is the full-frame comic canvas (same size as ctx canvas). */
  draw(ctx, comic, w, h, now, bass, look) {
    if (!this.frames.length || !comic) return;
    let maxP = 0;
    for (const f of this.frames) maxP = Math.max(maxP, f.p);
    // calm the real world a little so the window pops
    ctx.fillStyle = `rgba(6,2,14,${0.3 * maxP})`;
    ctx.fillRect(0, 0, w, h);

    for (const f of this.frames) {
      const e = easeOutBack(f.p);
      if (e <= 0.02) continue;
      const cx = f.x + f.w / 2;
      const cy = f.y + f.h / 2;
      const fw = Math.max(4, f.w * e);
      const fh = Math.max(4, f.h * e);
      const x = cx - fw / 2;
      const y = cy - fh / 2;
      const pulse = 1 + bass * 0.012;

      // hard comic offset shadow + ink backing (with a soft glow)
      ctx.fillStyle = look.border[1];
      ctx.fillRect(x + 10, y + 10, fw, fh);
      ctx.save();
      ctx.shadowColor = `${look.border[0]}aa`;
      ctx.shadowBlur = 34;
      ctx.fillStyle = '#07040d';
      ctx.fillRect(x - 7, y - 7, fw + 14, fh + 14);
      ctx.restore();

      // the window into the comic world (slightly zoomed → feels like another place)
      const z = 1.12 + bass * 0.05;
      const sw = Math.min(w, f.w / z);
      const sh = Math.min(h, f.h / z);
      const sx = clamp(cx - sw / 2 + Math.sin(now / 2600) * 6, 0, w - sw);
      const sy = clamp(cy - sh / 2 + Math.cos(now / 2300) * 5, 0, h - sh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, fw, fh);
      ctx.clip();
      ctx.drawImage(comic, sx, sy, sw, sh, x, y, fw * pulse, fh * pulse);
      ctx.restore();

      // border + corner marks
      ctx.lineWidth = 5;
      ctx.strokeStyle = look.border[0];
      ctx.strokeRect(x, y, fw, fh);
      const c = Math.min(fw, fh) * 0.16;
      ctx.lineWidth = 7;
      ctx.lineCap = 'square';
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      for (const [px, py, dx, dy] of [
        [x - 4, y - 4, 1, 1],
        [x + fw + 4, y - 4, -1, 1],
        [x - 4, y + fh + 4, 1, -1],
        [x + fw + 4, y + fh + 4, -1, -1],
      ]) {
        ctx.moveTo(px + dx * c, py);
        ctx.lineTo(px, py);
        ctx.lineTo(px, py + dy * c);
      }
      ctx.stroke();
    }
  }
}
