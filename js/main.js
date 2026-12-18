// SPIDER-VERSE LIVE v4
//   Reality stays real. Frame a window with two "L" hands (📐📐) — or drag a finger — and that
//   rectangle becomes the comic Spider-Verse. People are graphic Spiders; hands control particle powers.

import { UNIVERSES } from './universes.js';
import { drawSpiderMask, drawSpiderChestAndAccessories } from './masks.js';
import { SpiderVFX } from './vfx.js';
import { MultiverseTracker } from './tracker.js';
import { spiderAudio } from './audio.js';
import { music } from './music.js';
import { paintSuit } from './suit.js';
import { ComicGL, LOOKS } from './comic.js';
import { PowerEngine } from './powers.js';
import { FrameManager } from './frames.js';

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
  lastFrame: performance.now(),
  beat: 0,
  segVote: 0,
  silhouetteOk: false,
  lookIdx: 0,
  pal: LOOKS[0].rgb.map((c) => [...c]),
};

const vfx = new SpiderVFX();
const comic = new ComicGL();
const tracker = new MultiverseTracker(isMobile);
const frames = new FrameManager();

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
    if (person) {
      tracker.swapPerson(person); // power-up transformation
    }
  },
});

frames.onOpen = () => spiderAudio.playPortal();

// ---------------------------------------------------------------- offscreen layers
const mk = () => {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')];
};
const [segMaskCanvas, segMaskCtx] = mk();
const [personCanvas, personCtx] = mk(); // white silhouette (alpha only)
const [inkCanvas, inkCtx] = mk(); // black silhouette (ink outline)
const [suitCanvas, suitCtx] = mk();
const [bodyCanvas, bodyCtx] = mk();
const [shadeCanvas, shadeCtx] = mk();
const [demoSrc, demoCtx] = mk(); // fake scene for the camera-less preview
const [fbCanvas, fbCtx] = mk(); // comic fallback if WebGL is unavailable
let segImageData = null;
demoSrc.width = 1280;
demoSrc.height = 720;

