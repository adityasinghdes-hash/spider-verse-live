// BRICKVERSE 3D — Main App
// Glossy 3D Minifigure Heroes driven by live multi-person webcam motion capture

import * as THREE from 'https://esm.sh/three@0.170.0';
import { BrickStage } from './scene3d.js';
import { createMinifigure, HEROES } from './minifig.js';
import { MocapEngine, applyMocapToMinifig } from './mocap.js';
import { spiderAudio } from './audio.js';
import { music } from './music.js';

const $ = (id) => document.getElementById(id);
const on = (id, ev, fn) => $(id)?.addEventListener(ev, fn);

const video = $('webcam');
const canvas = $('stage');
const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;

const stage = new BrickStage(canvas, isMobile);
const mocap = new MocapEngine(isMobile);

const state = {
  mode: 'intro', // 'intro' | 'live' | 'preview'
  facingMode: 'user',
  activeStream: null,
  mirror: true,
  showPip: false,
  uiHidden: false,
  lastVideoTime: -1,
  lastFrame: performance.now(),
  heroOffset: 0,
  pointerX: 0,
  pointerY: 0,
};

// Active 3D minifigure pool mapped by person ID (live) or slot (intro/preview)
const liveFigs = new Map();
const previewFigs = [];

function spawnPreviewTrio(count = 1) {
  for (const f of previewFigs) stage.scene.remove(f.root);
  previewFigs.length = 0;

  const indices = count === 1 ? [0] : [0, 2, 3];
  const spacing = 2.4;
  indices.forEach((heroIdx, i) => {
    const fig = createMinifigure(heroIdx + state.heroOffset);
    fig.root.position.set((i - (indices.length - 1) * 0.5) * spacing, 0, 0);
    stage.scene.add(fig.root);
    previewFigs.push(fig);
  });
  stage.frameForCount(indices.length);
}

// Show 1 glossy hero immediately on the live 3D stage behind the start screen!
spawnPreviewTrio(1);

function clearPreviewFigs() {
  for (const f of previewFigs) stage.scene.remove(f.root);
  previewFigs.length = 0;
}

function shuffleAllHeroes() {
  state.heroOffset = (state.heroOffset + 1) % HEROES.length;
  spiderAudio.playGlitch();

  if (state.mode === 'live') {
    let idx = 0;
    for (const fig of liveFigs.values()) {
      fig.setHero(idx + state.heroOffset);
      const origin = fig.root.position.clone().add(new THREE.Vector3(0, 1.5, 0));
      stage.spawnBrickBurst(origin, fig.hero.accent, 10);
      stage.spawnRing(origin, fig.hero.accent);
      idx++;
    }
  } else {
    previewFigs.forEach((fig, idx) => {
      fig.setHero(idx * 2 + state.heroOffset);
      const origin = fig.root.position.clone().add(new THREE.Vector3(0, 1.5, 0));
      stage.spawnBrickBurst(origin, fig.hero.accent, 10);
      stage.spawnRing(origin, fig.hero.accent);
    });
  }
}

// Mocap gesture events
mocap.onHandsUpSwap = () => shuffleAllHeroes();

mocap.onFastWave = (person, side) => {
  const fig = liveFigs.get(person.id);
  if (!fig) return;
  spiderAudio.playThwip();
  const pos = fig.getHandWorldPos(side);
  stage.spawnBrickBurst(pos, fig.hero.accent, 8);
  stage.spawnRing(pos, fig.hero.accent);
};

music.onBeat = () => {
  if (state.mode === 'intro') return;
  const target = state.mode === 'live' ? Array.from(liveFigs.values())[0] : previewFigs[0];
  if (target) {
    const pos = target.root.position.clone().add(new THREE.Vector3(0, 0.15, 0));
    stage.spawnRing(pos, target.hero.accent);
  }
};

