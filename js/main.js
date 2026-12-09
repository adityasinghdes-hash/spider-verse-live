// SPIDER-VERSE LIVE v3 — one clear idea:
//   the whole world turns into a comic, people turn into graphic Spiders,
//   and your HANDS are the controllers for particle super powers.

import { UNIVERSES, getUniverseByIndex } from './universes.js';
import { drawSpiderMask, drawSpiderChestAndAccessories } from './masks.js';
import { SpiderVFX } from './vfx.js';
import { MultiverseTracker } from './tracker.js';
import { spiderAudio } from './audio.js';
import { music } from './music.js';
import { paintSuit } from './suit.js';
import { ComicGL, LOOKS } from './comic.js';
import { PowerEngine, THEMES } from './powers.js';

const $ = (id) => document.getElementById(id);
const on = (id, ev, fn) => $(id)?.addEventListener(ev, fn);

const video = $('webcam');
const canvas = $('stage');
const ctx = canvas.getContext('2d', { alpha: false });
const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;

const state = {
  running: false,
  demoMode: false,
  facingMode: 'user',
  activeStream: null,
  mirror: true,
  uiHidden: false,
  lastVideoTime: -1,
  lastPeople: [],
  lastHands: [],
  fpsFrames: 0,
  fpsLastCheck: performance.now(),
  lastFrame: performance.now(),
  countKey: '',
  beat: 0,
  segVote: 0,
  silhouetteOk: false,
  lookIdx: 0,
  pal: LOOKS[0].rgb.map((c) => [...c]),
  panels: true,
};

const vfx = new SpiderVFX();
const comic = new ComicGL();
const tracker = new MultiverseTracker(isMobile);

const powers = new PowerEngine(isMobile, {
  web: (hd) => {
    const w = canvas.width;
    const h = canvas.height;
    spiderAudio.playThwip();
    const p0 = hd.pts[9];
    const d = hd.dir;
    let t = 2400;
    if (d.x > 0.001) t = Math.min(t, (w - 30 - p0.x) / d.x);
    else if (d.x < -0.001) t = Math.min(t, (30 - p0.x) / d.x);
    if (d.y > 0.001) t = Math.min(t, (h - 30 - p0.y) / d.y);
    else if (d.y < -0.001) t = Math.min(t, (30 - p0.y) / d.y);
    t = Math.max(120, t);
    const col = hd.person ? hd.person.universe.accent : '#ff2a4b';
    vfx.spawnWeb(p0.x, p0.y, p0.x + d.x * t, p0.y + d.y * t, '#ffffff', col);
  },
  look: () => nextLook(),
  blast: (person) => {
    vfx.triggerGlobalGlitch(0.8);
    state.beat = 1;
    if (person) {
      tracker.swapPerson(person); // power-up transformation!
      person.nameUntil = performance.now() + 2200;
    }
  },
});

// ---------------------------------------------------------------- layers
const mk = () => {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')];
};
const [segMaskCanvas, segMaskCtx] = mk();
const [personCanvas, personCtx] = mk(); // white silhouette (alpha only)
const [inkCanvas, inkCtx] = mk(); // black silhouette (ink outline)
const [tintCanvas, tintCtx] = mk(); // accent silhouette (neon rim)
const [suitCanvas, suitCtx] = mk();
const [bodyCanvas, bodyCtx] = mk();
const [shadeCanvas, shadeCtx] = mk();
const [bgCanvas, bgCtx] = mk(); // fallback comic bg when WebGL is unavailable
let segImageData = null;

function ensure(c, w, h) {
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
}

let dotPat = null;
function halftone(target) {
  if (dotPat) return dotPat;
  const t = document.createElement('canvas');
  t.width = t.height = 10;
  const g = t.getContext('2d');
  g.fillStyle = 'rgba(10,6,24,0.24)';
  g.beginPath();
  g.arc(2.5, 2.5, 1.6, 0, Math.PI * 2);
  g.arc(7.5, 7.5, 1.3, 0, Math.PI * 2);
  g.fill();
  dotPat = target.createPattern(t, 'repeat');
  return dotPat;
}

