// SPIDER-VERSE LIVE MIRROR v2 — main orchestrator
// Live background (untouched) + full-body suits + body auras + hand gestures + generative music

import { UNIVERSES, getUniverseByIndex } from './universes.js';
import { drawSpiderMask, drawSpiderChestAndAccessories } from './masks.js';
import { SpiderVFX } from './vfx.js';
import { MultiverseTracker } from './tracker.js';
import { spiderAudio } from './audio.js';
import { music } from './music.js';
import { AuraFX } from './fx.js';
import { paintSuit } from './suit.js';

const $ = (id) => document.getElementById(id);
const on = (id, ev, fn) => {
  const el = $(id);
  if (el) el.addEventListener(ev, fn);
};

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
  on2s: false,
  comicStyle: true,
  suit: true,
  uiHidden: false,
  lastVideoTime: -1,
  lastPersonCaptureAt: 0,
  lastPeople: [],
  lastHands: [],
  fpsFrames: 0,
  fpsLastCheck: performance.now(),
  lastFrame: performance.now(),
  countKey: '',
  beat: 0,
};

const vfx = new SpiderVFX();
const fx = new AuraFX(isMobile);
const tracker = new MultiverseTracker(isMobile);

// -------- offscreen layers ---------------------------------------------------
const mk = () => {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')];
};
const [segMaskCanvas, segMaskCtx] = mk();
const [personCanvas, personCtx] = mk(); // live person pixels (alpha = silhouette)
const [shadeCanvas, shadeCtx] = mk(); // greyscale person (keeps real light & folds)
const [suitCanvas, suitCtx] = mk(); // painted suit (clipped to silhouette)
const [bodyCanvas, bodyCtx] = mk(); // final stylised bodies
const [tintCanvas, tintCtx] = mk(); // accent-coloured silhouette (echo trail + chromatic rim)
const [tinyCanvas, tinyCtx] = mk(); // low-res video for pixel-mosaic glitch
tinyCanvas.width = 64;
tinyCanvas.height = 36;
let segImageData = null;

function ensureSize(c, w, h) {
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
}

let halftoneTile = null;
function getHalftone(target) {
  if (halftoneTile) return halftoneTile;
  const t = document.createElement('canvas');
  t.width = 12;
  t.height = 12;
  const g = t.getContext('2d');
  g.fillStyle = 'rgba(10, 8, 22, 0.2)';
  g.beginPath();
  g.arc(3, 3, 1.6, 0, Math.PI * 2);
  g.arc(9, 9, 1.3, 0, Math.PI * 2);
  g.fill();
  halftoneTile = target.createPattern(t, 'repeat');
  return halftoneTile;
}

// -------- tiny UI helpers -------------------------------------------------
let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1700);
}

function setCount(n) {
  const key = String(n);
  if (key === state.countKey) return;
  state.countKey = key;
  const el = $('earth-counter');
  if (el) el.textContent = n === 0 ? '—' : `×${n}`;
}

// -------- geometry helpers --------------------------------------------------
function chestOf(p, w, h) {
  if (p.pose) {
    const a = p.pose[11];
    const b = p.pose[12];
    const x = ((state.mirror ? 1 - a.x : a.x) + (state.mirror ? 1 - b.x : b.x)) * 0.5 * w;
    const y = ((a.y + b.y) * 0.5) * h;
    const sd = Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
    return { x, y: y + sd * 0.45, size: Math.max(sd, p.faceWidth * 1.4) };
  }
  return { x: p.headCenter.x, y: p.headCenter.y + p.faceWidth * 1.8, size: p.faceWidth * 1.6 };
}

function ringBurst(p, w, h, big = 1) {
  const c = chestOf(p, w, h);
  fx.spawnRing(c.x, c.y, c.size * 0.5, c.size * 2.2 * big, p.universe.accent, p.universe.secondary || '#ffffff', 1000);
}

