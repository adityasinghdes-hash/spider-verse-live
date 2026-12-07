// Multi-Person MediaPipe Tracker & Persistent Universe Identity Manager
// Supports up to 6 people simultaneously in a classroom + gesture detection!

import { UNIVERSES, getUniverseByIndex } from './universes.js';

const VISION_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';

export class MultiverseTracker {
  constructor() {
    this.faceLandmarker = null;
    this.poseLandmarker = null;
    this.imageSegmenter = null;
    this.ready = false;

    this.trackedPeople = []; // Persistent tracked identities
    this.nextPersonId = 1;
    this.nextUniverseCursor = 0;
    this.lastSwapGestureAt = 0;

    // Callbacks
    this.onPersonEnter = null;
    this.onSwapGesture = null;
    this.onThwipGesture = null;
    this.onProximitySense = null;
  }

  async init(onProgress) {
    onProgress?.(18, 'Loading MediaPipe Vision WASM...');
    const visionMod = await import(`${VISION_CDN}/vision_bundle.mjs`);
    const { FilesetResolver, FaceLandmarker, PoseLandmarker, ImageSegmenter } = visionMod;

    const fileset = await FilesetResolver.forVisionTasks(`${VISION_CDN}/wasm`);

    const createWithFallback = async (creator, gpuOpts, cpuOpts) => {
      try {
        return await creator(gpuOpts);
      } catch (err) {
        console.warn('GPU delegate fallback to CPU:', err);
        return await creator(cpuOpts);
      }
    };

    onProgress?.(42, 'Loading 6-Person Face Mesh & Eye Tracking...');
    this.faceLandmarker = await createWithFallback(
      (opts) => FaceLandmarker.createFromOptions(fileset, opts),
      {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 6,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      },
      {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numFaces: 6,
        outputFaceBlendshapes: true,
      }
    );

    onProgress?.(68, 'Loading Multi-Person Body & Gesture Tracker...');
    this.poseLandmarker = await createWithFallback(
      (opts) => PoseLandmarker.createFromOptions(fileset, opts),
      {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 6,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      },
      {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numPoses: 6,
      }
    );

    onProgress?.(88, 'Loading Live Background Segmentation...');
    try {
      this.imageSegmenter = await createWithFallback(
        (opts) => ImageSegmenter.createFromOptions(fileset, opts),
        {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        },
        {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        }
      );
    } catch (segErr) {
      console.warn('Segmentation unavailable, continuing without silhouette mask:', segErr);
      this.imageSegmenter = null;
    }

    onProgress?.(100, 'Multiverse Portal Open!');
    this.ready = true;
  }

  /**
   * Pick a universe index that isn't currently used by someone else in the frame!
   */
  _pickDistinctUniverseIndex() {
    const used = new Set(this.trackedPeople.map((p) => p.universeIndex));
    for (let i = 0; i < UNIVERSES.length; i++) {
      const candidate = (this.nextUniverseCursor + i) % UNIVERSES.length;
      if (!used.has(candidate)) {
        this.nextUniverseCursor = (candidate + 1) % UNIVERSES.length;
        return candidate;
      }
    }
    const idx = this.nextUniverseCursor % UNIVERSES.length;
    this.nextUniverseCursor = (this.nextUniverseCursor + 1) % UNIVERSES.length;
    return idx;
  }

  /**
   * Shuffle / rotate everyone's universe so everyone gets a fresh Spider-Man!
   */
  shuffleAllUniverses() {
    const shift = 1 + Math.floor(Math.random() * (UNIVERSES.length - 1));
    for (const p of this.trackedPeople) {
      p.universeIndex = (p.universeIndex + shift) % UNIVERSES.length;
      p.universe = getUniverseByIndex(p.universeIndex);
      p.glitchAmount = 1.0;
    }
  }