// ---------------------------------------------------------------- UI helpers
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1400);
}
function setCount(n) {
  const k = String(n);
  if (k === state.countKey) return;
  state.countKey = k;
  const el = $('earth-counter');
  if (el) el.textContent = n === 0 ? '—' : `×${n}`;
}

function nextLook() {
  state.lookIdx = (state.lookIdx + 1) % LOOKS.length;
  vfx.triggerGlobalGlitch(0.55);
  state.beat = 1;
}

// ---------------------------------------------------------------- tracker events
tracker.onPersonEnter = (person) => {
  spiderAudio.playPortal();
  vfx.spawnEntryPortal(person.headCenter.x, person.headCenter.y + person.faceWidth * 0.45, person.faceWidth * 2.1, person.universe);
  vfx.triggerGlobalGlitch(0.5);
  powers.burstFromPeople([person], canvas.width, canvas.height, state.mirror, 1.4);
};
tracker.onSwapGesture = () => swapAll();
tracker.onProximitySense = () => spiderAudio.playSpiderSense();

function swapAll() {
  spiderAudio.playGlitch();
  music.scratch();
  vfx.triggerGlobalGlitch(1);
  const now = performance.now();
  if (state.demoMode) {
    demoShift = (demoShift + 7) % UNIVERSES.length;
    return;
  }
  tracker.shuffleAllUniverses();
  for (const p of tracker.trackedPeople) {
    p.nameUntil = now + 2200;
    vfx.spawnEntryPortal(p.headCenter.x, p.headCenter.y + p.faceWidth * 0.45, p.faceWidth * 1.9, p.universe);
  }
  powers.burstFromPeople(state.lastPeople, canvas.width, canvas.height, state.mirror, 1.2);
}

let beatsSinceLook = 0;
music.onBeat = () => {
  state.beat = 1;
  state.beatCount++;
  beatsSinceLook++;
  if (!state.demoMode) powers.burstFromPeople(state.lastPeople, canvas.width, canvas.height, state.mirror, 0.5);
  if (beatsSinceLook >= 32) {
    beatsSinceLook = 0;
    nextLook(); // the world keeps changing with the music
  }
};