const ensure = (c, w, h) => {
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function nextLook() {
  state.lookIdx = (state.lookIdx + 1) % LOOKS.length;
}

function swapAll() {
  spiderAudio.playGlitch();
  tracker.shuffleAllUniverses();
  powers.burstFromPeople(state.lastPeople, canvas.width, canvas.height, state.mirror, 1.1);
}

// ---------------------------------------------------------------- tracker events (all soft)
tracker.onPersonEnter = (person) => {
  spiderAudio.playPortal();
  powers.burstFromPeople([person], canvas.width, canvas.height, state.mirror, 1.2);
};
tracker.onSwapGesture = swapAll;

music.onBeat = () => {
  state.beat = 1;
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

  ensure(inkCanvas, w, h);
  inkCtx.globalCompositeOperation = 'source-over';
  inkCtx.clearRect(0, 0, w, h);
  inkCtx.drawImage(personCanvas, 0, 0);
  inkCtx.globalCompositeOperation = 'source-in';
  inkCtx.fillStyle = '#07040d';
  inkCtx.fillRect(0, 0, w, h);
  inkCtx.globalCompositeOperation = 'source-over';
  segMask.close?.();
}

function compositeBodies(people, comicImg, w, h, now) {
  ensure(bodyCanvas, w, h);
  bodyCtx.globalCompositeOperation = 'source-over';
  bodyCtx.clearRect(0, 0, w, h);
  bodyCtx.drawImage(comicImg, 0, 0, w, h);
  bodyCtx.globalCompositeOperation = 'destination-in';
  bodyCtx.drawImage(personCanvas, 0, 0);
  bodyCtx.globalCompositeOperation = 'source-over';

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

// ---------------------------------------------------------------- comic render
function updatePalette(dt) {
  const target = LOOKS[state.lookIdx].rgb;
  const k = 1 - Math.exp(-dt * 4);
  for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) state.pal[i][c] += (target[i][c] - state.pal[i][c]) * k;
}

function renderComic(source, mirror, w, h) {
  if (comic.ok) {
    const out = comic.render(source, mirror, state.pal, state.beat * 0.5, w, h);
    if (out) return out;
  }
  ensure(fbCanvas, w, h);
  fbCtx.save();
  if (mirror) {
    fbCtx.translate(w, 0);
    fbCtx.scale(-1, 1);
  }
  fbCtx.drawImage(source, 0, 0, w, h);
  fbCtx.restore();
  fbCtx.globalCompositeOperation = 'soft-light';
  const g = fbCtx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(255,0,170,0.6)');
  g.addColorStop(1, 'rgba(0,200,255,0.6)');
  fbCtx.fillStyle = g;
  fbCtx.fillRect(0, 0, w, h);
  fbCtx.globalCompositeOperation = 'source-over';
  return fbCanvas;
}

function drawRealWorld(w, h) {
  ctx.save();
  if (state.mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, w, h);
  ctx.restore();
  // gentle cinematic tint (real, not comic)
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(255,60,170,0.18)');
  g.addColorStop(1, 'rgba(0,200,255,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function softVignette(w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.55, w / 2, h / 2, Math.max(w, h) * 0.8);
  g.addColorStop(0, 'rgba(8,0,20,0)');
  g.addColorStop(1, 'rgba(8,0,20,0.38)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

const GESTURE_ICON = { palm: '✋', fist: '✊', point: '☝️', web: '🤟', peace: '✌️', frame: '📐' };
function drawHandBadges() {
  ctx.save();
  ctx.font = `${isMobile ? 24 : 28}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const hd of state.lastHands) {
    const ic = GESTURE_ICON[hd.gesture];
    if (!ic || hd.streak < 3) continue;
    ctx.globalAlpha = 0.85;
    ctx.fillText(ic, hd.x, hd.pts[0].y + hd.size * 0.95);
  }
  ctx.restore();
}

function edgeSparks(w, h) {
  const look = LOOKS[state.lookIdx];
  for (const f of frames.frames) {
    if (f.p < 0.9 || Math.random() > 0.55) continue;
    const side = (Math.random() * 4) | 0;
    const t = Math.random();
    let x = f.x + f.w * t;
    let y = f.y;
    let vx = 0;
    let vy = -30;
    if (side === 1) { y = f.y + f.h; vy = 30; }
    else if (side === 2) { x = f.x; y = f.y + f.h * t; vx = -30; vy = 0; }
    else if (side === 3) { x = f.x + f.w; y = f.y + f.h * t; vx = 30; vy = 0; }
    powers.spawn(x, y, vx + (Math.random() - 0.5) * 40, vy + (Math.random() - 0.5) * 40, 0.7 + Math.random() * 0.5, 2 + Math.random() * 2.5, look.border[(Math.random() * 3) | 0], 'streak');
  }
  void w;
  void h;
}

// ================================================================ demo scene (no camera)
function drawDemoScene(now) {
  const c = demoCtx;
  const W = demoSrc.width;
  const H = demoSrc.height;
  const sky = c.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#5b8fd6');
  sky.addColorStop(1, '#f3c9a0');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#fff3c4';
  c.beginPath();
  c.arc(W * 0.68, H * 0.3, 70, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 14; i++) {
    const bw = 60 + ((i * 53) % 70);
    const bh = 120 + ((i * 97) % 260);
    c.fillStyle = `hsl(${210 + (i % 4) * 8},18%,${28 + (i % 3) * 8}%)`;
    c.fillRect(i * 96 - 20, H * 0.68 - bh, bw, bh);
    c.fillStyle = 'rgba(255,230,160,0.55)';
    for (let k = 0; k < 6; k++) c.fillRect(i * 96 - 8 + (k % 3) * 18, H * 0.68 - bh + 14 + Math.floor(k / 3) * 26, 9, 12);
  }
  c.fillStyle = '#3b3f4a';
  c.fillRect(0, H * 0.68, W, H * 0.32);
  c.fillStyle = '#e8e8e8';
  for (let i = 0; i < 9; i++) c.fillRect(((i * 170 + now * 0.12) % (W + 170)) - 170, H * 0.84, 90, 8);
  for (let i = 0; i < 3; i++) {
    c.fillStyle = ['#d33','#3a7','#37d'][i];
    c.fillRect(((now * (0.1 + i * 0.05) + i * 420) % (W + 220)) - 220, H * 0.74 + i * 34, 120, 38);
  }
}

// ================================================================ loops
function frameCommon(dt, now) {
  music.update(now);
  state.beat = Math.max(0, state.beat - dt * 2.5);
  updatePalette(dt);
}

function renderDemo(now, dt) {
  const w = canvas.width;
  const h = canvas.height;
  frameCommon(dt, now);
  drawDemoScene(now);
  ctx.drawImage(demoSrc, 0, 0, w, h);
  // self-playing window so the preview shows the idea
  if (!frames.hasManual(now)) {
    const cx = w * (0.5 + Math.sin(now / 2600) * 0.18);
    const cy = h * (0.46 + Math.cos(now / 3100) * 0.06);
    frames.setManual(cx - 230, cy - 160, 460, 320, now, now + 900);
  }
  frames.update(now, dt);
  const look = LOOKS[state.lookIdx];
  updatePalette(dt);
  const comicImg = frames.active ? renderComic(demoSrc, false, w, h) : null;
  frames.draw(ctx, comicImg, w, h, now, music.level.bass, look);
  edgeSparks(w, h);
  powers.update(dt, now, [], [], w, h, music.level.bass);
  powers.draw(ctx, now, music.level.bass);
  softVignette(w, h);
}

function renderLoop(now) {
  if (!state.running) return;
  requestAnimationFrame(renderLoop);
  const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
  state.lastFrame = now;
  if (state.demoMode) {
    renderDemo(now, dt);
    return;
  }
  frameCommon(dt, now);
  if (!video || video.readyState < 2) return;
  const w = canvas.width;
  const h = canvas.height;
  const bass = music.level.bass;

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
    frames.fromHands(res.hands, now);
  }
  const people = state.lastPeople;

  // 1) reality stays real
  drawRealWorld(w, h);

  // 2) comic world only inside the frames (and as the base of the spider bodies)
  frames.update(now, dt);
  const look = LOOKS[state.lookIdx];
  const needComic = frames.active || (people.length && state.silhouetteOk);
  const comicImg = needComic ? renderComic(video, state.mirror, w, h) : null;
  frames.draw(ctx, comicImg, w, h, now, bass, look);

  // 3) people → graphic spiders
  if (people.length && comicImg) {
    if (!state.silhouetteOk) {
      ensure(suitCanvas, w, h);
      suitCtx.globalCompositeOperation = 'source-over';
      suitCtx.clearRect(0, 0, w, h);
      let any = false;
      for (const p of people) any = paintSuit(suitCtx, p, w, h, state.mirror, now) || any;
      if (any) ctx.drawImage(suitCanvas, 0, 0, w, h);
    } else if (personCanvas.width === w) {
      const o = 2.5;
      for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o]]) ctx.drawImage(inkCanvas, dx, dy, w, h);
      ctx.drawImage(compositeBodies(people, comicImg, w, h, now), 0, 0, w, h);
    }
  }

  // 4) faces + emblems
  for (const person of people) {
    if (person.pose) drawSpiderChestAndAccessories(ctx, person, w, h, state.mirror, now);
    if (person.landmarks) drawSpiderMask(ctx, person, w, h, state.mirror, now);
  }

  // 5) hand powers, sparks, web shots
  edgeSparks(w, h);
  const powerHands = state.lastHands.filter((hd) => hd.gesture !== 'frame');
  powers.update(dt, now, powerHands, people, w, h, bass);
  powers.draw(ctx, now, bass);
  drawHandBadges();
  vfx.renderForeground(ctx, w, h, now);
  softVignette(w, h);
}

// ================================================================ touch / mouse frame drawing
const drag = { down: false, x0: 0, y0: 0, moved: false };
const toCanvas = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
};
canvas.addEventListener('pointerdown', (e) => {
  if (!state.running) return;
  const p = toCanvas(e);
  drag.down = true;
  drag.moved = false;
  drag.x0 = p.x;
  drag.y0 = p.y;
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag.down) return;
  const p = toCanvas(e);
  if (Math.hypot(p.x - drag.x0, p.y - drag.y0) > 14) drag.moved = true;
  if (!drag.moved) return;
  const x = Math.min(p.x, drag.x0);
  const y = Math.min(p.y, drag.y0);
  frames.setManual(x, y, Math.abs(p.x - drag.x0), Math.abs(p.y - drag.y0), performance.now(), Infinity);
});
const endDrag = () => {
  if (!drag.down) return;
  drag.down = false;
  const now = performance.now();
  if (!drag.moved) {
    frames.closeManual(); // tap = close
  } else {
    for (const f of frames.frames) if (f.source === 'manual') f.until = now + 7000;
  }
};
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

// ================================================================ snapshot / camera / startup
function snap() {
  const fl = $('flash-overlay');
  fl?.classList.add('flash');
  setTimeout(() => fl?.classList.remove('flash'), 60);
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  out.getContext('2d').drawImage(canvas, 0, 0);
  const a = document.createElement('a');
  a.download = `spider-verse-${Date.now()}.png`;
  a.href = out.toDataURL('image/png');
  a.click();
}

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
  music.playUrl('assets/theme.mp3').then(() => $('btn-music')?.classList.add('active'));
}

async function startLive() {
  spiderAudio.init();
  startSong();
  $('btn-start-cam').disabled = true;
  $('btn-start-demo').disabled = true;
  $('loading-status')?.classList.remove('hidden');
  const prog = (pct, msg) => {
    const f = $('loader-fill');
    if (f) f.style.width = `${pct}%`;
    const t = $('loading-text');
    if (t) t.textContent = msg && pct === 0 ? msg : '';
  };
  try {
    prog(8, '');
    await openCameraStream(state.facingMode);
    await tracker.init(prog);
    state.demoMode = false;
    state.running = true;
    $('start-screen')?.classList.add('hidden');
    state.lastFrame = performance.now();
    requestAnimationFrame(renderLoop);
    wakeUI();
  } catch (err) {
    console.error(err);
    $('btn-start-cam').disabled = false;
    $('btn-start-demo').disabled = false;
    prog(0, `${err.message || err}`);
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
  state.lastFrame = performance.now();
  requestAnimationFrame(renderLoop);
  wakeUI();
}

// ---------------------------------------------------------------- UI (auto-hiding, icon-only)
let idleTimer = null;
function wakeUI() {
  $('app')?.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (state.running) $('app')?.classList.add('idle');
  }, 3500);
}
window.addEventListener('pointermove', wakeUI);
window.addEventListener('pointerdown', wakeUI);

function toggleUI(force) {
  state.uiHidden = force !== undefined ? force : !state.uiHidden;
  $('app')?.classList.toggle('ui-hidden', state.uiHidden);
  $('btn-show-ui')?.classList.toggle('hidden', !state.uiHidden);
}

on('btn-start-cam', 'click', startLive);
on('btn-start-demo', 'click', startDemo);
on('btn-glitch', 'click', swapAll);
on('btn-look', 'click', nextLook);
on('btn-frame', 'click', () => {
  const now = performance.now();
  if (frames.hasManual(now)) {
    frames.closeManual();
  } else {
    const w = canvas.width;
    const h = canvas.height;
    frames.setManual(w * 0.27, h * 0.2, w * 0.46, h * 0.56, now, Infinity);
  }
});
on('btn-fx', 'click', () => powers.cycleTheme());
on('btn-music', 'click', () => {
  const playing = music.toggle();
  $('btn-music')?.classList.toggle('active', playing);
});
on('btn-cam-switch', 'click', async () => {
  if (state.demoMode || !state.running) return;
  try {
    await openCameraStream(state.facingMode === 'user' ? 'environment' : 'user');
  } catch (e) {
    console.warn(e);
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
  else if (k === 'w') $('btn-frame')?.click();
  else if (k === 'f') $('btn-fx')?.click();
  else if (k === 'm') $('btn-music')?.click();
  else if (k === 'v') $('btn-cam-switch')?.click();
  else if (k === 'c') snap();
  else if (k === 'h') toggleUI();
  else if (k === 'k') $('btn-kiosk')?.click();
  else if (k === '?' || k === '/') $('btn-help')?.click();
});

void UNIVERSES;
