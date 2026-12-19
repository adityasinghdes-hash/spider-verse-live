// BRICKVERSE 3D Stage — Photorealistic Studio Gallery & Cosmic Neon Space
// Real softbox HDR reflections (RoomEnvironment) + PCF shadows + bouncing 3D glossy bricks & energy rings

import * as THREE from 'https://esm.sh/three@0.170.0';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';

export class BrickStage {
  constructor(canvas, isMobile) {
    this.canvas = canvas;
    this.isMobile = isMobile;
    this.cosmic = false; // false = Bright Gallery Studio (default), true = Cosmic Neon Space

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#eceae4');
    this.scene.fog = new THREE.Fog('#eceae4', 10, 26);

    // Studio softbox environment reflections (makes clearcoat plastic look photoreal!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();

    // Camera (auto-frames 1..4 minifigures smoothly)
    this.camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 60);
    this.camera.position.set(0, 1.85, 6.2);
    this.camTargetZ = 6.2;
    this.camTargetY = 1.65;
    this.camLookY = 1.48;

    this._buildLights();
    this._buildEnvironment();
    this._buildBrickTemplates();

    this.bricks = []; // Dynamic bouncing 3D bricks
    this.rings = [];  // Glowing 3D shockwave rings
    this.ambientBricks = [];
    this._spawnAmbientBricks();

    window.addEventListener('resize', () => this.resize());
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight('#ffffff', '#d8d4cc', 0.55);
    this.scene.add(this.hemi);

    // Soft studio key light casting crisp floor shadows
    this.keyLight = new THREE.DirectionalLight('#fffbf5', 2.2);
    this.keyLight.position.set(4.5, 8.5, 6.5);
    this.keyLight.castShadow = true;
    const mapSize = this.isMobile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(mapSize, mapSize);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    this.keyLight.shadow.camera.left = -6;
    this.keyLight.shadow.camera.right = 6;
    this.keyLight.shadow.camera.top = 6;
    this.keyLight.shadow.camera.bottom = -2;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 3.5;
    this.scene.add(this.keyLight);

    // Dual colored rim lights (subtle in Studio, electric in Cosmic mode!)
    this.rimLeft = new THREE.PointLight('#00e5ff', 1.4, 16);
    this.rimLeft.position.set(-4.5, 3.2, -2.5);
    this.scene.add(this.rimLeft);