// ---------------------------------------------------------------- silhouette
function updateSilhouette(segMask, w, h, people) {
  const mw = segMask.width;
  const mh = segMask.height;
  if (segMaskCanvas.width !== mw || segMaskCanvas.height !== mh) {
    segMaskCanvas.width = mw;
    segMaskCanvas.height = mh;
    segImageData = segMaskCtx.createImageData(mw, mh);
  }
  const f = segMask.getAsFloat32Array();

  // auto-detect an inverted mask: the nose of a detected face must be "person"
  for (const p of people) {
    const u = state.mirror ? 1 - p.headCenter.x / w : p.headCenter.x / w;
    const v = p.headCenter.y / h;
    const ix = Math.max(0, Math.min(mw - 1, Math.floor(u * mw)));
    const iy = Math.max(0, Math.min(mh - 1, Math.floor(v * mh)));
    state.segVote = Math.max(-30, Math.min(30, state.segVote + (f[iy * mw + ix] > 0.5 ? 1 : -1)));
  }
  const inv = state.segVote < 0;
  const px = segImageData.data;
  for (let i = 0; i < f.length; i++) {
    const c = inv ? 1 - f[i] : f[i];
    const a = c <= 0.42 ? 0 : c >= 0.72 ? 255 : Math.floor(((c - 0.42) / 0.3) * 255);
    const p = i * 4;
    px[p] = px[p + 1] = px[p + 2] = 255;
    px[p + 3] = a;
  }
  segMaskCtx.putImageData(segImageData, 0, 0);

  ensure(personCanvas, w, h);
  personCtx.clearRect(0, 0, w, h);
  personCtx.save();
  if (state.mirror) {
    personCtx.translate(w, 0);
    personCtx.scale(-1, 1);
  }
  personCtx.drawImage(segMaskCanvas, 0, 0, w, h);
  personCtx.restore();

  const colorize = (target, tctx, fill) => {
    ensure(target, w, h);
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, w, h);
    tctx.drawImage(personCanvas, 0, 0);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = fill;
    tctx.fillRect(0, 0, w, h);
    tctx.globalCompositeOperation = 'source-over';
  };
  colorize(inkCanvas, inkCtx, '#07040d');

  let fill = '#ff2a4b';
  if (people.length) {
    const sorted = [...people].sort((a, b) => a.headCenter.x - b.headCenter.x);
    const g = tintCtx.createLinearGradient(0, 0, w, 0);
    let last = -1;
    for (const p of sorted) {
      let o = clamp01(p.headCenter.x / w);
      if (o <= last) o = Math.min(1, last + 0.001);
      last = o;
      g.addColorStop(o, p.universe.accent);
    }
    fill = g;
  }
  colorize(tintCanvas, tintCtx, fill);
  segMask.close?.();
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function compositeBodies(people, bg, w, h, now) {
  ensure(bodyCanvas, w, h);
  bodyCtx.globalCompositeOperation = 'source-over';
  bodyCtx.clearRect(0, 0, w, h);
  bodyCtx.drawImage(bg, 0, 0, w, h); // comic-graded person
  bodyCtx.globalCompositeOperation = 'destination-in';
  bodyCtx.drawImage(personCanvas, 0, 0);
  bodyCtx.globalCompositeOperation = 'source-over';

  // greyscale comic shading, taken before the suit covers the person
  ensure(shadeCanvas, w, h);
  shadeCtx.globalCompositeOperation = 'source-over';
  shadeCtx.clearRect(0, 0, w, h);
  shadeCtx.drawImage(bodyCanvas, 0, 0);
  shadeCtx.globalCompositeOperation = 'saturation';
  shadeCtx.fillStyle = '#808080';
  shadeCtx.fillRect(0, 0, w, h);
  shadeCtx.globalCompositeOperation = 'destination-in';
  shadeCtx.drawImage(personCanvas, 0, 0);
  shadeCtx.globalCompositeOperation = 'source-over';

  ensure(suitCanvas, w, h);
  suitCtx.globalCompositeOperation = 'source-over';
  suitCtx.clearRect(0, 0, w, h);
  let any = false;
  for (const p of people) any = paintSuit(suitCtx, p, w, h, state.mirror, now) || any;
  if (any) {
    suitCtx.globalCompositeOperation = 'destination-in';
    suitCtx.drawImage(personCanvas, 0, 0);
    suitCtx.globalCompositeOperation = 'source-over';
    bodyCtx.drawImage(suitCanvas, 0, 0);
    bodyCtx.globalCompositeOperation = 'soft-light';
    bodyCtx.drawImage(shadeCanvas, 0, 0);
    bodyCtx.globalAlpha = 0.6;
    bodyCtx.drawImage(shadeCanvas, 0, 0);
    bodyCtx.globalAlpha = 1;
    bodyCtx.globalCompositeOperation = 'source-over';
  }
  return bodyCanvas;
}

// ---------------------------------------------------------------- comic world
function updatePalette(dt) {
  const target = LOOKS[state.lookIdx].rgb;
  const k = 1 - Math.exp(-dt * 5);
  for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) state.pal[i][c] += (target[i][c] - state.pal[i][c]) * k;
}

