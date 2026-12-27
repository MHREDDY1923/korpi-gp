'use strict';
// Shared namespace, math and a thin WebGL2 layer. Everything else builds on this file.
const R = window.R = { tick: 0 };

const TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => lerp(b, a, Math.exp(-k * dt));
const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.sign = () => f() < .5 ? -1 : 1;
  return f;
}

// ---- vectors ---------------------------------------------------------------
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

// ---- quaternions [x,y,z,w] -------------------------------------------------
const Q = {
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  axis: (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; },
  norm: q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  conj: q => [-q[0], -q[1], -q[2], q[3]],
  rot: (q, v) => {
    const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
  },
  nlerp: (a, b, t) => {
    const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
    return Q.norm([lerp(a[0], s * b[0], t), lerp(a[1], s * b[1], t), lerp(a[2], s * b[2], t), lerp(a[3], s * b[3], t)]);
  },
  // rotation whose local axes are x=left, y=up, z=forward
  basis: (x, y, z) => {
    const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], t = m00 + m11 + m22;
    let q;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
    else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
    else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
    return Q.norm(q);
  },
};

// ---- 4x4 matrices, column major --------------------------------------------
const M4 = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fovy, asp, n, f) {
    const o = new Float32Array(16), t = 1 / Math.tan(fovy / 2);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o;
  },
  ortho(w, h, n, f) { // half extents
    const o = new Float32Array(16);
    o[0] = 1 / w; o[5] = 1 / h; o[10] = -2 / (f - n); o[14] = -(f + n) / (f - n); o[15] = 1; return o;
  },
  look(eye, fwd, up) {
    const b = V3.mul(V3.norm(fwd), -1), r = V3.norm(V3.cross(up, b)), u = V3.cross(b, r);
    return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -V3.dot(r, eye), -V3.dot(u, eye), -V3.dot(b, eye), 1]);
  },
  inv(m) {
    const o = new Float32Array(16),
      a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7],
      a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15],
      b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32,
      d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
    return o;
  },
  trs(q, p, s = 1) {
    const [x, y, z, w] = q;
    return new Float32Array([
      (1 - 2 * (y * y + z * z)) * s, 2 * (x * y + z * w) * s, 2 * (x * z - y * w) * s, 0,
      2 * (x * y - z * w) * s, (1 - 2 * (x * x + z * z)) * s, 2 * (y * z + x * w) * s, 0,
      2 * (x * z + y * w) * s, 2 * (y * z - x * w) * s, (1 - 2 * (x * x + y * y)) * s, 0, p[0], p[1], p[2], 1]);
  },
  // reflection about plane n.p + d = 0
  mirror(n, d) {
    const [a, b, c] = n;
    return new Float32Array([1 - 2 * a * a, -2 * a * b, -2 * a * c, 0, -2 * a * b, 1 - 2 * b * b, -2 * b * c, 0, -2 * a * c, -2 * b * c, 1 - 2 * c * c, 0, -2 * a * d, -2 * b * d, -2 * c * d, 1]);
  },
  tp(m, v) {
    const w = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15];
    return [(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]) / w, (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]) / w, (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]) / w];
  },
};

// Six normalised planes of a view-projection matrix, for culling boxes.
function frustum(m) {
  const p = [];
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
    const q = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(q[0], q[1], q[2]);
    p.push([q[0] / l, q[1] / l, q[2] / l, q[3] / l]);
  }
  return p;
}
function boxVisible(pl, x0, y0, z0, x1, y1, z1) {
  for (let i = 0; i < pl.length; i++) {
    const p = pl[i];
    if (p[0] * (p[0] > 0 ? x1 : x0) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z1 : z0) + p[3] < 0) return false;
  }
  return true;
}