  /**
   * Process one video frame and return { people, segMask }
   */
  processFrame(video, timestampMs, w, h, mirror, runSegmentation = true) {
    if (!this.ready || !video || video.readyState < 2) {
      return { people: [], segMask: null };
    }

    const faceRes = this.faceLandmarker.detectForVideo(video, timestampMs);
    const poseRes = this.poseLandmarker.detectForVideo(video, timestampMs);

    let segMask = null;
    if (runSegmentation && this.imageSegmenter) {
      try {
        const segRes = this.imageSegmenter.segmentForVideo(video, timestampMs);
        if (segRes.confidenceMasks && segRes.confidenceMasks.length > 0) {
          segMask = segRes.confidenceMasks[0];
        }
      } catch {
        segMask = null;
      }
    }

    const faces = faceRes.faceLandmarks || [];
    const blendshapesList = faceRes.faceBlendshapes || [];
    const poses = poseRes.landmarks || [];
    const now = performance.now();

    // Match detected faces to existing tracked people by nearest centroid
    const matchedIds = new Set();
    const activePeople = [];

    for (let i = 0; i < faces.length; i++) {
      const lms = faces[i];
      const nose = lms[4];
      const cx = (mirror ? 1 - nose.x : nose.x) * w;
      const cy = nose.y * h;
      const leftC = lms[234];
      const rightC = lms[454];
      const faceWidth = Math.hypot((rightC.x - leftC.x) * w, (rightC.y - leftC.y) * h);

      let bestMatch = null;
      let bestDist = Math.max(150, faceWidth * 2.2);

      for (const existing of this.trackedPeople) {
        if (matchedIds.has(existing.id)) continue;
        const d = Math.hypot(existing.headCenter.x - cx, existing.headCenter.y - cy);
        if (d < bestDist) {
          bestDist = d;
          bestMatch = existing;
        }
      }

      let person;
      if (bestMatch) {
        matchedIds.add(bestMatch.id);
        person = bestMatch;
        person.headCenter = { x: cx, y: cy };
        person.faceWidth = faceWidth;
        person.landmarks = lms;
        person.blendshapes = blendshapesList[i] || null;
        person.lastSeen = now;
        person.glitchAmount = Math.max(0, person.glitchAmount * 0.88 - 0.01);
        person.spiderSense = Math.max(0, person.spiderSense * 0.92 - 0.008);
      } else {
        const uIdx = this._pickDistinctUniverseIndex();
        const universe = getUniverseByIndex(uIdx);
        person = {
          id: this.nextPersonId++,
          universeIndex: uIdx,
          universe,
          headCenter: { x: cx, y: cy },
          faceWidth,
          landmarks: lms,
          blendshapes: blendshapesList[i] || null,
          pose: null,
          lastSeen: now,
          enteredAt: now,
          glitchAmount: 1.0,
          spiderSense: universe.id === 'classic' ? 0.9 : 0.45,
          lastThwipAt: 0,
        };
        this.trackedPeople.push(person);
        matchedIds.add(person.id);
        this.onPersonEnter?.(person);
      }

      // Attach closest Pose skeleton to this person
      person.pose = this._findClosestPose(poses, cx, cy, w, h, mirror, faceWidth);

      // Check fun classroom gestures for this person!
      this._detectGestures(person, w, h, mirror, now);

      activePeople.push(person);
    }

    // Expire people who left frame for > 1.8s
    this.trackedPeople = this.trackedPeople.filter((p) => now - p.lastSeen < 1800);

    // Proximity Spider-Sense: when two Spider-People get close ("You're like me!")
    if (activePeople.length >= 2) {
      for (let i = 0; i < activePeople.length; i++) {
        for (let j = i + 1; j < activePeople.length; j++) {
          const a = activePeople[i];
          const b = activePeople[j];
          const dist = Math.hypot(a.headCenter.x - b.headCenter.x, a.headCenter.y - b.headCenter.y);
          const threshold = (a.faceWidth + b.faceWidth) * 1.45;
          if (dist < threshold) {
            if (a.spiderSense < 0.3 && b.spiderSense < 0.3) {
              this.onProximitySense?.(a, b);
            }
            a.spiderSense = 1.0;
            b.spiderSense = 1.0;
          }
        }
      }
    }

    return { people: activePeople, segMask };
  }

  _findClosestPose(poses, faceX, faceY, w, h, mirror, faceWidth) {
    let bestPose = null;
    let bestDist = Math.max(180, faceWidth * 2.5);
    for (const pose of poses) {
      const pNose = pose[0];
      if (!pNose) continue;
      const px = (mirror ? 1 - pNose.x : pNose.x) * w;
      const py = pNose.y * h;
      const d = Math.hypot(px - faceX, py - faceY);
      if (d < bestDist) {
        bestDist = d;
        bestPose = pose;
      }
    }
    return bestPose;
  }

  _detectGestures(person, w, h, mirror, now) {
    const pose = person.pose;
    if (!pose || pose.length < 17) return;

    const noseY = pose[0].y;
    const lShoulderY = pose[11].y;
    const rShoulderY = pose[12].y;
    const lWrist = pose[15];
    const rWrist = pose[16];

    const lVis = lWrist.visibility === undefined || lWrist.visibility > 0.55;
    const rVis = rWrist.visibility === undefined || rWrist.visibility > 0.55;

    const leftHigh = lVis && lWrist.y < noseY - 0.04;
    const rightHigh = rVis && rWrist.y < noseY - 0.04;

    // Both hands raised above head -> Multiverse Glitch Swap for everyone!
    if (leftHigh && rightHigh) {
      if (now - this.lastSwapGestureAt > 2600) {
        this.lastSwapGestureAt = now;
        this.onSwapGesture?.(person);
      }
      return;
    }

    // One hand raised near/above shoulder -> THWIP web shooter!
    const leftUp = lVis && lWrist.y < lShoulderY - 0.06 && !rightHigh;
    const rightUp = rVis && rWrist.y < rShoulderY - 0.06 && !leftHigh;

    if ((leftUp || rightUp) && now - person.lastThwipAt > 1400) {
      person.lastThwipAt = now;
      const wrist = leftUp ? lWrist : rWrist;
      const wx = (mirror ? 1 - wrist.x : wrist.x) * w;
      const wy = wrist.y * h;
      this.onThwipGesture?.(person, wx, wy);
    }
  }
}