    this.rimRight = new THREE.PointLight('#ff2a6d', 1.6, 16);
    this.rimRight.position.set(4.5, 3.0, -2.5);
    this.scene.add(this.rimRight);
  }

  _buildEnvironment() {
    // Seamless studio floor catching soft shadows
    const floorGeo = new THREE.PlaneGeometry(40, 40);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: '#e7e5df',
      roughness: 0.72,
      metalness: 0.02,
    });
    this.floor = new THREE.Mesh(floorGeo, this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = 0;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    // Subtle circular hero pedestal disc
    const discGeo = new THREE.CylinderGeometry(3.8, 3.9, 0.04, 64);
    this.discMat = new THREE.MeshPhysicalMaterial({
      color: '#f4f2ec',
      roughness: 0.25,
      metalness: 0.05,
      clearcoat: 0.6,
    });
    this.disc = new THREE.Mesh(discGeo, this.discMat);
    this.disc.position.y = -0.015;
    this.disc.receiveShadow = true;
    this.scene.add(this.disc);

    // Neon grid (visible in Cosmic Space mode)
    this.grid = new THREE.GridHelper(32, 32, '#ff2ea6', '#281d4d');
    this.grid.position.y = 0.01;
    this.grid.visible = false;
    this.scene.add(this.grid);
  }

  _buildBrickTemplates() {
    // Glossy 2x2 toy brick geometry (block + 4 studs)
    this.brickBodyGeo = new THREE.BoxGeometry(0.28, 0.18, 0.28);
    this.brickStudGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.045, 14);
    this.ringGeo = new THREE.TorusGeometry(0.45, 0.032, 14, 48);
  }

  _makeBrickMesh(color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const body = new THREE.Mesh(this.brickBodyGeo, mat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const offsets = [
      [-0.07, -0.07],
      [0.07, -0.07],
      [-0.07, 0.07],
      [0.07, 0.07],
    ];
    for (const [ox, oz] of offsets) {
      const stud = new THREE.Mesh(this.brickStudGeo, mat);
      stud.position.set(ox, 0.11, oz);
      g.add(stud);
    }
    return g;
  }

  _spawnAmbientBricks() {
    const colors = ['#d91622', '#1b5fd1', '#ffd000', '#ff2ea6', '#00d4ff', '#16161f'];
    const count = this.isMobile ? 10 : 18;
    for (let i = 0; i < count; i++) {
      const mesh = this._makeBrickMesh(colors[i % colors.length]);
      const angle = (i / count) * Math.PI * 2;
      const rad = 4.2 + (i % 3) * 1.4;
      mesh.position.set(Math.cos(angle) * rad, 0.8 + (i % 4) * 0.9, -2.5 - (i % 3) * 1.6);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      mesh.scale.setScalar(0.85 + (i % 3) * 0.25);
      this.scene.add(mesh);
      this.ambientBricks.push({
        mesh,
        baseY: mesh.position.y,
        phase: i * 1.37,
        speed: 0.5 + (i % 3) * 0.25,
      });
    }
  }

  toggleSpace() {
    this.cosmic = !this.cosmic;
    if (this.cosmic) {
      this.scene.background.set('#070614');
      this.scene.fog.color.set('#070614');
      this.floorMat.color.set('#0a081c');
      this.discMat.color.set('#14102b');
      this.grid.visible = true;
      this.keyLight.intensity = 1.75;
      this.hemi.intensity = 0.32;
      this.rimLeft.intensity = 6.5;
      this.rimRight.intensity = 7.5;
    } else {
      this.scene.background.set('#eceae4');
      this.scene.fog.color.set('#eceae4');
      this.floorMat.color.set('#e7e5df');
      this.discMat.color.set('#f4f2ec');
      this.grid.visible = false;
      this.keyLight.intensity = 2.2;
      this.hemi.intensity = 0.55;
      this.rimLeft.intensity = 1.4;
      this.rimRight.intensity = 1.6;
    }
    return this.cosmic;
  }

  /** Burst spinning glossy 3D bricks from a 3D world position! */
  spawnBrickBurst(origin, color, count = 10) {
    const palette = [color, '#ffffff', '#ffd000', '#00d4ff', '#1b5fd1'];
    const maxBricks = this.isMobile ? 28 : 55;
    for (let i = 0; i < count; i++) {
      if (this.bricks.length >= maxBricks) {
        const old = this.bricks.shift();
        this.scene.remove(old.mesh);
      }
      const mesh = this._makeBrickMesh(palette[i % palette.length]);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.6;
      this.bricks.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.5 + Math.random() * 3.0, Math.sin(a) * spd * 0.7),
        rot: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
        life: 2.8 + Math.random() * 1.2,
        maxLife: 4.0,
      });
    }
  }

  /** Expand a glowing 3D energy ring around a point */
  spawnRing(origin, color) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(origin);
    mesh.rotation.x = Math.PI * 0.5;
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, age: 0, dur: 0.75 });
  }

  frameForCount(count) {
    // Smoothly zoom camera out when multiple classmates join the stage
    if (count <= 1) {
      this.camTargetZ = 5.4;
      this.camTargetY = 1.72;
      this.camLookY = 1.5;
    } else if (count === 2) {
      this.camTargetZ = 6.8;
      this.camTargetY = 1.85;
      this.camLookY = 1.48;
    } else {
      this.camTargetZ = 8.4;
      this.camTargetY = 2.05;
      this.camLookY = 1.48;
    }
  }

  update(dt, now, bass = 0) {
    const t = now * 0.001;

    // Smooth camera framing + subtle alive sway
    const k = 1 - Math.exp(-dt * 4);
    this.camera.position.z += (this.camTargetZ - this.camera.position.z) * k;
    this.camera.position.y += (this.camTargetY - this.camera.position.y) * k;
    this.camera.position.x = Math.sin(t * 0.35) * 0.22;
    this.camera.lookAt(0, this.camLookY, 0);

    // Ambient floating bricks gently bob + pulse with music
    for (const b of this.ambientBricks) {
      b.mesh.position.y = b.baseY + Math.sin(t * b.speed + b.phase) * 0.24 + bass * 0.18;
      b.mesh.rotation.x += dt * 0.35 * b.speed;
      b.mesh.rotation.y += dt * 0.5 * b.speed;
    }

    // Dynamic bouncing 3D bricks
    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const b = this.bricks[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bricks.splice(i, 1);
        continue;
      }
      b.vel.y -= 9.8 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.mesh.position.y < 0.1) {
        b.mesh.position.y = 0.1;
        b.vel.y = Math.abs(b.vel.y) * 0.48;
        b.vel.x *= 0.78;
        b.vel.z *= 0.78;
        b.rot.multiplyScalar(0.75);
      }
      b.mesh.rotation.x += b.rot.x * dt;
      b.mesh.rotation.y += b.rot.y * dt;
      b.mesh.rotation.z += b.rot.z * dt;
      if (b.life < 0.5) {
        b.mesh.scale.setScalar(Math.max(0.01, b.life / 0.5));
      }
    }

    // Expanding 3D energy rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.dur) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = r.age / r.dur;
      const e = 1 - Math.pow(1 - p, 3);
      r.mesh.scale.setScalar(0.6 + e * 3.4);
      r.mat.opacity = (1 - p) * 0.85;
    }

    // Pulse rim lights gently on music bass
    if (this.cosmic) {
      this.rimLeft.intensity = 5.5 + bass * 6.0;
      this.rimRight.intensity = 6.5 + bass * 6.5;
    }

    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