// -------- tracker events ----------------------------------------------------
tracker.onPersonEnter = (person) => {
  spiderAudio.playPortal();
  vfx.spawnEntryPortal(person.headCenter.x, person.headCenter.y + person.faceWidth * 0.45, person.faceWidth * 2.1, person.universe);
  vfx.triggerGlobalGlitch(0.5);
  ringBurst(person, canvas.width, canvas.height, 1.2);
};

tracker.onSwapGesture = () => triggerUniverseSwap();

tracker.onHandEvent = ({ type, hand, person }) => {
  const w = canvas.width;
  const h = canvas.height;
  const now = performance.now();
  const col = person ? person.universe.accent : '#ff2a4b';
  if (type === 'web') {
    spiderAudio.playThwip();
    const p0 = hand.pts[9];
    const d = hand.dir;
    const margin = 30;
    let t = 1600;
    if (d.x > 0.001) t = Math.min(t, (w - margin - p0.x) / d.x);
    else if (d.x < -0.001) t = Math.min(t, (margin - p0.x) / d.x);
    if (d.y > 0.001) t = Math.min(t, (h - margin - p0.y) / d.y);
    else if (d.y < -0.001) t = Math.min(t, (margin - p0.y) / d.y);
    t = Math.max(120, t);
    vfx.spawnWeb(p0.x, p0.y, p0.x + d.x * t, p0.y + d.y * t, '#ffffff', col);
    fx.spawnRing(p0.x, p0.y, hand.size * 0.4, hand.size * 1.5, col, '#ffffff', 600);
  } else if (type === 'fist') {
    if (!person) return;
    tracker.swapPerson(person);
    person.nameUntil = now + 2600;
    music.scratch();
    vfx.spawnEntryPortal(person.headCenter.x, person.headCenter.y + person.faceWidth * 0.45, person.faceWidth * 1.9, person.universe);
    vfx.triggerGlobalGlitch(0.85);
    ringBurst(person, w, h, 1.3);
  } else if (type === 'peace') {
    spiderAudio.playSpiderSense();
    if (person) {
      person.spiderSense = 1;
      for (let k = 0; k < 3; k++) setTimeout(() => ringBurst(person, w, h, 1 + k * 0.35), k * 160);
    }
    vfx.triggerGlobalGlitch(0.4);
  }
};

tracker.onProximitySense = (a, b) => {
  spiderAudio.playSpiderSense();
  ringBurst(a, canvas.width, canvas.height, 0.8);
  ringBurst(b, canvas.width, canvas.height, 0.8);
};

music.onBeat = () => {
  state.beat = 1;
  if (state.demoMode || !state.lastPeople.length) return;
  for (const p of state.lastPeople) ringBurst(p, canvas.width, canvas.height, 0.9);
};

function triggerUniverseSwap() {
  spiderAudio.playGlitch();
  music.scratch();
  vfx.triggerGlobalGlitch(1.0);
  const now = performance.now();
  if (state.demoMode) {
    demoShift = (demoShift + 7) % UNIVERSES.length;
  } else {
    tracker.shuffleAllUniverses();
    for (const p of tracker.trackedPeople) {
      p.nameUntil = now + 2600;
      vfx.spawnEntryPortal(p.headCenter.x, p.headCenter.y + p.faceWidth * 0.45, p.faceWidth * 1.9, p.universe);
      ringBurst(p, canvas.width, canvas.height, 1.3);
    }
  }
}

// -------- video + silhouette layers ---------------------------------------
function drawVideoFrame(target, w, h) {
  target.save();
  if (state.mirror) {
    target.translate(w, 0);
    target.scale(-1, 1);
  }
  target.drawImage(video, 0, 0, w, h);
  target.restore();
}

