// Smooth Multi-Person Motion Capture Solver (MediaPipe Pose + Face -> 3D Minifigure Rig)

const VISION_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const GCS = 'https://storage.googleapis.com/mediapipe-models';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function getBlendshape(bs, name) {
  if (!bs || !bs.categories) return 0;
  const f = bs.categories.find((c) => c.categoryName === name);
  return f ? f.score : 0;
}

export class MocapEngine {
  constructor(isMobile) {
    this.isMobile = isMobile;
    this.poseLandmarker = null;
    this.faceLandmarker = null;
    this.ready = false;
    this.people = []; // Persistent tracked subjects
    this.nextId = 1;
    this.lastSwapAt = 0;

    this.onHandsUpSwap = null;
    this.onFastWave = null;
  }

  async init(onProgress) {
    onProgress?.(16);
    const mod = await import(`${VISION_CDN}/vision_bundle.mjs`);
    const { FilesetResolver, PoseLandmarker, FaceLandmarker } = mod;
    const fileset = await FilesetResolver.forVisionTasks(`${VISION_CDN}/wasm`);

    const make = async (Cls, model, opts) => {
      const base = (delegate) => ({
        baseOptions: { modelAssetPath: model, delegate },
        runningMode: 'VIDEO',
        ...opts,
      });
      try {
        return await Cls.createFromOptions(fileset, base('GPU'));
      } catch (e) {
        console.warn('GPU delegate failed -> CPU', e);
        return await Cls.createFromOptions(fileset, base('CPU'));
      }
    };

    const maxPeople = this.isMobile ? 2 : 4;

    onProgress?.(45);
    this.poseLandmarker = await make(
      PoseLandmarker,
      `${GCS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
      {
        numPoses: maxPeople,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      }
    );

    onProgress?.(80);
    this.faceLandmarker = await make(
      FaceLandmarker,
      `${GCS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
      {
        numFaces: maxPeople,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      }
    );

    onProgress?.(100);
    this.ready = true;
  }

  process(video, ts, mirror) {
    if (!this.ready || !video || video.readyState < 2) return this.people;
    const now = performance.now();

    const poseRes = this.poseLandmarker.detectForVideo(video, ts);
    const faceRes = this.faceLandmarker.detectForVideo(video, ts);
    const poses = poseRes.landmarks || [];
    const faces = faceRes.faceLandmarks || [];
    const blends = faceRes.faceBlendshapes || [];

    const matched = new Set();

    for (let i = 0; i < poses.length; i++) {
      const pose = poses[i];
      const nose = pose[0];
      if (!nose) continue;
      const nx = mirror ? 1 - nose.x : nose.x;
      const ny = nose.y;

      // Match nearest persistent person
      let best = null;
      let bestD = 0.28;
      for (const ex of this.people) {
        if (matched.has(ex.id)) continue;
        const d = Math.hypot(ex.nx - nx, ex.ny - ny);
        if (d < bestD) {
          bestD = d;
          best = ex;
        }
      }

      if (!best) {
        best = {
          id: this.nextId++,
          nx,
          ny,
          lastSeen: now,
          pose: null,
          face: null,
          blend: null,
          prevLW: null,
          prevRW: null,
          lastWaveAt: 0,
        };
        this.people.push(best);
      }

      matched.add(best.id);
      best.nx = nx;
      best.ny = ny;
      best.pose = pose;
      best.lastSeen = now;

      // Attach closest FaceMesh & blendshapes
      let bestFace = null;
      let bestBlend = null;
      let bestFD = 0.22;
      for (let f = 0; f < faces.length; f++) {
        const fn = faces[f][4];
        const fx = mirror ? 1 - fn.x : fn.x;
        const d = Math.hypot(fx - nx, fn.y - ny);
        if (d < bestFD) {
          bestFD = d;
          bestFace = faces[f];
          bestBlend = blends[f] || null;
        }
      }
      best.face = bestFace;
      best.blend = bestBlend;

      // Detect fun gestures
      const lw = pose[15];
      const rw = pose[16];
      const lVis = lw && (lw.visibility === undefined || lw.visibility > 0.5);
      const rVis = rw && (rw.visibility === undefined || rw.visibility > 0.5);

      // Both hands raised high above head -> Shuffle hero suits + brick fountain!
      if (lVis && rVis && lw.y < nose.y - 0.06 && rw.y < nose.y - 0.06) {
        if (now - this.lastSwapAt > 2400) {
          this.lastSwapAt = now;
          this.onHandsUpSwap?.(best);
        }
      }

      // Fast hand wave / punch -> launch 3D bricks from that hand!
      if (lVis) {
        if (best.prevLW && Math.hypot(lw.x - best.prevLW.x, lw.y - best.prevLW.y) > 0.13 && now - best.lastWaveAt > 750) {
          best.lastWaveAt = now;
          this.onFastWave?.(best, mirror ? 1 : -1);
        }
        best.prevLW = { x: lw.x, y: lw.y };
      }
      if (rVis) {
        if (best.prevRW && Math.hypot(rw.x - best.prevRW.x, rw.y - best.prevRW.y) > 0.13 && now - best.lastWaveAt > 750) {
          best.lastWaveAt = now;
          this.onFastWave?.(best, mirror ? -1 : 1);
        }
        best.prevRW = { x: rw.x, y: rw.y };
      }
    }

    this.people = this.people.filter((p) => now - p.lastSeen < 1600);
    return this.people;
  }
}

/**
 * Smoothly drive a 3D Minifigure rig from live Pose + Face landmarks
 */
export function applyMocapToMinifig(fig, person, slotX, mirror, dt, now) {
  const k = 1 - Math.exp(-dt * 12); // buttery smooth spring damping
  const pose = person.pose;
  if (!pose) return;

  const sx = (lm) => (mirror ? 1 - lm.x : lm.x);
  const vis = (i) => pose[i] && (pose[i].visibility === undefined || pose[i].visibility > 0.4);

  // 1. Horizontal stage position (smoothly tracks your body across the room)
  const targetX = slotX;
  fig.root.position.x += (targetX - fig.root.position.x) * (1 - Math.exp(-dt * 7));

  // Subtle vertical bounce when jumping / moving
  const sMidY = (pose[11].y + pose[12].y) * 0.5;
  const bounce = clamp((0.52 - sMidY) * 1.4, 0, 0.75);
  fig.root.position.y += (bounce - fig.root.position.y) * k;

  // 2. Torso lean & twist
  const ls = pose[11];
  const rs = pose[12];
  const shoulderDx = sx(rs) - sx(ls);
  const shoulderDy = rs.y - ls.y;
  const leanZ = clamp(Math.atan2(shoulderDy, Math.abs(shoulderDx) + 0.05) * (mirror ? 0.65 : -0.65), -0.35, 0.35);
  const twistY = clamp(((rs.z || 0) - (ls.z || 0)) * (mirror ? -1.4 : 1.4), -0.55, 0.55);

  fig.body.rotation.z += (leanZ - fig.body.rotation.z) * k;
  fig.body.rotation.y += (twistY - fig.body.rotation.y) * k;

  // 3. Head yaw, pitch, roll + Blink/Squint expression
  let headYaw = 0;
  let headPitch = 0;
  let headRoll = 0;
  let blink = 0;
  let squint = 0;

  if (person.face && person.face.length > 454) {
    const f = person.face;
    const nose = f[4];
    const lc = f[234];
    const rc = f[454];
    const top = f[10];
    const chin = f[152];
    const midX = (lc.x + rc.x) * 0.5;
    const midY = (top.y + chin.y) * 0.5;
    const fw = Math.hypot(rc.x - lc.x, rc.y - lc.y) || 0.1;
    const fh = Math.hypot(chin.x - top.x, chin.y - top.y) || 0.1;

    headYaw = clamp(((nose.x - midX) / fw) * (mirror ? -2.2 : 2.2), -0.85, 0.85);
    headPitch = clamp(((nose.y - midY) / fh) * 1.5, -0.45, 0.45);
    headRoll = clamp(Math.atan2(rc.y - lc.y, rc.x - lc.x) * (mirror ? 0.8 : -0.8), -0.45, 0.45);

    if (person.blend) {
      blink = (getBlendshape(person.blend, 'eyeBlinkLeft') + getBlendshape(person.blend, 'eyeBlinkRight')) * 0.5;
      squint = (getBlendshape(person.blend, 'eyeSquintLeft') + getBlendshape(person.blend, 'eyeSquintRight')) * 0.5;
    }
  } else {
    const nose = pose[0];
    const midX = (ls.x + rs.x) * 0.5;
    headYaw = clamp((nose.x - midX) * (mirror ? -4.0 : 4.0), -0.7, 0.7);
  }

  fig.headPivot.rotation.y += (headYaw - fig.headPivot.rotation.y) * k;
  fig.headPivot.rotation.x += (headPitch - fig.headPivot.rotation.x) * k;
  fig.headPivot.rotation.z += (headRoll - fig.headPivot.rotation.z) * k;
  fig.setExpression(blink, squint);

  // 4. Arms (map viewer-left & viewer-right arms cleanly in mirrored mode)
  const driveArm = (armRig, shIdx, elIdx, wrIdx, side) => {
    if (!vis(shIdx) || !vis(elIdx)) {
      // Relaxed idle pose
      armRig.shoulder.rotation.z += (side * 0.12 - armRig.shoulder.rotation.z) * k;
      armRig.shoulder.rotation.x += (0 - armRig.shoulder.rotation.x) * k;
      armRig.elbow.rotation.x += (-0.18 - armRig.elbow.rotation.x) * k;
      return;
    }

    const sh = pose[shIdx];
    const el = pose[elIdx];
    const dx = sx(el) - sx(sh);
    const dy = el.y - sh.y; // +y is down in screen coords

    // Angle from straight down (0 = hanging down, PI = straight up)
    const rawRoll = Math.atan2(dx * side, dy);
    const shZ = clamp(rawRoll * side, side < 0 ? -2.85 : -0.25, side < 0 ? 0.25 : 2.85);
    const shX = clamp(((el.z || 0) - (sh.z || 0)) * 2.1, -1.35, 0.65);

    armRig.shoulder.rotation.z += (shZ - armRig.shoulder.rotation.z) * k;
    armRig.shoulder.rotation.x += (shX - armRig.shoulder.rotation.x) * k;

    if (vis(wrIdx)) {
      const wr = pose[wrIdx];
      const fdx = sx(wr) - sx(el);
      const fdy = wr.y - el.y;
      const upperAngle = Math.atan2(dy, dx);
      const foreAngle = Math.atan2(fdy, fdx);
      let bend = Math.abs(foreAngle - upperAngle);
      if (bend > Math.PI) bend = Math.PI * 2 - bend;
      const elX = -clamp(bend * 0.85, 0.08, 1.85);
      armRig.elbow.rotation.x += (elX - armRig.elbow.rotation.x) * k;
    }
  };

  if (mirror) {
    // Viewer's left arm (-1) corresponds to person's right arm (12, 14, 16)
    driveArm(fig.leftArm, 12, 14, 16, -1);
    driveArm(fig.rightArm, 11, 13, 15, 1);
  } else {
    driveArm(fig.leftArm, 11, 13, 15, -1);
    driveArm(fig.rightArm, 12, 14, 16, 1);
  }

  // 5. Legs (live tracking if knees visible, otherwise playful breathing/idle step)
  if (vis(25) && vis(26) && vis(23) && vis(24)) {
    const lStride = clamp((pose[25].z - pose[23].z) * 2.2, -0.65, 0.65);
    const rStride = clamp((pose[26].z - pose[24].z) * 2.2, -0.65, 0.65);
    fig.leftLeg.rotation.x += (lStride - fig.leftLeg.rotation.x) * k;
    fig.rightLeg.rotation.x += (rStride - fig.rightLeg.rotation.x) * k;
  } else {
    const idleStep = Math.sin(now * 0.0024 + person.id * 1.7) * 0.08;
    fig.leftLeg.rotation.x += (idleStep - fig.leftLeg.rotation.x) * k;
    fig.rightLeg.rotation.x += (-idleStep - fig.rightLeg.rotation.x) * k;
  }
}
