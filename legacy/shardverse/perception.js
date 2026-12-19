// PERCEPTION — hands (MediaPipe Gesture Recognizer) + body silhouette (Image Segmenter).
// Light by design: no face mesh, no skeleton → far smoother than before.

const VISION_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const GCS = 'https://storage.googleapis.com/mediapipe-models';
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const NAME_MAP = {
  Open_Palm: 'palm',
  Closed_Fist: 'fist',
  Pointing_Up: 'point',
  Victory: 'peace',
  ILoveYou: 'love',
  Thumb_Up: 'thumb',
  Thumb_Down: 'none',
  None: 'none',
};

/** Geometry fallback classifier (also detects the "L" used to frame a window). */
export function geomGesture(q) {
  const wrist = q[0];
  const size = dist(q[0], q[9]);
  const ext = (tip, pip) => dist(q[tip], wrist) > dist(q[pip], wrist) * 1.12;
  const index = ext(8, 6);
  const middle = ext(12, 10);
  const ring = ext(16, 14);
  const pinky = ext(20, 18);
  const thumb = dist(q[4], q[17]) > dist(q[3], q[17]) * 1.1 && dist(q[4], q[5]) > size * 0.5;
  if (index && !middle && !ring && !pinky && thumb) {
    const a = { x: q[4].x - q[2].x, y: q[4].y - q[2].y };
    const b = { x: q[8].x - q[5].x, y: q[8].y - q[5].y };
    const c = (a.x * b.x + a.y * b.y) / ((Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)) || 1);
    if (Math.acos(Math.max(-1, Math.min(1, c))) > 0.9) return 'frame';
  }
  if (index && middle && ring && pinky) return 'palm';
  if (index && middle && !ring && !pinky) return 'peace';
  if (index && !middle && !ring && !pinky) return 'point';
  if (!index && !middle && !ring && !pinky) return 'fist';
  return 'none';
}

export class Perception {
  constructor(mobile) {
    this.mobile = mobile;
    this.recognizer = null;
    this.segmenter = null;
    this.ready = false;
    this.frameNo = 0;
    this.hands = [];
    this.tracks = [];
    this.nextId = 1;
    this.maskBuf = null;
    this.vote = 0;
  }