function updateSegmentedPersonLayer(segMask, w, h) {
  if (!segMask) return false;
  const mw = segMask.width;
  const mh = segMask.height;
  if (segMaskCanvas.width !== mw || segMaskCanvas.height !== mh) {
    segMaskCanvas.width = mw;
    segMaskCanvas.height = mh;
    segImageData = segMaskCtx.createImageData(mw, mh);
  }
  const f = segMask.getAsFloat32Array();
  const px = segImageData.data;
  for (let i = 0; i < f.length; i++) {
    const c = f[i];
    const a = c <= 0.4 ? 0 : c >= 0.7 ? 255 : Math.floor(((c - 0.4) / 0.3) * 255);
    const p = i * 4;
    px[p] = 255;
    px[p + 1] = 255;
    px[p + 2] = 255;
    px[p + 3] = a;
  }
  segMaskCtx.putImageData(segImageData, 0, 0);

  ensureSize(personCanvas, w, h);
  personCtx.globalCompositeOperation = 'source-over';
  personCtx.clearRect(0, 0, w, h);
  personCtx.save();
  if (state.mirror) {
    personCtx.translate(w, 0);
    personCtx.scale(-1, 1);
  }
  personCtx.drawImage(segMaskCanvas, 0, 0, w, h);
  personCtx.restore();
  personCtx.globalCompositeOperation = 'source-in';
  drawVideoFrame(personCtx, w, h);
  if (state.comicStyle) {
    const pat = getHalftone(personCtx);
    if (pat) {
      personCtx.globalCompositeOperation = 'source-atop';
      personCtx.fillStyle = pat;
      personCtx.fillRect(0, 0, w, h);
    }
  }
  personCtx.globalCompositeOperation = 'source-over';

  // greyscale shading layer (restores real light/folds over the suit)
  ensureSize(shadeCanvas, w, h);
  shadeCtx.globalCompositeOperation = 'source-over';
  shadeCtx.clearRect(0, 0, w, h);
  shadeCtx.drawImage(personCanvas, 0, 0);
  shadeCtx.globalCompositeOperation = 'saturation';
  shadeCtx.fillStyle = '#808080';
  shadeCtx.fillRect(0, 0, w, h);
  shadeCtx.globalCompositeOperation = 'destination-in';
  shadeCtx.drawImage(personCanvas, 0, 0);
  shadeCtx.globalCompositeOperation = 'source-over';

  // accent tint (gradient across people by their x position)
  ensureSize(tintCanvas, w, h);
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.clearRect(0, 0, w, h);
  tintCtx.drawImage(personCanvas, 0, 0);
  tintCtx.globalCompositeOperation = 'source-in';
  const sorted = [...state.lastPeople].sort((a, b) => a.headCenter.x - b.headCenter.x);
  if (sorted.length) {
    const g = tintCtx.createLinearGradient(0, 0, w, 0);
    let last = -1;
    for (const p of sorted) {
      let o = Math.max(0, Math.min(1, p.headCenter.x / w));
      if (o <= last) o = Math.min(1, last + 0.001);
      last = o;
      g.addColorStop(o, p.universe.accent);
    }
    tintCtx.fillStyle = g;
  } else {
    tintCtx.fillStyle = '#ff2a4b';
  }
  tintCtx.fillRect(0, 0, w, h);
  tintCtx.globalCompositeOperation = 'source-over';
  return true;
}

function compositeBodies(people, w, h, now) {
  ensureSize(suitCanvas, w, h);
  suitCtx.globalCompositeOperation = 'source-over';
  suitCtx.clearRect(0, 0, w, h);
  let any = false;
  if (state.suit) {
    for (const p of people) any = paintSuit(suitCtx, p, w, h, state.mirror, now) || any;
  }
  ensureSize(bodyCanvas, w, h);
  bodyCtx.globalCompositeOperation = 'source-over';
  bodyCtx.clearRect(0, 0, w, h);
  bodyCtx.drawImage(personCanvas, 0, 0);
  if (any) {
    suitCtx.globalCompositeOperation = 'destination-in';
    suitCtx.drawImage(personCanvas, 0, 0);
    suitCtx.globalCompositeOperation = 'source-over';
    bodyCtx.drawImage(suitCanvas, 0, 0);
    bodyCtx.globalCompositeOperation = 'soft-light';
    bodyCtx.drawImage(shadeCanvas, 0, 0);
    bodyCtx.globalCompositeOperation = 'soft-light';
    bodyCtx.globalAlpha = 0.5;
    bodyCtx.drawImage(shadeCanvas, 0, 0);
    bodyCtx.globalAlpha = 1;
    bodyCtx.globalCompositeOperation = 'source-over';
  }
  return bodyCanvas;
}

