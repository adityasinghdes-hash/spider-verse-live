// Photorealistic Procedural Glossy 3D Minifigure Heroes (Three.js PBR)
// Authentic beveled minifigure proportions + clearcoat ABS plastic + dynamic blinking eye prints

import * as THREE from 'https://esm.sh/three@0.170.0';

export const HEROES = [
  {
    id: 'crimson',
    name: 'CRIMSON WEB',
    head: '#d91622',
    torso: '#d91622',
    torsoSide: '#1b5fd1',
    arms: '#1b5fd1',
    hands: '#d91622',
    hips: '#1b5fd1',
    legs: '#1b5fd1',
    boots: '#d91622',
    web: '#111016',
    eyeRim: '#0c0b10',
    eyeFill: '#ffffff',
    emblem: '#0e0d14',
    accent: '#ff2438',
    style: 'classic',
  },
  {
    id: 'shadow',
    name: 'SHADOW STRIKE',
    head: '#16161f',
    torso: '#16161f',
    torsoSide: '#16161f',
    arms: '#16161f',
    hands: '#16161f',
    hips: '#16161f',
    legs: '#16161f',
    boots: '#e61c38',
    web: '#ff1f3d',
    eyeRim: '#ff1f3d',
    eyeFill: '#ffffff',
    emblem: '#ff1f3d',
    accent: '#ff1f3d',
    style: 'spray',
  },
  {
    id: 'cyber2099',
    name: 'CYBER 2099',
    head: '#0d1a4a',
    torso: '#0d1a4a',
    torsoSide: '#0d1a4a',
    arms: '#0d1a4a',
    hands: '#ff1738',
    hips: '#0d1a4a',
    legs: '#0d1a4a',
    boots: '#0d1a4a',
    web: '#ff1738',
    eyeRim: '#ff1738',
    eyeFill: '#ff3355',
    emblem: '#ff1738',
    accent: '#ff1738',
    style: 's2099',
    cape: true,
  },
  {
    id: 'mumbattan',
    name: 'MUMBATTAN GOLD',
    head: '#cf142b',
    torso: '#cf142b',
    torsoSide: '#00b4d8',
    arms: '#cf142b',
    hands: '#cf142b',
    hips: '#00b4d8',
    legs: '#0096c7',
    boots: '#ffd000',
    web: '#ffd000',
    eyeRim: '#00b4d8',
    eyeFill: '#ffffff',
    emblem: '#ffd000',
    accent: '#ffd000',
    style: 'india',
    bangles: true,
  },
  {
    id: 'ghost',
    name: 'GHOST PRISM',
    head: '#f4f6ff',
    torso: '#161622',
    torsoSide: '#f4f6ff',
    arms: '#f4f6ff',
    hands: '#ff2ea6',
    hips: '#161622',
    legs: '#161622',
    boots: '#00d4c8',
    web: '#ff2ea6',
    eyeRim: '#11101a',
    eyeFill: '#ffffff',
    emblem: '#ff2ea6',
    accent: '#ff2ea6',
    style: 'gwen',
    hood: true,
  },
  {
    id: 'anarchy',
    name: 'ANARCHY VOLT',
    head: '#14141c',
    torso: '#14141c',
    torsoSide: '#1d4ea8',
    arms: '#c8142b',
    hands: '#f2f2f2',
    hips: '#14141c',
    legs: '#1d4ea8',
    boots: '#14141c',
    web: '#ffe600',
    eyeRim: '#ff0099',
    eyeFill: '#fff8c9',
    emblem: '#ffe600',
    accent: '#ffe600',
    style: 'punk',
    mohawk: true,
  },
];

// Shared procedural micro-grain bump texture (gives glossy ABS plastic realistic surface micro-texture)
let sharedPlasticBump = null;
function getPlasticBump() {
  if (sharedPlasticBump) return sharedPlasticBump;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 124 + ((Math.random() * 14) | 0);
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // Subtle micro-scuff lines like real molded plastic
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1;
  for (let k = 0; k < 28; k++) {
    g.beginPath();
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 40);
    g.stroke();
  }
  sharedPlasticBump = new THREE.CanvasTexture(c);
  sharedPlasticBump.wrapS = sharedPlasticBump.wrapT = THREE.RepeatWrapping;
  sharedPlasticBump.repeat.set(3, 3);
  return sharedPlasticBump;
}