// ---- CPU gradient noise ----------------------------------------------------
const Noise = (() => {
  const P = new Uint8Array(512), r = rng(1337), t = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
  for (let i = 0; i < 512; i++) P[i] = t[i & 255];
  const GX = new Float32Array(256), GY = new Float32Array(256);
  for (let i = 0; i < 256; i++) { GX[i] = Math.cos(i / 256 * TAU); GY[i] = Math.sin(i / 256 * TAU); }
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = P[P[X] + Y], b = P[P[X + 1] + Y], c = P[P[X] + Y + 1], d = P[P[X + 1] + Y + 1];
    const g0 = GX[a] * fx + GY[a] * fy, g1 = GX[b] * (fx - 1) + GY[b] * fy, g2 = GX[c] * fx + GY[c] * (fy - 1), g3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    const p = g0 + (g1 - g0) * u, q = g2 + (g3 - g2) * u;
    return (p + (q - p) * v) * 1.5;
  }
  function fbm(x, y, o = 4, g = .5, l = 2.03) { let s = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { s += a * n2(x, y); n += a; a *= g; x = x * l + 17.3; y = y * l - 9.1; } return s / n; }
  return { n2, fbm };
})();

// ---- WebGL2 layer ----------------------------------------------------------
const GLX = (() => {
  let gl, aniso, unitTex = [], unitSmp = [];
  const chunks = {}, progs = {};

  function init(canvas) {
    canvas.addEventListener('webglcontextcreationerror', e => { GLX.why = e.statusMessage || ''; }, { once: true }); gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float')) return null;
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('EXT_float_blend');
    GLX.par = gl.getExtension('KHR_parallel_shader_compile');
    GLX.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    GLX.maxAniso = aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    const di = gl.getExtension('WEBGL_debug_renderer_info');
    GLX.renderer = di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : '';
    GLX.gl = gl;
    GLX.fsVao = gl.createVertexArray();
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    return gl;
  }

  // Programs compile in parallel: create them all first, call finish() before use.
  class Prog {
    constructor(name, vs, fs) {
      this.name = name;
      this.src = [vs, fs];
      this.sh = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((t, i) => { const s = gl.createShader(t); gl.shaderSource(s, this.src[i]); gl.compileShader(s); return s; });
      const p = this.p = gl.createProgram();
      this.sh.forEach(s => gl.attachShader(p, s));
      gl.linkProgram(p);
    }
    ready() { return this.u || !GLX.par || gl.getProgramParameter(this.p, GLX.par.COMPLETION_STATUS_KHR); }
    finish() {
      if (this.u) return this;
      const p = this.p;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        let msg = this.name + ': ' + (gl.getProgramInfoLog(p) || '');
        this.sh.forEach((s, i) => {
          const log = gl.getShaderInfoLog(s);
          if (log) {
            msg += '\n' + (i ? 'FS ' : 'VS ') + log;
            const L = this.src[i].split('\n');
            for (const m of log.matchAll(/ERROR: \d+:(\d+)/g)) msg += '\n  > ' + m[1] + ': ' + L[m[1] - 1];
          }
        });
        console.error(msg); (R.errors = R.errors || []).push(msg);
      }
      this.sh.forEach(s => gl.deleteShader(s));
      this.u = {}; this.unit = {};
      let k = 0; gl.useProgram(p);
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(p, i), nm = a.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(p, a.name);
        if (!loc) continue;
        this.u[nm] = { loc, t: a.type, n: a.size };
        if (a.type >= 0x8B5E && a.type <= 0x8B62 || a.type >= 0x8DC1 && a.type <= 0x8DD8) { this.unit[nm] = k; gl.uniform1i(loc, k++); }
      }
      if (k > 16) console.error(this.name + ' uses ' + k + ' samplers');
      const b = gl.getUniformBlockIndex(p, 'Frame');
      if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
      return this;
    }
    use() { if (!this.u) this.finish(); gl.useProgram(this.p); return this; }
    set(o) {
      for (const k in o) {
        const u = this.u[k], v = o[k]; if (!u) continue;
        switch (u.t) {
          case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
          case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
          case gl.INT_VEC2: gl.uniform2iv(u.loc, v); break;
          default: console.warn('uniform type', k, u.t);
        }
      }
      return this;
    }
    tex(name, t, smp) {
      const k = this.unit[name]; if (k === undefined || !t) return this;
      if (unitTex[k] !== t) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(t.target, t.tex); unitTex[k] = t; }
      smp = smp || null; if (unitSmp[k] !== smp) { gl.bindSampler(k, smp); unitSmp[k] = smp; }
      return this;
    }
  }
  function unbind() { for (let i = 0; i < 16; i++) { unitTex[i] = undefined; unitSmp[i] = null; gl.bindSampler(i, null); } }

  const FMT = {
    r8: ['R8', 'RED', 'UNSIGNED_BYTE'], rg8: ['RG8', 'RG', 'UNSIGNED_BYTE'], rgba8: ['RGBA8', 'RGBA', 'UNSIGNED_BYTE'],
    r16f: ['R16F', 'RED', 'HALF_FLOAT'], rg16f: ['RG16F', 'RG', 'HALF_FLOAT'], rgba16f: ['RGBA16F', 'RGBA', 'HALF_FLOAT'], r11: ['R11F_G11F_B10F', 'RGB', 'HALF_FLOAT'],
    r32f: ['R32F', 'RED', 'FLOAT'], rgba32f: ['RGBA32F', 'RGBA', 'FLOAT'],
    d24: ['DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT'], d16: ['DEPTH_COMPONENT16', 'DEPTH_COMPONENT', 'UNSIGNED_SHORT'], d32f: ['DEPTH_COMPONENT32F', 'DEPTH_COMPONENT', 'FLOAT'],
  };
  // o: {w,h,d,fmt,type:'2d'|'array'|'3d'|'cube',data,src,filter:'n'|'l',mips,wrap:'c'|'r',aniso,float}
  function tex(o) {
    const [i, f, t0] = FMT[o.fmt], t = o.float ? 'FLOAT' : t0, kind = o.type || '2d';
    const target = { '2d': gl.TEXTURE_2D, array: gl.TEXTURE_2D_ARRAY, '3d': gl.TEXTURE_3D, cube: gl.TEXTURE_CUBE_MAP }[kind];
    const T = { tex: gl.createTexture(), target, w: o.w, h: o.h, d: o.d || 1, fmt: o.fmt, kind };
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(target, T.tex); unitTex[15] = undefined;
    const lv = T.levels = o.mips === true ? 1 + Math.floor(Math.log2(Math.max(o.w, o.h))) : (o.mips || 1);
    if (kind === 'array' || kind === '3d') gl.texStorage3D(target, lv, gl[i], o.w, o.h, o.d); else gl.texStorage2D(target, lv, gl[i], o.w, o.h);
    if (o.src) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flip); gl.texSubImage2D(target, 0, 0, 0, gl[f], gl[t], o.src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
    if (o.data) gl.texSubImage2D(target, 0, 0, 0, o.w, o.h, gl[f], gl[t], o.data);
    const lin = o.filter !== 'n', wr = o.wrap === 'r' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, lv > 1 ? (lin ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST) : (lin ? gl.LINEAR : gl.NEAREST));
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wr); if (kind === '3d') gl.texParameteri(target, gl.TEXTURE_WRAP_R, wr);
    if (o.aniso && aniso) gl.texParameterf(target, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, GLX.maxAniso));
    if ((o.src || o.data) && lv > 1) gl.generateMipmap(target);
    return T;
  }
  function mips(T) { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T.target, T.tex); unitTex[15] = undefined; gl.generateMipmap(T.target); }
  // Once the game is running nothing is deleted: Intel graphics can hang if a texture goes away while a frame still uses it.
  function free(T) { if (GLX.live) return; if (T) gl.deleteTexture(T.tex); for (let i = 0; i < 16; i++) if (unitTex[i] === T) unitTex[i] = undefined; }

  // attachments: texture, or {t, layer, level, face}
  function fbo(colors, depth) {
    const F = { f: gl.createFramebuffer() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.f);
    const att = (pt, a) => {
      const t = a.t || a, lv = a.level || 0;
      if (t.kind === 'array' || t.kind === '3d') gl.framebufferTextureLayer(gl.FRAMEBUFFER, pt, t.tex, lv, a.layer || 0);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, pt, t.kind === 'cube' ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + (a.face || 0) : gl.TEXTURE_2D, t.tex, lv);
      F.w = Math.max(1, t.w >> lv); F.h = Math.max(1, t.h >> lv);
    };
    colors.forEach((c, i) => att(gl.COLOR_ATTACHMENT0 + i, c));
    if (depth) att(gl.DEPTH_ATTACHMENT, depth);
    gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    if (!colors.length) gl.readBuffer(gl.NONE);
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) { const m = 'framebuffer 0x' + st.toString(16) + ' ' + colors.map(c => (c.t || c).fmt); console.error(m); (R.errors = R.errors || []).push(m); }
    return F;
  }
  function target(F, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, F ? F.f : null); gl.viewport(0, 0, w || F.w, h || F.h); }
  function freeFbo(F) { if (F && !GLX.live) gl.deleteFramebuffer(F.f); }
  function quad() { gl.bindVertexArray(GLX.fsVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  // attrs: [[location, size, Float32Array|Uint8Array, divisor?], ...]
  function mesh(attrs, idx) {
    const m = { vao: gl.createVertexArray(), buf: {} };
    gl.bindVertexArray(m.vao);
    for (const [loc, size, data, div] of attrs) {
      const b = m.buf[loc] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      if (data instanceof Uint8Array) gl.vertexAttribPointer(loc, size, gl.UNSIGNED_BYTE, true, 0, 0); else gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      if (div) gl.vertexAttribDivisor(loc, div); else m.verts = data.length / size;
    }
    if (idx) { m.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); m.n = idx.length; m.it = idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; }
    gl.bindVertexArray(null);
    return m;
  }
  // Interleaved per-instance vec4s starting at location `loc`, refilled every frame or drawn from an offset.
  function instances(m, loc, vecs, buffer, dynamicFloats) {
    m.iloc = loc; m.ivec = vecs; m.ibuf = buffer || gl.createBuffer(); m.ioff = -1;
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.ibuf);
    if (dynamicFloats) gl.bufferData(gl.ARRAY_BUFFER, dynamicFloats * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < vecs; i++) { gl.enableVertexAttribArray(loc + i); gl.vertexAttribDivisor(loc + i, 1); }
    ioffset(m, 0); gl.bindVertexArray(null);
    return m;
  }
  function ioffset(m, first) { // vao must be bound
    if (m.ioff === first) return; m.ioff = first;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.ibuf);
    for (let i = 0; i < m.ivec; i++) gl.vertexAttribPointer(m.iloc + i, 4, gl.FLOAT, false, m.ivec * 16, first * m.ivec * 16 + i * 16);
  }
  function draw(m, inst, first = 0) {
    gl.bindVertexArray(m.vao);
    if (m.ivec) { if (!inst) return; ioffset(m, first); }
    if (m.ib) m.ivec || inst ? gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.it, 0, inst || 1) : gl.drawElements(gl.TRIANGLES, m.n, m.it, 0);
    else m.ivec || inst ? gl.drawArraysInstanced(gl.TRIANGLES, 0, m.verts, inst || 1) : gl.drawArrays(gl.TRIANGLES, 0, m.verts);
    R.stats && (R.stats.draws++, R.stats.tris += (m.ib ? m.n : m.verts) / 3 * (inst || 1));
  }

  // GLSL assembly: named chunks are pulled in by "#use a b c" lines, recursively and once each.
  function chunk(name, src) { chunks[name] = src; }
  function build(src, defs) {
    const seen = new Set();
    const ex = s => s.replace(/^[ \t]*#use (.+)$/gm, (_, l) => l.trim().split(/\s+/).map(n => { if (seen.has(n)) return ''; seen.add(n); if (!(n in chunks)) throw Error('no chunk ' + n); return ex(chunks[n]); }).join('\n'));
    return '#version 300 es\n' + (defs || []).map(d => '#define ' + d.replace('=', ' ') + '\n').join('') + ex('#use head\n' + src);
  }
  const FSV = 'out vec2 uv; void main(){ uv=vec2(gl_VertexID<<1&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0.,1.); }';
  function prog(name, vs, fs, defs = []) { return progs[name] = new Prog(name, build(vs || FSV, ['VS', ...defs]), build(fs, ['FS', ...defs])); }

  return { init, Prog, prog, progs, chunk, build, tex, mips, free, fbo, target, freeFbo, quad, mesh, instances, draw, unbind };
})();

// Yield to the browser so the loading screen can repaint.
const nextFrame = () => new Promise(r => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
