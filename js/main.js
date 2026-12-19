// SHARDVERSE — Main App
// One clean WebGL2 GPU pipeline: real camera + prismatic body edge + rainbow echo trails
// + glass cracks + lens orbs + neon-circuit world windows + music reactivity.

import { Perception } from './perception.js';
import { ShardRenderer } from './shard.js';
import { FrameManager } from './frames.js';
import { Director } from './director.js';
import { spiderAudio } from './audio.js';
import { music } from './music.js';

const $ = (id) => document.getElementById(id);
const on = (id, ev, fn) => $(id)?.addEventListener(ev, fn);

const video = $('webcam');
const canvas = $('stage');
const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;

const renderer = new ShardRenderer(canvas, isMobile);
const perception = new Perception(isMobile);
const frames = new FrameManager();
const director = new Director(renderer, frames);

const state = {
  running: false,
  demoMode: false,
  facingMode: 'user',
  activeStream: null,
  mirror: true,
  uiHidden: false,
  lastVideoTime: -1,
  lastHands: [],
  lastFrame: performance.now(),
};

// Demo synthetic camera source (so preview works even without a webcam)
const demoCanvas = document.createElement('canvas');
demoCanvas.width = 1280;
demoCanvas.height = 720;
const demoCtx = demoCanvas.getContext('2d');

const demoMaskBuf = new Uint8Array(160 * 90);
function drawDemoSource(now) {
  const W = demoCanvas.width;
  const H = demoCanvas.height;
  const g = demoCtx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0f162b');
  g.addColorStop(0.55, '#1b1b3a');
  g.addColorStop(1, '#2a1638');
  demoCtx.fillStyle = g;
  demoCtx.fillRect(0, 0, W, H);

  // Subtle realistic studio light & moving silhouette
  const cx = W * (0.5 + Math.sin(now * 0.0009) * 0.14);
  const cy = H * 0.56;
  const glow = demoCtx.createRadialGradient(cx, cy - 60, 20, cx, cy, 340);
  glow.addColorStop(0, 'rgba(130, 170, 255, 0.25)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  demoCtx.fillStyle = glow;
  demoCtx.fillRect(0, 0, W, H);

  demoCtx.fillStyle = '#252b44';
  demoCtx.beginPath();
  demoCtx.arc(cx, cy - 125, 58, 0, Math.PI * 2);
  demoCtx.ellipse(cx, cy + 70, 118, 175, 0, Math.PI, Math.PI * 2);
  demoCtx.fill();

  // Fill synthetic body mask matching the silhouette
  const mw = 160;
  const mh = 90;
  const mcx = (cx / W) * mw;
  const mcy = (cy / H) * mh;
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const dh = Math.hypot(x - mcx, y - (mcy - 15.6)) < 7.2;
      const db = y > mcy - 12 && Math.hypot((x - mcx) / 14.8, (y - (mcy + 8.8)) / 21.8) < 1;
      demoMaskBuf[y * mw + x] = dh || db ? 255 : 0;
    }
  }
  return { data: demoMaskBuf, w: mw, h: mh };
}

music.onBeat = () => {
  if (!state.running) return;
  const w = renderer.w || 1280;
  const h = renderer.h || 720;
  director.burst(w * (0.25 + Math.random() * 0.5), h * (0.25 + Math.random() * 0.5), 14, 60, 180);
};

// Main 60 FPS GPU loop
function loop(now) {
  if (!state.running) return;
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
  state.lastFrame = now;

  music.update(now);
  const bass = music.level.bass;

  if (state.demoMode) {
    const mask = drawDemoSource(now);
    renderer.uploadVideo(demoCanvas);
    renderer.uploadMask(mask);
    if (!frames.hasManual(now)) {
      const w = renderer.w;
      const h = renderer.h;
      const cx = w * (0.5 + Math.sin(now * 0.0007) * 0.16);
      const cy = h * 0.45;
      frames.setManual(cx - w * 0.18, cy - h * 0.22, w * 0.36, h * 0.44, now, now + 900);
    }
    frames.update(now, dt);
    const S = director.update(dt, now, [], renderer.w, renderer.h, bass, false);
    renderer.render(S);
    return;
  }

  if (!video || video.readyState < 2) return;
  const w = renderer.w;
  const h = renderer.h;

  if (video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = video.currentTime;
    renderer.uploadVideo(video);
    if (perception.ready) {
      const res = perception.process(video, now, w, h, state.mirror);
      state.lastHands = res.hands;
      if (res.mask) renderer.uploadMask(res.mask);
      frames.fromHands(res.hands, now);
    }
  }

  frames.update(now, dt);
  const S = director.update(dt, now, state.lastHands, w, h, bass, state.mirror);
  renderer.render(S);
}

