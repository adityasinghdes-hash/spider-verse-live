// Spider-Verse Live Mirror — Main Orchestrator
// Live 60fps real background + Multi-person Spider-Verse AR + TouchDesigner-style VFX

import { UNIVERSES, getUniverseByIndex } from './universes.js';
import { drawSpiderMask, drawSpiderChestAndAccessories } from './masks.js';
import { SpiderVFX } from './vfx.js';
import { MultiverseTracker } from './tracker.js';
import { spiderAudio } from './audio.js';

const video = document.getElementById('webcam');
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });

// UI elements
const startScreen = document.getElementById('start-screen');
const btnStartCam = document.getElementById('btn-start-cam');
const btnStartDemo = document.getElementById('btn-start-demo');
const loadingStatus = document.getElementById('loading-status');
const loaderFill = document.getElementById('loader-fill');
const loadingText = document.getElementById('loading-text');

const earthCounter = document.getElementById('earth-counter');
const fpsPill = document.getElementById('fps-pill');
const rosterEl = document.getElementById('roster');
const toastEl = document.getElementById('toast');
const flashEl = document.getElementById('flash-overlay');

const btnAudio = document.getElementById('btn-audio');
const btnKiosk = document.getElementById('btn-kiosk');
const btnShowUi = document.getElementById('btn-show-ui');
const btnGlitch = document.getElementById('btn-glitch');
const btnPortal = document.getElementById('btn-portal');
const btnThwip = document.getElementById('btn-thwip');
const btnOn2s = document.getElementById('btn-on2s');
const on2sLabel = document.getElementById('on2s-label');
const btnStyle = document.getElementById('btn-style');
const styleLabel = document.getElementById('style-label');
const btnCamSwitch = document.getElementById('btn-cam-switch');
const camLabel = document.getElementById('cam-label');
const btnFlip = document.getElementById('btn-flip');
const btnSnap = document.getElementById('btn-snap');

// App state
const state = {
  running: false,
  demoMode: false,
  facingMode: 'user', // 'user' (front selfie) or 'environment' (rear classroom cam)
  activeStream: null,
  mirror: true,
  on2s: true,
  comicStyle: true,
  uiHidden: false,
  lastVideoTime: -1,
  lastPersonCaptureAt: 0,
  lastPeople: [],
  fpsFrames: 0,
  fpsLastCheck: performance.now(),
  rosterKey: '',
};

const vfx = new SpiderVFX();
const tracker = new MultiverseTracker();

// Offscreen canvases for live person segmentation & halftone comic compositing
const segMaskCanvas = document.createElement('canvas');
const segMaskCtx = segMaskCanvas.getContext('2d');
let segImageData = null;

const personCanvas = document.createElement('canvas');
const personCtx = personCanvas.getContext('2d');

let halftoneTile = null;
function getBodyHalftone(targetCtx) {
  if (halftoneTile) return halftoneTile;
  const t = document.createElement('canvas');
  t.width = 12;
  t.height = 12;
  const tc = t.getContext('2d');
  tc.fillStyle = 'rgba(10, 8, 22, 0.16)';
  tc.beginPath();
  tc.arc(3, 3, 1.5, 0, Math.PI * 2);
  tc.arc(9, 9, 1.2, 0, Math.PI * 2);
  tc.fill();
  halftoneTile = targetCtx.createPattern(t, 'repeat');
  return halftoneTile;
}

// Toast helper
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2100);
}

// Wire tracker events to VFX + procedural audio
tracker.onPersonEnter = (person) => {
  spiderAudio.playPortal();
  vfx.spawnEntryPortal(
    person.headCenter.x,
    person.headCenter.y + person.faceWidth * 0.45,
    person.faceWidth * 2.1,
    person.universe
  );
  const callout = person.universe.callouts[Math.floor(Math.random() * person.universe.callouts.length)];
  vfx.spawnCallout(
    person.headCenter.x,
    Math.max(85, person.headCenter.y - person.faceWidth * 0.9),
    callout,
    '#ffe600',
    person.universe.accent
  );
  vfx.triggerGlobalGlitch(0.45);
};

tracker.onSwapGesture = () => {
  triggerUniverseSwap();
};