// Animate preview / intro glossy minifigures (breathing, blinking, waving, cursor gaze)
function animatePreviewFigures(dt, now, bass) {
  const t = now * 0.001;
  previewFigs.forEach((fig, i) => {
    const phase = i * 1.4;
    const isIntro = state.mode === 'intro';

    // Gentle heroic bounce on beat
    fig.root.position.y = Math.max(0, Math.sin(t * 2.4 + phase) * 0.06 + bass * 0.12);
    fig.body.rotation.y = Math.sin(t * 0.9 + phase) * 0.22 + state.pointerX * 0.28;
    fig.body.rotation.z = Math.sin(t * 1.6 + phase) * 0.05;

    // Head looks toward mouse/finger + periodic natural blink
    fig.headPivot.rotation.y = state.pointerX * 0.55 + Math.sin(t * 0.7 + phase) * 0.15;
    fig.headPivot.rotation.x = -state.pointerY * 0.28 + Math.sin(t * 1.3 + phase) * 0.06;
    const blinkCycle = (t + phase) % 3.6;
    const blink = blinkCycle > 3.46 ? Math.sin(((blinkCycle - 3.46) / 0.14) * Math.PI) : 0;
    fig.setExpression(blink, isIntro ? 0.15 : 0.25);

    // Playful wave & heroic poses
    if (isIntro) {
      fig.rightArm.shoulder.rotation.z = 0.25 + Math.sin(t * 1.8) * 0.12;
      fig.rightArm.elbow.rotation.x = -0.55;
      fig.leftArm.shoulder.rotation.z = -0.22 - Math.sin(t * 1.8) * 0.1;
      fig.leftArm.elbow.rotation.x = -0.35;
    } else {
      const wave = i === 0 ? 2.15 + Math.sin(t * 5.2) * 0.35 : 0.55 + Math.sin(t * 2.8 + phase) * 0.55;
      fig.rightArm.shoulder.rotation.z = wave;
      fig.rightArm.elbow.rotation.x = i === 0 ? -0.75 + Math.sin(t * 5.2) * 0.25 : -0.55;
      fig.leftArm.shoulder.rotation.z = -0.45 - Math.cos(t * 2.5 + phase) * 0.45;
      fig.leftArm.elbow.rotation.x = -0.45;
    }

    fig.leftLeg.rotation.x = Math.sin(t * 2.4 + phase) * 0.12;
    fig.rightLeg.rotation.x = -Math.sin(t * 2.4 + phase) * 0.12;
  });
  void dt;
}

// Main 60 FPS 3D loop
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
  state.lastFrame = now;

  music.update(now);
  const bass = music.level.bass;

  if (state.mode === 'live' && video && video.readyState >= 2) {
    if (video.currentTime !== state.lastVideoTime) {
      state.lastVideoTime = video.currentTime;
      const people = mocap.process(video, now, state.mirror);
      const activeIds = new Set(people.map((p) => p.id));

      // Remove figures for people who left
      for (const [id, fig] of liveFigs) {
        if (!activeIds.has(id)) {
          stage.scene.remove(fig.root);
          liveFigs.delete(id);
        }
      }

      // Add figures for newly arrived people
      for (const p of people) {
        if (!liveFigs.has(p.id)) {
          const heroIdx = (p.id - 1 + state.heroOffset) % HEROES.length;
          const fig = createMinifigure(heroIdx);
          fig.root.position.set(0, 0, 0);
          stage.scene.add(fig.root);
          liveFigs.set(p.id, fig);
          spiderAudio.playPortal();
          stage.spawnBrickBurst(new THREE.Vector3(0, 1.5, 0), fig.hero.accent, 12);
          stage.spawnRing(new THREE.Vector3(0, 0.2, 0), fig.hero.accent);
        }
      }

      stage.frameForCount(Math.max(1, people.length));

      // Sort left-to-right so figures never collide on stage
      const sorted = [...people].sort((a, b) => a.nx - b.nx);
      const spacing = 1.9;
      sorted.forEach((p, idx) => {
        const fig = liveFigs.get(p.id);
        if (!fig) return;
        const baseSlot = sorted.length === 1
          ? (p.nx - 0.5) * 3.4
          : (idx - (sorted.length - 1) * 0.5) * spacing + (p.nx - 0.5) * 0.6;
        applyMocapToMinifig(fig, p, baseSlot, state.mirror, dt, now);
      });
    }
  } else {
    animatePreviewFigures(dt, now, bass);
  }

  stage.update(dt, now, bass);
}

requestAnimationFrame(loop);