// Touch / mouse interaction: drag = Neon-Circuit Window, tap = Shatter Glass Crack!
const drag = { down: false, x0: 0, y0: 0, moved: false };
const toCanvas = (e) => {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * (renderer.w || canvas.width),
    y: ((e.clientY - r.top) / r.height) * (renderer.h || canvas.height),
  };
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
  if (Math.hypot(p.x - drag.x0, p.y - drag.y0) > 16) drag.moved = true;
  if (!drag.moved) return;
  const x = Math.min(p.x, drag.x0);
  const y = Math.min(p.y, drag.y0);
  frames.setManual(x, y, Math.abs(p.x - drag.x0), Math.abs(p.y - drag.y0), performance.now(), Infinity);
});

const endDrag = (e) => {
  if (!drag.down) return;
  drag.down = false;
  const now = performance.now();
  if (!drag.moved) {
    const p = toCanvas(e);
    director.shatter(p.x / (renderer.w || 1), p.y / (renderer.h || 1), renderer.w, renderer.h, 0.9);
  } else {
    for (const f of frames.frames) if (f.source === 'manual') f.until = now + 8000;
  }
};
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

// Camera & startup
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
  renderer.resize(Math.round(vw * k), Math.round(vh * k));
  state.lastVideoTime = -1;
}

function startSong() {
  music.playUrl('assets/theme.mp3').then(() => $('btn-music')?.classList.add('active'));
}

async function startLive() {
  if (!renderer.ok) {
    $('loading-status')?.classList.remove('hidden');
    $('loading-text').textContent = 'WebGL2 is required for Shatter-Verse.';
    return;
  }
  spiderAudio.init();
  startSong();
  $('btn-start-cam').disabled = true;
  $('btn-start-demo').disabled = true;
  $('loading-status')?.classList.remove('hidden');
  const setPct = (pct) => {
    const f = $('loader-fill');
    if (f) f.style.width = `${pct}%`;
  };
  try {
    setPct(10);
    await openCameraStream(state.facingMode);
    await perception.init(setPct);
    state.demoMode = false;
    state.running = true;
    $('start-screen')?.classList.add('hidden');
    state.lastFrame = performance.now();
    requestAnimationFrame(loop);
    wakeUI();
  } catch (err) {
    console.error(err);
    $('btn-start-cam').disabled = false;
    $('btn-start-demo').disabled = false;
    $('loading-text').textContent = err.message || String(err);
  }
}

function startDemo() {
  if (!renderer.ok) return;
  spiderAudio.init();
  startSong();
  renderer.resize(1280, 720);
  state.demoMode = true;
  state.running = true;
  $('start-screen')?.classList.add('hidden');
  director.spawnCrack(0.52, 0.48, 0.85);
  state.lastFrame = performance.now();
  requestAnimationFrame(loop);
  wakeUI();
}

// Auto-hiding UI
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

function snap() {
  const fl = $('flash-overlay');
  fl?.classList.add('flash');
  setTimeout(() => fl?.classList.remove('flash'), 60);
  const a = document.createElement('a');
  a.download = `shardverse-${Date.now()}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

// Controls
on('btn-start-cam', 'click', startLive);
on('btn-start-demo', 'click', startDemo);

on('btn-shatter', 'click', () => {
  director.shatter(0.5, 0.48, renderer.w, renderer.h, 1.0);
});

on('btn-frame', 'click', () => {
  const now = performance.now();
  if (frames.hasManual(now)) {
    frames.closeManual();
  } else {
    const w = renderer.w;
    const h = renderer.h;
    frames.setManual(w * 0.26, h * 0.18, w * 0.48, h * 0.62, now, Infinity);
  }
});

on('btn-look', 'click', () => director.shiftPalette());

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
    director.shatter(0.5, 0.48, renderer.w, renderer.h, 1.0);
  } else if (k === 'w') $('btn-frame')?.click();
  else if (k === 'l') director.shiftPalette();
  else if (k === 'm') $('btn-music')?.click();
  else if (k === 'v') $('btn-cam-switch')?.click();
  else if (k === 'c') snap();
  else if (k === 'h') toggleUI();
  else if (k === 'k') $('btn-kiosk')?.click();
  else if (k === '?' || k === '/') $('btn-help')?.click();
});