function makePlasticMat(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.roughness ?? 0.16,
    metalness: opts.metalness ?? 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 0.9,
    bumpMap: getPlasticBump(),
    bumpScale: 0.0028,
    ...opts,
  });
}

// Shared beveled geometries (built once, reused for all figures)
const GEO = {};
function ensureGeometries() {
  if (GEO.ready) return;

  // Authentic Minifigure Head (LatheGeometry: neck peg + rounded lower/upper shoulders + top stud!)
  const headPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.24, 0.11),
    new THREE.Vector2(0.32, 0.12),
    new THREE.Vector2(0.41, 0.18),
    new THREE.Vector2(0.44, 0.28),
    new THREE.Vector2(0.44, 0.68),
    new THREE.Vector2(0.41, 0.78),
    new THREE.Vector2(0.32, 0.84),
    new THREE.Vector2(0.22, 0.85),
    new THREE.Vector2(0.22, 1.01),
    new THREE.Vector2(0.19, 1.03),
    new THREE.Vector2(0.0, 1.03),
  ];
  GEO.head = new THREE.LatheGeometry(headPts, 48);
  // Rotate so UV u=0.5 faces +Z (straight toward the camera!)
  GEO.head.rotateY(Math.PI);

  // Authentic Tapered Trapezoid Torso with smooth beveled edges
  const torsoShape = new THREE.Shape();
  torsoShape.moveTo(-0.56, 0);
  torsoShape.lineTo(0.56, 0);
  torsoShape.lineTo(0.45, 0.92);
  torsoShape.lineTo(-0.45, 0.92);
  torsoShape.closePath();
  GEO.torso = new THREE.ExtrudeGeometry(torsoShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 5,
  });
  GEO.torso.translate(0, 0, -0.22);

  // Waist / Hips block
  GEO.hips = new THREE.BoxGeometry(1.14, 0.22, 0.5);

  // Leg (hip joint + thigh/shin + front foot)
  GEO.legUpper = new THREE.BoxGeometry(0.48, 0.78, 0.46);
  GEO.foot = new THREE.BoxGeometry(0.48, 0.22, 0.62);

  // Arm segments
  GEO.shoulderBall = new THREE.SphereGeometry(0.175, 20, 20);
  GEO.upperArm = new THREE.CapsuleGeometry(0.155, 0.34, 12, 20);
  GEO.foreArm = new THREE.CapsuleGeometry(0.14, 0.32, 12, 20);
  GEO.wrist = new THREE.CylinderGeometry(0.09, 0.09, 0.14, 16);

  // Iconic C-Shaped Minifigure Claw Hand
  GEO.claw = new THREE.TorusGeometry(0.16, 0.058, 16, 28, Math.PI * 1.48);
  GEO.clawCap = new THREE.SphereGeometry(0.058, 14, 14);

  GEO.ready = true;
}

/**
 * Draw high-res printed Minifigure Head texture (1024x512) with dynamic blink/squint!
 * Front face is centered at u = 0.5 (x = 512), y = 260.
 */