// Camera & startup
async function openCameraStream(facingMode) {
  if (state.activeStream) {
    state.activeStream.getTracks().forEach((t) => t.stop());
    state.activeStream = null;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: { ideal: facingMode } },
      audio: false,
    });
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }
  state.activeStream = stream;
  state.facingMode = facingMode;
  state.mirror = facingMode === 'user';
  video.srcObject = stream;
  video.classList.toggle('mirrored', state.mirror);
  await new Promise((res) => {
    video.onloadedmetadata = () => res();
  });
  await video.play();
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
  const setPct = (pct) => {
    const f = $('loader-fill');
    if (f) f.style.width = `${pct}%`;
  };
  try {
    setPct(10);
    await openCameraStream(state.facingMode);
    await mocap.init(setPct);
    clearPreviewFigs();
    state.mode = 'live';
    $('start-screen')?.classList.add('hidden');
    $('hud-bottom')?.classList.remove('hidden');
    wakeUI();
  } catch (err) {
    console.error(err);
    $('btn-start-cam').disabled = false;
    $('btn-start-demo').disabled = false;
    $('loading-text').textContent = err.message || String(err);
  }
}

function startPreview() {
  spiderAudio.init();
  startSong();
  state.mode = 'preview';
  spawnPreviewTrio(3);
  $('start-screen')?.classList.add('hidden');
  $('hud-bottom')?.classList.remove('hidden');
  stage.spawnBrickBurst(new THREE.Vector3(0, 1.8, 0), '#d91622', 14);
  wakeUI();
}

// Pointer gaze + tap to pop 3D glossy bricks!
window.addEventListener('pointermove', (e) => {
  state.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
  state.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  wakeUI();
});

canvas.addEventListener('pointerdown', (e) => {
  wakeUI();
  if (state.mode === 'intro') return;
  const nx = (e.clientX / window.innerWidth) * 2 - 1;
  const ny = -(e.clientY / window.innerHeight) * 2 + 1;
  const pos = new THREE.Vector3(nx * 2.4, 1.4 + ny * 1.0, 0.4);
  const activeHero = HEROES[state.heroOffset % HEROES.length];
  spiderAudio.playThwip();
  stage.spawnBrickBurst(pos, activeHero.accent, 10);
  stage.spawnRing(pos, activeHero.accent);
});

// Auto-hide dock
let idleTimer = null;
function wakeUI() {
  if (state.mode === 'intro') return;
  $('app')?.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (state.mode !== 'intro') $('app')?.classList.add('idle');
  }, 4000);
}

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
  a.download = `brickverse-3d-${Date.now()}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

// Buttons
on('btn-start-cam', 'click', startLive);
on('btn-start-demo', 'click', startPreview);
on('btn-shuffle', 'click', shuffleAllHeroes);

on('btn-space', 'click', () => {
  const cosmic = stage.toggleSpace();
  $('btn-space')?.classList.toggle('active', cosmic);
  document.body.classList.toggle('cosmic', cosmic);
});

on('btn-bricks', 'click', () => {
  spiderAudio.playBoom?.(0.7);
  stage.spawnBrickBurst(new THREE.Vector3(0, 2.2, 0.2), HEROES[state.heroOffset % HEROES.length].accent, 16);
  stage.spawnRing(new THREE.Vector3(0, 0.3, 0), HEROES[state.heroOffset % HEROES.length].accent);
});

on('btn-music', 'click', () => {
  const playing = music.toggle();
  $('btn-music')?.classList.toggle('active', playing);
});

on('btn-pip', 'click', () => {
  if (state.mode !== 'live') return;
  state.showPip = !state.showPip;
  video.classList.toggle('pip-visible', state.showPip);
  $('btn-pip')?.classList.toggle('active', state.showPip);
});

on('btn-cam-switch', 'click', async () => {
  if (state.mode !== 'live') return;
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

window.addEventListener('keydown', (e) => {
  if (state.mode === 'intro') return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    shuffleAllHeroes();
  } else if (k === 's') $('btn-space')?.click();
  else if (k === 'b') $('btn-bricks')?.click();
  else if (k === 'm') $('btn-music')?.click();
  else if (k === 'p') $('btn-pip')?.click();
  else if (k === 'v') $('btn-cam-switch')?.click();
  else if (k === 'c') snap();
  else if (k === 'h') toggleUI();
  else if (k === 'k') $('btn-kiosk')?.click();
});
