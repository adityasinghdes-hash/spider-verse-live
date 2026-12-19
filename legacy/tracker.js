// Multi-person MediaPipe tracker: Face + Pose + Segmentation + HANDS (gesture recognition)

import { UNIVERSES, getUniverseByIndex } from './universes.js';

const VISION_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const GCS = 'https://storage.googleapis.com/mediapipe-models';
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class MultiverseTracker {
  constructor(isMobile = false) {
    this.faceLandmarker = null;
    this.poseLandmarker = null;
    this.imageSegmenter = null;
    this.handLandmarker = null;
    this.ready = false;
    this.mobile = isMobile;

    this.trackedPeople = [];
    this.nextPersonId = 1;
    this.lastSwapGestureAt = 0;
    this.frameNo = 0;
    this.hands = [];
    this.handTracks = [];
    this.nextHandId = 1;

    this.onPersonEnter = null;
    this.onSwapGesture = null;
    this.onHandEvent = null; // ({type:'web'|'fist'|'peace', hand, person})
    this.onProximitySense = null;
  }

  async init(onProgress) {
    onProgress?.(14, 'Loading vision engine…');
    const mod = await import(`${VISION_CDN}/vision_bundle.mjs`);
    const { FilesetResolver, FaceLandmarker, PoseLandmarker, ImageSegmenter, HandLandmarker } = mod;
    const fileset = await FilesetResolver.forVisionTasks(`${VISION_CDN}/wasm`);

    const make = async (Cls, model, opts) => {
      const base = (delegate) => ({ baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', ...opts });
      try {
        return await Cls.createFromOptions(fileset, base('GPU'));
      } catch (e) {
        console.warn('GPU delegate failed, using CPU', e);
        return await Cls.createFromOptions(fileset, base('CPU'));
      }
    };

    const maxPeople = this.mobile ? 4 : 6;

    onProgress?.(30, 'Face & eyes…');
    this.faceLandmarker = await make(
      FaceLandmarker,
      `${GCS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
      { numFaces: maxPeople, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.45, minFacePresenceConfidence: 0.45, minTrackingConfidence: 0.45 }
    );

    onProgress?.(52, 'Full-body skeleton…');
    this.poseLandmarker = await make(
      PoseLandmarker,
      `${GCS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
      { numPoses: maxPeople, minPoseDetectionConfidence: 0.45, minPosePresenceConfidence: 0.45, minTrackingConfidence: 0.45 }
    );

    onProgress?.(72, 'Hands & gestures…');
    try {
      this.handLandmarker = await make(
        HandLandmarker,
        `${GCS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
        { numHands: maxPeople * 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 }
      );
    } catch (e) {
      console.warn('Hand tracker unavailable', e);
      this.handLandmarker = null;
    }

    onProgress?.(90, 'Body silhouette…');
    try {
      this.imageSegmenter = await make(
        ImageSegmenter,
        `${GCS}/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`,
        { outputCategoryMask: false, outputConfidenceMasks: true }
      );
    } catch (e) {
      console.warn('Segmentation unavailable', e);
      this.imageSegmenter = null;
    }

    onProgress?.(100, 'Multiverse open!');
    this.ready = true;
  }

  // ---------------------------------------------------------------- universes
  _freeIndex(exclude = -1) {
    const used = new Set(this.trackedPeople.map((p) => p.universeIndex));
    const free = [];
    for (let i = 0; i < UNIVERSES.length; i++) if (!used.has(i) && i !== exclude) free.push(i);
    const pool = free.length ? free : UNIVERSES.map((_, i) => i).filter((i) => i !== exclude);
    return pool[(Math.random() * pool.length) | 0];
  }

  swapPerson(person) {
    person.universeIndex = this._freeIndex(person.universeIndex);
    person.universe = getUniverseByIndex(person.universeIndex);
    person.glitchAmount = 0;
  }

  shuffleAllUniverses() {
    for (const p of this.trackedPeople) this.swapPerson(p);
  }

  // ---------------------------------------------------------------- smoothing
  _smooth(prev, next, a) {
    if (!prev || prev.length !== next.length) {
      return next.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility }));
    }
    for (let i = 0; i < next.length; i++) {
      prev[i].x += (next[i].x - prev[i].x) * a;
      prev[i].y += (next[i].y - prev[i].y) * a;
      prev[i].z = next[i].z;
      prev[i].visibility = next[i].visibility;
    }
    return prev;
  }

  // ---------------------------------------------------------------- main
  processFrame(video, ts, w, h, mirror, runSegmentation = true) {
    if (!this.ready || !video || video.readyState < 2) return { people: [], segMask: null, hands: [] };
    this.frameNo++;

    const faceRes = this.faceLandmarker.detectForVideo(video, ts);
    const poseRes = this.poseLandmarker.detectForVideo(video, ts);

    let segMask = null;
    if (runSegmentation && this.imageSegmenter) {
      try {
        const r = this.imageSegmenter.segmentForVideo(video, ts);
        const ms = r.confidenceMasks || [];
        if (ms.length) {
          // binary model: last mask = person; keep it, free the rest
          segMask = ms[ms.length - 1];
          for (let k = 0; k < ms.length - 1; k++) ms[k].close?.();
        }
      } catch {
        segMask = null;
      }
    }

    const handEvery = this.mobile ? 3 : 2;
    let handsFresh = false;
    let handRaw = null;
    if (this.handLandmarker && this.frameNo % handEvery === 0) {
      try {
        handRaw = this.handLandmarker.detectForVideo(video, ts).landmarks || [];
        handsFresh = true;
      } catch {
        handRaw = null;
      }
    }

    const faces = faceRes.faceLandmarks || [];
    const bsList = faceRes.faceBlendshapes || [];
    const poses = poseRes.landmarks || [];
    const now = performance.now();

    const matched = new Set();
    const active = [];

    for (let i = 0; i < faces.length; i++) {
      const lms = faces[i];
      const nose = lms[4];
      const cx = (mirror ? 1 - nose.x : nose.x) * w;
      const cy = nose.y * h;
      const faceWidth = Math.hypot((lms[454].x - lms[234].x) * w, (lms[454].y - lms[234].y) * h);

      let best = null;
      let bestD = Math.max(150, faceWidth * 2.2);
      for (const ex of this.trackedPeople) {
        if (matched.has(ex.id)) continue;
        const d = Math.hypot(ex.headCenter.x - cx, ex.headCenter.y - cy);
        if (d < bestD) {
          bestD = d;
          best = ex;
        }
      }

      let person;
      if (best) {
        matched.add(best.id);
        person = best;
        person.headCenter = { x: cx, y: cy };
        person.faceWidth = faceWidth;
        person.landmarks = this._smooth(person.landmarks, lms, 0.62);
        person.blendshapes = bsList[i] || null;
        person.lastSeen = now;
        person.glitchAmount = Math.max(0, person.glitchAmount * 0.88 - 0.01);
        person.spiderSense = Math.max(0, person.spiderSense * 0.92 - 0.008);
      } else {
        const idx = this._freeIndex();
        const universe = getUniverseByIndex(idx);
        person = {
          id: this.nextPersonId++,
          universeIndex: idx,
          universe,
          headCenter: { x: cx, y: cy },
          faceWidth,
          landmarks: this._smooth(null, lms, 1),
          blendshapes: bsList[i] || null,
          pose: null,
          poseSeen: 0,
          hands: [],
          lastSeen: now,
          enteredAt: now,
          glitchAmount: 0,
          spiderSense: universe.id === 'c2' ? 0.9 : 0.4,
          nameUntil: now + 3200,
        };
        this.trackedPeople.push(person);
        matched.add(person.id);
        this.onPersonEnter?.(person);
      }

      const pose = this._closestPose(poses, cx, cy, w, h, mirror, faceWidth);
      if (pose) {
        person.pose = this._smooth(person.pose, pose, 0.55);
        person.poseSeen = now;
      } else if (now - person.poseSeen > 450) {
        person.pose = null;
      }
      person.hands = [];
      this._detectBothHandsUp(person, now);
      active.push(person);
    }

    this.trackedPeople = this.trackedPeople.filter((p) => now - p.lastSeen < 1800);

    if (handsFresh) this.hands = this._buildHands(handRaw, w, h, mirror, now);
    for (const hd of this.hands) {
      const owner = this._nearestPerson(active, hd.x, hd.y);
      hd.person = owner;
      if (owner) owner.hands.push(hd);
    }
    if (this._pending && this._pending.length) {
      const evts = this._pending;
      this._pending = [];
      for (const ev of evts) this.onHandEvent?.({ type: ev.type, hand: ev.hand, person: ev.hand.person });
    }

    // proximity spider-sense
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        const d = Math.hypot(a.headCenter.x - b.headCenter.x, a.headCenter.y - b.headCenter.y);
        if (d < (a.faceWidth + b.faceWidth) * 1.45) {
          if (a.spiderSense < 0.3 && b.spiderSense < 0.3) this.onProximitySense?.(a, b);
          a.spiderSense = 1;
          b.spiderSense = 1;
        }
      }
    }

    return { people: active, segMask, hands: this.hands };
  }

  _nearestPerson(people, x, y) {
    let best = null;
    let bd = Infinity;
    for (const p of people) {
      const d = Math.hypot(p.headCenter.x - x, p.headCenter.y - y);
      const lim = p.faceWidth * 4.5;
      if (d < bd && d < lim) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  _closestPose(poses, fx, fy, w, h, mirror, fw) {
    let best = null;
    let bd = Math.max(180, fw * 2.5);
    for (const p of poses) {
      const n = p[0];
      if (!n) continue;
      const px = (mirror ? 1 - n.x : n.x) * w;
      const d = Math.hypot(px - fx, n.y * h - fy);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  _detectBothHandsUp(person, now) {
    const pose = person.pose;
    if (!pose) return;
    const noseY = pose[0].y;
    const lw = pose[15];
    const rw = pose[16];
    const lv = lw.visibility === undefined || lw.visibility > 0.55;
    const rv = rw.visibility === undefined || rw.visibility > 0.55;
    if (lv && rv && lw.y < noseY - 0.04 && rw.y < noseY - 0.04 && now - this.lastSwapGestureAt > 2600) {
      this.lastSwapGestureAt = now;
      this.onSwapGesture?.(person);
    }
  }

  // ---------------------------------------------------------------- hands
  _classify(q) {
    const wrist = q[0];
    const ext = (tip, pip) => dist(q[tip], wrist) > dist(q[pip], wrist) * 1.12;
    const index = ext(8, 6);
    const middle = ext(12, 10);
    const ring = ext(16, 14);
    const pinky = ext(20, 18);
    const thumb = dist(q[4], q[17]) > dist(q[3], q[17]) * 1.1 && dist(q[4], q[5]) > dist(q[0], q[9]) * 0.5;
    // "L" shape (thumb + index apart, others folded) → frame corner
    if (index && !middle && !ring && !pinky && thumb) {
      const a = { x: q[4].x - q[2].x, y: q[4].y - q[2].y };
      const b = { x: q[8].x - q[5].x, y: q[8].y - q[5].y };
      const ang = Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / ((Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)) || 1))));
      if (ang > 0.9) return 'frame';
    }
    if (index && middle && ring && pinky) return 'palm';
    if (index && pinky && !middle && !ring) return 'web';
    if (index && middle && !ring && !pinky) return 'peace';
    if (index && !middle && !ring && !pinky) return 'point';
    if (!index && !middle && !ring && !pinky) return thumb ? 'fist' : 'fist';
    return 'none';
  }

  _buildHands(raw, w, h, mirror, now) {
    const hands = [];
    for (const lm of raw || []) {
      const pts = lm.map((p) => ({ x: (mirror ? 1 - p.x : p.x) * w, y: p.y * h }));
      const size = dist(pts[0], pts[9]);
      if (size < 8) continue;
      const dx = pts[9].x - pts[0].x;
      const dy = pts[9].y - pts[0].y;
      const len = Math.hypot(dx, dy) || 1;
      hands.push({
        pts,
        gesture: this._classify(pts),
        size,
        x: (pts[0].x + pts[9].x) / 2,
        y: (pts[0].y + pts[9].y) / 2,
        dir: { x: dx / len, y: dy / len },
        streak: 1,
        id: 0,
      });
    }

    // temporal tracking → stable gestures + cooldown events
    const used = new Set();
    for (const hd of hands) {
      let best = null;
      let bd = Math.max(140, hd.size * 2.6);
      for (const tr of this.handTracks) {
        if (used.has(tr)) continue;
        const d = Math.hypot(tr.x - hd.x, tr.y - hd.y);
        if (d < bd) {
          bd = d;
          best = tr;
        }
      }
      if (!best) {
        best = { id: this.nextHandId++, gesture: hd.gesture, streak: 0, fired: {}, x: hd.x, y: hd.y, seen: now };
        this.handTracks.push(best);
      }
      used.add(best);
      best.streak = best.gesture === hd.gesture ? best.streak + 1 : 1;
      best.gesture = hd.gesture;
      best.x = hd.x;
      best.y = hd.y;
      best.seen = now;
      if (best.pts) {
        for (let i = 0; i < 21; i++) {
          hd.pts[i].x = best.pts[i].x + (hd.pts[i].x - best.pts[i].x) * 0.5;
          hd.pts[i].y = best.pts[i].y + (hd.pts[i].y - best.pts[i].y) * 0.5;
        }
        hd.size = dist(hd.pts[0], hd.pts[9]);
        hd.x = (hd.pts[0].x + hd.pts[9].x) / 2;
        hd.y = (hd.pts[0].y + hd.pts[9].y) / 2;
        const ddx = hd.pts[9].x - hd.pts[0].x;
        const ddy = hd.pts[9].y - hd.pts[0].y;
        const dl = Math.hypot(ddx, ddy) || 1;
        hd.dir = { x: ddx / dl, y: ddy / dl };
      }
      best.pts = hd.pts.map((p) => ({ x: p.x, y: p.y }));
      hd.id = best.id;
      hd.streak = best.streak;

      const fire = (type, minStreak, cooldown) => {
        if (hd.gesture === type && best.streak >= minStreak && now - (best.fired[type] || 0) > cooldown) {
          best.fired[type] = now;
          if (!this._pending) this._pending = [];
          this._pending.push({ type, hand: hd });
          return true;
        }
        return false;
      };
      fire('web', 3, 750);
      fire('fist', 5, 1700);
      fire('peace', 4, 1900);
    }
    this.handTracks = this.handTracks.filter((t) => now - t.seen < 600);
    return hands;
  }
}
