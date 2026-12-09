// Generative Spider-Verse style hip-hop beat (100% synthesized in-browser: free, no licensing).
// Also supports loading YOUR OWN song file; both modes drive audio-reactive visuals.

import { spiderAudio } from './audio.js';

const ROOTS = [55.0, 43.65, 65.41, 49.0]; // A1 F1 C2 G1
const CHORDS = [
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66],
];

class SpiderMusic {
  constructor() {
    this.playing = false;
    this.mode = 'synth'; // 'synth' | 'file'
    this.bpm = 94;
    this.step = 0;
    this.nextT = 0;
    this.timer = null;
    this.onBeat = null;
    this.volume = 0.55;
    this.master = null;
    this.analyser = null;
    this.fileEl = null;
    this.level = { bass: 0, mid: 0, high: 0 };
    this._lastBeat = 0;
    this._prevBass = 0;
  }

  _ensure() {
    spiderAudio.init();
    const ctx = spiderAudio.ctx;
    if (!ctx) return null;
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -16;
      this.comp.ratio.value = 4;
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freq = new Uint8Array(this.analyser.frequencyBinCount);
      this.master.connect(this.comp);
      this.comp.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      // shared echo bus for plucks
      this.delay = ctx.createDelay(1);
      this.delay.delayTime.value = (60 / this.bpm) * 0.75;
      this.fb = ctx.createGain();
      this.fb.gain.value = 0.34;
      this.wet = ctx.createGain();
      this.wet.gain.value = 0.38;
      this.delay.connect(this.fb);
      this.fb.connect(this.delay);
      this.delay.connect(this.wet);
      this.wet.connect(this.master);

      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  get isPlaying() {
    return this.playing;
  }

  start() {
    const ctx = this._ensure();
    if (!ctx || this.playing) return;
    this.playing = true;
    if (this.mode === 'file' && this.fileEl) {
      this.fileEl.play().catch(() => {});
      return;
    }
    this.mode = 'synth';
    this.step = 0;
    this.nextT = ctx.currentTime + 0.08;
    this.timer = setInterval(() => this._tick(), 25);
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    if (this.fileEl) this.fileEl.pause();
  }

  toggle() {
    if (this.playing) this.stop();
    else this.start();
    return this.playing;
  }

  async playFile(file) {
    return this.playUrl(URL.createObjectURL(file));
  }

  /** Play a song (default theme) in a loop. Call from a user gesture. Returns true on success. */
  async playUrl(url) {
    const ctx = this._ensure();
    if (!ctx) return false;
    this.stop();
    if (this.fileEl) this.fileEl.pause();
    const el = new Audio();
    el.src = url;
    el.loop = true;
    el.preload = 'auto';
    try {
      if (!this._src || this._srcEl !== el) {
        const src = ctx.createMediaElementSource(el);
        src.connect(this.master);
        this._src = src;
        this._srcEl = el;
      }
      await el.play();
    } catch (e) {
      console.warn('Song failed, falling back to generated beat', e);
      this.fileEl = null;
      this.mode = 'synth';
      this.start();
      return false;
    }
    this.fileEl = el;
    this.mode = 'file';
    this.playing = true;
    this._avgBass = 0.25;
    return true;
  }

  _tick() {
    const ctx = spiderAudio.ctx;
    if (!ctx || !this.playing) return;
    const spb = 60 / this.bpm / 4;
    while (this.nextT < ctx.currentTime + 0.14) {
      this._playStep(this.step, this.nextT);
      this.nextT += spb;
      this.step = (this.step + 1) % 64;
    }
  }

  _playStep(s, t) {
    const ctx = spiderAudio.ctx;
    const bar = Math.floor(s / 16) % 4;
    const i = s % 16;

    if (i === 0 || i === 6 || i === 10) this._kick(t, i === 0 ? 1 : 0.8);
    if (i === 4 || i === 12) this._snare(t);
    if (i % 2 === 0) this._hat(t, i % 4 === 2 ? 0.1 : 0.055, 0.03);
    if (i === 14) this._hat(t, 0.08, 0.16);
    if (i === 13 || i === 15) this._hat(t, 0.04, 0.02);

    if (i === 0 || i === 3 || i === 6 || i === 10) {
      this._bass(t, ROOTS[bar], i === 10 ? 0.38 : 0.28);
    }
    if (i === 0) this._pad(t, CHORDS[bar], (60 / this.bpm) * 4);

    const arpSteps = [0, 2, 3, 5, 7, 8, 10, 11, 13, 15];
    if (arpSteps.includes(i)) {
      const chord = CHORDS[bar];
      const n = chord[(arpSteps.indexOf(i) * 2 + bar) % 3] * (i > 7 ? 2 : 1);
      this._pluck(t, n);
    }

    if (this.onBeat && (i === 0 || i === 8)) {
      const delay = Math.max(0, (t - ctx.currentTime) * 1000);
      const idx = i;
      setTimeout(() => this.onBeat && this.onBeat(idx), delay);
    }
  }

  _env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _kick(t, v) {
    const ctx = spiderAudio.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    this._env(g, t, 0.004, 0.95 * v, 0.34);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
  }

  _snare(t) {
    const ctx = spiderAudio.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    this._env(g, t, 0.003, 0.5, 0.18);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(t, Math.random() * 0.5);
    n.stop(t + 0.22);
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(130, t + 0.1);
    this._env(og, t, 0.002, 0.3, 0.1);
    o.connect(og);
    og.connect(this.master);
    o.start(t);
    o.stop(t + 0.14);
  }

  _hat(t, v, d) {
    const ctx = spiderAudio.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7200;
    const g = ctx.createGain();
    this._env(g, t, 0.001, v, d);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(t, Math.random() * 0.5);
    n.stop(t + d + 0.03);
  }

  _bass(t, freq, len) {
    const ctx = spiderAudio.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.25);
    const sat = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let k = 0; k < 256; k++) {
      const x = (k / 128) - 1;
      curve[k] = Math.tanh(x * 2.2);
    }
    sat.curve = curve;
    o.connect(sat);
    sat.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + len + 0.3);
  }

  _pad(t, chord, dur) {
    const ctx = spiderAudio.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(380, t);
    f.frequency.linearRampToValueAtTime(1300, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(420, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    f.connect(g);
    g.connect(this.master);
    chord.forEach((hz) => {
      [-7, 7].forEach((det) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz;
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.05);
      });
    });
  }

  _pluck(t, hz) {
    const ctx = spiderAudio.ctx;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = hz * 2;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.16);
    const g = ctx.createGain();
    this._env(g, t, 0.003, 0.11, 0.17);
    o.connect(f);
    f.connect(g);
    g.connect(this.master);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + 0.24);
  }

  // Vinyl-scratch swoosh used on universe swaps
  scratch() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(3600, t + 0.07);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.15);
    f.frequency.exponentialRampToValueAtTime(2800, t + 0.22);
    const g = ctx.createGain();
    this._env(g, t, 0.01, 0.35, 0.24);
    n.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    n.start(t, Math.random() * 0.4);
    n.stop(t + 0.3);
  }

  // Call every frame: updates this.level (0..1) and beat-detects uploaded songs.
  update(now) {
    if (!this.analyser) return this.level;
    this.analyser.getByteFrequencyData(this.freq);
    const avg = (a, b) => {
      let s = 0;
      for (let k = a; k < b; k++) s += this.freq[k];
      return s / ((b - a) * 255);
    };
    const bass = avg(0, 4);
    const mid = avg(4, 24);
    const high = avg(24, 110);
    const L = this.level;
    L.bass += (bass - L.bass) * 0.5;
    L.mid += (mid - L.mid) * 0.4;
    L.high += (high - L.high) * 0.4;

    if (this.mode === 'file' && this.playing && this.onBeat) {
      // adaptive beat detector: bass jumps clearly above its running average
      this._avgBass = (this._avgBass || 0.25) * 0.97 + bass * 0.03;
      if (bass > this._avgBass * 1.32 && bass > 0.3 && this._prevBass <= bass * 0.98 && now - this._lastBeat > 300) {
        this._lastBeat = now;
        this.onBeat(0);
      }
      this._prevBass = bass;
    }
    return L;
  }
}

export const music = new SpiderMusic();