tracker.onThwipGesture = (person, wx, wy) => {
  spiderAudio.playThwip();
  const targetX = wx < canvas.width * 0.5 ? canvas.width * 0.92 : canvas.width * 0.08;
  const targetY = Math.max(40, wy - canvas.height * 0.28);
  vfx.spawnWeb(wx, wy, targetX, targetY, '#ffffff', person.universe.accent);
  vfx.spawnCallout(wx, wy - 36, 'THWIP!', '#ffffff', person.universe.accent);
};

tracker.onProximitySense = (a, b) => {
  spiderAudio.playSpiderSense();
  const mx = (a.headCenter.x + b.headCenter.x) * 0.5;
  const my = Math.min(a.headCenter.y, b.headCenter.y) - 60;
  vfx.spawnCallout(mx, Math.max(70, my), "YOU'RE LIKE ME!", '#ffe600', '#ff00aa');
};

function triggerUniverseSwap() {
  spiderAudio.playGlitch();
  vfx.triggerGlobalGlitch(1.0);
  if (state.demoMode) {
    demoShift = (demoShift + 1) % UNIVERSES.length;
  } else {
    tracker.shuffleAllUniverses();
    for (const p of tracker.trackedPeople) {
      vfx.spawnEntryPortal(
        p.headCenter.x,
        p.headCenter.y + p.faceWidth * 0.45,
        p.faceWidth * 1.9,
        p.universe
      );
    }
  }
  showToast('⚡ MULTIVERSE GLITCH! UNIVERSES SWAPPED!');
}

function triggerManualThwip() {
  spiderAudio.playThwip();
  const w = canvas.width;
  const h = canvas.height;
  if (state.lastPeople.length > 0) {
    for (const p of state.lastPeople) {
      const fromX = p.headCenter.x + (Math.random() - 0.5) * p.faceWidth;
      const fromY = p.headCenter.y + p.faceWidth * 0.9;
      const toX = Math.random() * w * 0.8 + w * 0.1;
      const toY = Math.random() * h * 0.35 + 30;
      vfx.spawnWeb(fromX, fromY, toX, toY, '#ffffff', p.universe.accent);
    }
    vfx.spawnCallout(w * 0.5, h * 0.25, 'THWIP!!', '#ffffff', '#ff1e42');
  } else {
    vfx.spawnWeb(w * 0.15, h * 0.88, w * 0.82, h * 0.18, '#ffffff', '#ff1e42');
    vfx.spawnCallout(w * 0.5, h * 0.3, 'THWIP!!', '#ffffff', '#ff1e42');
  }
}

function updateRosterUI(people) {
  const key = people.map((p) => `${p.id}:${p.universe.id}`).join('|');
  if (key === state.rosterKey) return;
  state.rosterKey = key;

  const count = people.length;
  earthCounter.textContent =
    count === 0
      ? 'WALK INTO FRAME!'
      : count === 1
      ? '1 SPIDER IN FRAME'
      : `${count} SPIDERS • MULTIVERSE LIVE`;

  rosterEl.innerHTML = people
    .map(
      (p) => `
      <div class="roster-card" style="--accent: ${p.universe.accent}">
        <span class="roster-dot"></span>
        <div class="roster-meta">
          <span class="roster-name">${p.universe.name}</span>
          <span class="roster-earth">${p.universe.earth}</span>
        </div>
      </div>`
    )
    .join('');
}

/**
 * Draw real webcam video onto target context (honoring mirror toggle)
 */
function drawVideoFrame(targetCtx, w, h) {
  targetCtx.save();
  if (state.mirror) {
    targetCtx.translate(w, 0);
    targetCtx.scale(-1, 1);
  }
  targetCtx.drawImage(video, 0, 0, w, h);
  targetCtx.restore();
}

/**
 * Update the offscreen segmented people layer (with optional Spider-Verse comic halftone)
 */
