// SHARDVERSE renderer — one WebGL2 pipeline:
//   pass 1  feedback (half-res): rainbow echo trails of your body, smeared by hand motion
//   pass 2  composite: real camera + glass cracks + shockwaves + lens orbs + window to a neon-circuit world
//           + prismatic body edge + lightning beams
//   pass 3  GPU particles (additive)

const VS = `#version 300 es
layout(location=0) in vec2 p;
out vec2 vUv;
void main(){ vUv = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p,0.0,1.0); }`;

const COMMON = `
float hash11(float n){ return fract(sin(n*127.1)*43758.5453); }
float hash21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2  hash22(vec2 p){ return vec2(hash21(p), hash21(p+17.3)); }
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y);
}
vec3 pal(float t){ return 0.5+0.5*cos(6.28318*(t+vec3(0.0,0.33,0.67))); }
`;

const FS_FEEDBACK = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uPrev, uMask;
uniform vec2 uVel;
uniform float uDecay, uInject, uTime, uHue, uMirror, uMaskOn;
${COMMON}
float M(vec2 uv){ if(uMirror>0.5) uv.x=1.0-uv.x; return uMaskOn>0.5 ? texture(uMask,uv).r : 0.0; }
void main(){
  vec2 puv = vUv - uVel + vec2(0.0, 0.0012);
  vec3 prev = vec3(
    texture(uPrev, puv + vec2(0.0022, 0.0)).r,
    texture(uPrev, puv).g,
    texture(uPrev, puv - vec2(0.0022, 0.0)).b
  );
  prev *= uDecay;
  float mc = smoothstep(0.42, 0.58, M(vUv));
  vec2 d = vec2(0.007, 0.012);
  float nb = 0.25 * (M(vUv+vec2(d.x,0.0)) + M(vUv-vec2(d.x,0.0)) + M(vUv+vec2(0.0,d.y)) + M(vUv-vec2(0.0,d.y)));
  float edge = clamp(abs(mc - nb) * 3.8, 0.0, 1.0);
  vec3 inj = pal(vUv.x*0.7 + vUv.y*0.6 + uTime*0.18 + uHue) * edge * uInject;
  o = vec4(max(prev, inj), 1.0);
}`;

const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uVideo, uMask, uTrail;
uniform vec2 uRes;
uniform float uTime, uBass, uMirror, uHue, uMaskOn, uFlash;
uniform vec4 uCrack[2];   // x,y,age,amp
uniform vec4 uShock[3];   // x,y,radius,amp
uniform vec4 uOrb[2];     // x,y,radius,amp
uniform vec4 uFrame[2];   // x0,y0,x1,y1
uniform vec2 uFP;         // window open progress
uniform vec4 uBeam[2];    // ox,oy,dx,dy
uniform vec2 uBeamA;
${COMMON}
vec2 mir(vec2 uv){ if(uMirror>0.5) uv.x=1.0-uv.x; return uv; }
vec3 V(vec2 uv){ return texture(uVideo, mir(uv)).rgb; }
float M(vec2 uv){ return uMaskOn>0.5 ? texture(uMask, mir(uv)).r : 0.0; }
float sq(float x){ return x*x; }
float eob(float x){ float t=x-1.0; float c1=1.70158, c3=c1+1.0; return 1.0 + c3*t*t*t + c1*t*t; }

// ---------- an original neon-circuit city (the world inside the window) ----------
vec3 world(vec2 q, float t, float bass, float hue){
  vec3 col = mix(vec3(0.01,0.0,0.10), vec3(0.20,0.03,0.34), q.y*0.5+0.5);
  float r = length(q); float a = atan(q.y, q.x);
  // speed streaks radiating from the vanishing point
  float st = pow(noise(vec2(a*20.0, r*1.4 - t*2.4)), 6.0) * smoothstep(0.05, 0.7, r);
  col += pal(a/6.28318 + hue + r*0.35 + t*0.06) * st * 2.2;
  // pixel-mosaic skyline
  vec2 u = vec2(q.x*0.5+0.5, 0.5 - q.y*0.5);                // y up in [0,1]
  float cx = floor(u.x*26.0);
  float hgt = 0.18 + 0.52*hash11(cx+3.1);
  float bld = step(u.y, hgt);
  vec2 wc = floor(vec2(u.x*104.0, u.y*64.0));
  float lit = step(0.62, hash21(wc + floor(t*0.8 + hash11(wc.x)*3.0)));
  vec3 wcol = pal(hash11(wc.x*1.7)+hue+0.2) * lit * (1.0+bass);
  col = mix(col, vec3(0.02,0.02,0.12) + wcol*0.9, bld*0.92);
  col += pal(cx*0.07+hue) * bld * smoothstep(0.012,0.0,abs(u.y-hgt)) * 1.5;   // neon roof lines
  // glowing circuit traces
  vec2 cg = q*vec2(7.0,5.0);
  float tr = step(0.93, hash21(floor(cg*vec2(1.0,2.0))+floor(t*0.4)));
  float line = max(smoothstep(0.06,0.0,abs(fract(cg.x)-0.5)-0.38)*tr, 0.0);
  col += vec3(0.1,0.9,1.0)*line*0.5*(1.0-bld);
  // a couple of laser bars
  float bar = smoothstep(0.012,0.0,abs(q.y + 0.35*sin(t*0.7) ) ) * step(abs(q.x), 0.8);
  col += vec3(1.0,0.1,0.25)*bar*1.6;
  return col;
}

void main(){
  vec2 uv = vUv;
  float asp = uRes.x/uRes.y;
  vec2 A = vec2(asp,1.0);
  vec2 suv = uv;
  vec3 add = vec3(0.0);

  // ---- shockwaves
  for(int i=0;i<3;i++){
    vec4 s = uShock[i];
    if(s.w>0.001){
      vec2 d = (uv-s.xy)*A; float r = length(d);
      float ring = exp(-sq((r-s.z)/0.07));
      suv += normalize(d+1e-5)/A * ring * s.w * 0.07;
      add += pal(r*3.0 + uTime*0.5 + uHue) * ring * s.w * 1.1 + vec3(1.0) * exp(-sq((r-s.z)/0.012)) * s.w;
    }
  }
  // ---- lens orbs
  for(int i=0;i<2;i++){
    vec4 b = uOrb[i];
    if(b.w>0.001){
      vec2 d = (uv-b.xy)*A; float r = length(d); float R = b.z;
      float inside = smoothstep(R, R*0.88, r);
      suv -= (uv-b.xy) * inside * 0.32 * b.w;
      add += pal(atan(d.y,d.x)/6.28318 + uTime*0.6 + uHue) * exp(-sq((r-R)/(R*0.07))) * b.w * 1.4;
      add += vec3(1.0,0.95,1.0) * exp(-r*r/(R*R*0.14)) * b.w * 0.8;
      add += pal(r/R + uTime*0.4 + uHue) * inside * 0.16 * b.w;
    }
  }
  // ---- glass cracks (sharp irregular shattered shards + prismatic glint)
  float crack = 0.0; vec2 chroma = vec2(0.0);
  for(int i=0;i<2;i++){
    vec4 c = uCrack[i];
    if(c.w>0.001){
      vec2 p = (uv-c.xy)*A; float r = length(p); float a = atan(p.y,p.x);
      float reach = clamp(c.z*2.8, 0.0, 1.85);
      float reveal = smoothstep(reach, reach-0.08, r);
      float spoke = floor((a/6.28318 + 0.5)*14.0);
      float rJitter = hash11(spoke * 7.13) * 0.65;
      float cv = log(r*11.0+1.0)*2.1 + rJitter;
      float cu = (a/6.28318 + 0.5)*14.0 + (hash11(floor(cv)*13.7) - 0.5) * 0.45;
      vec2 cell = vec2(cu,cv); vec2 id = floor(cell); vec2 f = fract(cell);
      float radLine = 1.0 - smoothstep(0.0, 0.016, min(f.x, 1.0-f.x));
      float ringLine = (1.0 - smoothstep(0.0, 0.014, min(f.y, 1.0-f.y))) * step(0.35, hash21(id));
      float line = max(radLine, ringLine) * reveal * smoothstep(0.018, 0.06, r);
      vec2 shOff = (hash22(id)-0.5) * 0.032 * reveal * c.w * smoothstep(0.02,0.12,r);
      suv += shOff;
      chroma += normalize(p+1e-5)/A * 0.009 * reveal * c.w;
      crack = max(crack, line*c.w);
      // subtle iridescent specular sheen on selected glass shards
      float sheen = step(0.76, hash21(id + 4.1)) * reveal * c.w * 0.22;
      add += pal(hash21(id) + uHue + r*0.6) * sheen;
      add += vec3(1.0,0.95,0.9) * exp(-r*r*420.0) * max(0.0, 1.0-c.z*2.6) * c.w;
    }
  }

  // ---- real camera (with refraction)
  vec3 vid;
  vid.r = V(suv+chroma).r; vid.g = V(suv).g; vid.b = V(suv-chroma).b;
  float lum = dot(vid, vec3(0.299,0.587,0.114));
  vid = mix(vec3(lum), vid, 1.12);
  vid = pow(vid, vec3(0.96));
  vec3 col = vid;

  // ---- windows into the neon-circuit world
  float anyIn = 0.0; float winIn = 0.0; float maxP = max(uFP.x, uFP.y);
  for(int i=0;i<2;i++){
    float fp = uFP[i];
    if(fp>0.002){
      vec4 f = uFrame[i];
      vec2 c = (f.xy+f.zw)*0.5; vec2 hs = max((f.zw-f.xy)*0.5*eob(fp), vec2(0.001));
      vec2 dpx = (abs(uv-c)-hs)*A; float sd = max(dpx.x, dpx.y);
      float inside = smoothstep(0.003, -0.003, sd);
      vec2 q = (uv-c)/hs; q.x *= (hs.x*asp)/hs.y;
      vec3 W = world(q*0.9, uTime, uBass, uHue);
      col = mix(col, W, inside);
      winIn = max(winIn, inside);
      float border = exp(-sq(sd/0.007));
      add += pal(sd*9.0 + uTime*0.35 + uHue) * border * 1.5 * fp + pal(sd*5.0+uHue) * exp(-max(sd,0.0)*38.0) * 0.4 * (1.0-inside) * fp;
    }
  }
  col *= mix(1.0, 0.8, maxP*(1.0-winIn));                     // calm reality outside the window

  // ---- body
  float mc = smoothstep(0.35, 0.65, M(suv));
  col = mix(col, vid, mc*winIn);                               // you stay real, in front of the window
  vec2 px = 1.0/uRes; float bs=0.0, bl=0.0;
  for(int k=0;k<8;k++){
    float ang = float(k)*0.7854; vec2 dir = vec2(cos(ang),sin(ang));
    bs += M(suv + dir*px*3.0); bl += M(suv + dir*px*13.0);
  }
  bs/=8.0; bl/=8.0;
  float inner = mc*(1.0-bs)*2.4;
  float outer = (1.0-mc)*bl*1.5;
  vec3 rim = pal(uv.y*0.8 + uv.x*0.4 + uTime*0.18 + uHue);
  col += rim * (inner*1.25 + outer*(0.55 + uBass*0.9));
  col.r += outer*0.06;                                         // prismatic fringe
  col += texture(uTrail, uv).rgb * (1.0-mc*0.85) * 0.95;        // sleek prismatic ribbon echo behind movement

  // ---- lightning beams
  for(int i=0;i<2;i++){
    float ba = uBeamA[i];
    if(ba>0.001){
      vec2 d = normalize(uBeam[i].zw+1e-5);
      vec2 p = (uv-uBeam[i].xy)*A; float t = dot(p,d);
      if(t>0.0){
        float perp = p.x*d.y - p.y*d.x;
        perp += (noise(vec2(t*16.0, floor(uTime*18.0)))-0.5) * 0.028 * smoothstep(0.0,0.3,t);
        float core = exp(-sq(perp/0.0055));
        float glow = exp(-sq(perp/0.05));
        add += (pal(t*1.4 - uTime*2.0 + uHue)*glow*0.9 + vec3(1.0)*core*1.4) * ba * exp(-t*0.8);
      }
    }
  }

  // ---- crack lines + flash + finish
  add += mix(vec3(1.0), pal(uv.x*2.0+uHue), 0.35) * crack * 1.35;
  col += add;
  col += uFlash * vec3(1.0,0.94,0.9) * 0.22;
  float vg = length(uv-0.5); col *= 1.0 - 0.38*sq(vg*1.25);
  col += (hash21(uv*uRes + uTime) - 0.5) * 0.028;             // film grain
  o = vec4(col, 1.0);
}`;

