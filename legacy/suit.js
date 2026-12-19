// FULL-BODY SPIDER SUIT PAINTER
// Paints a per-person suit (torso / arms / legs / gloves / boots + web fabric) from the
// pose skeleton. The caller clips it to the live person silhouette, then re-applies the
// real video shading with a soft-light pass, so the suit follows folds, light & motion.

const patCache = new Map();

function toScreen(lm, w, h, mirror) {
  return { x: (mirror ? 1 - lm.x : lm.x) * w, y: lm.y * h };
}

function webPattern(ctx, color) {
  const key = `w${color}`;
  if (patCache.has(key)) return patCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 28;
  const g = c.getContext('2d');
  g.strokeStyle = color;
  g.lineWidth = 1.3;
  g.lineCap = 'round';
  const arcs = [
    [0, 0, 0, Math.PI / 2],
    [28, 0, Math.PI / 2, Math.PI],
    [0, 28, -Math.PI / 2, 0],
    [28, 28, Math.PI, Math.PI * 1.5],
  ];
  for (const [x, y, a0, a1] of arcs) {
    g.beginPath();
    g.arc(x, y, 14, a0, a1);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(14, 28);
  g.moveTo(0, 14);
  g.lineTo(28, 14);
  g.stroke();
  const p = ctx.createPattern(c, 'repeat');
  patCache.set(key, p);
  return p;
}

let hexPat = null;
function hexPattern(ctx) {
  if (hexPat) return hexPat;
  const c = document.createElement('canvas');
  c.width = 14;
  c.height = 12;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.13)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, 6);
  g.lineTo(3.5, 0);
  g.lineTo(10.5, 0);
  g.lineTo(14, 6);
  g.lineTo(10.5, 12);
  g.lineTo(3.5, 12);
  g.closePath();
  g.stroke();
  hexPat = ctx.createPattern(c, 'repeat');
  return hexPat;
}

function anchorPattern(pat, x, y, angleRad, scale) {
  if (pat && pat.setTransform && typeof DOMMatrix !== 'undefined') {
    try {
      pat.setTransform(new DOMMatrix().translate(x, y).rotate((angleRad * 180) / Math.PI).scale(scale));
    } catch {
      /* ignore */
    }
  }
}

function strokeLimb(ctx, pts, width, color, pat, hex) {
  if (pts.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = color;
  ctx.stroke();
  if (pat) {
    ctx.strokeStyle = pat;
    ctx.stroke();
  }
  if (hex) {
    ctx.strokeStyle = hex;
    ctx.stroke();
  }
}

function fillPoly(ctx, pts, color, pat, hex) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fill();
  }
  if (hex) {
    ctx.fillStyle = hex;
    ctx.fill();
  }
}

function lerpPt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Paint one person's suit onto sctx. Returns true if something was painted.
 */