function paintHeadTexture(canvas, hero, blink = 0, squint = 0) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = hero.head;
  ctx.fillRect(0, 0, W, H);

  const cx = W * 0.5;
  const cy = H * 0.53;

  // Web lines or 2099 visor markings on front half of head
  if (hero.style === 's2099') {
    ctx.fillStyle = hero.web;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 18);
    ctx.lineTo(cx - 125, cy - 110);
    ctx.lineTo(cx - 46, cy - 42);
    ctx.lineTo(cx, cy - 102);
    ctx.lineTo(cx + 46, cy - 42);
    ctx.lineTo(cx + 125, cy - 110);
    ctx.closePath();
    ctx.fill();

    // Cheek talons
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(cx + s * 22, cy + 8);
      ctx.lineTo(cx + s * 135, cy + 36);
      ctx.lineTo(cx + s * 78, cy + 108);
      ctx.lineTo(cx + s * 16, cy + 56);
      ctx.closePath();
      ctx.fill();
    });
  } else {
    ctx.save();
    ctx.strokeStyle = hero.web;
    ctx.lineWidth = hero.style === 'gwen' ? 3.5 : 5;
    ctx.lineCap = 'round';
    ctx.globalAlpha = hero.style === 'gwen' ? 0.5 : 0.92;

    const spokes = 12;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 230, cy + Math.sin(a) * 195);
      ctx.stroke();
    }
    [48, 96, 146, 198].forEach((r) => {
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a0 = (i / spokes) * Math.PI * 2;
        const a1 = ((i + 1) / spokes) * Math.PI * 2;
        const x0 = cx + Math.cos(a0) * r;
        const y0 = cy + Math.sin(a0) * r * 0.86;
        const x1 = cx + Math.cos(a1) * r;
        const y1 = cy + Math.sin(a1) * r * 0.86;
        const mx = cx + Math.cos((a0 + a1) * 0.5) * r * 0.88;
        const my = cy + Math.sin((a0 + a1) * 0.5) * r * 0.86 * 0.88;
        if (i === 0) ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(mx, my, x1, y1);
      }
      ctx.stroke();
    });
    ctx.restore();

    if (hero.style === 'india') {
      // Turquoise brow band + gold diamond tilak
      ctx.fillStyle = '#00b4d8';
      ctx.fillRect(0, cy - 135, W, 26);
      ctx.fillStyle = '#ffd000';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 95);
      ctx.lineTo(cx + 22, cy - 58);
      ctx.lineTo(cx, cy - 22);
      ctx.lineTo(cx - 22, cy - 58);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Expressive asymmetric glossy printed eyes (like the reference LEGO photo!)
  const openL = Math.max(0.14, 1 - blink * 0.86 - squint * 0.35);
  const openR = Math.max(0.14, 1 - blink * 0.86 - squint * 0.12);

  const drawEye = (side, open) => {
    ctx.save();
    ctx.translate(cx + side * 56, cy - 2);
    ctx.scale(side * 0.82, open * 0.56);
    ctx.beginPath();
    if (hero.style === 's2099') {
      ctx.moveTo(-54, 24);
      ctx.lineTo(-10, -28);
      ctx.lineTo(68, -46);
      ctx.lineTo(36, 36);
      ctx.closePath();
    } else {
      ctx.moveTo(-54, 18);
      ctx.bezierCurveTo(-30, -48, 36, -66, 68, -32);
      ctx.bezierCurveTo(64, 34, 8, 60, -54, 18);
      ctx.closePath();
    }
    ctx.fillStyle = hero.eyeRim;
    ctx.fill();
    ctx.lineWidth = 24;
    ctx.strokeStyle = hero.eyeRim;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.fillStyle = hero.eyeFill;
    ctx.fill();

    // Subtle crisp plastic shine inside eye
    ctx.fillStyle = 'rgba(215, 240, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(16, -12, 18, 9, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawEye(-1, openL);
  drawEye(1, openR);
}

/**
 * Draw high-res printed Torso Front Plate texture (512x512)
 */