// -------- cinematic grade ----------------------------------------------------
function gradeBackground(w, h, bass) {
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `rgba(255,0,170,${0.38 + bass * 0.25})`);
  g.addColorStop(1, `rgba(0,200,255,${0.38 + bass * 0.25})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  if (state.comicStyle) {
    const pat = getHalftone(ctx);
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

function vignette(w, h, beat) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(8,0,20,0)');
  g.addColorStop(1, 'rgba(8,0,20,0.6)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if (beat > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,40,120,${beat * 0.06})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

const LEGACY_AURAS = new Set(['doodles', 'cyber', 'mumbattan', 'gold', 'watercolor', 'punk']);

// -------- shared per-person drawing (live + demo) -----------------------------
function drawPeopleOverlays(people, w, h, now) {
  for (const person of people) {
    if (person.pose) drawSpiderChestAndAccessories(ctx, person, w, h, state.mirror, now);
    const head = person.landmarks ? drawSpiderMask(ctx, person, w, h, state.mirror, now) : null;
    const sense = person.universe.id === 'c2' ? Math.max(0.6, person.spiderSense) : person.spiderSense;
    if (sense > 0.12 && head) vfx.drawSpiderSense(ctx, head.center, head.faceWidth, now, sense);
    if (now < person.nameUntil) {
      vfx.drawPersonBadge(ctx, person, Math.min(1, (person.nameUntil - now) / 500));
    }
  }
}

// ======================================================================
// DEMO MODE (no camera) — 3 virtual spiders so you can preview everything
// ======================================================================
let demoShift = 0;
function renderDemoMode(time, dt) {
  const w = canvas.width;
  const h = canvas.height;
  const bass = music.level.bass;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1f2430');
  bg.addColorStop(1, '#191c24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  gradeBackground(w, h, bass);

  const people = [0, 1, 3].map((b, slot) => {
    const u = getUniverseByIndex(b * 5 + demoShift);
    const cx = w * (0.24 + slot * 0.26) + Math.sin(time * 0.0014 + slot * 2) * 24;
    const cy = h * 0.42 + Math.cos(time * 0.002 + slot) * 10;
    return {
      id: slot + 1,
      universe: u,
      headCenter: { x: cx, y: cy },
      faceWidth: Math.min(w, h) * 0.14,
      spiderSense: slot === 1 ? 0.9 : 0.3,
      nameUntil: 0,
      pose: null,
    };
  });
  state.lastPeople = people;
  setCount(people.length);

  vfx.renderBackPortals(ctx, time);
  for (const p of people) {
    if (LEGACY_AURAS.has(p.universe.auraStyle)) vfx.drawPersonAura(ctx, p, w, h, false, time);
    fx.emitFromPerson(p, w, h, false, bass);
    fx.drawWebGrid(ctx, p.headCenter.x, p.headCenter.y + p.faceWidth, p.faceWidth, p.universe.accent, bass, time);
    const r = p.faceWidth * 0.62;
    const { x, y } = p.headCenter;
    ctx.save();
    ctx.shadowColor = p.universe.rimColor;
    ctx.shadowBlur = 18;
    ctx.fillStyle = p.universe.torso;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 2.6, r * 1.5, r * 1.8, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.85, r * 1.05, 0, 0, Math.PI * 2);
    ctx.fillStyle = p.universe.maskBase;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#09080f';
    ctx.stroke();
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(x + side * r * 0.34, y - r * 0.05);
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, r * 0.1);
      ctx.bezierCurveTo(-r * 0.1, -r * 0.28, r * 0.2, -r * 0.32, r * 0.32, -r * 0.14);
      ctx.bezierCurveTo(r * 0.28, r * 0.2, 0, r * 0.3, -r * 0.22, r * 0.1);
      ctx.closePath();
      ctx.fillStyle = p.universe.eyeInner;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = p.universe.eyeRim;
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
    if (p.spiderSense > 0.2) vfx.drawSpiderSense(ctx, p.headCenter, p.faceWidth, time, p.spiderSense);
  }
  fx.update(dt);
  fx.drawRings(ctx, time);
  fx.drawParticles(ctx);
  vfx.renderForeground(ctx, w, h, time);
  vignette(w, h, state.beat);
}

// ======================================================================
// LIVE LOOP
// ======================================================================
function renderLoop(now) {
  if (!state.running) return;
  requestAnimationFrame(renderLoop);

  const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
  state.lastFrame = now;
  music.update(now);
  const bass = music.level.bass;
  state.beat = Math.max(0, state.beat - dt * 2.6);

  state.fpsFrames++;
  if (now - state.fpsLastCheck >= 600) {
    const el = $('fps-pill');
    if (el) el.textContent = `${Math.round((state.fpsFrames * 1000) / (now - state.fpsLastCheck))}`;
    state.fpsFrames = 0;
    state.fpsLastCheck = now;
  }

  if (state.demoMode) {
    renderDemoMode(now, dt);
    return;
  }
  if (!video || video.readyState < 2) return;

  const w = canvas.width;
  const h = canvas.height;

  let segMask = null;
  if (video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = video.currentTime;
    const refresh = !state.on2s || now - state.lastPersonCaptureAt >= 75;
    const res = tracker.processFrame(video, now, w, h, state.mirror, refresh);
    state.lastPeople = res.people;
    state.lastHands = res.hands;
    segMask = res.segMask;
    if (segMask && refresh) {
      updateSegmentedPersonLayer(segMask, w, h);
      state.lastPersonCaptureAt = now;
    }
  }
  const people = state.lastPeople;
  setCount(people.length);

  // LAYER 1 — the REAL room (live, smooth), graded
  drawVideoFrame(ctx, w, h);
  gradeBackground(w, h, bass);

  // LAYER 2 — surroundings (behind the bodies)
  const needsTiny = people.some((p) => p.universe.auraStyle === 'glitch' || p.universe.auraStyle === 'pixel');
  if (needsTiny) tinyCtx.drawImage(canvas, 0, 0, 64, 36);
  fx.updateTrail(tintCanvas.width ? tintCanvas : null, w, h);
  if (people.length) fx.drawTrail(ctx, w, h, bass);

  vfx.renderBackPortals(ctx, now);
  for (const p of people) {
    const c = chestOf(p, w, h);
    fx.drawWebGrid(ctx, c.x, c.y, c.size, p.universe.accent, bass, now);
    if (LEGACY_AURAS.has(p.universe.auraStyle)) vfx.drawPersonAura(ctx, p, w, h, state.mirror, now);
    if (p.universe.auraStyle === 'glitch' || p.universe.auraStyle === 'pixel') {
      fx.drawPixelBurst(ctx, tinyCanvas, w, h, c.x, c.y, c.size * 1.5, now, p.universe.accent, '#00f0ff');
    }
    if (p.universe.flags.has('wings')) fx.drawWings(ctx, p, w, h, state.mirror, now);
  }

  // LAYER 3 — bodies: real person → full-body suit → real light on top
  if (personCanvas.width === w && personCanvas.height === h && people.length) {
    const body = compositeBodies(people, w, h, now);
    if (state.comicStyle) {
      // Spider-Verse CMYK misregistration rim (cheap: coloured silhouettes, no blur)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 + bass * 0.3;
      ctx.drawImage(tintCanvas, -5, 0, w, h);
      ctx.globalAlpha = 0.35;
      ctx.drawImage(tintCanvas, 5, 2, w, h);
      ctx.restore();
    }
    ctx.drawImage(body, 0, 0, w, h);
  }

  // LAYER 4 — masks, emblems, sense, names, rings, particles
  drawPeopleOverlays(people, w, h, now);

  for (const hd of state.lastHands) {
    if (hd.gesture === 'palm' && hd.streak >= 4) {
      const u = hd.person ? hd.person.universe : UNIVERSES[0];
      const grow = Math.min(1, (hd.streak - 3) / 6);
      const c = hd.pts[9];
      fx.drawWebRing(ctx, c.x, c.y, hd.size * (1.1 + 0.5 * grow) * (1 + bass * 0.12), u.accent, u.secondary || '#ffffff', now, 0.95 * grow, 1);
      fx.drawWebRing(ctx, c.x, c.y, hd.size * 0.62 * grow, '#ffffff', u.accent, now, 0.7 * grow, -1.6);
    }
  }

  for (const p of people) fx.emitFromPerson(p, w, h, state.mirror, bass);
  fx.update(dt);
  fx.drawRings(ctx, now);
  fx.drawParticles(ctx);

  // LAYER 5 — web shots, glitch slices, vignette
  vfx.renderForeground(ctx, w, h, now);
  vignette(w, h, state.beat);
}

// ======================================================================
// SNAPSHOT
// ======================================================================
function captureComicCover() {
  const f = $('flash-overlay');
  if (f) {
    f.classList.add('flash');
    setTimeout(() => f.classList.remove('flash'), 60);
  }
  spiderAudio.playGlitch();
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const o = out.getContext('2d');
  o.drawImage(canvas, 0, 0);
  const pad = Math.max(12, Math.floor(out.width * 0.014));
  o.strokeStyle = '#ffffff';
  o.lineWidth = pad;
  o.strokeRect(pad / 2, pad / 2, out.width - pad, out.height - pad);
  const bh = Math.max(54, Math.floor(out.height * 0.08));
  o.fillStyle = 'rgba(10,8,20,0.86)';
  o.fillRect(pad, pad, out.width - pad * 2, bh);
  o.font = `700 ${Math.floor(bh * 0.64)}px "Bangers", cursive`;
  o.textBaseline = 'middle';
  o.fillStyle = '#ff1e42';
  o.fillText('SPIDER-VERSE', pad + 22, pad + bh * 0.54 + 3);
  o.fillStyle = '#ffffff';
  o.fillText('SPIDER-VERSE', pad + 18, pad + bh * 0.54);
  const a = document.createElement('a');
  a.download = `spider-verse-${Date.now()}.png`;
  a.href = out.toDataURL('image/png');
  a.click();
  showToast('📸');
}

// ======================================================================
// STARTUP
// ======================================================================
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
  const cap = isMobile ? 960 : 1280;
  const k = Math.min(1, cap / Math.max(vw, vh));
  canvas.width = Math.round(vw * k);
  canvas.height = Math.round(vh * k);
  state.lastVideoTime = -1;
}

async function startWebcamExperience() {
  spiderAudio.init();
  const bStart = $('btn-start-cam');
  const bDemo = $('btn-start-demo');
  if (bStart) bStart.disabled = true;
  if (bDemo) bDemo.disabled = true;
  $('loading-status')?.classList.remove('hidden');
  const setProgress = (pct, msg) => {
    const f = $('loader-fill');
    const t = $('loading-text');
    if (f) f.style.width = `${pct}%`;
    if (t) t.textContent = msg;
  };
  try {
    setProgress(8, 'Camera…');
    await openCameraStream(state.facingMode);
    await tracker.init(setProgress);
    state.demoMode = false;
    state.running = true;
    $('start-screen')?.classList.add('hidden');
    spiderAudio.playPortal();
    music.start();
    $('btn-music')?.classList.add('active');
    state.lastFrame = performance.now();
    requestAnimationFrame(renderLoop);
  } catch (err) {
    console.error(err);
    if (bStart) bStart.disabled = false;
    if (bDemo) bDemo.disabled = false;
    setProgress(0, `Couldn't start: ${err.message || err}`);
  }
}