function renderWorld(w, h) {
  if (comic.ok) {
    const out = comic.render(video, state.mirror, state.pal, state.beat * 0.8, w, h);
    if (out) return out;
  }
  // fallback: soft comic grade in 2D
  ensure(bgCanvas, w, h);
  bgCtx.save();
  if (state.mirror) {
    bgCtx.translate(w, 0);
    bgCtx.scale(-1, 1);
  }
  bgCtx.drawImage(video, 0, 0, w, h);
  bgCtx.restore();
  bgCtx.globalCompositeOperation = 'soft-light';
  const g = bgCtx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(255,0,170,0.5)');
  g.addColorStop(1, 'rgba(0,200,255,0.5)');
  bgCtx.fillStyle = g;
  bgCtx.fillRect(0, 0, w, h);
  bgCtx.globalCompositeOperation = 'source-over';
  const pat = halftone(bgCtx);
  if (pat) {
    bgCtx.fillStyle = pat;
    bgCtx.fillRect(0, 0, w, h);
  }
  return bgCanvas;
}

// floating comic "windows" into other universes (like the reference frames)
function drawPanels(src, w, h, now) {
  const look = LOOKS[state.lookIdx];
  const n = isMobile ? 2 : 3;
  const defs = [
    { ax: 0.14, ay: 0.2, sw: 0.22, sh: 0.34, rot: -0.05, sx: 0.55, sy: 0.15 },
    { ax: 0.8, ay: 0.55, sw: 0.2, sh: 0.3, rot: 0.04, sx: 0.1, sy: 0.55 },
    { ax: 0.82, ay: 0.16, sw: 0.16, sh: 0.22, rot: 0.06, sx: 0.4, sy: 0.4 },
  ];
  for (let i = 0; i < n; i++) {
    const d = defs[i];
    const pw = w * d.sw * (1 + state.beat * 0.025);
    const ph = h * d.sh * (1 + state.beat * 0.025);
    const x = w * d.ax + Math.sin(now / 1700 + i * 2.1) * 10;
    const y = h * d.ay + Math.cos(now / 1400 + i * 1.3) * 12;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(d.rot + Math.sin(now / 2300 + i) * 0.012);
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#07040d';
    ctx.fillRect(-pw / 2 - 7, -ph / 2 - 7, pw + 14, ph + 14);
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.rect(-pw / 2, -ph / 2, pw, ph);
    ctx.clip();
    const sw = src.width * d.sw * 0.9;
    const sh = src.height * d.sh * 0.9;
    ctx.drawImage(src, src.width * d.sx, src.height * d.sy, sw, sh, -pw / 2, -ph / 2, pw, ph);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `${look.border[i % 3]}aa`;
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctx.globalCompositeOperation = 'source-over';
    const pat = halftone(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(d.rot + Math.sin(now / 2300 + i) * 0.012);
    ctx.lineWidth = 6;
    ctx.strokeStyle = look.border[i % 3];
    ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
    ctx.restore();
  }
}

function vignette(w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.5, w / 2, h / 2, Math.max(w, h) * 0.78);
  g.addColorStop(0, 'rgba(8,0,20,0)');
  g.addColorStop(1, 'rgba(8,0,20,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

const GESTURE_ICON = { palm: '✋', fist: '✊', point: '☝️', web: '🤟', peace: '✌️' };
function drawHandBadges() {
  ctx.save();
  ctx.font = `${isMobile ? 26 : 30}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const hd of state.lastHands) {
    const ic = GESTURE_ICON[hd.gesture];
    if (!ic || hd.streak < 2) continue;
    ctx.globalAlpha = 0.9;
    ctx.fillText(ic, hd.x, hd.pts[0].y + hd.size * 0.9);
  }
  ctx.restore();
}

// ================================================================ DEMO MODE
let demoShift = 0;
function renderDemo(now, dt) {
  const w = canvas.width;
  const h = canvas.height;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  const pal = LOOKS[state.lookIdx].pal;
  bg.addColorStop(0, pal[1]);
  bg.addColorStop(0.55, pal[2]);
  bg.addColorStop(1, pal[0]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const pat = halftone(ctx);
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  state.lastPeople = [];
  setCount(3);
  [0, 1, 3].forEach((b, slot) => {
    const u = getUniverseByIndex(b * 5 + demoShift);
    const x = w * (0.24 + slot * 0.26) + Math.sin(now * 0.0014 + slot * 2) * 24;
    const y = h * 0.42 + Math.cos(now * 0.002 + slot) * 10;
    const r = Math.min(w, h) * 0.09;
    ctx.save();
    ctx.shadowColor = '#07040d';
    ctx.fillStyle = u.torso;
    ctx.strokeStyle = '#07040d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 2.6, r * 1.5, r * 1.8, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.85, r * 1.05, 0, 0, Math.PI * 2);
    ctx.fillStyle = u.maskBase;
    ctx.fill();
    ctx.stroke();
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.ellipse(x + s * r * 0.34, y - r * 0.05, r * 0.26, r * 0.17, s * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = u.eyeInner;
      ctx.fill();
      ctx.strokeStyle = u.eyeRim;
      ctx.lineWidth = 4;
      ctx.stroke();
    });
    ctx.restore();
  });
  // demo "hand": your mouse / finger acts like a palm (hold to charge, release to blast)
  const hands = demoPointer.down
    ? [{ id: 1, gesture: demoPointer.gesture, streak: 10, x: demoPointer.x, y: demoPointer.y, size: 60, pts: Array.from({ length: 21 }, () => ({ x: demoPointer.x, y: demoPointer.y })), dir: { x: 1, y: -0.4 }, person: null }]
    : [];
  if (hands[0]) {
    hands[0].pts[8] = { x: demoPointer.x + 20, y: demoPointer.y - 8 };
    hands[0].pts[5] = { x: demoPointer.x, y: demoPointer.y };
  }
  powers.update(dt, now, hands, [], w, h, music.level.bass);
  powers.draw(ctx, now, music.level.bass);
  vfx.renderForeground(ctx, w, h, now);
  vignette(w, h);
}
const demoPointer = { down: false, x: 0, y: 0, gesture: 'palm' };
canvas.addEventListener('pointerdown', (e) => {
  if (!state.demoMode) return;
  const r = canvas.getBoundingClientRect();
  demoPointer.down = true;
  demoPointer.gesture = e.shiftKey ? 'point' : e.ctrlKey ? 'fist' : 'palm';
  demoPointer.x = ((e.clientX - r.left) / r.width) * canvas.width;
  demoPointer.y = ((e.clientY - r.top) / r.height) * canvas.height;
});
canvas.addEventListener('pointermove', (e) => {
  if (!demoPointer.down) return;
  const r = canvas.getBoundingClientRect();
  demoPointer.x = ((e.clientX - r.left) / r.width) * canvas.width;
  demoPointer.y = ((e.clientY - r.top) / r.height) * canvas.height;
});
window.addEventListener('pointerup', () => {
  demoPointer.down = false;
});

// ================================================================ LIVE LOOP
function renderLoop(now) {
  if (!state.running) return;
  requestAnimationFrame(renderLoop);
  const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
  state.lastFrame = now;
  music.update(now);
  const bass = music.level.bass;
  state.beat = Math.max(0, state.beat - dt * 3);
  updatePalette(dt);

  state.fpsFrames++;
  if (now - state.fpsLastCheck >= 600) {
    const el = $('fps-pill');
    if (el) el.textContent = `${Math.round((state.fpsFrames * 1000) / (now - state.fpsLastCheck))}`;
    state.fpsFrames = 0;
    state.fpsLastCheck = now;
  }

  if (state.demoMode) {
    renderDemo(now, dt);
    return;
  }
  if (!video || video.readyState < 2) return;
  const w = canvas.width;
  const h = canvas.height;

  if (video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = video.currentTime;
    const res = tracker.processFrame(video, now, w, h, state.mirror, true);
    state.lastPeople = res.people;
    state.lastHands = res.hands;
    for (const p of res.people) p.mirrorX = state.mirror;
    if (res.segMask) {
      updateSilhouette(res.segMask, w, h, res.people);
      state.silhouetteOk = true;
    }
  }
  const people = state.lastPeople;
  setCount(people.length);

  // 1) the whole world as a comic
  const world = renderWorld(w, h);
  ctx.drawImage(world, 0, 0, w, h);
  if (state.panels) drawPanels(world, w, h, now);

  vfx.renderBackPortals(ctx, now);

  // 2) bodies → graphic spiders
  if (!state.silhouetteOk && people.length) {
    // safety net (no segmentation model): paint the suit straight from the skeleton
    ensure(suitCanvas, w, h);
    suitCtx.globalCompositeOperation = 'source-over';
    suitCtx.clearRect(0, 0, w, h);
    let any = false;
    for (const p of people) any = paintSuit(suitCtx, p, w, h, state.mirror, now) || any;
    if (any) {
      ctx.save();
      ctx.shadowColor = '#07040d';
      for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) {
        ctx.shadowOffsetX = dx;
        ctx.shadowOffsetY = dy;
        ctx.shadowBlur = 0;
        ctx.drawImage(suitCanvas, 0, 0, w, h);
      }
      ctx.restore();
      ctx.drawImage(suitCanvas, 0, 0, w, h);
    }
  }
  if (state.silhouetteOk && personCanvas.width === w && people.length) {
    // ink outline (comic contour)
    const o = isMobile ? 3 : 3.5;
    for (const [dx, dy] of isMobile ? [[-o, 0], [o, 0], [0, -o], [0, o]] : [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, o], [-o, o], [o, -o]]) {
      ctx.drawImage(inkCanvas, dx, dy, w, h);
    }
    // neon rim (cheap CMYK misregistration)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45 + bass * 0.35;
    ctx.drawImage(tintCanvas, -6, 0, w, h);
    ctx.globalAlpha = 0.3;
    ctx.drawImage(tintCanvas, 6, 2, w, h);
    ctx.restore();
    ctx.drawImage(compositeBodies(people, world, w, h, now), 0, 0, w, h);
  }

  // 3) faces, emblems, short name tags
  for (const person of people) {
    if (person.pose) drawSpiderChestAndAccessories(ctx, person, w, h, state.mirror, now);
    const head = person.landmarks ? drawSpiderMask(ctx, person, w, h, state.mirror, now) : null;
    if (person.spiderSense > 0.6 && head) vfx.drawSpiderSense(ctx, head.center, head.faceWidth, now, person.spiderSense);
    if (now < person.nameUntil) vfx.drawPersonBadge(ctx, person, Math.min(1, (person.nameUntil - now) / 500));
  }

  // 4) hand-controlled powers + particles
  powers.update(dt, now, state.lastHands, people, w, h, bass);
  powers.draw(ctx, now, bass);
  drawHandBadges();

  vfx.renderForeground(ctx, w, h, now);
  vignette(w, h);
}

// ================================================================ snapshot
function snap() {
  const f = $('flash-overlay');
  f?.classList.add('flash');
  setTimeout(() => f?.classList.remove('flash'), 60);
  spiderAudio.playGlitch();
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const o = out.getContext('2d');
  o.drawImage(canvas, 0, 0);
  const pad = Math.max(12, Math.floor(out.width * 0.014));
  o.strokeStyle = '#fff';
  o.lineWidth = pad;
  o.strokeRect(pad / 2, pad / 2, out.width - pad, out.height - pad);
  const a = document.createElement('a');
  a.download = `spider-verse-${Date.now()}.png`;
  a.href = out.toDataURL('image/png');
  a.click();
  toast('📸');
}

// ================================================================ startup
async function openCameraStream(facingMode) {
  if (state.activeStream) {
    state.activeStream.getTracks().forEach((t) => t.stop());
    state.activeStream = null;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: { ideal: facingMode } },
      audio: false,
    });
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }
  state.activeStream = stream;
  state.facingMode = facingMode;
  state.mirror = facingMode === 'user';
  video.srcObject = stream;
  await new Promise((res) => {
    video.onloadedmetadata = () => res();
  });
  await video.play();
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const k = Math.min(1, (isMobile ? 900 : 1280) / Math.max(vw, vh));
  canvas.width = Math.round(vw * k);
  canvas.height = Math.round(vh * k);
  state.lastVideoTime = -1;
}

function startSong() {
  // must run inside the click so iOS/Chrome allow audio
  music.playUrl('assets/theme.mp3').then((ok) => {
    $('btn-music')?.classList.toggle('active', true);
    if (!ok) console.warn('Using generated beat');
  });
}

async function startLive() {
  spiderAudio.init();
  startSong();
  const bStart = $('btn-start-cam');
  const bDemo = $('btn-start-demo');
  if (bStart) bStart.disabled = true;
  if (bDemo) bDemo.disabled = true;
  $('loading-status')?.classList.remove('hidden');
  const prog = (pct, msg) => {
    const f = $('loader-fill');
    const t = $('loading-text');
    if (f) f.style.width = `${pct}%`;
    if (t) t.textContent = msg;
  };
  try {
    prog(8, 'Camera…');
    await openCameraStream(state.facingMode);
    await tracker.init(prog);
    state.demoMode = false;
    state.running = true;
    $('start-screen')?.classList.add('hidden');
    spiderAudio.playPortal();
    state.lastFrame = performance.now();
    requestAnimationFrame(renderLoop);
  } catch (err) {
    console.error(err);
    if (bStart) bStart.disabled = false;
    if (bDemo) bDemo.disabled = false;
    prog(0, `Couldn't start: ${err.message || err}`);
  }
}

function startDemo() {
  spiderAudio.init();
  startSong();
  canvas.width = 1280;
  canvas.height = 720;
  state.demoMode = true;
  state.running = true;
  $('start-screen')?.classList.add('hidden');
  toast('🖱️ hold = ✋  ·  ctrl = ✊  ·  shift = ☝️');
  state.lastFrame = performance.now();
  requestAnimationFrame(renderLoop);
}

function toggleUI(force) {
  state.uiHidden = force !== undefined ? force : !state.uiHidden;
  $('app')?.classList.toggle('ui-hidden', state.uiHidden);
  $('btn-show-ui')?.classList.toggle('hidden', !state.uiHidden);
}

on('btn-start-cam', 'click', startLive);
on('btn-start-demo', 'click', startDemo);
on('btn-glitch', 'click', swapAll);
on('btn-look', 'click', nextLook);
on('btn-fx', 'click', () => {
  const t = powers.cycleTheme();
  toast(`✨ ${t.id}`);
});
on('btn-panels', 'click', () => {
  state.panels = !state.panels;
  $('btn-panels')?.classList.toggle('active', state.panels);
});
on('btn-music', 'click', () => {
  const playing = music.toggle();
  $('btn-music')?.classList.toggle('active', playing);
});
on('btn-cam-switch', 'click', async () => {
  if (state.demoMode || !state.running) return;
  try {
    await openCameraStream(state.facingMode === 'user' ? 'environment' : 'user');
  } catch (e) {
    toast('📷 ✕');
  }
});
on('btn-snap', 'click', snap);
on('btn-kiosk', 'click', async () => {
  if (!document.fullscreenElement) {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      /* ignore */
    }
    toggleUI(true);
  } else {
    await document.exitFullscreen().catch(() => {});
    toggleUI(false);
  }
});
on('btn-show-ui', 'click', () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  toggleUI(false);
});
on('btn-help', 'click', () => $('help')?.classList.toggle('hidden'));
on('help', 'click', () => $('help')?.classList.add('hidden'));

window.addEventListener('keydown', (e) => {
  if (!state.running) return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    swapAll();
  } else if (k === 'l') nextLook();
  else if (k === 'f') $('btn-fx')?.click();
  else if (k === 'm') $('btn-music')?.click();
  else if (k === 'v') $('btn-cam-switch')?.click();
  else if (k === 'c') snap();
  else if (k === 'h') toggleUI();
  else if (k === 'k') $('btn-kiosk')?.click();
  else if (k === '?' || k === '/') $('btn-help')?.click();
});

$('btn-panels')?.classList.add('active');
void THEMES;
