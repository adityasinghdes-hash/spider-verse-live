// Cinema-Grade Spider-Verse Mask, Suit Fabric, Comic Hatching & Accessory Renderer
// Anchored to MediaPipe 468 FaceMesh landmarks + Pose landmarks

const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

// Cached procedural patterns for zero-GC 60fps rendering
let halftonePattern = null;
let hexFabricPattern = null;
let crossHatchPattern = null;

function getHalftonePattern(ctx) {
  if (halftonePattern) return halftonePattern;
  const p = document.createElement('canvas');
  p.width = 10;
  p.height = 10;
  const pctx = p.getContext('2d');
  pctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  pctx.beginPath();
  pctx.arc(2.5, 2.5, 1.7, 0, Math.PI * 2);
  pctx.arc(7.5, 7.5, 1.4, 0, Math.PI * 2);
  pctx.fill();
  halftonePattern = ctx.createPattern(p, 'repeat');
  return halftonePattern;
}

function getHexFabricPattern(ctx) {
  if (hexFabricPattern) return hexFabricPattern;
  const p = document.createElement('canvas');
  p.width = 12;
  p.height = 10;
  const pctx = p.getContext('2d');
  pctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  pctx.lineWidth = 0.9;
  pctx.beginPath();
  pctx.moveTo(0, 5);
  pctx.lineTo(3, 0);
  pctx.lineTo(9, 0);
  pctx.lineTo(12, 5);
  pctx.lineTo(9, 10);
  pctx.lineTo(3, 10);
  pctx.closePath();
  pctx.stroke();
  hexFabricPattern = ctx.createPattern(p, 'repeat');
  return hexFabricPattern;
}

function getCrossHatchPattern(ctx) {
  if (crossHatchPattern) return crossHatchPattern;
  const p = document.createElement('canvas');
  p.width = 14;
  p.height = 14;
  const pctx = p.getContext('2d');
  pctx.strokeStyle = 'rgba(8, 6, 16, 0.34)';
  pctx.lineWidth = 1.25;
  pctx.beginPath();
  pctx.moveTo(0, 14);
  pctx.lineTo(14, 0);
  pctx.moveTo(-4, 6);
  pctx.lineTo(6, -4);
  pctx.moveTo(8, 18);
  pctx.lineTo(18, 8);
  pctx.stroke();
  crossHatchPattern = ctx.createPattern(p, 'repeat');
  return crossHatchPattern;
}

function toScreen(lm, w, h, mirror) {
  return {
    x: (mirror ? 1 - lm.x : lm.x) * w,
    y: lm.y * h,
    z: lm.z || 0,
  };
}

function getBlendshape(blendshapes, name) {
  if (!blendshapes || !blendshapes.categories) return 0;
  const found = blendshapes.categories.find((c) => c.categoryName === name);
  return found ? found.score : 0;
}

function buildHeadContour(landmarks, w, h, mirror) {
  const nose = toScreen(landmarks[4], w, h, mirror);
  const top = toScreen(landmarks[10], w, h, mirror);
  const chin = toScreen(landmarks[152], w, h, mirror);
  const leftCheek = toScreen(landmarks[234], w, h, mirror);
  const rightCheek = toScreen(landmarks[454], w, h, mirror);

  const center = {
    x: (leftCheek.x + rightCheek.x) * 0.5,
    y: (top.y + chin.y) * 0.5,
  };

  const faceHeight = Math.hypot(chin.x - top.x, chin.y - top.y);
  const faceWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);
  const angle = Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x);

  const pts = FACE_OVAL.map((idx) => {
    const p = toScreen(landmarks[idx], w, h, mirror);
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    const isTop = dy < 0;
    const scaleX = 1.12;
    const scaleY = isTop ? 1.26 : 1.07;
    return {
      x: center.x + dx * scaleX,
      y: center.y + dy * scaleY,
    };
  });

  return { pts, center, nose, top, chin, faceWidth, faceHeight, angle };
}

function traceSmoothPolygon(ctx, pts) {
  if (pts.length < 3) return;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    const mx = (p0.x + p1.x) * 0.5;
    const my = (p0.y + p1.y) * 0.5;
    if (i === 0) {
      const prev = pts[pts.length - 1];
      ctx.moveTo((prev.x + p0.x) * 0.5, (prev.y + p0.y) * 0.5);
    }
    ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
  }
  ctx.closePath();
}