function updateSegmentedPersonLayer(segMask, w, h) {
  if (!segMask) return false;

  const mw = segMask.width;
  const mh = segMask.height;
  if (segMaskCanvas.width !== mw || segMaskCanvas.height !== mh) {
    segMaskCanvas.width = mw;
    segMaskCanvas.height = mh;
    segImageData = segMaskCtx.createImageData(mw, mh);
  }

  const floatData = segMask.getAsFloat32Array();
  const pixels = segImageData.data;

  for (let i = 0; i < floatData.length; i++) {
    const conf = floatData[i];
    // Smooth feather between 0.35 and 0.65 so edges look clean without hard aliasing
    const a = conf <= 0.35 ? 0 : conf >= 0.65 ? 255 : Math.floor(((conf - 0.35) / 0.3) * 255);
    const p = i * 4;
    pixels[p] = 255;
    pixels[p + 1] = 255;
    pixels[p + 2] = 255;
    pixels[p + 3] = a;
  }
  segMaskCtx.putImageData(segImageData, 0, 0);

  if (personCanvas.width !== w || personCanvas.height !== h) {
    personCanvas.width = w;
    personCanvas.height = h;
  }

  personCtx.clearRect(0, 0, w, h);

  // 1. Draw segmentation mask (mirrored if needed)
  personCtx.save();
  if (state.mirror) {
    personCtx.translate(w, 0);
    personCtx.scale(-1, 1);
  }
  personCtx.drawImage(segMaskCanvas, 0, 0, w, h);
  personCtx.restore();

  // 2. Keep only the person pixels from the live webcam
  personCtx.globalCompositeOperation = 'source-in';
  if (state.comicStyle) {
    personCtx.filter = 'contrast(1.18) saturate(1.25)';
  }
  drawVideoFrame(personCtx, w, h);
  personCtx.filter = 'none';

  // 3. Apply subtle Spider-Verse Ben-Day halftone dots strictly on the people
  if (state.comicStyle) {
    const pat = getBodyHalftone(personCtx);
    if (pat) {
      personCtx.globalCompositeOperation = 'source-atop';
      personCtx.fillStyle = pat;
      personCtx.fillRect(0, 0, w, h);
    }
  }

  personCtx.globalCompositeOperation = 'source-over';
  return true;
}

// =========================================================================
// NO-CAM PREVIEW / DEMO MODE (so anyone can test effects even without cam)
// =========================================================================
let demoShift = 0;
function renderDemoMode(time) {
  const w = canvas.width;
  const h = canvas.height;

  // Simulated realistic classroom / studio room background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1f2430');
  bg.addColorStop(0.65, '#2b303e');
  bg.addColorStop(1, '#191c24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Perspective floor lines so it feels like a live room
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.lineTo(w, h * 0.72);
  ctx.stroke();

  // Subtle room label
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LIVE ROOM SIMULATION (NO-CAM PREVIEW) — CLICK GLITCH SWAP, PORTAL OR THWIP!', w * 0.5, h * 0.94);

  // 3 simulated classmates from 3 different Spider-Man universes
  const demoPeople = [0, 1, 3].map((baseIdx, slot) => {
    const u = getUniverseByIndex(baseIdx + demoShift);
    const cx = w * (0.24 + slot * 0.26) + Math.sin(time * 0.0014 + slot * 2) * 24;
    const cy = h * 0.42 + Math.cos(time * 0.002 + slot) * 10;
    return {
      id: slot + 1,
      universe: u,
      headCenter: { x: cx, y: cy },
      faceWidth: Math.min(w, h) * 0.14,
      spiderSense: slot === 1 ? 0.9 : 0.4,
    };
  });

  state.lastPeople = demoPeople;
  updateRosterUI(demoPeople);

  // Back portals & universe auras
  vfx.renderBackPortals(ctx, time);
  for (const p of demoPeople) {
    vfx.drawPersonAura(ctx, p, w, h, false, time);
  }

  // Draw stylized demo silhouettes + Spider-Man masks
  for (const p of demoPeople) {
    const { x, y } = p.headCenter;
    const r = p.faceWidth * 0.62;

    // Shoulders silhouette with neon rim
    ctx.save();
    ctx.shadowColor = p.universe.rimColor;
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#141520';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 2.5, r * 1.45, r * 1.7, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.universe.rimColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Stylized Spider-Man mask head
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.85, r * 1.05, 0, 0, Math.PI * 2);
    ctx.fillStyle = p.universe.maskBase;
    ctx.fill();
    ctx.strokeStyle = '#09080f';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Expressive eyes
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(x + side * r * 0.34, y - r * 0.05);
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, r * 0.1);
      ctx.bezierCurveTo(-r * 0.1, -r * 0.28, r * 0.2, -r * 0.32, r * 0.32, -r * 0.14);
      ctx.bezierCurveTo(r * 0.28, r * 0.2, 0, r * 0.3, -r * 0.22, r * 0.1);
      ctx.closePath();
      ctx.fillStyle = p.universe.eyeRim;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = p.universe.eyeRim;
      ctx.stroke();
      ctx.fillStyle = p.universe.eyeInner;
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();

    if (p.spiderSense > 0.2) {
      vfx.drawSpiderSense(ctx, p.headCenter, p.faceWidth, time, p.spiderSense);
    }
    vfx.drawPersonBadge(ctx, p);
  }

  vfx.renderForeground(ctx, w, h, time);
}