function createTorsoTexture(hero) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Base torso color
  ctx.fillStyle = hero.torso;
  ctx.fillRect(0, 0, 512, 512);

  // Side panels (like classic blue sides on the reference minifigure!)
  if (hero.torsoSide && hero.torsoSide !== hero.torso) {
    ctx.fillStyle = hero.torsoSide;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.quadraticCurveTo(95, 270, 72, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(512, 120);
    ctx.quadraticCurveTo(417, 270, 440, 512);
    ctx.lineTo(512, 512);
    ctx.closePath();
    ctx.fill();

    // Subtle halftone dots on side panels
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 140; y < 500; y += 14) {
      for (let x = 10; x < 85; x += 14) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.arc(512 - x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Printed web grid on chest
  if (hero.style !== 'gwen' && hero.style !== 's2099') {
    ctx.strokeStyle = hero.web;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.85;
    for (let x = 96; x <= 416; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (x - 256) * 0.14, 512);
      ctx.stroke();
    }
    for (let y = 64; y <= 460; y += 64) {
      ctx.beginPath();
      ctx.moveTo(60, y);
      ctx.quadraticCurveTo(256, y + 26, 452, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Hero Chest Emblem
  ctx.save();
  ctx.translate(256, 255);
  ctx.fillStyle = hero.emblem;
  ctx.strokeStyle = hero.emblem;
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Body
  ctx.beginPath();
  ctx.ellipse(0, -34, 24, 30, 0, 0, Math.PI * 2);
  ctx.ellipse(0, 32, 34, 54, 0, 0, Math.PI * 2);
  ctx.fill();

  // 8 crisp legs
  const legs = [
    [-26, -24, -92, -74, -126, -138],
    [-28, -4, -108, -24, -142, -68],
    [-28, 16, -108, 42, -136, 108],
    [-22, 38, -82, 98, -104, 164],
  ];
  [-1, 1].forEach((s) => {
    for (const [x0, y0, x1, y1, x2, y2] of legs) {
      ctx.beginPath();
      ctx.moveTo(s * x0, y0);
      ctx.lineTo(s * x1, y1);
      ctx.lineTo(s * x2, y2);
      ctx.stroke();
    }
  });
  ctx.restore();

  // Belt line
  ctx.fillStyle = '#0c0b12';
  ctx.fillRect(0, 476, 512, 36);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Create a complete articulated, glossy 3D Minifigure Hero Rig!
 */
export function createMinifigure(heroIndex = 0) {
  ensureGeometries();
  let hero = HEROES[heroIndex % HEROES.length];

  const root = new THREE.Group();
  const body = new THREE.Group(); // torso + head + arms (pivots at waist for lean/twist)
  body.position.y = 1.05;
  root.add(body);

  // Materials
  const headCanvas = document.createElement('canvas');
  headCanvas.width = 1024;
  headCanvas.height = 512;
  paintHeadTexture(headCanvas, hero, 0, 0);
  const headTex = new THREE.CanvasTexture(headCanvas);
  headTex.colorSpace = THREE.SRGBColorSpace;
  headTex.anisotropy = 4;

  const headMat = makePlasticMat('#ffffff', { map: headTex });
  const torsoMat = makePlasticMat(hero.torso);
  const torsoPlateMat = makePlasticMat('#ffffff', { map: createTorsoTexture(hero) });
  const armMat = makePlasticMat(hero.arms);
  const handMat = makePlasticMat(hero.hands);
  const hipMat = makePlasticMat(hero.hips);
  const legMat = makePlasticMat(hero.legs);
  const bootMat = makePlasticMat(hero.boots);

  // 1. Torso
  const torsoMesh = new THREE.Mesh(GEO.torso, torsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  body.add(torsoMesh);

  // Printed front chest plate flush with the extruded torso front face
  const plateGeo = new THREE.PlaneGeometry(0.86, 0.86);
  const plateMesh = new THREE.Mesh(plateGeo, torsoPlateMat);
  plateMesh.position.set(0, 0.46, 0.284);
  body.add(plateMesh);

  // 2. Head Pivot (top of torso)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.94, 0);
  body.add(headPivot);

  const headMesh = new THREE.Mesh(GEO.head, headMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // Optional accessories container (hood, mohawk, cape, bangles)
  const headAcc = new THREE.Group();
  headPivot.add(headAcc);
  const bodyAcc = new THREE.Group();
  body.add(bodyAcc);

  // 3. Articulated Arms (Left & Right)
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.56, 0.78, 0);
    body.add(shoulder);

    const sBall = new THREE.Mesh(GEO.shoulderBall, armMat);
    sBall.castShadow = true;
    shoulder.add(sBall);

    const upper = new THREE.Mesh(GEO.upperArm, armMat);
    upper.position.set(side * 0.04, -0.22, 0);
    upper.rotation.z = side * 0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.09, -0.44, 0);
    shoulder.add(elbow);

    const fore = new THREE.Mesh(GEO.foreArm, armMat);
    fore.position.set(0, -0.2, 0);
    fore.castShadow = true;
    elbow.add(fore);

    const wrist = new THREE.Mesh(GEO.wrist, handMat);
    wrist.position.set(0, -0.4, 0);
    elbow.add(wrist);

    // Iconic C-Claw Hand
    const hand = new THREE.Group();
    hand.position.set(0, -0.54, 0.02);
    hand.rotation.y = side * 0.35;
    elbow.add(hand);

    const claw = new THREE.Mesh(GEO.claw, handMat);
    claw.rotation.z = -Math.PI * 0.74;
    claw.castShadow = true;
    hand.add(claw);

    // Rounded claw tips
    [-0.74, 0.74].forEach((a) => {
      const cap = new THREE.Mesh(GEO.clawCap, handMat);
      cap.position.set(Math.cos(a * Math.PI) * 0.16, Math.sin(a * Math.PI) * 0.16, 0);
      hand.add(cap);
    });

    const wristAcc = new THREE.Group();
    wristAcc.position.set(0, -0.34, 0);
    elbow.add(wristAcc);

    return { shoulder, elbow, hand, wristAcc };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 4. Hips & Hinged Legs
  const hipsMesh = new THREE.Mesh(GEO.hips, hipMat);
  hipsMesh.position.set(0, 0.96, 0);
  hipsMesh.castShadow = true;
  hipsMesh.receiveShadow = true;
  root.add(hipsMesh);

  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.28, 0.88, 0);
    root.add(hip);

    const leg = new THREE.Mesh(GEO.legUpper, legMat);
    leg.position.set(0, -0.38, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    hip.add(leg);

    const foot = new THREE.Mesh(GEO.foot, bootMat);
    foot.position.set(0, -0.77, 0.08);
    foot.castShadow = true;
    foot.receiveShadow = true;
    hip.add(foot);

    return hip;
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Rebuild accessories for current hero
  function rebuildAccessories() {
    headAcc.clear();
    bodyAcc.clear();
    leftArm.wristAcc.clear();
    rightArm.wristAcc.clear();

    if (hero.hood) {
      const hoodGeo = new THREE.SphereGeometry(0.54, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.65);
      const hoodMat = makePlasticMat('#f6f8ff', { side: THREE.DoubleSide });
      const hood = new THREE.Mesh(hoodGeo, hoodMat);
      hood.position.set(0, 0.52, -0.06);
      hood.rotation.x = -0.22;
      hood.castShadow = true;
      headAcc.add(hood);
    }

    if (hero.mohawk) {
      const spikeGeo = new THREE.ConeGeometry(0.08, 0.34, 8);
      for (let i = 0; i < 6; i++) {
        const sMat = makePlasticMat(i % 2 === 0 ? '#ffe600' : '#ff0099', { metalness: 0.45, roughness: 0.12 });
        const spike = new THREE.Mesh(spikeGeo, sMat);
        const t = (i / 5) * 1.15 - 0.55;
        spike.position.set(0, 0.92 + Math.cos(t) * 0.14, Math.sin(t) * 0.36);
        spike.rotation.x = t * 0.9;
        spike.castShadow = true;
        headAcc.add(spike);
      }
    }

    if (hero.cape) {
      const capeGeo = new THREE.PlaneGeometry(1.15, 1.35, 4, 4);
      const capeMat = new THREE.MeshPhysicalMaterial({
        color: '#ff1738',
        emissive: '#ff1738',
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.48,
        roughness: 0.1,
        side: THREE.DoubleSide,
      });
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.set(0, 0.25, -0.34);
      cape.rotation.x = 0.16;
      bodyAcc.add(cape);
    }

    if (hero.bangles) {
      const bGeo = new THREE.TorusGeometry(0.16, 0.032, 12, 24);
      const bMat = makePlasticMat('#ffd000', { metalness: 0.85, roughness: 0.14 });
      [leftArm.wristAcc, rightArm.wristAcc].forEach((wa) => {
        const m = new THREE.Mesh(bGeo, bMat);
        m.rotation.x = Math.PI / 2;
        wa.add(m);
      });
    }
  }

  rebuildAccessories();

  let lastBlinkKey = '';

  return {
    root,
    body,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    get hero() {
      return hero;
    },
    setHero(index) {
      hero = HEROES[((index % HEROES.length) + HEROES.length) % HEROES.length];
      torsoMat.color.set(hero.torso);
      armMat.color.set(hero.arms);
      handMat.color.set(hero.hands);
      hipMat.color.set(hero.hips);
      legMat.color.set(hero.legs);
      bootMat.color.set(hero.boots);
      if (torsoPlateMat.map) torsoPlateMat.map.dispose();
      torsoPlateMat.map = createTorsoTexture(hero);
      torsoPlateMat.needsUpdate = true;
      lastBlinkKey = '';
      this.setExpression(0, 0);
      rebuildAccessories();
    },
    setExpression(blink, squint) {
      const bq = Math.round(blink * 10);
      const sq = Math.round(squint * 10);
      const key = `${hero.id}:${bq}:${sq}`;
      if (key === lastBlinkKey) return;
      lastBlinkKey = key;
      paintHeadTexture(headCanvas, hero, bq / 10, sq / 10);
      headTex.needsUpdate = true;
    },
    getHandWorldPos(side) {
      const v = new THREE.Vector3();
      (side < 0 ? leftArm.hand : rightArm.hand).getWorldPosition(v);
      return v;
    },
  };
}