function drawGwenHood(ctx, head, universe) {
  const { center, faceWidth, faceHeight, angle } = head;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(angle);

  // Outer sculpted white hood
  ctx.beginPath();
  ctx.moveTo(-faceWidth * 0.84, faceHeight * 0.78);
  ctx.bezierCurveTo(
    -faceWidth * 1.04, -faceHeight * 0.14,
    -faceWidth * 0.7, -faceHeight * 0.94,
    0, -faceHeight * 0.9
  );
  ctx.bezierCurveTo(
    faceWidth * 0.7, -faceHeight * 0.94,
    faceWidth * 1.04, -faceHeight * 0.14,
    faceWidth * 0.84, faceHeight * 0.78
  );
  ctx.lineTo(faceWidth * 0.56, faceHeight * 0.68);
  ctx.bezierCurveTo(
    faceWidth * 0.68, -faceHeight * 0.08,
    faceWidth * 0.5, -faceHeight * 0.68,
    0, -faceHeight * 0.68
  );
  ctx.bezierCurveTo(
    -faceWidth * 0.5, -faceHeight * 0.68,
    -faceWidth * 0.68, -faceHeight * 0.08,
    -faceWidth * 0.56, faceHeight * 0.68
  );
  ctx.closePath();

  const hoodGrad = ctx.createLinearGradient(0, -faceHeight * 0.9, 0, faceHeight * 0.75);
  hoodGrad.addColorStop(0, '#ffffff');
  hoodGrad.addColorStop(0.55, '#eef2ff');
  hoodGrad.addColorStop(1, '#c7d2fe');
  ctx.fillStyle = hoodGrad;
  ctx.fill();

  // Signature Gwen magenta + cyan inner lining glow
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = Math.max(2, faceWidth * 0.015);
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * faceWidth * 0.25, -faceHeight * 0.9);
    ctx.lineTo(i * faceWidth * 0.32, faceHeight * 0.7);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = universe.accent;
  ctx.lineWidth = Math.max(3, faceWidth * 0.032);
  ctx.stroke();

  ctx.strokeStyle = '#0a0912';
  ctx.lineWidth = Math.max(2.2, faceWidth * 0.022);
  ctx.stroke();

  ctx.restore();
}