// =========================================================================
// MAIN LIVE WEBCAM RENDER LOOP
// =========================================================================
function renderLoop(now) {
  if (!state.running) return;
  requestAnimationFrame(renderLoop);

  // FPS counter
  state.fpsFrames++;
  if (now - state.fpsLastCheck >= 600) {
    const fps = Math.round((state.fpsFrames * 1000) / (now - state.fpsLastCheck));
    fpsPill.textContent = `${fps} FPS`;
    state.fpsFrames = 0;
    state.fpsLastCheck = now;
  }

  if (state.demoMode) {
    renderDemoMode(now);
    return;
  }

  if (!video || video.readyState < 2) return;

  const w = canvas.width;
  const h = canvas.height;

  // Run MediaPipe inference when a new camera frame arrives
  let segMask = null;
  if (video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = video.currentTime;
    const shouldRefreshPerson = !state.on2s || now - state.lastPersonCaptureAt >= 75;
    const res = tracker.processFrame(video, now, w, h, state.mirror, shouldRefreshPerson);
    state.lastPeople = res.people;
    segMask = res.segMask;

    if (segMask && shouldRefreshPerson) {
      updateSegmentedPersonLayer(segMask, w, h);
      state.lastPersonCaptureAt = now;
    }
  }

  const people = state.lastPeople;
  updateRosterUI(people);

  // LAYER 1: Real Classroom Background (100% live, smooth 60fps!)
  drawVideoFrame(ctx, w, h);

  // LAYER 2: Multiverse Portals + Universe Auras (behind the segmented people!)
  vfx.renderBackPortals(ctx, now);
  for (const person of people) {
    vfx.drawPersonAura(ctx, person, w, h, state.mirror, now);
  }

  // LAYER 3: Segmented People with Spider-Verse CMYK Chromatic Rim + Comic Halftone
  if (personCanvas.width === w && personCanvas.height === h && people.length > 0) {
    if (state.comicStyle) {
      // Signature Spider-Verse cyan/magenta offset rim silhouette behind the person
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 14;
      ctx.drawImage(personCanvas, -4, 0, w, h);
      ctx.shadowColor = people[0].universe.rimColor || '#ff00aa';
      ctx.shadowBlur = 18;
      ctx.drawImage(personCanvas, 4, 0, w, h);
      ctx.restore();
    }
    ctx.save();
    if (state.comicStyle) {
      ctx.shadowColor = people[0].universe.rimColor || '#ff1e42';
      ctx.shadowBlur = 20;
    }
    ctx.drawImage(personCanvas, 0, 0, w, h);
    ctx.restore();
  }

  // LAYER 4: Tracked Spider-Man Masks, Chest Emblems, Wrist Bangles, Spider-Sense & Badges
  for (const person of people) {
    drawSpiderChestAndAccessories(ctx, person, w, h, state.mirror, now);
    const head = drawSpiderMask(ctx, person, w, h, state.mirror, now);

    // Classic Peter always has subtle spider-sense; proximity triggers strong spider-sense
    const senseStrength =
      person.universe.id === 'classic'
        ? Math.max(0.65, person.spiderSense)
        : person.spiderSense;
    if (senseStrength > 0.12 && head) {
      vfx.drawSpiderSense(ctx, head.center, head.faceWidth, now, senseStrength);
    }

    vfx.drawPersonBadge(ctx, person);
  }

  // LAYER 5: Foreground THWIP Webs, Comic Callouts & Multiverse Glitch Slices
  vfx.renderForeground(ctx, w, h, now);
}