function startDemoExperience() {
  spiderAudio.init();
  canvas.width = 1280;
  canvas.height = 720;
  state.demoMode = true;
  state.running = true;
  $('start-screen')?.classList.add('hidden');
  vfx.toggleRoomPortal(canvas.width, canvas.height);
  $('btn-portal')?.classList.add('active');
  spiderAudio.playPortal();
  music.start();
  $('btn-music')?.classList.add('active');
  state.lastFrame = performance.now();
  requestAnimationFrame(renderLoop);
}

function toggleUIHidden(force) {
  state.uiHidden = force !== undefined ? force : !state.uiHidden;
  $('app')?.classList.toggle('ui-hidden', state.uiHidden);
  $('btn-show-ui')?.classList.toggle('hidden', !state.uiHidden);
}

// -------- buttons ---------------------------------------------------------
on('btn-start-cam', 'click', startWebcamExperience);
on('btn-start-demo', 'click', startDemoExperience);
on('btn-glitch', 'click', triggerUniverseSwap);

on('btn-portal', 'click', () => {
  const active = vfx.toggleRoomPortal(canvas.width, canvas.height);
  $('btn-portal').classList.toggle('active', active);
  if (active) spiderAudio.playPortal();
});

on('btn-ring', 'click', () => {
  spiderAudio.playSpiderSense();
  for (const p of state.lastPeople) ringBurst(p, canvas.width, canvas.height, 1.4);
});