function drawPunkMohawk(ctx, head, time) {
  const { center, faceWidth, faceHeight, angle } = head;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(angle);

  const spikeCount = 8;
  const steppedT = Math.floor(time / 75);
  for (let i = 0; i < spikeCount; i++) {
    const t = (i / (spikeCount - 1)) * 2 - 1;
    const baseAngle = t * 0.68 - Math.PI / 2;
    const baseX = Math.cos(baseAngle) * faceWidth * 0.5;
    const baseY = Math.sin(baseAngle) * faceHeight * 0.62;
    const len = faceHeight * (0.38 - Math.abs(t) * 0.09) + Math.sin(steppedT * 0.8 + i) * 4;
    const tipX = baseX + Math.cos(baseAngle) * len;
    const tipY = baseY + Math.sin(baseAngle) * len;

    const perpX = -Math.sin(baseAngle) * faceWidth * 0.075;
    const perpY = Math.cos(baseAngle) * faceWidth * 0.075;

    // Chromatic offset ghost spike
    ctx.beginPath();
    ctx.moveTo(baseX - perpX + 4, baseY - perpY);
    ctx.lineTo(tipX + 4, tipY);
    ctx.lineTo(baseX + perpX + 4, baseY + perpY);
    ctx.closePath();
    ctx.fillStyle = '#00f0ff';
    ctx.fill();

    // Main metallic zine spike
    ctx.beginPath();
    ctx.moveTo(baseX - perpX, baseY - perpY);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(baseX + perpX, baseY + perpY);
    ctx.closePath();

    const grad = ctx.createLinearGradient(baseX, baseY, tipX, tipY);
    grad.addColorStop(0, i % 2 === 0 ? '#ffe600' : '#ff0099');
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#09090f';
    ctx.lineWidth = Math.max(2.2, faceWidth * 0.02);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Pavitr Prabhakar's iconic flowing dark comic hair tufts (like ref image 4!)
 */
function drawPavitrHair(ctx, head, time) {
  const { center, faceWidth, faceHeight, angle } = head;
  const wave = Math.sin(Math.floor(time / 85) * 0.7) * 3;
  ctx.save();
  ctx.translate(center.x, center.y - faceHeight * 0.52);
  ctx.rotate(angle);

  ctx.fillStyle = '#120e18';
  ctx.strokeStyle = '#050408';
  ctx.lineWidth = Math.max(2.2, faceWidth * 0.02);

  // Sweeping voluminous curls over crown and right brow
  const tufts = [
    [-0.45, 0.05, -0.72, -0.35, -0.18, -0.46],
    [-0.15, -0.1, -0.25, -0.58, 0.25, -0.52],
    [0.12, -0.08, 0.55, -0.52, 0.72, -0.05],
    [0.32, 0.04, 0.78, 0.05, 0.58, 0.38],
  ];

  tufts.forEach(([x0, y0, cx, cy, x1, y1], idx) => {
    ctx.beginPath();
    ctx.moveTo(x0 * faceWidth, y0 * faceHeight);
    ctx.quadraticCurveTo(
      cx * faceWidth + wave * (idx % 2 === 0 ? 1 : -1),
      cy * faceHeight,
      x1 * faceWidth,
      y1 * faceHeight
    );
    ctx.quadraticCurveTo(
      (x0 + x1) * 0.45 * faceWidth,
      (y0 + y1) * 0.3 * faceHeight + faceHeight * 0.14,
      x0 * faceWidth,
      y0 * faceHeight
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Comic purple-blue rim highlight in hair
    ctx.strokeStyle = 'rgba(130, 170, 255, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = '#050408';
    ctx.lineWidth = Math.max(2.2, faceWidth * 0.02);
  });

  ctx.restore();
}

function drawMaskWebs(ctx, head, landmarks, w, h, mirror, universe) {
  const bridge = toScreen(landmarks[6], w, h, mirror);
  const { pts, faceWidth } = head;
  const spokeCount = 12;

  ctx.save();
  ctx.lineCap = 'round';

  const spokes = [];
  for (let i = 0; i < spokeCount; i++) {
    const idx = Math.floor((i / spokeCount) * pts.length);
    spokes.push(pts[idx]);
  }

  // Subtle dark drop shadow beneath webs for 3D embossed stitching look
  const drawWebPass = (dx, dy, color, width, alpha) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;

    for (const target of spokes) {
      ctx.beginPath();
      ctx.moveTo(bridge.x, bridge.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    }

    const rings = [0.22, 0.44, 0.68, 0.9];
    for (const r of rings) {
      ctx.beginPath();
      for (let i = 0; i < spokes.length; i++) {
        const a = spokes[i];
        const b = spokes[(i + 1) % spokes.length];
        const ax = bridge.x + (a.x - bridge.x) * r;
        const ay = bridge.y + (a.y - bridge.y) * r;
        const bx = bridge.x + (b.x - bridge.x) * r;
        const by = bridge.y + (b.y - bridge.y) * r;
        const mx = bridge.x + ((ax + bx) * 0.5 - bridge.x) * 0.87;
        const my = bridge.y + ((ay + by) * 0.5 - bridge.y) * 0.87;
        if (i === 0) ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  };

  const baseW = Math.max(1.4, faceWidth * 0.013);
  drawWebPass(1.4, 1.4, 'rgba(0,0,0,0.45)', baseW * 1.15, 0.6);
  drawWebPass(0, 0, universe.webColor, baseW, universe.maskStyle === 'gwen' ? 0.52 : 0.92);

  ctx.restore();
}

function draw2099Markings(ctx, head, universe) {
  const { center, faceWidth, faceHeight, angle } = head;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(angle);

  ctx.fillStyle = universe.webColor;
  ctx.shadowColor = universe.eyeGlow;
  ctx.shadowBlur = 14;

  // Sharp angular brow crest
  ctx.beginPath();
  ctx.moveTo(0, -faceHeight * 0.12);
  ctx.lineTo(-faceWidth * 0.4, -faceHeight * 0.48);
  ctx.lineTo(-faceWidth * 0.14, -faceHeight * 0.24);
  ctx.lineTo(0, -faceHeight * 0.46);
  ctx.lineTo(faceWidth * 0.14, -faceHeight * 0.24);
  ctx.lineTo(faceWidth * 0.4, -faceHeight * 0.48);
  ctx.closePath();
  ctx.fill();

  // Sharp cheek talons
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.moveTo(side * faceWidth * 0.07, faceHeight * 0.01);
    ctx.lineTo(side * faceWidth * 0.44, faceHeight * 0.11);
    ctx.lineTo(side * faceWidth * 0.26, faceHeight * 0.42);
    ctx.lineTo(side * faceWidth * 0.05, faceHeight * 0.2);
    ctx.closePath();
    ctx.fill();
  });

  // Glowing tech ridge line
  ctx.strokeStyle = '#ff6b8b';
  ctx.lineWidth = Math.max(1.6, faceWidth * 0.013);
  ctx.beginPath();
  ctx.moveTo(0, -faceHeight * 0.15);
  ctx.lineTo(0, faceHeight * 0.34);
  ctx.stroke();

  ctx.restore();
}

function drawIndiaMarkings(ctx, head, universe) {
  const { center, faceWidth, faceHeight, angle } = head;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(angle);

  // Turquoise headband stripe with golden trim
  ctx.fillStyle = universe.accent;
  ctx.fillRect(-faceWidth * 0.6, -faceHeight * 0.56, faceWidth * 1.2, faceHeight * 0.12);
  ctx.fillStyle = '#ffd000';
  ctx.fillRect(-faceWidth * 0.6, -faceHeight * 0.45, faceWidth * 1.2, faceHeight * 0.025);

  // Ornate golden diamond tilak
  ctx.fillStyle = '#ffd000';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.6, faceWidth * 0.012);
  ctx.beginPath();
  ctx.moveTo(0, -faceHeight * 0.37);
  ctx.lineTo(faceWidth * 0.07, -faceHeight * 0.24);
  ctx.lineTo(0, -faceHeight * 0.13);
  ctx.lineTo(-faceWidth * 0.07, -faceHeight * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawSpiderEyes(ctx, landmarks, blendshapes, w, h, mirror, universe, faceWidth, angle) {
  const leftOuter = toScreen(landmarks[33], w, h, mirror);
  const leftInner = toScreen(landmarks[133], w, h, mirror);
  const rightInner = toScreen(landmarks[362], w, h, mirror);
  const rightOuter = toScreen(landmarks[263], w, h, mirror);

  const blinkL = getBlendshape(blendshapes, 'eyeBlinkLeft');
  const blinkR = getBlendshape(blendshapes, 'eyeBlinkRight');
  const squintL = getBlendshape(blendshapes, 'eyeSquintLeft') + getBlendshape(blendshapes, 'browDownLeft') * 0.65;
  const squintR = getBlendshape(blendshapes, 'eyeSquintRight') + getBlendshape(blendshapes, 'browDownRight') * 0.65;

  const eyes = [
    {
      cx: (leftOuter.x + leftInner.x) * 0.5,
      cy: (leftOuter.y + leftInner.y) * 0.5,
      side: mirror ? 1 : -1,
      openness: Math.max(0.16, 1 - blinkL * 0.85 - squintL * 0.35),
    },
    {
      cx: (rightOuter.x + rightInner.x) * 0.5,
      cy: (rightOuter.y + rightInner.y) * 0.5,
      side: mirror ? -1 : 1,
      openness: Math.max(0.16, 1 - blinkR * 0.85 - squintR * 0.35),
    },
  ];

  const is2099 = universe.maskStyle === 's2099';
  const isClassic = universe.maskStyle === 'classic';
  const isPunk = universe.maskStyle === 'punk';

  const eyeW = faceWidth * (isClassic ? 0.25 : 0.22);
  const eyeH = faceWidth * (is2099 ? 0.12 : isClassic ? 0.17 : 0.15);

  for (const eye of eyes) {
    ctx.save();
    ctx.translate(eye.cx, eye.cy);
    ctx.rotate(angle);
    ctx.scale(eye.side, eye.openness);

    const traceLens = () => {
      ctx.beginPath();
      if (is2099) {
        ctx.moveTo(-eyeW * 0.64, eyeH * 0.36);
        ctx.lineTo(-eyeW * 0.1, -eyeH * 0.48);
        ctx.lineTo(eyeW * 0.88, -eyeH * 0.76);
        ctx.lineTo(eyeW * 0.46, eyeH * 0.56);
        ctx.closePath();
      } else {
        ctx.moveTo(-eyeW * 0.6, eyeH * 0.28);
        ctx.bezierCurveTo(
          -eyeW * 0.36, -eyeH * 0.68,
          eyeW * 0.38, -eyeH * 0.94,
          eyeW * 0.86, -eyeH * 0.45
        );
        ctx.bezierCurveTo(
          eyeW * 0.8, eyeH * 0.48,
          eyeW * 0.1, eyeH * 0.84,
          -eyeW * 0.6, eyeH * 0.28
        );
        ctx.closePath();
      }
    };

    // Chromatic offset rim (Spider-Verse print misregistration)
    ctx.save();
    ctx.translate(2.5, 1.5);
    traceLens();
    ctx.strokeStyle = universe.secondary;
    ctx.lineWidth = Math.max(3, faceWidth * 0.032);
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.restore();

    // Main sculpted rim
    ctx.save();
    traceLens();
    ctx.shadowColor = universe.eyeGlow;
    ctx.shadowBlur = is2099 ? 20 : 10;
    ctx.fillStyle = universe.eyeRim;
    ctx.fill();
    ctx.lineWidth = Math.max(4.5, faceWidth * 0.048);
    ctx.strokeStyle = universe.eyeRim;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // Inner lens gradient
    traceLens();
    const lensGrad = ctx.createLinearGradient(0, -eyeH, 0, eyeH);
    if (is2099) {
      lensGrad.addColorStop(0, '#ff859d');
      lensGrad.addColorStop(0.5, '#ff1738');
      lensGrad.addColorStop(1, '#990020');
    } else {
      lensGrad.addColorStop(0, '#ffffff');
      lensGrad.addColorStop(0.7, universe.eyeInner);
      lensGrad.addColorStop(1, '#cfd9f2');
    }
    ctx.fillStyle = lensGrad;
    ctx.fill();

    // Specular comic glass highlight
    if (!is2099) {
      ctx.fillStyle = isPunk ? 'rgba(0, 240, 255, 0.42)' : 'rgba(180, 230, 255, 0.6)';
      ctx.beginPath();
      ctx.ellipse(eyeW * 0.22, -eyeH * 0.18, eyeW * 0.24, eyeH * 0.14, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

export function drawSpiderMask(ctx, person, w, h, mirror, time) {
  const { landmarks, blendshapes, universe, glitchAmount = 0 } = person;
  if (!landmarks || landmarks.length < 460) return;

  const head = buildHeadContour(landmarks, w, h, mirror);

  // Subtle periodic Spider-Verse dimensional hiccup + full transition glitch
  const microGlitch = Math.sin(time * 0.011 + person.id * 4.7) > 0.985 ? 0.35 : 0;
  const g = Math.max(glitchAmount, microGlitch);
  const jx = g > 0 ? (Math.random() - 0.5) * 20 * g : 0;
  const jy = g > 0 ? (Math.random() - 0.5) * 10 * g : 0;

  ctx.save();
  ctx.translate(jx, jy);

  // Back accessories
  if (universe.maskStyle === 'gwen') {
    drawGwenHood(ctx, head, universe);
  } else if (universe.maskStyle === 'punk') {
    drawPunkMohawk(ctx, head, time);
  }

  // Chromatic RGB split ghost silhouette (subtle always, strong on glitch)
  const split = 2.5 + g * 12;
  ctx.save();
  ctx.globalAlpha = 0.22 + g * 0.35;
  ctx.translate(-split, 0);
  traceSmoothPolygon(ctx, head.pts);
  ctx.fillStyle = '#00f0ff';
  ctx.fill();
  ctx.translate(split * 2, 0);
  traceSmoothPolygon(ctx, head.pts);
  ctx.fillStyle = '#ff007f';
  ctx.fill();
  ctx.restore();

  // Clip to fitted mask silhouette
  ctx.save();
  traceSmoothPolygon(ctx, head.pts);
  ctx.clip();

  // 3D volumetric shading gradient
  const grad = ctx.createRadialGradient(
    head.nose.x - head.faceWidth * 0.08,
    head.nose.y - head.faceHeight * 0.08,
    head.faceWidth * 0.06,
    head.center.x,
    head.center.y,
    head.faceHeight * 0.78
  );
  grad.addColorStop(0, universe.maskHighlight);
  grad.addColorStop(0.55, universe.maskBase);
  grad.addColorStop(1, universe.maskShadow);
  ctx.fillStyle = grad;
  ctx.fillRect(
    head.center.x - head.faceWidth,
    head.center.y - head.faceHeight,
    head.faceWidth * 2,
    head.faceHeight * 2
  );

  // Micro-hex CGI suit fabric texture
  const hexPat = getHexFabricPattern(ctx);
  if (hexPat) {
    ctx.fillStyle = hexPat;
    ctx.fillRect(
      head.center.x - head.faceWidth,
      head.center.y - head.faceHeight,
      head.faceWidth * 2,
      head.faceHeight * 2
    );
  }

  // Universe patterns
  if (universe.maskStyle === 's2099') {
    draw2099Markings(ctx, head, universe);
  } else {
    drawMaskWebs(ctx, head, landmarks, w, h, mirror, universe);
    if (universe.maskStyle === 'india') {
      drawIndiaMarkings(ctx, head, universe);
    }
  }

  // Comic Ben-Day halftone + hand-inked cross-hatching on shadow side!
  const ht = getHalftonePattern(ctx);
  if (ht) {
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = ht;
    ctx.fillRect(head.center.x, head.center.y - head.faceHeight, head.faceWidth, head.faceHeight * 2);
    ctx.restore();
  }
  const hatch = getCrossHatchPattern(ctx);
  if (hatch) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = hatch;
    ctx.fillRect(
      head.center.x + head.faceWidth * 0.15,
      head.center.y - head.faceHeight * 0.2,
      head.faceWidth,
      head.faceHeight * 1.4
    );
    ctx.restore();
  }

  // Crisp bright neon rim light along edge (Spider-Verse key lighting!)
  traceSmoothPolygon(ctx, head.pts);
  ctx.strokeStyle = universe.rimColor;
  ctx.lineWidth = Math.max(5, head.faceWidth * 0.055);
  ctx.globalAlpha = 0.72;
  ctx.stroke();

  ctx.restore(); // End mask clip

  // Bold hand-inked comic outline
  traceSmoothPolygon(ctx, head.pts);
  ctx.strokeStyle = '#08070d';
  ctx.lineWidth = Math.max(2.8, head.faceWidth * 0.026);
  ctx.stroke();

  // Pavitr's flowing comic hair tufts over forehead
  if (universe.maskStyle === 'india') {
    drawPavitrHair(ctx, head, time);
  }

  // Expressive sculpted eyes
  drawSpiderEyes(ctx, landmarks, blendshapes, w, h, mirror, universe, head.faceWidth, head.angle);

  ctx.restore();
  return head;
}

export function drawSpiderChestAndAccessories(ctx, person, w, h, mirror, time) {
  const { pose, universe } = person;
  if (!pose || pose.length < 25) return;

  const lShoulder = toScreen(pose[11], w, h, mirror);
  const rShoulder = toScreen(pose[12], w, h, mirror);
  const lElbow = toScreen(pose[13], w, h, mirror);
  const rElbow = toScreen(pose[14], w, h, mirror);
  const lHip = toScreen(pose[23], w, h, mirror);
  const rHip = toScreen(pose[24], w, h, mirror);

  const shoulderDist = Math.hypot(rShoulder.x - lShoulder.x, rShoulder.y - lShoulder.y);
  if (shoulderDist < 28) return;

  const chestX = (lShoulder.x + rShoulder.x) * 0.5;
  const chestY = (lShoulder.y + rShoulder.y) * 0.5 + shoulderDist * 0.32;
  const hipX = (lHip.x + rHip.x) * 0.5;
  const hipY = (lHip.y + rHip.y) * 0.5;
  const angle = Math.atan2(rShoulder.y - lShoulder.y, rShoulder.x - lShoulder.x);

  // Spider-Man 2099 translucent glowing hard-light laser web cape!
  if (universe.maskStyle === 's2099') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 23, 56, 0.75)';
    ctx.fillStyle = 'rgba(255, 23, 56, 0.16)';
    ctx.shadowColor = '#ff1738';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2;
    [
      [lShoulder, lElbow, lHip],
      [rShoulder, rElbow, rHip],
    ].forEach(([sh, el, hp]) => {
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(el.x, el.y);
      ctx.lineTo(hp.x, hp.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }

  // Subtle translucent suit color aura over torso
  ctx.save();
  const torsoGrad = ctx.createRadialGradient(
    chestX, chestY, shoulderDist * 0.08,
    (chestX + hipX) * 0.5, (chestY + hipY) * 0.5, shoulderDist * 0.98
  );
  torsoGrad.addColorStop(0, universe.accent + '4d');
  torsoGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.ellipse(chestX, chestY + shoulderDist * 0.14, shoulderDist * 0.68, shoulderDist * 0.82, angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Spider Chest Emblem
  const size = shoulderDist * 0.27;
  ctx.save();
  ctx.translate(chestX, chestY);
  ctx.rotate(angle);

  // Miles spray-paint stencil glow mist
  if (universe.emblemStyle === 'spray') {
    const mist = ctx.createRadialGradient(0, 0, size * 0.1, 0, 0, size * 1.25);
    mist.addColorStop(0, 'rgba(255, 30, 60, 0.45)');
    mist.addColorStop(1, 'rgba(255, 30, 60, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.arc(0, 0, size * 1.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle =
    universe.maskStyle === 'miles' || universe.maskStyle === 's2099'
      ? universe.accent
      : universe.maskStyle === 'india'
      ? '#ffd000'
      : '#0d0c14';
  ctx.strokeStyle = universe.maskStyle === 'india' ? '#00d4ff' : universe.rimColor;
  ctx.lineWidth = Math.max(1.6, size * 0.08);
  ctx.shadowColor = universe.accent;
  ctx.shadowBlur = 14;

  // Spider body
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.22, size * 0.16, size * 0.2, 0, 0, Math.PI * 2);
  ctx.ellipse(0, size * 0.2, size * 0.22, size * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // 8 stylized legs
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = Math.max(2.2, size * 0.115);

  const legSpecs = [
    [-0.18, -0.18, -0.74, -0.6, -0.98, -1.08],
    [-0.2, -0.04, -0.84, -0.22, -1.1, -0.52],
    [-0.2, 0.12, -0.84, 0.28, -1.04, 0.74],
    [-0.16, 0.26, -0.64, 0.7, -0.8, 1.18],
  ];

  [-1, 1].forEach((side) => {
    for (const [x0, y0, x1, y1, x2, y2] of legSpecs) {
      ctx.beginPath();
      ctx.moveTo(side * x0 * size, y0 * size);
      ctx.lineTo(side * x1 * size, y1 * size);
      ctx.lineTo(side * x2 * size, y2 * size);
      ctx.stroke();
    }
  });

  // Spray drips for Miles
  if (universe.emblemStyle === 'spray') {
    ctx.fillStyle = '#ff1e3c';
    [-0.25, 0.08, 0.35].forEach((dx, idx) => {
      const dripLen = size * (0.45 + idx * 0.18);
      ctx.fillRect(dx * size, size * 0.45, Math.max(2, size * 0.055), dripLen);
    });
  }

  ctx.restore();

  // Pavitr Prabhakar golden wrist & arm bangles (Image 4!)
  if (universe.maskStyle === 'india') {
    [15, 16, 13, 14].forEach((idx) => {
      const pt = pose[idx];
      if (!pt || (pt.visibility !== undefined && pt.visibility < 0.45)) return;
      const wp = toScreen(pt, w, h, mirror);
      ctx.save();
      ctx.strokeStyle = '#ffd000';
      ctx.shadowColor = '#ffaa00';
      ctx.shadowBlur = 12;
      ctx.lineWidth = Math.max(4.5, shoulderDist * 0.045);
      ctx.beginPath();
      ctx.ellipse(wp.x, wp.y, shoulderDist * 0.09, shoulderDist * 0.048, 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  void time;
}