// =========================================================================
// SNAPSHOT COMIC COVER EXPORTER
// =========================================================================
function captureComicCover() {
  flashEl.classList.add('flash');
  setTimeout(() => flashEl.classList.remove('flash'), 60);
  spiderAudio.playGlitch();

  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const octx = out.getContext('2d');

  octx.drawImage(canvas, 0, 0);

  // Comic book cover border & header banner
  const pad = Math.max(12, Math.floor(out.width * 0.014));
  octx.strokeStyle = '#ffffff';
  octx.lineWidth = pad;
  octx.strokeRect(pad / 2, pad / 2, out.width - pad, out.height - pad);

  // Top comic issue masthead
  const bannerH = Math.max(54, Math.floor(out.height * 0.09));
  octx.fillStyle = 'rgba(10, 8, 20, 0.86)';
  octx.fillRect(pad, pad, out.width - pad * 2, bannerH);

  octx.font = `700 ${Math.floor(bannerH * 0.64)}px "Bangers", cursive`;
  octx.textAlign = 'left';
  octx.textBaseline = 'middle';
  octx.fillStyle = '#ff1e42';
  octx.fillText('SPIDER-VERSE LIVE', pad + 22, pad + bannerH * 0.54 + 3);
  octx.fillStyle = '#ffffff';
  octx.fillText('SPIDER-VERSE LIVE', pad + 18, pad + bannerH * 0.54);

  octx.font = `700 ${Math.floor(bannerH * 0.3)}px "Space Grotesk", sans-serif`;
  octx.textAlign = 'right';
  octx.fillStyle = '#ffe600';
  const count = state.lastPeople.length;
  octx.fillText(
    `MULTIVERSE EDITION • ${count} ${count === 1 ? 'SPIDER' : 'SPIDERS'} DETECTED`,
    out.width - pad - 18,
    pad + bannerH * 0.54
  );

  const link = document.createElement('a');
  link.download = `spider-verse-live-${Date.now()}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
  showToast('📸 COMIC COVER SAVED!');
}

// =========================================================================
// STARTUP & CONTROLS
// =========================================================================
async function openCameraStream(facingMode) {
  if (state.activeStream) {
    state.activeStream.getTracks().forEach((t) => t.stop());
    state.activeStream = null;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: { ideal: facingMode },
      },
      audio: false,
    });
  } catch {
    // Fallback if device only has one camera
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  }

  state.activeStream = stream;
  state.facingMode = facingMode;
  state.mirror = facingMode === 'user';
  camLabel.textContent = facingMode === 'user' ? 'FRONT CAM' : 'BACK CAM';

  video.srcObject = stream;
  await new Promise((resolve) => {
    video.onloadedmetadata = () => resolve();
  });
  await video.play();

  canvas.width = video.videoWidth || 1280;
  canvas.height = video.videoHeight || 720;
  state.lastVideoTime = -1;
}

async function startWebcamExperience() {
  spiderAudio.init();
  btnStartCam.disabled = true;
  btnStartDemo.disabled = true;
  loadingStatus.classList.remove('hidden');

  const setProgress = (pct, msg) => {
    loaderFill.style.width = `${pct}%`;
    loadingText.textContent = msg;
  };

  try {
    setProgress(8, 'Requesting camera permission...');
    await openCameraStream(state.facingMode);

    await tracker.init(setProgress);

    state.demoMode = false;
    state.running = true;
    startScreen.classList.add('hidden');
    spiderAudio.playPortal();
    showToast('🕷️ MULTIVERSE LIVE! STEP INTO FRAME!');
    requestAnimationFrame(renderLoop);
  } catch (err) {
    console.error(err);
    btnStartCam.disabled = false;
    btnStartDemo.disabled = false;
    setProgress(0, `Camera/Model error: ${err.message || err}. Try No-Cam Preview or check permissions.`);
  }
}

function startDemoExperience() {
  spiderAudio.init();
  canvas.width = 1280;
  canvas.height = 720;
  state.demoMode = true;
  state.running = true;
  startScreen.classList.add('hidden');
  vfx.toggleRoomPortal(canvas.width, canvas.height);
  btnPortal.classList.add('active');
  spiderAudio.playPortal();
  showToast('🌀 NO-CAM PREVIEW ACTIVE!');
  requestAnimationFrame(renderLoop);
}

function toggleUIHidden(forceHidden) {
  state.uiHidden = forceHidden !== undefined ? forceHidden : !state.uiHidden;
  document.getElementById('app').classList.toggle('ui-hidden', state.uiHidden);
  btnShowUi.classList.toggle('hidden', !state.uiHidden);
}

// Button bindings
btnStartCam.addEventListener('click', startWebcamExperience);
btnStartDemo.addEventListener('click', startDemoExperience);

btnGlitch.addEventListener('click', triggerUniverseSwap);

btnPortal.addEventListener('click', () => {
  const active = vfx.toggleRoomPortal(canvas.width, canvas.height);
  btnPortal.classList.toggle('active', active);
  if (active) {
    spiderAudio.playPortal();
    showToast('🌀 MULTIVERSE PORTAL OPENED IN ROOM!');
  } else {
    showToast('PORTAL CLOSED');
  }
});

btnThwip.addEventListener('click', triggerManualThwip);

btnOn2s.addEventListener('click', () => {
  state.on2s = !state.on2s;
  on2sLabel.textContent = `ON 2s: ${state.on2s ? 'ON' : 'OFF'}`;
  btnOn2s.classList.toggle('active', state.on2s);
  showToast(state.on2s ? '🎞️ SPIDER-VERSE "ON 2s" MOTION ON' : '🎞️ SMOOTH 60FPS MOTION');
});

btnStyle.addEventListener('click', () => {
  state.comicStyle = !state.comicStyle;
  styleLabel.textContent = `COMIC FX: ${state.comicStyle ? 'ON' : 'OFF'}`;
  btnStyle.classList.toggle('active', state.comicStyle);
});

btnCamSwitch.addEventListener('click', async () => {
  if (state.demoMode || !state.running) {
    showToast('📷 LAUNCH WEBCAM TO SWITCH CAMERAS');
    return;
  }
  const nextMode = state.facingMode === 'user' ? 'environment' : 'user';
  try {
    await openCameraStream(nextMode);
    showToast(nextMode === 'environment' ? '📷 BACK CAMERA (CLASSROOM MODE)' : '📷 FRONT SELFIE CAMERA');
  } catch (err) {
    showToast(`Camera switch unavailable: ${err.message || err}`);
  }
});

btnFlip.addEventListener('click', () => {
  state.mirror = !state.mirror;
  showToast(state.mirror ? '🔄 MIRROR ON' : '🔄 MIRROR OFF');
});

btnSnap.addEventListener('click', captureComicCover);

btnAudio.addEventListener('click', () => {
  const on = spiderAudio.toggle();
  btnAudio.querySelector('.btn-icon').textContent = on ? '🔊' : '🔇';
  btnAudio.querySelector('.btn-label').textContent = on ? 'SFX ON' : 'MUTED';
});

btnKiosk.addEventListener('click', async () => {
  if (!document.fullscreenElement) {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // Fullscreen may be blocked in some contexts; still hide UI cleanly
    }
    toggleUIHidden(true);
  } else {
    await document.exitFullscreen().catch(() => {});
    toggleUIHidden(false);
  }
});

btnShowUi.addEventListener('click', () => {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  toggleUIHidden(false);
});

// Keyboard shortcuts for classroom projector presentations
window.addEventListener('keydown', (e) => {
  if (!state.running) return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    triggerUniverseSwap();
  } else if (k === 'p') {
    btnPortal.click();
  } else if (k === 'w') {
    triggerManualThwip();
  } else if (k === '2') {
    btnOn2s.click();
  } else if (k === 's') {
    btnStyle.click();
  } else if (k === 'v') {
    btnCamSwitch.click();
  } else if (k === 'f') {
    btnFlip.click();
  } else if (k === 'c') {
    captureComicCover();
  } else if (k === 'm') {
    btnAudio.click();
  } else if (k === 'h') {
    toggleUIHidden();
  } else if (k === 'k') {
    btnKiosk.click();
  }
});

// Highlight default active toggles
btnOn2s.classList.add('active');
btnStyle.classList.add('active');