export function paintSuit(sctx, person, w, h, mirror) {
  const pose = person.pose;
  if (!pose || pose.length < 33) return false;
  const u = person.universe;
  const P = (i) => toScreen(pose[i], w, h, mirror);
  const V = (i) => pose[i].visibility === undefined || pose[i].visibility > 0.35;

  let sA = P(11);
  let sB = P(12);
  if (sA.x > sB.x) [sA, sB] = [sB, sA];
  const vec = { x: sB.x - sA.x, y: sB.y - sA.y };
  const sd = Math.hypot(vec.x, vec.y);
  if (sd < 24) return false;
  const ang = Math.atan2(vec.y, vec.x);
  const ux = { x: vec.x / sd, y: vec.y / sd };
  const down = { x: -ux.y, y: ux.x };
  const mid = lerpPt(sA, sB, 0.5);

  const pat = webPattern(sctx, u.webRGBA);
  anchorPattern(pat, mid.x, mid.y, ang, sd / 170);
  const hex = u.flags && (u.flags.has('armsLines') || u.auraStyle === 'cyber') ? hexPattern(sctx) : null;
  anchorPattern(hex, mid.x, mid.y, ang, sd / 170);

  // hips (visible, else estimated from torso proportions)
  let hA;
  let hB;
  if (V(23) && V(24)) {
    hA = P(23);
    hB = P(24);
    if (hA.x > hB.x) [hA, hB] = [hB, hA];
  } else {
    hA = { x: mid.x + down.x * sd * 1.65 - ux.x * sd * 0.36, y: mid.y + down.y * sd * 1.65 - ux.y * sd * 0.36 };
    hB = { x: mid.x + down.x * sd * 1.65 + ux.x * sd * 0.36, y: mid.y + down.y * sd * 1.65 + ux.y * sd * 0.36 };
  }
  const hMid = lerpPt(hA, hB, 0.5);

  sctx.save();

  // ----- LEGS -----
  const legsVisible = V(25) && V(26) && V(27) && V(28);
  if (legsVisible) {
    const legPairs = [
      [23, 25, 27, 29, 31],
      [24, 26, 28, 30, 32],
    ];
    for (const [hip, knee, ankle, heel, toe] of legPairs) {
      strokeLimb(sctx, [P(hip), P(knee)], sd * 0.46, u.legsColor, pat, hex);
      strokeLimb(sctx, [P(knee), P(ankle)], sd * 0.36, u.legsColor, pat, hex);
      if (V(heel) && V(toe)) {
        strokeLimb(sctx, [P(heel), P(toe)], sd * 0.24, u.boots, null, null);
      }
      strokeLimb(sctx, [P(ankle), lerpPt(P(ankle), P(knee), -0.12)], sd * 0.3, u.boots, null, null);
    }
  } else {
    // seated / desk framing: legs colour from hips to bottom edge
    const spread = sd * 0.62;
    const legs = [
      { x: hA.x - spread * 0.2, y: hA.y },
      { x: hB.x + spread * 0.2, y: hB.y },
      { x: hB.x + spread * 0.55, y: h + 60 },
      { x: hA.x - spread * 0.55, y: h + 60 },
    ];
    fillPoly(sctx, legs, u.legsColor, pat, hex);
  }

  // ----- TORSO -----
  const out = (p, c, k) => ({ x: p.x + (p.x - c.x) * k, y: p.y + (p.y - c.y) * k });
  const sTop = (p) => ({ x: p.x - down.x * sd * 0.12, y: p.y - down.y * sd * 0.12 });
  const torso = [
    sTop(out(sA, mid, 0.34)),
    sTop(out(sB, mid, 0.34)),
    out(hB, hMid, 0.5),
    out(hA, hMid, 0.5),
  ];
  fillPoly(sctx, torso, u.torso, pat, hex);

  // chest wedge highlight for bold suits
  if (u.emblemStyle === 'bold' || u.emblemStyle === '2099') {
    const c1 = lerpPt(sA, sB, 0.2);
    const c2 = lerpPt(sA, sB, 0.8);
    const tip = lerpPt(hA, hB, 0.5);
    sctx.save();
    sctx.globalAlpha = 0.5;
    fillPoly(sctx, [c1, c2, lerpPt(tip, mid, 0.25)], u.emblem, null, null);
    sctx.restore();
  }

  // ----- NECK (mask colour) -----
  if (V(0)) {
    strokeLimb(sctx, [mid, P(0)], sd * 0.34, u.maskBase, pat, null);
  }

  // ----- ARMS -----
  const armPairs = [
    [11, 13, 15],
    [12, 14, 16],
  ];
  for (const [s, e, wr] of armPairs) {
    if (!V(e)) continue;
    strokeLimb(sctx, [P(s), P(e)], sd * 0.34, u.armsColor, pat, hex);
    if (V(wr)) strokeLimb(sctx, [P(e), P(wr)], sd * 0.29, u.armsColor, pat, hex);
  }

  // ----- HANDS / GLOVES -----
  const gloveColor = u.armsColor;
  const hands = person.hands || [];
  if (hands.length) {
    for (const hd of hands) {
      const q = hd.pts;
      fillPoly(sctx, [q[0], q[1], q[5], q[9], q[13], q[17]].map((p) => ({ x: p.x, y: p.y })), gloveColor, pat, null);
      const chains = [
        [1, 2, 3, 4],
        [5, 6, 7, 8],
        [9, 10, 11, 12],
        [13, 14, 15, 16],
        [17, 18, 19, 20],
      ];
      for (const ch of chains) {
        strokeLimb(sctx, ch.map((i) => q[i]), sd * 0.1, gloveColor, null, null);
      }
    }
  } else {
    for (const wr of [15, 16]) {
      if (!V(wr)) continue;
      const c = lerpPt(P(wr), lerpPt(P(wr === 15 ? 19 : 20), P(wr === 15 ? 17 : 18), 0.5), 0.8);
      sctx.beginPath();
      sctx.arc(c.x, c.y, sd * 0.17, 0, Math.PI * 2);
      sctx.fillStyle = gloveColor;
      sctx.fill();
    }
  }

  // ----- glowing suit lines (cyber / 2099 style) -----
  if (u.flags && u.flags.has('armsLines')) {
    sctx.save();
    sctx.strokeStyle = u.accent;
    sctx.shadowColor = u.accent;
    sctx.shadowBlur = 12;
    sctx.lineWidth = Math.max(2, sd * 0.03);
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';
    const lines = [
      [11, 13, 15],
      [12, 14, 16],
    ];
    for (const ln of lines) {
      if (!V(ln[1])) continue;
      sctx.beginPath();
      sctx.moveTo(P(ln[0]).x, P(ln[0]).y);
      sctx.lineTo(P(ln[1]).x, P(ln[1]).y);
      if (V(ln[2])) sctx.lineTo(P(ln[2]).x, P(ln[2]).y);
      sctx.stroke();
    }
    // spine / sternum line
    sctx.beginPath();
    sctx.moveTo(mid.x, mid.y);
    sctx.lineTo(hMid.x, hMid.y);
    sctx.stroke();
    sctx.restore();
  }

  sctx.restore();
  return true;
}