  async init(onProgress) {
    onProgress?.(15);
    const mod = await import(`${VISION_CDN}/vision_bundle.mjs`);
    const { FilesetResolver, GestureRecognizer, ImageSegmenter } = mod;
    const fileset = await FilesetResolver.forVisionTasks(`${VISION_CDN}/wasm`);
    const make = async (Cls, model, opts) => {
      const base = (delegate) => ({ baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', ...opts });
      try {
        return await Cls.createFromOptions(fileset, base('GPU'));
      } catch (e) {
        console.warn('GPU delegate failed → CPU', e);
        return await Cls.createFromOptions(fileset, base('CPU'));
      }
    };
    onProgress?.(35);
    this.recognizer = await make(GestureRecognizer, `${GCS}/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task`, {
      numHands: this.mobile ? 2 : 4,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    onProgress?.(70);
    try {
      this.segmenter = await make(ImageSegmenter, `${GCS}/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`, {
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    } catch (e) {
      console.warn('Segmenter unavailable', e);
    }
    onProgress?.(100);
    this.ready = true;
  }

  process(source, ts, w, h, mirror) {
    this.frameNo++;
    const now = performance.now();
    if (this.frameNo % (this.mobile ? 2 : 1) === 0 || !this.hands.length) {
      try {
        const r = this.recognizer.recognizeForVideo(source, ts);
        this.hands = this._hands(r, w, h, mirror, now);
      } catch (e) {
        /* keep previous */
      }
    }
    let mask = null;
    if (this.segmenter) {
      try {
        mask = this._mask(this.segmenter.segmentForVideo(source, ts));
      } catch (e) {
        mask = null;
      }
    }
    return { hands: this.hands, mask };
  }

  _mask(r) {
    const ms = r.confidenceMasks || [];
    if (!ms.length) return null;
    const m = ms[ms.length - 1];
    for (let k = 0; k < ms.length - 1; k++) ms[k].close?.();
    const f = m.getAsFloat32Array();
    const mw = m.width;
    const mh = m.height;
    if (!this.maskBuf || this.maskBuf.length !== f.length) this.maskBuf = new Uint8Array(f.length);

    // polarity check: the frame border is almost always background
    let bs = 0;
    let bc = 0;
    for (let x = 0; x < mw; x += 3) {
      bs += f[x] + f[(mh - 1) * mw + x];
      bc += 2;
    }
    for (let y = 0; y < mh; y += 3) {
      bs += f[y * mw] + f[y * mw + mw - 1];
      bc += 2;
    }
    const bm = bs / bc;
    this.vote = Math.max(-20, Math.min(20, this.vote + (bm > 0.6 ? -1 : bm < 0.4 ? 1 : 0)));
    const inv = this.vote < 0;
    const buf = this.maskBuf;
    for (let i = 0; i < f.length; i++) {
      const v = (inv ? 1 - f[i] : f[i]) * 255;
      buf[i] = (buf[i] * 0.4 + v * 0.6) | 0; // light temporal smoothing
    }
    m.close?.();
    return { data: buf, w: mw, h: mh };
  }

  _hands(res, w, h, mirror, now) {
    const out = [];
    const lms = res.landmarks || [];
    for (let i = 0; i < lms.length; i++) {
      const pts = lms[i].map((p) => ({ x: (mirror ? 1 - p.x : p.x) * w, y: p.y * h }));
      const size = dist(pts[0], pts[9]);
      if (size < 8) continue;
      const rec = res.gestures?.[i]?.[0];
      const named = rec && rec.score > 0.55 ? NAME_MAP[rec.categoryName] || 'none' : 'none';
      let g = geomGesture(pts);
      if (g !== 'frame') g = named !== 'none' ? named : g;
      out.push({ pts, size, gesture: g, id: 0, streak: 1, x: 0, y: 0, dir: { x: 1, y: 0 } });
    }

    const used = new Set();
    for (const hd of out) {
      const cx = (hd.pts[0].x + hd.pts[9].x) / 2;
      const cy = (hd.pts[0].y + hd.pts[9].y) / 2;
      let best = null;
      let bd = Math.max(140, hd.size * 2.6);
      for (const tr of this.tracks) {
        if (used.has(tr)) continue;
        const d = Math.hypot(tr.x - cx, tr.y - cy);
        if (d < bd) {
          bd = d;
          best = tr;
        }
      }
      if (!best) {
        best = { id: this.nextId++, gesture: hd.gesture, streak: 0, x: cx, y: cy, pts: null, seen: now };
        this.tracks.push(best);
      }
      used.add(best);
      if (best.pts) {
        for (let i = 0; i < 21; i++) {
          hd.pts[i].x = best.pts[i].x + (hd.pts[i].x - best.pts[i].x) * 0.55;
          hd.pts[i].y = best.pts[i].y + (hd.pts[i].y - best.pts[i].y) * 0.55;
        }
      }
      best.pts = hd.pts.map((p) => ({ x: p.x, y: p.y }));
      best.streak = best.gesture === hd.gesture ? best.streak + 1 : 1;
      best.gesture = hd.gesture;
      hd.size = dist(hd.pts[0], hd.pts[9]);
      hd.x = (hd.pts[0].x + hd.pts[9].x) / 2;
      hd.y = (hd.pts[0].y + hd.pts[9].y) / 2;
      const dx = hd.pts[9].x - hd.pts[0].x;
      const dy = hd.pts[9].y - hd.pts[0].y;
      const dl = Math.hypot(dx, dy) || 1;
      hd.dir = { x: dx / dl, y: dy / dl };
      best.x = hd.x;
      best.y = hd.y;
      best.seen = now;
      hd.id = best.id;
      hd.streak = best.streak;
    }
    this.tracks = this.tracks.filter((t) => now - t.seen < 600);
    return out;
  }
}