const VS_PART = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in float aSize;
layout(location=2) in float aHue;
layout(location=3) in float aA;
uniform vec2 uRes;
out float vHue; out float vA;
void main(){
  vHue = aHue; vA = aA;
  gl_Position = vec4(aPos.x/uRes.x*2.0-1.0, 1.0-aPos.y/uRes.y*2.0, 0.0, 1.0);
  gl_PointSize = aSize;
}`;

const FS_PART = `#version 300 es
precision highp float;
in float vHue; in float vA; out vec4 o;
vec3 pal(float t){ return 0.5+0.5*cos(6.28318*(t+vec3(0.0,0.33,0.67))); }
void main(){
  vec2 c = gl_PointCoord-0.5; float d = length(c);
  float a = smoothstep(0.5, 0.0, d); float core = smoothstep(0.2, 0.0, d);
  vec3 col = (pal(vHue)*a + vec3(1.0)*core*0.9) * vA;
  o = vec4(col, a*vA);
}`;

export class ShardRenderer {
  constructor(canvas, mobile) {
    this.canvas = canvas;
    this.mobile = mobile;
    this.ok = false;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return;
    this.gl = gl;
    this.progs = {};
    const mk = (name, vs, fs, attribs) => {
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`);
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name} link: ${gl.getProgramInfoLog(p)}`);
      p.u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(p, i);
        const base = info.name.replace('[0]', '');
        p.u[base] = gl.getUniformLocation(p, info.name);
      }
      this.progs[name] = p;
    };
    try {
      mk('fb', VS, FS_FEEDBACK);
      mk('comp', VS, FS_COMPOSITE);
      mk('part', VS_PART, FS_PART);
    } catch (e) {
      console.error(e);
      return;
    }

    // fullscreen quad
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // particle VAO
    this.partMax = mobile ? 1200 : 2800;
    this.partData = new Float32Array(this.partMax * 5);
    this.partVao = gl.createVertexArray();
    gl.bindVertexArray(this.partVao);
    this.partBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.partData.byteLength, gl.DYNAMIC_DRAW);
    const stride = 20;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 16);
    gl.bindVertexArray(null);

    const tex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    this.videoTex = tex();
    this.maskTex = tex();
    this.trail = [0, 1].map(() => ({ tex: tex(), fbo: gl.createFramebuffer() }));
    this.read = 0;
    this.maskOn = 0;
    this.w = 0;
    this.h = 0;
    this.ok = true;
  }

  resize(w, h) {
    const gl = this.gl;
    this.canvas.width = w;
    this.canvas.height = h;
    this.w = w;
    this.h = h;
    this.tw = Math.max(2, Math.floor(w / 2));
    this.th = Math.max(2, Math.floor(h / 2));
    for (const t of this.trail) {
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.tw, this.th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  uploadVideo(source) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  uploadMask(m) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.w, m.h, 0, gl.RED, gl.UNSIGNED_BYTE, m.data);
    this.maskOn = 1;
  }

  /** S = scene state from the Director (see director.js) + { time, bass, mirror } */
  render(S) {
    const gl = this.gl;
    const bindTex = (unit, tex) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
    };
    gl.bindVertexArray(this.quad);
    gl.disable(gl.BLEND);

    // pass 1: feedback trails
    const fb = this.progs.fb;
    const rd = this.trail[this.read];
    const wr = this.trail[1 - this.read];
    gl.bindFramebuffer(gl.FRAMEBUFFER, wr.fbo);
    gl.viewport(0, 0, this.tw, this.th);
    gl.useProgram(fb);
    bindTex(0, rd.tex);
    bindTex(1, this.maskTex);
    gl.uniform1i(fb.u.uPrev, 0);
    gl.uniform1i(fb.u.uMask, 1);
    gl.uniform2f(fb.u.uVel, S.smear[0], S.smear[1]);
    gl.uniform1f(fb.u.uDecay, S.decay);
    gl.uniform1f(fb.u.uInject, S.inject);
    gl.uniform1f(fb.u.uTime, S.time);
    gl.uniform1f(fb.u.uHue, S.hue);
    gl.uniform1f(fb.u.uMirror, S.mirror ? 1 : 0);
    gl.uniform1f(fb.u.uMaskOn, this.maskOn);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.read = 1 - this.read;

    // pass 2: composite to screen
    const cp = this.progs.comp;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(cp);
    bindTex(0, this.videoTex);
    bindTex(1, this.maskTex);
    bindTex(2, this.trail[this.read].tex);
    gl.uniform1i(cp.u.uVideo, 0);
    gl.uniform1i(cp.u.uMask, 1);
    gl.uniform1i(cp.u.uTrail, 2);
    gl.uniform2f(cp.u.uRes, this.w, this.h);
    gl.uniform1f(cp.u.uTime, S.time);
    gl.uniform1f(cp.u.uBass, S.bass);
    gl.uniform1f(cp.u.uMirror, S.mirror ? 1 : 0);
    gl.uniform1f(cp.u.uHue, S.hue);
    gl.uniform1f(cp.u.uMaskOn, this.maskOn);
    gl.uniform1f(cp.u.uFlash, S.flash);
    gl.uniform4fv(cp.u.uCrack, S.crack);
    gl.uniform4fv(cp.u.uShock, S.shock);
    gl.uniform4fv(cp.u.uOrb, S.orb);
    gl.uniform4fv(cp.u.uFrame, S.frame);
    gl.uniform2fv(cp.u.uFP, S.fp);
    gl.uniform4fv(cp.u.uBeam, S.beam);
    gl.uniform2fv(cp.u.uBeamA, S.beamA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // pass 3: particles
    if (S.partCount > 0) {
      const pp = this.progs.part;
      gl.useProgram(pp);
      gl.uniform2f(pp.u.uRes, this.w, this.h);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(this.partVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, S.partData, 0, S.partCount * 5);
      gl.drawArrays(gl.POINTS, 0, S.partCount);
      gl.disable(gl.BLEND);
    }
  }
}