on('btn-music', 'click', () => {
  const playing = music.toggle();
  $('btn-music').classList.toggle('active', playing);
});

on('btn-song', 'click', () => $('song-input')?.click());
on('song-input', 'change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  await music.playFile(f);
  $('btn-music')?.classList.add('active');
  showToast('🎧');
});

on('btn-suit', 'click', () => {
  state.suit = !state.suit;
  $('btn-suit').classList.toggle('active', state.suit);
});
on('btn-style', 'click', () => {
  state.comicStyle = !state.comicStyle;
  $('btn-style').classList.toggle('active', state.comicStyle);
});
on('btn-cam-switch', 'click', async () => {
  if (state.demoMode || !state.running) return;
  try {
    await openCameraStream(state.facingMode === 'user' ? 'environment' : 'user');
  } catch (err) {
    showToast('📷 ✕');
    console.warn(err);
  }
});
on('btn-snap', 'click', captureComicCover);
on('btn-kiosk', 'click', async () => {
  if (!document.fullscreenElement) {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      /* ignore */
    }
    toggleUIHidden(true);
  } else {
    await document.exitFullscreen().catch(() => {});
    toggleUIHidden(false);
  }
});
on('btn-show-ui', 'click', () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  toggleUIHidden(false);
});
on('btn-help', 'click', () => $('help')?.classList.toggle('hidden'));
on('help', 'click', () => $('help')?.classList.add('hidden'));

window.addEventListener('keydown', (e) => {
  if (!state.running) return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    triggerUniverseSwap();
  } else if (k === 'p') $('btn-portal')?.click();
  else if (k === 'r') $('btn-ring')?.click();
  else if (k === 'm') $('btn-music')?.click();
  else if (k === 'u') $('btn-suit')?.click();
  else if (k === 's') $('btn-style')?.click();
  else if (k === 'v') $('btn-cam-switch')?.click();
  else if (k === '2') state.on2s = !state.on2s;
  else if (k === 'c') captureComicCover();
  else if (k === 'h') toggleUIHidden();
  else if (k === 'k') $('btn-kiosk')?.click();
  else if (k === '?' || k === '/') $('btn-help')?.click();
});

$('btn-suit')?.classList.add('active');
$('btn-style')?.classList.add('active');
