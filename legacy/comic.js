// COMIC WORLD — real-time WebGL shader that turns the live camera into a Spider-Verse comic:
// palette posterize + halftone dots + ink edges. Runs on the GPU, so it's fast on phones.

const VS = `
attribute vec2 p;
varying vec2 vUv;
void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }
`;

const FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uMirror;
uniform float uBeat;
uniform vec3 uP0;
uniform vec3 uP1;
uniform vec3 uP2;
uniform vec3 uP3;

vec3 samp(vec2 uv){
  if (uMirror > 0.5) uv.x = 1.0 - uv.x;
  return texture2D(uTex, uv).rgb;
}
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 pal(float i){
  if (i < 0.5) return uP0;
  if (i < 1.5) return uP1;
  if (i < 2.5) return uP2;
  return uP3;
}

void main(){
  vec2 px = 1.3 / uRes;
  vec3 c = samp(vUv);

  // Sobel edges on luminance -> hand-inked outlines
  float tl = lum(samp(vUv + px * vec2(-1.0,  1.0)));
  float t  = lum(samp(vUv + px * vec2( 0.0,  1.0)));
  float tr = lum(samp(vUv + px * vec2( 1.0,  1.0)));
  float l_ = lum(samp(vUv + px * vec2(-1.0,  0.0)));
  float r_ = lum(samp(vUv + px * vec2( 1.0,  0.0)));
  float bl = lum(samp(vUv + px * vec2(-1.0, -1.0)));
  float b  = lum(samp(vUv + px * vec2( 0.0, -1.0)));
  float br = lum(samp(vUv + px * vec2( 1.0, -1.0)));
  float gx = (tr + 2.0*r_ + br) - (tl + 2.0*l_ + bl);
  float gy = (tl + 2.0*t + tr) - (bl + 2.0*b + br);
  float edge = sqrt(gx*gx + gy*gy);

  float l = clamp((lum(c) - 0.45) * 1.4 + 0.5, 0.0, 1.0);
  float lv = l * 3.0;
  float base = floor(lv);
  float fr = lv - base;

  // rotated halftone grid (Ben-Day dots)
  float cell = max(4.0, uRes.y / 95.0);
  vec2 pp = vUv * uRes;
  float a = 0.62;
  mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 g = R * pp / cell;
  float d = length(fract(g) - 0.5);
  float lvl = d < sqrt(fr) * 0.74 ? base + 1.0 : base;
  vec3 col = pal(min(lvl, 3.0));

  col = mix(col, c * 1.15, 0.16);                       // keep a hint of real colour
  float ink = smoothstep(0.24, 0.55, edge);
  col = mix(col, vec3(0.05, 0.03, 0.09), ink * 0.92);   // ink lines
  col += uBeat * 0.07;
  gl_FragColor = vec4(col, 1.0);
}
`;

export class ComicGL {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ok = false;
    const gl = this.canvas.getContext('webgl', { alpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) return;
    this.gl = gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('Comic shader error:', gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VS);
    const fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('Comic program link failed', gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);
    this.prog = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    this.u = {};
    for (const n of ['uTex', 'uRes', 'uMirror', 'uBeat', 'uP0', 'uP1', 'uP2', 'uP3']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    gl.uniform1i(this.u.uTex, 0);
    this.ok = true;
  }

  /** pal = [[r,g,b] x4] in 0..1. Returns the canvas holding the comic frame. */
  render(video, mirror, pal, beat, w, h) {
    if (!this.ok) return null;
    const gl = this.gl;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    } catch {
      return null;
    }
    gl.uniform2f(this.u.uRes, w, h);
    gl.uniform1f(this.u.uMirror, mirror ? 1 : 0);
    gl.uniform1f(this.u.uBeat, beat);
    gl.uniform3fv(this.u.uP0, pal[0]);
    gl.uniform3fv(this.u.uP1, pal[1]);
    gl.uniform3fv(this.u.uP2, pal[2]);
    gl.uniform3fv(this.u.uP3, pal[3]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}

// ---- comic "looks" (dark → light) ----------------------------------------------
const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const LOOKS = [
  { name: 'Brooklyn Sunset', pal: ['#1b0f3a', '#8a2a8f', '#ff5e7a', '#ffd27a'], border: ['#ff2a3a', '#ffe14a', '#2ad4c0'] },
  { name: 'Mumbattan Teal', pal: ['#0d2f2c', '#17907a', '#ff6f5b', '#ffe9c8'], border: ['#ffe9c8', '#ff6f5b', '#17907a'] },
  { name: '2099 Neon', pal: ['#0a0420', '#4b0fa8', '#ff1d6e', '#ffe45c'], border: ['#ff1d6e', '#00f0ff', '#ffe45c'] },
  { name: 'Gwen Pastel', pal: ['#1a1040', '#5a3fd0', '#ff6fd0', '#9ff3ff'], border: ['#ff6fd0', '#9ff3ff', '#ffffff'] },
  { name: 'Spider Red', pal: ['#14060a', '#7a0f20', '#ff2a3a', '#ffe9d6'], border: ['#ff2a3a', '#ffffff', '#ffd23f'] },
  { name: 'Noir', pal: ['#050505', '#3a3a44', '#9a9aa8', '#f5f1e6'], border: ['#f5f1e6', '#9a9aa8', '#ff2a3a'] },
];
LOOKS.forEach((l) => {
  l.rgb = l.pal.map(hex);
});
