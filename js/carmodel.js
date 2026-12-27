'use strict';
// The car: a low, mid-engined wedge on raised gravel suspension. The shell is lofted through hand-placed cross-sections,
// cut with pockets and arches as a distance field, then meshed with dual contouring so the creases stay crisp.
// Paint flake, glass, lamps, honeycomb, carbon weave, shut lines and dirt are resolved per pixel in object space.
R.carModel = (() => {
  const { prog, tex, mesh, draw, target } = GLX;
  const DIM = { front: 1.33, rear: -1.30, track: .82, radius: .345 };
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
  // convex polygon, counter-clockwise, negative inside
  const polyD = (px, py, q) => { let d = -1e9; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { const dx = q[i] - q[j], dy = q[i + 1] - q[j + 1], v = ((px - q[j]) * dy - (py - q[j + 1]) * dx) / Math.hypot(dx, dy); if (v > d) d = v; } return d; };
  const WIN1 = [.77, .893, .185, 1.082, -.335, 1.104, -.405, .920], WIN2 = [-.445, .924, -.385, 1.101, -.50, 1.083, -.80, .962, -.72, .934], INTAKE = [-.50, .43, -.585, .80, -.80, .825, -.80, .47], MOUTH = [.42, .250, .80, .262, .862, .395, .79, .478, .53, .440], TAIL = [-.1, .505, .64, .505, .80, .62, .835, .852, -.1, .852];

  // z, floor y, floor edge x, then x,y of: sill, waist, widest crease, shoulder, window base or bonnet ridge, roof edge; centre height
  const ST = [
    [2.34, .235, .70, .80, .28, .82, .41, .84, .50, .74, .540, .52, .545, .26, .536, .534], [2.10, .225, .74, .835, .27, .845, .42, .865, .53, .78, .600, .56, .610, .30, .596, .594], [1.90, .210, .80, .875, .25, .875, .43, .895, .575, .815, .672, .60, .682, .33, .660, .656],
    [1.70, .200, .84, .915, .24, .905, .45, .925, .620, .845, .738, .645, .745, .365, .716, .710], [1.50, .190, .86, .94, .24, .93, .47, .948, .650, .865, .792, .68, .796, .40, .762, .756], [1.33, .190, .87, .95, .25, .942, .49, .958, .668, .870, .822, .705, .828, .43, .797, .790],
    [1.10, .185, .885, .95, .26, .922, .49, .947, .682, .866, .838, .742, .850, .52, .845, .842], [.90, .180, .895, .945, .27, .898, .48, .932, .692, .862, .848, .766, .864, .640, .906, .918], [.60, .180, .90, .94, .28, .877, .47, .920, .702, .866, .857, .772, .877, .612, 1.003, 1.024],
    [.30, .180, .90, .94, .28, .871, .47, .916, .708, .871, .865, .776, .887, .578, 1.080, 1.110], [.10, .180, .90, .94, .28, .871, .47, .917, .710, .874, .870, .777, .892, .557, 1.116, 1.153], [-.10, .180, .90, .94, .28, .874, .47, .920, .713, .878, .876, .775, .898, .548, 1.135, 1.178],
    [-.40, .180, .905, .945, .28, .888, .47, .932, .718, .888, .890, .764, .912, .543, 1.134, 1.184], [-.70, .180, .91, .955, .28, .917, .48, .952, .724, .905, .910, .745, .934, .533, 1.098, 1.152], [-1.00, .185, .91, .965, .28, .950, .50, .975, .732, .915, .930, .722, .952, .515, 1.044, 1.096],
    [-1.30, .190, .90, .970, .28, .965, .52, .985, .740, .915, .944, .705, .958, .500, .996, 1.038], [-1.60, .205, .88, .965, .29, .960, .51, .980, .736, .903, .942, .690, .949, .480, .960, .985], [-1.90, .255, .84, .940, .33, .935, .50, .955, .724, .872, .930, .672, .934, .455, .938, .948],
    [-2.10, .310, .80, .905, .38, .903, .50, .922, .712, .845, .926, .655, .936, .440, .941, .944], [-2.32, .380, .76, .865, .43, .868, .50, .885, .700, .815, .922, .640, .945, .430, .953, .956]].reverse();
  const Z0 = -2.32, DZ = .01, NT = 467, TAB = new Float32Array(NT * 15), PX = new Float64Array(9), PY = new Float64Array(9); let lastZ = 1e9;
  for (let n = 0; n < NT; n++) { // cubic interpolation between stations
    const z = Math.min(Z0 + n * DZ, 2.34); let i = 0; while (i < ST.length - 2 && z > ST[i + 1][0]) i++; const a = ST[Math.max(i - 1, 0)], b = ST[i], c = ST[i + 1], d = ST[Math.min(i + 2, ST.length - 1)], w = c[0] - b[0], t = (z - b[0]) / w;
    for (let k = 1; k < 16; k++) { const m0 = (c[k] - a[k]) / (c[0] - a[0]) * w, m1 = (d[k] - b[k]) / (d[0] - b[0]) * w, t2 = t * t, t3 = t2 * t; TAB[n * 15 + k - 1] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1; }
  }
  function section(z) {
    if (z === lastZ) return; lastZ = z; const u = clamp((z - Z0) / DZ, 0, NT - 1.001), i = Math.floor(u), f = u - i, o = i * 15, g = k => TAB[o + k] + (TAB[o + 15 + k] - TAB[o + k]) * f;
    PX[0] = 0; PY[0] = PY[1] = g(0); PX[1] = g(1); for (let k = 0; k < 6; k++) { PX[2 + k] = g(2 + k * 2); PY[2 + k] = g(3 + k * 2); } PX[8] = 0; PY[8] = g(14);
  }
  const topY = z => { section(z); return PY[8]; }, bay = z => .43 - .055 * (-z - .6);
  function loft(px, py) {
    let d = 1e9, s = false; for (let i = 0, j = 8; i < 9; j = i++) { const ax = PX[j], ay = PY[j], ex = PX[i] - ax, ey = PY[i] - ay, wx = px - ax, wy = py - ay; if (i) { const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12), 0, 1), dx = wx - ex * t, dy = wy - ey * t, q = dx * dx + dy * dy; if (q < d) d = q; } if ((ay > py) !== (ay + ey > py) && px < ex * wy / (ey || 1e-9) + ax) s = !s; }
    return s ? -Math.sqrt(d) : Math.sqrt(d);
  }
  const frontZ = (x, y) => 2.30 - .42 * Math.pow(x, 2.2) - .25 * Math.pow(x, 8) - (y > .5 ? (y - .5) * 1.15 : (.5 - y) * .20), rearZ = (x, y) => 2.27 - .13 * x * x - .16 * Math.pow(x, 6) - (y < .6 ? (.6 - y) * .30 : 0);
  function glassOf(x, y, z, nx, nz) { x = Math.abs(x); if (y < .84) return 1; let g = 1; if (x > .48 && Math.abs(nx) > .38) g = Math.min(polyD(z, y, WIN1), polyD(z, y, WIN2)); if (z > .10 && nz > .12) g = Math.min(g, Math.max(x - (.522 + (z - .1) * .106), z - (1.045 - .16 * x * x), .165 - z)); return g; }
  function sdf(x, y, z) {
    x = Math.abs(x); section(z); const top = PY[8]; let d = loft(x, y);
    if (z > 1.4) d = smax(d, (z - frontZ(x, y)) * .86, .028); if (z < -1.4) d = smax(d, (-z - rearZ(x, y)) * .96, .022);
    if (z < -.5 && z > -1.8 && y > .8) d = Math.max(d, -Math.max(x - bay(z), -1.64 - z, z + .66, top - .10 - y)); // engine bay under the louvres
    if (z < .1 && z > -.8 && y > 1) { const t = smooth(-.68, -.30, z); d = smin(d, Math.max(smax(smax(x - .185 + .03 * (1 - t), z + .02, .02), y - (top + .062 * t), .03), .95 - y), .012); } // roof snorkel
    for (const [zc, ro, xf] of [[DIM.front, .505, .988], [DIM.rear, .522, 1.006]]) { const r = Math.hypot(z - zc, y - .355); if (r < .8) { d = smin(d, Math.max(x - (xf - .045 * smooth(.43, ro, r)), r - ro, .235 - y, .865 - x), .010); d = Math.max(d, -Math.max(r - .408, .50 - x)); } }
    if (z < -.3 && z > -1) d = Math.max(d, -Math.max(polyD(z, y, INTAKE), .815 - x));
    if (z > 1.6) d = Math.max(d, -Math.max(polyD(x, y, MOUTH), frontZ(x, y) - .13 - z)); if (z < -1.9) d = Math.max(d, -Math.max(polyD(x, y, TAIL), rearZ(x, y) - .05 + z));
    if (y > .84) { let g = 1; if (x > .48) g = Math.min(polyD(z, y, WIN1), polyD(z, y, WIN2)); if (z > .10) g = Math.min(g, Math.max(x - (.522 + (z - .1) * .106), z - (1.045 - .16 * x * x), .165 - z)); d += .006 * smooth(.007, -.005, g); }
    return d;
  }

  // ---- dual contouring --------------------------------------------------------
  function contour(fn, lo, hi, h, skip = 1.9) {
    const [x0, y0, z0] = lo, nx = Math.ceil((hi[0] - x0) / h) + 1, ny = Math.ceil((hi[1] - y0) / h) + 1, nz = Math.ceil((hi[2] - z0) / h) + 1, V = new Float32Array(nx * ny * nz).fill(9), B = 6, rad = h * B * .87 * skip, id = (i, j, k) => (k * ny + j) * nx + i, S = [1, nx, nx * ny];
    for (let c = 0; c < nz; c += B) { const near = []; for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) { const d = fn(x0 + (a + B / 2) * h, y0 + (b + B / 2) * h, z0 + (c + B / 2) * h); near.push([a, b, d, Math.abs(d) < rad]); } for (let k = c; k < Math.min(c + B, nz); k++) for (const [a, b, d, on] of near) for (let j = b; j < Math.min(b + B, ny); j++) for (let i = a; i < Math.min(a + B, nx); i++) V[id(i, j, k)] = on ? fn(x0 + i * h, y0 + j * h, z0 + k * h) : d; }
    const e = h * .12, E = [0, 1, 2].map(() => new Int32Array(nx * ny * nz).fill(-1)), X = [], G = [];
    const grad = (x, y, z) => { const a = fn(x + e, y - e, z - e), b = fn(x - e, y - e, z + e), c = fn(x - e, y + e, z - e), d = fn(x + e, y + e, z + e); return V3.norm([a - b - c + d, -a - b + c + d, -a + b - c + d]); };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = id(i, j, k), a = V[o], q = [i, j, k]; if (a > h * 2 || a < -h * 2) continue; for (let ax = 0; ax < 3; ax++) { if (q[ax] + 1 >= [nx, ny, nz][ax]) continue; const b = V[o + S[ax]]; if ((a < 0) === (b < 0)) continue; let t0 = 0, t1 = 1, f0 = a, f1 = b, t = a / (a - b), p; for (let r = 0; r < 2; r++) { p = [x0 + i * h, y0 + j * h, z0 + k * h]; p[ax] += t * h; const v = fn(p[0], p[1], p[2]); if ((v < 0) === (f0 < 0)) { t0 = t; f0 = v; } else { t1 = t; f1 = v; } t = clamp(t0 + (t1 - t0) * f0 / (f0 - f1 || 1e-9), 0, 1); } p[ax] = [x0 + i * h, y0 + j * h, z0 + k * h][ax] + t * h; E[ax][o] = X.length / 3; X.push(...p); G.push(...grad(p[0], p[1], p[2])); } }
    const ix = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], I = [], C = [[0, 0], [0, S[1]], [0, S[2]], [0, S[1] + S[2]], [1, 0], [1, S[0]], [1, S[2]], [1, S[0] + S[2]], [2, 0], [2, S[0]], [2, S[1]], [2, S[0] + S[1]]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = id(i, j, k), L = []; for (const [ax, of] of C) { const q = E[ax][o + of]; if (q >= 0) L.push(q * 3); } if (!L.length) continue; const m = [0, 0, 0], n = [0, 0, 0]; for (const q of L) for (let a = 0; a < 3; a++) { m[a] += X[q + a] / L.length; n[a] += G[q + a]; }
      // least squares towards all tangent planes: lands on creases and corners
      const lam = .08 * L.length; let a00 = lam, a01 = 0, a02 = 0, a11 = lam, a12 = 0, a22 = lam, b0 = 0, b1 = 0, b2 = 0; for (const q of L) { const x = G[q], y = G[q + 1], z = G[q + 2], d = x * (X[q] - m[0]) + y * (X[q + 1] - m[1]) + z * (X[q + 2] - m[2]); a00 += x * x; a01 += x * y; a02 += x * z; a11 += y * y; a12 += y * z; a22 += z * z; b0 += x * d; b1 += y * d; b2 += z * d; }
      const c00 = a11 * a22 - a12 * a12, c01 = a02 * a12 - a01 * a22, c02 = a01 * a12 - a02 * a11, D = 1 / (a00 * c00 + a01 * c01 + a02 * c02), v = [(c00 * b0 + c01 * b1 + c02 * b2) * D, (c01 * b0 + (a00 * a22 - a02 * a02) * b1 + (a01 * a02 - a00 * a12) * b2) * D, (c02 * b0 + (a01 * a02 - a00 * a12) * b1 + (a00 * a11 - a01 * a01) * b2) * D], lo2 = [x0 + i * h, y0 + j * h, z0 + k * h];
      ix[o] = P.length / 3; for (let a = 0; a < 3; a++) P.push(clamp(m[a] + v[a], lo2[a], lo2[a] + h)); N.push(...V3.norm(n));
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = id(i, j, k), s = V[o] < 0; for (let ax = 0; ax < 3; ax++) { if (E[ax][o] < 0) continue; const du = S[(ax + 1) % 3], dv = S[(ax + 2) % 3], q = [ix[o], ix[o - du], ix[o - du - dv], ix[o - dv]]; if (q[0] < 0 || q[1] < 0 || q[2] < 0 || q[3] < 0) continue; s ? I.push(q[0], q[1], q[2], q[0], q[2], q[3]) : I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
    return { P, N, I };
  }
  function meshBody(h) {
    const { P, N, I } = contour(sdf, [-h, .13, -2.34], [1.06, 1.30, 2.36], h), n = P.length / 3, m = I.length; for (let i = 0; i < n; i++) { P.push(-P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); N.push(-N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); } for (let i = 0; i < m; i += 3) I.push(I[i] + n, I[i + 2] + n, I[i + 1] + n);
    const G = []; for (let i = 0; i < I.length; i += 3) { let g = 1; for (let q = 0; q < 3; q++) { const v = I[i + q] * 3; g = Math.min(g, glassOf(P[v], P[v + 1], P[v + 2], N[v], N[v + 2])); } if (g < .004) G.push(I[i], I[i + 1], I[i + 2]); }
    const p = new Float32Array(P), nn = new Float32Array(N); return { body: mesh([[0, 3, p], [1, 3, nn]], new Uint32Array(I)), glass: G.length ? mesh([[0, 3, p], [1, 3, nn]], new Uint32Array(G)) : null, tris: I.length / 3 };
  }

  // ---- primitives with a per-vertex material ---------------------------------
  // type: 0 plain, 1 lamp, 2 carbon weave, 3 body paint, 4 mirror glass, 5 heat-stained steel, 6 brake lamp
  class Parts {
    constructor() { this.p = []; this.n = []; this.c = []; this.q = []; this.i = []; this.m = [[.5, .5, .5, 0], [.5, 0, 0, 0]]; }
    mat(r, g, b, rough, metal = 0, coat = 0, type = 0) { this.m = [[Math.sqrt(r) * 255, Math.sqrt(g) * 255, Math.sqrt(b) * 255, 255], [rough * 255, metal * 255, coat * 255, type * 25]]; return this; }
    v(p, n) { this.p.push(...p); this.n.push(...n); this.c.push(...this.m[0]); this.q.push(...this.m[1]); return this.p.length / 3 - 1; }
    box(c, s, rx = 0, ry = 0, rz = 0) { const q = Q.mul(Q.mul(Q.axis([0, 1, 0], ry), Q.axis([1, 0, 0], rx)), Q.axis([0, 0, 1], rz)), T = v => V3.add(c, Q.rot(q, v)); for (let a = 0; a < 3; a++) for (const sg of [1, -1]) { const n = [0, 0, 0]; n[a] = sg; const u = (a + 1) % 3, w = (a + 2) % 3, id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s1, s2]) => { const p = [0, 0, 0]; p[a] = sg * s[a] / 2; p[u] = s1 * s[u] / 2 * sg; p[w] = s2 * s[w] / 2; return this.v(T(p), Q.rot(q, n)); }); this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); } return this; }
    // flat plate from an outline in the z,y plane, thickness along x
    plate(x, t, pts) { for (const sg of [1, -1]) { const id = pts.map(([z, y]) => this.v([x + sg * t / 2, y, z], [sg, 0, 0])); for (let i = 1; i < id.length - 1; i++) sg > 0 ? this.i.push(id[0], id[i + 1], id[i]) : this.i.push(id[0], id[i], id[i + 1]); } pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1, n = [0, -dz / l, dy / l], o = [this.v([x - t / 2, a[1], a[0]], n), this.v([x + t / 2, a[1], a[0]], n), this.v([x + t / 2, b[1], b[0]], n), this.v([x - t / 2, b[1], b[0]], n)]; this.i.push(o[0], o[1], o[2], o[0], o[2], o[3]); }); return this; }
    // aerofoil swept across the car
    foil(y, z, span, chord, th, aoa, curve = 0) { const K = 13, prof = []; for (let i = 0; i < K; i++) { const t = i / (K - 1), a = t * TAU, u = .5 + .5 * Math.cos(a), h = th * 2.2 * Math.sqrt(u) * (1 - u) * 1.3 * (Math.sin(a) >= 0 ? .55 : -1) - .06 * chord * 4 * u * (1 - u) * -1 * -.6; prof.push([(u - .5) * chord, h]); } const c = Math.cos(aoa), s = Math.sin(aoa), R0 = 16; let pv; for (let k = 0; k <= R0; k++) { const x = (k / R0 - .5) * span, dy = -curve * (2 * x / span) ** 2, row = prof.map(([w, h], i) => { const a = prof[(i + K - 2) % (K - 1)], b = prof[(i + 1) % (K - 1)], tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty) || 1, nz = ty / l, ny = -tz / l; return this.v([x, y + dy + h * c - w * s, z + w * c + h * s], V3.norm([0, ny * c - nz * s, nz * c + ny * s])); }); if (pv) for (let i = 0; i < K - 1; i++) this.i.push(pv[i], pv[i + 1], row[i], pv[i + 1], row[i + 1], row[i]); pv = row; } return this; }
    lathe(o, ax, prof, seg = 20) { ax = V3.norm(ax); const s = V3.norm(V3.cross(Math.abs(ax[1]) > .9 ? [1, 0, 0] : [0, 1, 0], ax)), t = V3.cross(ax, s); let pv; prof.forEach(([r, h], k) => { const a = prof[Math.max(k - 1, 0)], b = prof[Math.min(k + 1, prof.length - 1)], dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1, row = []; for (let i = 0; i <= seg; i++) { const an = i / seg * TAU, d = V3.add(V3.mul(s, Math.cos(an)), V3.mul(t, Math.sin(an))); row.push(this.v(V3.add(V3.mad(o, ax, h), V3.mul(d, r)), V3.norm(V3.add(V3.mul(d, dh / l), V3.mul(ax, -dr / l))))); } if (pv) for (let i = 0; i < seg; i++) this.i.push(pv[i], pv[i + 1], row[i], pv[i + 1], row[i + 1], row[i]); pv = row; }); return this; }
    tube(pts, r, seg = 7) { let pv; pts.forEach((p, k) => { const a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, pts.length - 1)], d = V3.norm(V3.sub(b, a)), s = V3.norm(V3.cross(Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], d)), t = V3.cross(d, s), row = []; for (let i = 0; i <= seg; i++) { const an = i / seg * TAU, n = V3.add(V3.mul(s, Math.cos(an)), V3.mul(t, Math.sin(an))); row.push(this.v(V3.mad(p, n, r), n)); } if (pv) for (let i = 0; i < seg; i++) this.i.push(pv[i], pv[i + 1], row[i], pv[i + 1], row[i + 1], row[i]); pv = row; }); return this; }
    ball(c, r, seg = 14) { let pv; for (let j = 0; j <= seg / 2; j++) { const a = j / (seg / 2) * Math.PI, row = []; for (let i = 0; i <= seg; i++) { const b = i / seg * TAU, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; row.push(this.v(V3.add(c, [n[0] * r[0], n[1] * r[1], n[2] * r[2]]), V3.norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]))); } if (pv) for (let i = 0; i < seg; i++) this.i.push(pv[i], pv[i + 1], row[i], pv[i + 1], row[i + 1], row[i]); pv = row; } return this; }
    // rounded solid from a distance function
    solid(fn, lo, hi, h, flip) { const m = contour(fn, lo, hi, h, 3), b = this.p.length / 3; for (let i = 0; i < m.P.length; i += 3) this.v([m.P[i], m.P[i + 1], m.P[i + 2]], [m.N[i], m.N[i + 1], m.N[i + 2]]); for (const k of m.I) this.i.push(k + b); if (flip) { const b2 = this.p.length / 3; for (let i = 0; i < m.P.length; i += 3) this.v([-m.P[i], m.P[i + 1], m.P[i + 2]], [-m.N[i], m.N[i + 1], m.N[i + 2]]); for (let i = 0; i < m.I.length; i += 3) this.i.push(m.I[i] + b2, m.I[i + 2] + b2, m.I[i + 1] + b2); } return this; }
    build() { return mesh([[0, 3, new Float32Array(this.p)], [1, 3, new Float32Array(this.n)], [2, 4, new Uint8Array(this.c)], [3, 4, new Uint8Array(this.q)]], new Uint32Array(this.i)); }
  }
  const CARBON = [.030, .031, .033, .34, 0, 1, 2], BLACK = [.016, .016, .017, .55], SATIN = [.020, .020, .021, .38, 0, .25];
  function trim() {
    const g = new Parts(), both = f => { f(1); f(-1); }, M = a => g.mat(...a);
    // louvres over the engine and what shows between them
    M([.018, .018, .019, .30, 0, .6]); for (let i = 0; i < 5; i++) { const z = -.755 - i * .19, w = bay(z) * 2 - .03; g.box([0, topY(z) - .014, z], [w, .013, .150], -.045); both(s => g.box([s * (w / 2 - .02), topY(z) - .045, z], [.012, .06, .14], -.1)); }
    M([.10, .10, .105, .42, .8]); g.box([0, .905, -1.12], [.34, .055, .74], -.10); both(s => { for (let i = 0; i < 5; i++) g.tube([[s * .14, .925 - i * .018, -.84 - i * .14], [s * .25, .93 - i * .018, -.84 - i * .14], [s * .32, .86 - i * .012, -.84 - i * .14]], .024, 7); M([.33, .030, .018, .5]); g.box([s * .345, .855, -1.12], [.09, .05, .74], -.10, 0, s * -.3); M([.10, .10, .105, .42, .8]); });
    // exhausts, diffuser, splitter, skid plate
    both(s => { g.mat(.34, .30, .27, .25, 1, 0, 5); g.lathe([s * .205, .575, -2.12], [0, .03, -1], [[.060, -.05], [.063, .115], [.056, .118], [.054, .02], [.0, .0]], 26); });
    M(CARBON); g.box([0, .275, -2.03], [1.40, .014, .46], .30); for (const x of [.13, .34, .55, .70]) both(s => g.plate(s * x, .010, [[-1.86, .19], [-1.86, .30], [-2.235, .43], [-2.25, .335], [-2.05, .205]])); g.box([0, .207, 1.99], [1.50, .014, .40]); both(s => g.box([s * .79, .235, 1.88], [.014, .07, .36], 0, s * .42));
    g.mat(.50, .50, .50, .36, 1); g.box([0, .248, 2.115], [.46, .010, .27], -.30); for (const x of [-.15, 0, .15]) g.box([x, .254, 2.115], [.018, .014, .25], -.30);
    // auxiliary lamps on the nose
    both(s => { M(SATIN); g.box([s * .150, .632, 2.045], [.172, .064, .075], -.10); g.box([s * .150, .598, 2.02], [.05, .03, .06]); g.mat(.80, .81, .83, .10, .6, 1, 1); g.box([s * .150, .634, 2.086], [.150, .046, .006], -.10); });
    // mirrors
    both(s => { M([.016, .016, .017, .35, 0, .5]); g.box([s * .915, .945, .735], [.16, .014, .055], 0, 0, s * .42); }); g.mat(.5, .5, .5, .3, 0, 1, 3); g.solid((x, y, z) => { const u = (x - 1.045) / .105, v = (y - 1.005) / .060, w = (z - .735) / .088; return (Math.pow(Math.abs(u) ** 3.2 + Math.abs(v) ** 2.6 + Math.abs(w) ** 2.4, .36) - 1) * .06 + Math.max(0, .668 - z) * 3; }, [.92, .92, .62], [1.17, 1.09, .85], .014, true); both(s => { g.mat(.55, .58, .60, .03, 1, 0, 4); g.box([s * 1.045, 1.005, .666], [.165, .088, .004]); });
    // roof rails, aerial, wiper, tow loops, flaps
    M(SATIN); both(s => { g.tube([[s * .515, 1.095, .20], [s * .520, 1.142, .10], [s * .520, 1.166, -.15], [s * .515, 1.160, -.44], [s * .505, 1.105, -.62]], .0105, 8); }); g.tube([[.10, 1.15, -.70], [.10, 1.52, -.92]], .0028, 5); g.tube([[-.06, .866, 1.075], [.16, .905, .965], [.50, .925, .845]], .006, 5); g.box([.33, .918, .895], [.40, .010, .014], 0, .36, .05);
    g.mat(.55, .02, .015, .4); g.lathe([.52, .30, 2.13], [1, 0, 0], [[.036, -.006], [.036, .006], [.026, .006], [.026, -.006], [.036, -.006]], 16); g.lathe([-.52, .40, -2.20], [1, 0, 0], [[.036, -.006], [.036, .006], [.026, .006], [.026, -.006], [.036, -.006]], 16); M([.014, .014, .014, .8]); both(s => { g.box([s * .845, .235, .845], [.235, .25, .009], -.08); g.box([s * .85, .245, -1.80], [.27, .27, .009], -.12); });
    // cabin
    g.mat(.022, .022, .024, .92); g.box([0, .255, -.02], [1.44, .03, 1.9]); g.box([0, .60, -.64], [1.36, .72, .03]); g.box([0, .775, .80], [1.40, .15, .34], .10); g.mat(.040, .040, .043, .6); g.box([0, .56, .30], [.24, .28, .80], .22); g.mat(.03, .06, .08, .12, 0, 1); g.box([.0, .82, .60], [.20, .10, .012], -.5);
    both(s => { g.mat(.028, .028, .030, .9); g.box([s * .37, .345, -.10], [.48, .13, .52], -.10); g.box([s * .37, .63, -.415], [.48, .62, .09], -.30); both(t => g.box([s * .37 + t * .225, .60, -.36], [.05, .50, .20], -.30)); g.mat(.42, .05, .012, .85); both(t => g.box([s * .37 + t * .075, .70, -.335], [.05, .42, .008], -.30)); g.mat(.045, .048, .055, .85); g.solid((x, y, z) => { const u = (x - s * .37) / .205, v = (y - .655) / .27, w = (z + .245) / .145; return (Math.pow(Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6 + Math.abs(w) ** 2.4, .39) - 1) * .13; }, [s * .37 - .23, .36, -.42], [s * .37 + .23, .95, -.07], .034); both(t => g.tube([[s * .37 + t * .19, .80, -.24], [s * .37 + t * .25, .64, .0], [s * .37 + t * .10, .76, .25]], .046, 9)); g.mat(...(s > 0 ? [.80, .80, .78] : [.72, .28, .02]), .24, 0, 1); g.solid((x, y, z) => { const dx = x - s * .37, dy = y - .955, dz = z + .185; return Math.max(Math.hypot(dx / .125, dy / .142, dz / .152) - 1, -.95 - dy / .142) * .125; }, [s * .37 - .15, .79, -.36], [s * .37 + .15, 1.12, .0], .021); g.mat(.010, .010, .014, .06, 0, 1); g.ball([s * .37, .960, -.142], [.112, .050, .120], 16); });
    g.mat(.02, .02, .02, .6); g.lathe([.37, .80, .335], [0, .42, -1], [[.158, -.013], [.171, 0], [.158, .013], [.145, 0], [.158, -.013]], 24); g.box([.37, .80, .335], [.30, .03, .02], .4); g.box([.37, .77, .34], [.03, .12, .02], .4);
    g.mat(.50, .50, .48, .4); const T = .019; both(s => { g.tube([[s * .70, .30, .92], [s * .67, .85, .82], [s * .505, 1.075, .22], [s * .505, 1.115, -.30], [s * .49, 1.07, -.60]], T); g.tube([[s * .72, .30, -.44], [s * .69, .87, -.44], [s * .508, 1.108, -.40]], T); g.tube([[s * .70, .74, -.44], [s * .69, .50, .70]], T); }); g.tube([[-.505, 1.075, .22], [.505, 1.075, .22]], T); g.tube([[-.508, 1.108, -.40], [.508, 1.108, -.40]], T); g.tube([[-.50, 1.10, -.42], [.66, .50, -.52]], T); g.tube([[.50, 1.10, -.42], [-.66, .50, -.52]], T);
    return g.build();
  }

  function wing() { const g = new Parts(), both = f => { f(1); f(-1); }, M = a => g.mat(...a);
    // rear wing on two uprights
    M(CARBON); g.foil(1.205, -2.07, 1.62, .27, .028, -.16, .012); g.foil(1.252, -2.215, 1.60, .09, .012, -.52, .010); both(s => { g.plate(s * .812, .009, [[-1.91, 1.145], [-1.92, 1.225], [-2.10, 1.285], [-2.265, 1.295], [-2.285, 1.19], [-2.18, 1.11], [-2.00, 1.095]]); g.plate(s * .40, .012, [[-1.84, .90], [-1.98, .90], [-2.14, 1.205], [-2.01, 1.205]]); });
    return g.build();
  }
  // Gloved hands gripping a wheel rim at +-x: palm, four curled fingers, thumb over the spoke, stitched back and a cuff.
  function hands(w, x0, y0, col = [.42, .03, .02]) {
    const G = [...col, .8, 0, 0, 10], K = [.02, .02, .021, .75, 0, 0, 10]; for (const s of [1, -1]) {
      w.mat(...G); w.solid((x, y, z) => { const px = s * x - x0 - .012, py = y - y0 - .004, pz = z + .022; let d = (Math.hypot(px / .024, py / .043, pz / .023) - 1) * .022; d = smin(d, (Math.hypot((px - .010) / .021, (py + .034) / .026, (pz + .016) / .024) - 1) * .021, .016); return d; }, [s > 0 ? x0 - .035 : -x0 - .060, y0 - .075, -.080], [s > 0 ? x0 + .060 : -x0 + .035, y0 + .060, .012], .0085);
      for (let k = 0; k < 4; k++) { const y = y0 + .036 - k * .0195, L = [1, 1.08, 1.03, .88][k]; w.mat(...G); w.tube([[s * (x0 + .026), y, -.026], [s * (x0 + .030 * L), y + .001, -.004], [s * (x0 + .017), y, .021 * L]], .0096, 9); w.tube([[s * (x0 + .017), y, .021 * L], [s * (x0 - .008), y - .001, .024 * L], [s * (x0 - .021), y - .002, .010]], .0088, 9); w.ball([s * (x0 - .021), y - .002, .010], [.0088, .0088, .0088], 8); w.mat(...K); w.box([s * (x0 + .032), y, -.016], [.004, .013, .016], 0, s * .3); }
      w.mat(...G); w.tube([[s * (x0 + .008), y0 + .022, -.034], [s * (x0 - .010), y0 + .044, -.030], [s * (x0 - .030), y0 + .050, -.016]], .0104, 9); w.ball([s * (x0 - .030), y0 + .050, -.016], [.0104, .0104, .0104], 8); w.mat(...K); w.tube([[s * (x0 + .018), y0 - .046, -.046], [s * (x0 + .024), y0 - .066, -.062]], .030, 14);
    }
  } R.carModel_hands = hands;
  // One sleeve, a metre long: drawn from wrist to elbow every frame so the arms stay attached as the wheel turns.
  function sleeve(col) { const g = new Parts(); g.mat(...col, .85, 0, 0, 10); const pr = []; for (let i = 0; i <= 26; i++) { const t = i / 26; pr.push([lerp(.034, .062, Math.pow(t, .8)) * (1 + .05 * Math.sin(t * 38) * (1 - t * .5) + .03 * Math.sin(t * 71 + 1)), t]); } g.lathe([0, 0, 0], [0, 0, 1], pr, 18); return g.build(); }
  // Open-wheel single-seater: carbon tub, sidepods, halo, front and rear wings.
  function formula(h, era = 'hybrid') {
    let g = new Parts(); const both = f => { f(1); f(-1); }, M = a => g.mat(...a), PT = [.5, .5, .5, .3, 0, 1, 3], lut = (T, z) => { if (z <= T[0][0]) return T[0].slice(1); for (let i = 1; i < T.length; i++) if (z < T[i][0]) { const t = smooth(0, 1, (z - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[i].slice(1).map((v, k) => lerp(T[i - 1][k + 1], v, t)); } return T[T.length - 1].slice(1); };
    const TUB = [[-2.12, .07, .10, .47], [-1.5, .13, .20, .48], [-.8, .27, .29, .50], [0, .34, .28, .47], [.55, .32, .25, .47], [1.2, .23, .20, .45], [1.9, .165, .135, .38], [2.45, .125, .075, .29], [2.74, .09, .040, .245]], COV = [[-2.0, .012, .10, .60], [-1.3, .05, .20, .68], [-.75, .12, .25, .76], [-.38, .145, .21, .85], [-.28, .13, .17, .87]];
    const oval = (x, y, w, h2, c, e) => (Math.pow(Math.pow(Math.abs(x) / w, e) + Math.pow(Math.abs(y - c) / h2, e), 1 / e) - 1) * Math.min(w, h2), box = (x, y, z, c, b, r) => { const a = Math.abs(x - c[0]) - b[0] + r, d = Math.abs(y - c[1]) - b[1] + r, e = Math.abs(z - c[2]) - b[2] + r; return Math.hypot(Math.max(a, 0), Math.max(d, 0), Math.max(e, 0)) + Math.min(Math.max(a, d, e), 0) - r; };
    M(PT); g.solid((x, y, z) => { const t = lut(TUB, z); let d = smax(oval(x, y, t[0], t[1], t[2], 3), Math.max(z - 2.74, -2.12 - z), .05); const c = lut(COV, z); d = smin(d, smax(oval(x, y, c[0], c[1], c[2], 2.4), Math.max(z + .28, -2.0 - z), .03), .07);
      const k = smooth(-1.75, -.25, z), w = lerp(.10, .235, k); d = smin(d, box(x, y, z, [.30 + w, lerp(.31, .385, k), -.62], [w, lerp(.12, .205, k), 1.05], .075), .06); d = Math.max(d, -box(x, y, z, [.56, .43, .46], [.155, .115, .14], .04)); // sidepod and its inlet
      return smax(d, -((Math.hypot(x / .245, (y - .80) / .30, (z - .16) / .50) - 1) * .24), .03); }, [-h, .12, -2.2], [.86, 1.10, 2.80], h, true);
    M(CARBON); g.box([0, .125, -.35], [1.44, .022, 2.7]); g.box([0, .118, .1], [.34, .03, 3.5]); both(s => { g.plate(s * .70, .010, [[.98, .13], [.98, .27], [.55, .33], [.20, .30], [.10, .13]]); g.plate(s * .52, .008, [[1.10, .13], [1.04, .36], [.80, .40], [.72, .13]]); for (const x of [.16, .34, .52]) g.plate(s * x, .008, [[-1.62, .13], [-1.62, .20], [-2.18, .38], [-2.20, .22]]); }); g.box([0, .24, -1.96], [1.16, .014, .56], .36);
    // front wing
    const bodyParts=g; g=new Parts(); M(CARBON); g.foil(.150, 2.62, 1.72, .30, .020, -.06, -.03); M(PT); g.foil(.200, 2.45, 1.70, .20, .015, -.30, -.035); g.foil(.255, 2.31, 1.66, .15, .012, -.50, -.04); both(s => { g.plate(s * .865, .010, [[2.80, .10], [2.76, .24], [2.30, .34], [2.20, .30], [2.22, .10]]); g.plate(s * .10, .016, [[2.62, .16], [2.60, .25], [2.40, .28], [2.42, .16]]); });
    const frontWing=g.build(); g=new Parts();
    if (era === 'classic') { // tall, narrow rear wing with a lower beam, and turning vanes behind the front wheels
      M(CARBON); g.foil(.900, -2.10, .96, .24, .022, -.20, .02); M(PT); g.foil(.965, -2.24, .96, .13, .013, -.58, .015); g.foil(1.015, -2.33, .96, .08, .010, -.82, .01); M(CARBON); g.foil(.40, -2.12, .96, .16, .014, -.30, 0); g.foil(.46, -2.22, .96, .10, .010, -.5, 0); M(PT); both(s => { g.plate(s * .485, .010, [[-1.90, .34], [-1.90, .99], [-2.06, 1.05], [-2.40, 1.06], [-2.42, .34]]); g.plate(s * .47, .010, [[1.12, .16], [1.08, .50], [.86, .56], [.78, .18]]); g.plate(s * .36, .008, [[1.30, .16], [1.26, .42], [1.14, .44], [1.12, .16]]); }); M(CARBON); both(s => g.foil(.62, -1.45, .02, .30, .012, -.2, 0)); both(s => g.box([s * .52, .60, -1.36], [.16, .012, .26], -.25));
    } else if (era === 'next') { // low, wide wings with flaps that flatten together, and a clean floor edge
      M(CARBON); g.foil(.780, -2.14, 1.10, .25, .024, -.14, .02); M(PT); g.foil(.850, -2.28, 1.10, .16, .014, -.42, .02); g.foil(.905, -2.38, 1.10, .11, .010, -.66, .02); both(s => g.plate(s * .555, .012, [[-1.96, .48], [-1.98, .86], [-2.08, .94], [-2.44, .95], [-2.46, .62], [-2.34, .42]])); M(CARBON); both(s => { g.plate(s * .09, .012, [[-1.96, .46], [-2.04, .78], [-2.14, .78], [-2.10, .44]]); g.box([s * .74, .155, -.30], [.05, .05, 1.9]); });
    } else {
    M(CARBON); g.foil(.845, -2.16, 1.02, .27, .024, -.18, .03); M(PT); g.foil(.925, -2.31, 1.02, .16, .014, -.62, .02); both(s => g.plate(s * .515, .010, [[-1.98, .56], [-1.98, .93], [-2.06, .98], [-2.40, .98], [-2.42, .72], [-2.30, .46], [-2.12, .44]])); M(CARBON); g.foil(.50, -2.18, 1.00, .15, .012, -.35, .0); both(s => g.plate(s * .07, .012, [[-1.98, .50], [-2.06, .86], [-2.16, .86], [-2.12, .48]]));
    }
    const rearWing=g.build(); g=bodyParts;
    // halo, mirrors, camera
    g.mat(.022, .022, .024, .30, 0, .8); if (era !== 'classic') { g.tube([[-.335, .73, -.30], [-.335, .87, -.10], [-.30, .935, .16], [-.20, .955, .40], [0, .955, .54], [.20, .955, .40], [.30, .935, .16], [.335, .87, -.10], [.335, .73, -.30]], .026, 9); g.tube([[0, .955, .53], [0, .84, .68], [0, .66, .80]], .020, 8); } both(s => { g.tube([[s * .32, .66, .62], [s * .50, .74, .60]], .008, 6); g.box([s * .53, .755, .60], [.15, .065, .055]); }); g.mat(.55, .58, .60, .03, 1, 0, 4); both(s => g.box([s * .53, .755, .570], [.13, .050, .004])); g.mat(.75, .55, .02, .4); g.box([0, 1.075, -.42], [.17, .032, .05]);
    // suspension
    M(SATIN); both(s => { for (const [z, y0, y1] of [[1.62, .46, .30], [1.62, .24, .20]]) { g.tube([[s * .15, y0, z + .30], [s * .74, y1 + .10, z]], .011, 6); g.tube([[s * .19, y0, z - .32], [s * .74, y1 + .10, z]], .011, 6); } g.tube([[s * .16, .47, 1.55], [s * .74, .22, 1.62]], .010, 6); for (const [y0, y1] of [[.50, .42], [.28, .26]]) { g.tube([[s * .12, y0, -1.20], [s * .74, y1, -1.62]], .012, 6); g.tube([[s * .08, y0, -1.90], [s * .74, y1, -1.62]], .012, 6); } g.tube([[s * .10, .36, -1.62], [s * .74, .345, -1.62]], .020, 7); });
    g.mat(.34, .30, .27, .25, 1); g.lathe([0, .56, -2.02], [0, .06, -1], [[.052, -.10], [.054, .10], [.046, .10], [.044, .0], [0, -.02]], 20); g.mat(.9, .02, .01, .3, 0, 1, 6); g.box([0, .40, -2.17], [.07, .15, .02]);
    g.mat(.02, .02, .022, .85); g.box([0, .52, .10], [.42, .05, .9]); g.box([0, .72, -.27], [.36, .30, .07], -.2); g.mat(.03, .03, .035, .7); g.box([0, .735, .44], [.24, .09, .03], -.4); g.mat(.03, .03, .034, .45); g.box([0, .665, .60], [.40, .10, .10], .5);
    // Cockpit coaming, recesses, harness anchors, exposed fasteners and antennae.
    M(CARBON);both(q=>{g.tube([[q*.285,.69,-.19],[q*.295,.705,.12],[q*.267,.69,.44]],.014,10);g.tube([[q*.248,.60,-.17],[q*.232,.54,.05],[q*.21,.53,.24]],.019,10);});g.mat(.12,.13,.15,.31,.8);both(q=>{for(const z of [-1.47,-.91,-.36,.28,.84,1.19])g.lathe([q*(z>0?.19:.55),z>0?.315:.426,z],[0,1,0],[[.010,0],[.010,.003],[.006,.005],[0,.005]],10);g.tube([[q*.32,.41,1.48],[q*.34,.45,1.6],[q*.33,.41,1.78]],.008,8);});g.mat(.035,.037,.042,.65,0,0,10);g.box([0,.71,-.23],[.245,.24,.042]);g.mat(.026,.027,.029,.35,.4);g.tube([[0,1.08,-.40],[0,1.13,-.40]],.007,8);g.tube([[0,.58,.77],[0,.63,.77]],.007,8);
    // the driver is a separate piece, so the cockpit camera can sit where the helmet is
    const d = new Parts(), SUIT = [.70, .69, .66, .85, 0, 0, 10], HX = .128, HY = .150, HZ = .168, hc = [0, .835, -.050], helm = (x, y, z) => { const a = x / HX, b = (y - hc[1]) / HY, q = (z - hc[2]) / HZ; let k = (Math.pow(Math.pow(Math.abs(a), 2.3) + Math.pow(Math.abs(b), 2.3) + Math.pow(Math.abs(q), 2.3), 1 / 2.3) - 1) * .13; k = smin(k, Math.hypot(x / 1.25, (y - .752) * 1.15, z - .070) - .062, .05); return Math.max(k, .700 - y); }, port = (y, z, x) => Math.max(Math.abs(y - .858 + Math.abs(x) * .10) - .036, .005 - z);
    d.mat(.5, .5, .5, .16, 0, 1, 3); d.solid((x, y, z) => smax(helm(x, y, z), -port(y, z, x), .006), [-h * .55, .68, -.25], [.17, 1.01, .16], h * .55, true); d.mat(.006, .007, .010, .03, 0, 1); d.solid((x, y, z) => Math.max(helm(x, y, z) + .004, port(y, z, x) - .004), [-h * .48, .80, -.02], [.16, .92, .16], h * .48, true); d.mat(.012, .012, .013, .6);
    both(s => { d.lathe([s * .126, .850, -.005], [s, 0, 0], [[.0, .010], [.017, .010], [.020, .0]], 16); for (const y of [.944, .955]) d.box([s * .035, y, .055 - (y - .944) * 3], [.030, .005, .02], -.5); d.box([s * .028, .752, .128], [.030, .012, .012], 0, s * .25); }); d.mat(...CARBON); d.plate(0, .13, [[-.17, .965], [-.255, .945], [-.262, .925], [-.18, .93]]); d.tube([[-.118, .80, .035], [-.07, .795, .100], [0, .793, .118], [.07, .795, .100], [.118, .80, .035]], .0045, 6);
    d.mat(...CARBON); both(s => { d.box([s * .075, .690, .035], [.055, .022, .19], .28); }); d.box([0, .715, -.155], [.20, .075, .030], .2); d.mat(.02, .02, .021, .8); d.lathe([0, .665, -.045], [0, 1, 0], [[.088, 0], [.078, .06]], 18);
    d.mat(...SUIT); d.solid((x, y, z) => { const a = Math.abs(x), t = Math.hypot(Math.max(a - .125, 0), Math.max(Math.abs(y - .560) - .055, 0), Math.max(Math.abs(z + .055) - .055, 0)) - .062, sh = Math.hypot(a - .175, (y - .610) * 1.05, z + .035) - .072; return smin(t, sh, .06) + .004 * Math.sin(y * 95 + a * 40) * smooth(.62, .5, y); }, [-h * .8, .42, -.20], [.27, .72, .09], h * .8, true); both(s => { const el = [s * .262, .560, .150], w0 = [s * .148, .690, .385]; d.tube([[s * .185, .618, -.030], [s * .232, .588, .060], el], .050, 10); d.tube([el, V3.lerp(el, w0, .35), V3.lerp(el, w0, .7), w0], .041, 10); d.mat(.05, .05, .055, .8, 0, 0, 10); d.tube([w0, V3.lerp(w0, [s * .15, .728, .425], .8)], .037, 10); d.ball([s * .150, .728, .420], [.034, .050, .036], 12); d.mat(...SUIT); });
    d.mat(.55, .02, .015, .7, 0, 0, 10); both(s => d.tube([[s * .088, .690, -.07], [s * .078, .640, .035], [s * .050, .560, .075], [s * .02, .49, .085]], .0125, 5)); d.mat(.5, .5, .5, .2, 1); d.lathe([0, .505, .083], [0, .2, 1], [[.030, 0], [.030, .012], [0, .016]], 18);
    d.mat(.35,.38,.42,.17,.85);both(q=>{d.lathe([q*.142,.851,-.012],[q,0,0],[[.014,0],[.013,.009],[.009,.011],[0,.011]],18);d.mat(.025,.028,.032,.4,.2);d.tube([[q*.115,.812,.067],[q*.128,.823,.035],[q*.137,.841,-.005]],.004,8);d.mat(.12,.13,.15,.38,.75);d.box([q*.077,.625,.028],[.036,.023,.012],q*.2);d.mat(.08,.10,.12,.65);d.tube([[q*.131,.612,-.01],[q*.161,.60,.026],[q*.193,.58,.057]],.005,8);});d.mat(.07,.28,.47,.23,.1,.5);d.tube([[-.027,.970,-.108],[-.024,.984,-.062],[-.02,.978,.005],[-.013,.959,.07]],.009,8);d.mat(.85,.85,.82,.18,.15,.4);d.tube([[.003,.970,-.108],[.005,.986,-.062],[.006,.979,.005],[.008,.959,.07]],.006,8);
    // steering wheel, about its own centre: carbon plate, grips, screen, buttons, gloves
    const w = new Parts(); w.mat(.03, .031, .034, .32, 0, .7, 2); w.box([0, 0, 0], [.215, .125, .022]); w.box([0, .058, 0], [.17, .03, .02]); w.box([0, -.066, 0], [.12, .03, .02]); w.mat(.012, .012, .013, .8); for (const s of [1, -1]) w.tube([[s * .100, .078, 0], [s * .132, .070, -.004], [s * .146, .03, -.008], [s * .146, -.03, -.008], [s * .128, -.072, -.004], [s * .095, -.080, 0]], .0165, 10);
    w.mat(.006,.012,.016,.09,0,0,6); w.box([0,.020,-.0125],[.113,.060,.004]);w.mat(.10,.12,.14,.26,.55);w.box([0,.055,-.014],[.115,.003,.004]);w.box([0,-.011,-.014],[.115,.003,.004]);for(const q of [-1,1]){w.box([q*.057,.022,-.014],[.003,.063,.004]);w.mat(.025,.028,.031,.32,.7);w.box([q*.095,.017,.023],[.055,.068,.006],q*.20);w.mat(.28,.29,.31,.24,1);for(const y of [-.055,.064])w.lathe([q*.064,y,-.013],[0,0,-1],[[.004,0],[.004,.003],[0,.003]],10); } [[.62, .02, .015], [.02, .42, .08], [.70, .50, .02], [.05, .18, .62]].forEach((q, k) => { w.mat(...q, .4); for (const s of [1, -1]) w.lathe([s * (.068 + (k & 1) * .024), .040 - k * .026, -.010], [0, 0, -1], [[.0082, 0], [.0082, .008], [0, .009]], 12); }); for (const x of [-.034, 0, .034]) { w.mat(.55, .55, .56, .3, .8); w.lathe([x, -.034, -.010], [0, 0, -1], [[.0105, 0], [.009, .012], [0, .013]], 14); }
    R.carModel_hands(w, .146, 0);
    return { body: g.build(), frontWing, rearWing, driver: d.build(), wheel: w.build() };
  }

  // Y-spoke wheel: outer face at +x, axis along x
  const ARM = .27; const segD = (px, py, ax, ay, bx, by) => { const ex = bx - ax, ey = by - ay, t = clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey), 0, 1); return Math.hypot(px - ax - ex * t, py - ay - ey * t); };
  function rimSdf(x, y, z) {
    const r = Math.hypot(y, z); let a = Math.atan2(z, y); const k = TAU / 5; a = Math.abs(a - Math.round(a / k) * k); const u = r * Math.cos(a), v = r * Math.sin(a), face = .052 + .040 * smooth(.05, .235, r), arms = Math.min(segD(u, v, .03, 0, .118, .0) - .0165, segD(u, v, .110, .004, .238 * Math.cos(ARM), .238 * Math.sin(ARM)) - lerp(.0125, .0095, sat((r - .11) / .13)));
    let d = smax(arms, Math.max(x - face, face - .034 - .02 * smooth(.2, .05, r) - x), .008); d = smin(d, smax(r - .058, Math.max(x - .062, .01 - x), .008), .012); d = Math.max(d, -(Math.max(r - .024, .054 - x)));
    const ring = Math.max(r - .2515, .2375 - .004 * smooth(.09, .11, x) - r, Math.abs(x) - .112); return smin(d, ring, .006);
  }
  function wheel() {
    const g = new Parts(); g.mat(.017, .017, .018, .88); const pr = [[.246, -.100], [.262, -.112], [.292, -.118], [.322, -.112], [.337, -.095], [.3438, -.050], [.3452, 0], [.3438, .050], [.337, .095], [.322, .112], [.292, .118], [.262, .112], [.246, .100]]; g.lathe([0, 0, 0], [1, 0, 0], pr, 60); const g2 = new Parts(); g2.mat(.017, .017, .018, .88); g2.lathe([0, 0, 0], [1, 0, 0], [[.246, -.100], [.322, -.112], [.3452, -.03], [.3452, .03], [.322, .112], [.246, .100]], 22);
    const rim = contour(rimSdf, [-.13, -.27, -.27], [.13, .27, .27], .0165, 3), P = new Float32Array(rim.P), N = new Float32Array(rim.N), disc = new Parts(); disc.mat(.05, .05, .052, .35, .6); const S = 56, K = 6; let pv; for (let k = 0; k <= K; k++) { const r = lerp(.0, .244, k / K), row = []; for (let i = 0; i <= S; i++) { const a = i / S * TAU, x = .048 + .040 * smooth(.05, .235, r); row.push(disc.v([x, r * Math.cos(a), r * Math.sin(a)], V3.norm([1, -.18 * Math.cos(a), -.18 * Math.sin(a)]))); } if (pv) for (let i = 0; i < S; i++) disc.i.push(pv[i], row[i], pv[i + 1], pv[i + 1], row[i], row[i + 1]); pv = row; }
    const hub = new Parts(); hub.mat(.26, .255, .25, .34, 1); hub.lathe([0, 0, 0], [1, 0, 0], [[.192, -.014], [.192, .012], [.088, .012], [.082, .020], [.0, .022]], 40); hub.mat(.62, .36, .01, .34, 0, 1); hub.solid((x, y, z) => { const r = Math.hypot(y, z), a = Math.atan2(z, y); return smax(smax(Math.abs(x) - .036, Math.max(r - .204, .132 - r), .014), (Math.abs(wrapPi(a - 2.2)) - .52) * r, .014); }, [-.045, -.22, -.02], [.045, .10, .22], .012);
    return { tyre: g.build(), tyreLo: g2.build(), rim: mesh([[0, 3, P], [1, 3, N]], new Uint32Array(rim.I)), disc: disc.build(), hub: hub.build(), tris: rim.I.length / 3 };
  }

  // ---- livery ----------------------------------------------------------------
  const PAINTS = { orange: ['Orange', [.80, .150, .006], [.36, .030, .004], 0], yellow: ['Yellow', [.90, .52, .008], [.62, .26, .004], 0], green: ['Green', [.215, .56, .018], [.05, .26, .02], 0], blue: ['Blue', [.012, .115, .50], [.012, .03, .22], 1], white: ['White', [.80, .80, .78], [.62, .64, .68], 0], black: ['Black', [.012, .012, .014], [.02, .018, .03], 1], red: ['Red', [.62, .012, .010], [.24, .004, .008], 1], teal: ['Teal', [.004, .40, .34], [.004, .13, .16], 1], pink: ['Pink', [.80, .13, .32], [.50, .05, .24], 0], purple: ['Purple', [.17, .035, .46], [.06, .012, .20], 1] };
  let paint = PAINTS.orange, decal, num = '27'; function setNumber(n) { n = String(n); if (n === num) return; num = n; if (decal) decal = sheetFor(paint[3]); }
  const sheets = {}; function sheetFor(light) { const k = num + '/' + (light ? 1 : 0); return sheets[k] || (sheets[k] = livery(light)); } // kept, never deleted
  function livery(light) {
    const c = document.createElement('canvas'), S = 2048; c.width = c.height = S; const x = c.getContext('2d'), F = '"Barlow Condensed","Arial Narrow",Impact,sans-serif', INK = light ? '#f3f1ea' : '#121416'; x.clearRect(0, 0, S, S); const PM = S / 4.60; // pixels per metre
    const text = (s, px, py, size, col, o = {}) => { x.save(); x.translate(px, py); x.rotate(o.rot || 0); x.transform(1, 0, o.skew === undefined ? -.18 : o.skew, 1, 0, 0); x.scale(o.w || 1, 1); x.font = '800 ' + size + 'px ' + F; x.textAlign = o.al || 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(s, 0, 0); x.restore(); };
    const plate = (px, py, w, h) => { x.fillStyle = '#f4f2ea'; x.beginPath(); x.roundRect(px - w / 2, py - h / 2, w, h, 12); x.fill(); };
    const row = (y0, flip) => { const U = z => { const u = (z + 2.30) * PM; return flip ? S - u : u; }, Y = y => y0 + 512 - (y - .20) / .80 * 512 * .9999, K = 512 / .80 / PM; // rows are stretched vertically by K
      const T = (s, z, y, h, col, o = {}) => text(s, U(z), Y(y), h * 512 / .80 * 1.32, col, { ...o, w: (o.w || 1) / K }); plate(U(.20), Y(.622), .60 * PM, .185 * 640); x.fillStyle = '#121416'; x.fillRect(U(.20) - .30 * PM, Y(.622) - .0925 * 640, .60 * PM, .040 * 640); T('KORPI GRAND PRIX', .20, .695, .028, '#f4f2ea', { skew: 0 }); T(num, flip ? .37 : .03, .601, .125, '#121416', { skew: 0 }); T('KAARNA', flip ? .10 : .30, .617, .055, '#b3130e'); T('TYRES', flip ? .10 : .30, .568, .035, '#121416');
      T('HARJU', -1.02, .862, .056, INK, { w: 1.2 }); T('LUMI', 1.02, .745, .055, INK, { w: 1.1 }); T('A. Virta  /  J. Salo', .16, .842, .026, INK, { skew: 0 }); };
    row(0, true); row(512, false);
    const tx = z => (z + 2.30) * PM, ty = X => 1024 + (.9 - X) * PM, bar = (z, w, h) => { x.fillStyle = '#f4f2ea'; x.beginPath(); x.roundRect(tx(z) - w * PM / 2, ty(0) - h * PM / 2, w * PM, h * PM, 10); x.fill(); }; text(num, tx(1.50), ty(.0), .25 * PM * 1.3, INK, { rot: -Math.PI / 2, skew: 0 }); text('KORPI', tx(1.27), ty(.0), .085 * PM * 1.3, INK, { rot: -Math.PI / 2 });
    const rx = X => (X + .80) / 1.6 * 1024, ry = y => 1840 + 204 - (y - .50) / .36 * 204; x.fillStyle = '#efece2'; x.beginPath(); x.roundRect(rx(-.255), ry(.735), rx(.255) - rx(-.255), ry(.632) - ry(.735), 8); x.fill(); text('LAMBO ' + num, rx(0), ry(.683), 62, '#121416', { skew: 0, w: 1.12 });
    const T = tex({ w: S, h: S, fmt: 'rgba8', src: c, mips: true, aniso: 8, flip: true }); return T;
  }
  function setPaint(k) { R.car.paint = k; const p = PAINTS[k] || PAINTS.orange; if (decal && p[3] !== paint[3]) decal = sheetFor(p[3]); paint = p; }

  // ---- shaders ---------------------------------------------------------------
  const VS = `
#use frame
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM; layout(location=3) in vec4 aQ;
#ifdef NI
uniform mat4 uMA[NI]; uniform vec4 uXA[NI]; flat out int vI;
#define uM uMA[gl_InstanceID]
#define uSx uXA[gl_InstanceID].x
#else
uniform mat4 uM; uniform float uSx;
#endif
out vec3 vW; out vec3 vL; out vec3 vN; out vec4 vM; out vec4 vQ;
void main(){
#ifdef NI
  vI=gl_InstanceID;
#endif
  vL=aP; vN=aN; vM=aM; vQ=aQ; vec4 w=uM*vec4(aP*vec3(uSx,1.,1.),1.); vW=w.xyz; gl_Position=VP*w;
#ifdef DEPTH
  gl_Position.z=max(gl_Position.z,-gl_Position.w*.9999);
#endif
}`;
  const f3 = x => x.toFixed(4).replace(/0+$/, ''), PG = (p, h, v) => { const n = p.length / 2; let s = 'eg(vec2(' + h + ',' + v + '),vec2(' + f3(p[0]) + ',' + f3(p[1]) + '),vec2(' + f3(p[2]) + ',' + f3(p[3]) + '))'; for (let i = 1; i < n; i++) { const j = (i + 1) % n; s = 'max(' + s + ',eg(vec2(' + h + ',' + v + '),vec2(' + f3(p[i * 2]) + ',' + f3(p[i * 2 + 1]) + '),vec2(' + f3(p[j * 2]) + ',' + f3(p[j * 2 + 1]) + ')))'; } return s; };
  const HEAD = [.42, .548, .74, .545, .905, .655, .895, .712, .70, .662, .50, .602];
  const SHAPE = `
float eg(vec2 p,vec2 a,vec2 b){ vec2 d=normalize(b-a); return dot(p-a,vec2(d.y,-d.x)); } float rb(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float glassD(vec3 p,vec3 n){ float x=abs(p.x),g=1.; if(p.y<.84) return 1.; if(x>.48&&abs(n.x)>.38) g=min(${PG(WIN1, 'p.z', 'p.y')},${PG(WIN2, 'p.z', 'p.y')}); if(p.z>.10&&n.z>.12) g=min(g,max(max(x-(.522+(p.z-.1)*.106),p.z-(1.045-.16*x*x)),.165-p.z)); return g; }`;
  const FS = `
#use frame hash gbuf
in vec3 vW; in vec3 vL; in vec3 vN; in vec4 vM; in vec4 vQ; flat in int vI; uniform sampler2D uDecal,uSheet; uniform sampler3D uNz;
uniform mat4 uMA[NI]; uniform vec4 uSA[NI],uXA[NI],uPA[NI],uQA[NI]; // pose; dirt, brake, lamps, wheel blur; width, id, style, heat; paint; paint at grazing angles
#define uM uMA[vI]
#define uS uSA[vI]
#define uId uXA[vI].y
#define uStyle uXA[vI].z
#define uSpin uXA[vI].w
#define uP1 uPA[vI].xyz
#define uP2 uQA[vI].xyz
#ifndef uKind
uniform int uKind;
#endif
${SHAPE}
float ln(float d,float w){ float f=fwidth(d)*.7; return smoothstep(w+f,w-f*.3,abs(d)); } float st(vec2 p,vec2 a,vec2 b){ vec2 e=b-a; return length(p-a-e*sat(dot(p-a,e)/dot(e,e))); }
vec4 hexc(vec2 p){ const vec2 s=vec2(1.,1.7320508); vec4 h=floor(vec4(p,p-vec2(.5,.8660254))/s.xyxy)+.5; vec4 r=vec4(p-h.xy*s,p-vec2(.5,.8660254)-h.zw*s); return dot(r.xy,r.xy)<dot(r.zw,r.zw)?vec4(r.xy,h.xy):vec4(r.zw,h.zw+.5); }
// honeycomb: x bar coverage, yz slope
vec3 comb(vec2 p){ vec4 h=hexc(p); vec2 a=abs(h.xy); float d=max(dot(a,vec2(.5,.8660254)),a.x),f=max(fwidth(p.x),fwidth(p.y)); float b=smoothstep(.36-f*.5,.42+f*.5,d); return vec3(mix(b,.36,smoothstep(.35,.9,f)),h.xy*b*1.6*smoothstep(.9,.3,f)); }
// 2x2 twill: x brightness, yz slope
vec3 weave(vec2 p){ vec2 q=p*165.; float f=max(fwidth(q.x),fwidth(q.y)); vec2 c=floor(q),u=fract(q)-.5; float w=step(2.,mod(c.x+c.y,4.)); float k=smoothstep(1.4,.35,f); return vec3(mix(1.,mix(.72,1.45,w)*(1.-.55*pow(2.*abs(w>.5?u.x:u.y),4.)),k),(w>.5?vec2(u.x*.55,.22):vec2(.22,u.y*.55))*k); }
void main(){ vec3 n=normalize(vN),p=vL;
#ifdef DEPTH
  if(uKind==0&&glassD(p,n)<-.002) discard; return;
#else
  vec3 al=vec3(.5),N; float ro=.5,me=0.,co=0.,em=0.,ao=1.,ax=abs(p.x),sx=sign(p.x); vec2 bump=vec2(0.); mat3 M=mat3(uM); vec3 T=normalize(cross(vec3(0.,1.,0.),n)+1e-4),B=cross(n,T); vec3 vd=normalize(vW-eye.xyz)*M; float far=distance(vW,eye.xyz);
  vec4 z1=textureLod(uNz,p*vec3(.9,.9,.6)+.13,0.),z2=textureLod(uNz,p*3.7+.4,0.); float dirtN=z1.r*.7+z2.g*.45; bool isPaint=uKind==0;
  if(uKind==1){ float ty=floor(vQ.w*10.2+.5); al=vM.rgb*vM.rgb; ro=vQ.x; me=vQ.y; co=vQ.z; if(!gl_FrontFacing) n=-n;
    if(ty==1.){ vec2 q=(p.xy+vd.xy*.03)-vec2(sx*.150,.634); float c=min(abs(q.x-.036),abs(q.x+.036)); al=mix(vec3(.10),vec3(.95),smoothstep(.024,.010,length(vec2(c,q.y)))); em=uS.z*smoothstep(.026,.0,length(vec2(c,q.y)))*.9; }
    else if(ty==2.){ vec3 w=weave(abs(n.x)>.6?p.zy:abs(n.y)>.5?p.xz:p.xy); al*=w.x; bump=w.yz*.5; }
    else if(ty==3.) isPaint=true;
    else if(ty==7.){ vec4 t=texture(uSheet,vM.xy);
#ifdef CROWD
      if(t.a<.45) discard; vec2 cq=fract(vM.xy*vec2(16.,8.))-.5; n=normalize(n+T*cq.x*1.5*sign(dot(cross(vec3(0.,1.,0.),n),T)+1e-5)+vec3(0.,cq.y*.5+.15,0.)); ao=mix(.35,1.,smoothstep(-.5,.15,cq.y)); co=0.;
#endif
      { vec3 tc=t.rgb/max(t.a,.12); al=mix(vec3(.05,.065,.11),tc*tc,sat(t.a*1.15))*vM.z; } }
    else if(ty==9.){ vec3 q=vW; vec4 a1=textureLod(uNz,q*.23,0.),a2=far<60.?textureLod(uNz,q*vec3(1.9,.35,1.9),0.):vec4(.5),a3=far<22.?textureLod(uNz,q*6.1,0.):vec4(.5); if(me>.4){ float rp=dot(q.xz,vec2(.8,.6))*26.,rb0=sin(rp)*smoothstep(1.6,.5,fwidth(rp)); al*=.8+.25*a1.r+.06*rb0; bump.x+=rb0*.25; ro=mix(ro,.6,a1.g); } else { al*=(.60+.55*a1.r)*(.80+.34*a3.g); al*=1.-.42*smoothstep(.52,.80,a2.b)*(1.-abs(n.y)*.6); al*=1.-.30*smoothstep(.62,.8,a1.b)*step(.5,n.y); bump+=(a3.rg-.5)*.7; ro=.78+.2*a3.b; } }
    else if(ty==10.){ vec4 a1=textureLod(uNz,p*vec3(9.,5.,7.),0.),a2=textureLod(uNz,p*31.,0.); vec2 wv=sin(p.xy*vec2(1900.,1900.)+p.z*1500.); float nr=smoothstep(1.3,.4,far); al*=.78+.34*a1.r+.05*wv.x*wv.y*nr; bump+=(a1.gb-.5)*1.7+(a2.rg-.5)*.6*nr; ro=.86; co=0.; } else if(ty==8.){ vec4 dc=texture(uDecal,vM.xy); al=mix(vec3(.9,.89,.84),dc.rgb*dc.rgb,dc.a); me=0.; } else if(ty==6.) em=.02+uS.y*.8; else if(ty==5.){ float h=smoothstep(-2.14,-2.235,p.z); al=mix(al,mix(vec3(.30,.20,.12),vec3(.10,.11,.22),h),.55*h); if(length(p.xy-vec2(sx*.205,.578))<.052){ al=vec3(.012); me=0.; ro=.9; ao=.4; } }
    float d=sat(uS.x*(.3+dirtN)*smoothstep(1.35,.2,p.y)*1.25-.15)*step(.60,max(ax,abs(p.z)-1.2)); if(!isPaint){ al=mix(al,vec3(.29,.23,.165),d*.85); ro=mix(ro,.93,d); co*=1.-d; em*=1.-d*.4; } }
  if(uKind==0){ float g=glassD(p,n); if(g<0.) discard; }
  if(isPaint&&uKind==0&&!gl_FrontFacing){ al=vec3(.022,.022,.024); n=-n; ro=.9; }
  else if(isPaint){
    vec3 Nw=normalize(M*n),V0=normalize(eye.xyz-vW); float nv=sat(dot(Nw,V0)); al=mix(uP2,uP1,sat(pow(nv,.55)*1.12)); ro=.36; me=.42; co=1.;
    // metallic flake: tiny mirrors that flash when they line up with the sun
    float fk=smoothstep(9.,2.,far); if(fk>0.){ vec3 h=h33(ivec3(floor(p*650.))); vec3 fn=normalize(Nw+(h-.5)*.62); float s=pow(sat(dot(fn,normalize(V0+sunDir.xyz))),90.); al+=(uP1*.8+.12)*(s*2.2+(h.x-.5)*.16)*fk; al=max(al,0.); }
    if(uStyle>1.5){ vec3 kc=dot(uP1,vec3(.3,.6,.1))>.30?vec3(.014,.015,.017):vec3(.80,.79,.74); float e=.003,b=0.; if(uStyle<2.5) b=smoothstep(e,-e,abs(ax-.135)-.075)*step(.25,n.y+abs(n.z)*.6); else if(uStyle<3.5){ float q=p.z*.8+(p.y-.6)*1.1; b=max(smoothstep(e,-e,abs(q+.95)-.16),smoothstep(e,-e,abs(q+.66)-.05))*step(.3,abs(n.x)); b=max(b,smoothstep(-e,e,p.y-1.36)); } else if(uStyle<4.5){ float q=p.y-.40-.10*p.z; b=max(smoothstep(e,-e,q+.02)*step(.2,abs(n.x)),smoothstep(e,-e,abs(ax-.40)-.045)*step(.6,n.y)); } else if(uStyle<5.5){ b=smoothstep(e,-e,p.y-.31); } else { float q=p.z+ax*.55; b=max(smoothstep(e,-e,abs(q-1.55)-.13),smoothstep(e,-e,abs(q+1.25)-.10)); } al=mix(al,kc,b); me*=1.-b; } else if(uStyle>.5){ float q=p.z+(p.y-.4)*.9; float b=max(smoothstep(.004,-.004,abs(q+.30)-.10),max(smoothstep(.004,-.004,abs(q+.52)-.035),smoothstep(-.004,.004,p.z-2.42)*step(ax,.2))); vec3 kc=dot(uP1,vec3(.3,.6,.1))>.35?vec3(.015):vec3(.78); al=mix(al,kc,b); me*=1.-b; if(p.z<.5&&abs(p.x)<.2&&p.y>.82&&n.y>.0){ al=mix(al,kc,.0); } }
    if(uKind==0){ float g=glassD(p,n); bool sd=abs(n.x)>.5; float yT=p.z>-.66?1.186-.33*sq(p.z+.32):1.152+.186*(p.z+.7),wB=.43-.055*(-p.z-.6);
      // race stripes and decals
      float s=p.z+(p.y-.6)*.85; if(sd&&p.y<.90&&p.y>.33){ float k1=smoothstep(.003,-.003,abs(s+.27)-.030),k2=smoothstep(.003,-.003,abs(s+.185)-.012); vec3 kc=dot(uP1,vec3(.3,.6,.1))<.1?vec3(.75):vec3(.018); al=mix(al,kc,max(k1,k2)*step(-.52,p.z)); }
      vec4 dc=vec4(0.); float U=(p.z+2.30)/4.60; if(sd&&p.y<1.) dc=texture(uDecal,vec2(p.x>0.?1.-U:U,(p.y-.20)/.80*.25+(p.x>0.?.75:.5))); else if(n.y>.6&&p.z>1.1&&p.z<1.95) dc=texture(uDecal,vec2(U,.5-(.9-p.x)/4.60)); al=mix(al,dc.rgb*dc.rgb,dc.a); me*=1.-dc.a;
      // unpainted parts
      vec3 pl=vec3(.017,.017,.018); float bk=0.,gr=0.,hole=0.; vec2 hv=vec2(0.); float r1=length(p.zy-vec2(${DIM.front},.355)),r2=length(p.zy-vec2(${f3(DIM.rear)},.355)); float fl=max(smoothstep(.510,.506,r1),smoothstep(.527,.523,r2))*smoothstep(.862,.866,ax); if(min(r1,r2)<.424&&p.y<.80){ bk=1.; ao*=.35; }
      if(fl>0.){ bk=1.; bool fr=p.z>0.; float a=atan(p.y-.355,p.z-(fr?${DIM.front}:${f3(DIM.rear)})),rr=fr?r1-.474:r2-.490; float c=length(vec2((fract(a/.36)-.5)*.36*.48,rr)); gr=smoothstep(.0085,.0075,c)*step(.3,abs(n.x)); bump+=(z2.ab-.5)*.12; }
      float sill=smoothstep(.344,.341,p.y)*step(.84,ax)*step(-.95,p.z)*step(p.z,.95); bk=max(bk,sill); bk=max(bk,smoothstep(.262,.258,p.y)); 
      if(p.z<-.42&&p.z>-.88&&ax>.70){ float q=${PG(INTAKE, 'p.z', 'p.y')}; if(q<.013){ bk=1.; ao*=mix(.25,1.,smoothstep(.815,.93,ax)); if(n.x*sx>.6) hv=vec2(p.z,p.y)*46.; hole=step(.6,n.x*sx)*step(q,-.002); } }
      if(p.z>1.6){ float q=${PG(MOUTH, 'ax', 'p.y')}; if(q<.013){ bk=1.; hole=step(.35,n.z)*step(q,-.002); hv=p.xy*42.; ao*=.55; } float lip=p.y-(.305+.17*smoothstep(.42,.10,ax)*0.-.06*ax); bk=max(bk,smoothstep(.003,-.001,lip)*step(ax,.47)); }
      if(p.z<-1.9){ float q=${PG(TAIL, 'ax', 'p.y')}; if(q<.012){ bk=1.; hole=step(.35,-n.z)*step(p.y,.742)*step(q,-.002); hv=p.xy*34.; ao*=.75; } bk=max(bk,smoothstep(.505,.501,p.y)); }
      if(ax<wB+.004&&p.z<-.65&&p.z>-1.65&&p.y<yT-.016){ bk=1.; ao*=.45; } if(ax<.20&&p.z<.02&&p.z>-.70&&p.y>yT+.010){ bk=1.; if(n.z>.55){ hole=1.; hv=p.xy*50.; ao*=.5; } }
      bk=max(bk,smoothstep(.016,.013,g)*step(g,.9)); if(n.y>.4&&p.z>.98&&p.z<1.12){ float cw=p.z-(1.045-.16*ax*ax); bk=max(bk,smoothstep(.052,.049,cw)*step(ax,.62)); }
      al=mix(al,pl,bk); ro=mix(ro,.50,bk); me*=1.-bk; co*=1.-bk; al=mix(al,vec3(.30),gr); me=mix(me,1.,gr); ro=mix(ro,.35,gr);
      if(hole>.5){ vec3 c=comb(hv); al=mix(vec3(.0025),vec3(.030),c.x); ro=mix(.9,.35,c.x); bump+=c.yz; ao*=mix(.25,1.,c.x); }
      // shut lines
      float l=0.; const float W=.0026; if(sd&&bk<.5){ float zf=.80+(p.y-.345)*.2,zr=-.42-(.90-p.y)*.12; l=max(l,ln(p.z-zf,W)*step(p.y,.862)); l=max(l,ln(p.z-zr,W)*step(p.y,.915)); l=max(l,ln(p.y-.352,W)*step(p.z,zf)*step(zr,p.z)); l=max(l,ln(p.z-1.795-(p.y-.4)*.28,W)*step(p.y,.655)); l=max(l,ln(p.z+1.83-(p.y-.5)*.22,W)*step(p.y,.925)); float h=rb(vec2(p.z+.30,p.y-.800),vec2(.070,.0135),.0135); l=max(l,smoothstep(.0028,.0008,abs(h))); if(p.x<0.) l=max(l,ln(length(p.zy-vec2(-1.04,.862))-.052,W)*step(p.z,-.9)); }
      if(n.y>.45&&bk<.5){ if(p.z>1.06){ float hx=.40+(2.02-p.z)*.205; l=max(l,ln(ax-hx,W)*step(p.z,2.02-.15*ax)); l=max(l,ln(p.z-2.02+.15*ax,W)*step(ax,hx)); } if(p.z<-.5){ l=max(l,ln(ax-wB-.055,W)*step(-1.78,p.z)); l=max(l,ln(p.z+1.78,W)*step(ax,wB+.055)); } }
      al*=1.-l*.94; co*=1.-l; me*=1.-l; ao*=1.-l*.7;
      // headlamps: dark housing behind clear glass, seen with parallax
      if(p.z>1.6&&n.z>-.05&&p.y>.53){ float h=${PG(HEAD, 'ax', 'p.y')}; if(h<.006){ float k=smoothstep(.001,-.001,h); vec3 q=p+vd*(.040/max(.25,-dot(vd,n))); vec2 u=vec2(abs(q.x),q.y); al=mix(vec3(.010),vec3(.014),k); ro=mix(.6,.05,k); me=0.; co=k; ao=1.; float y1=min(st(u,vec2(.650,.594),vec2(.470,.562)),min(st(u,vec2(.650,.594),vec2(.868,.668)),st(u,vec2(.650,.594),vec2(.800,.584)))); float dl=smoothstep(.0085,.0045,y1)*k; float m1=length(u-vec2(.735,.612)),m2=length(u-vec2(.800,.641)); float md=min(m1,m2); al=mix(al,vec3(.28,.29,.31)*(.5+.5*cos(md*700.)),smoothstep(.021,.018,md)*k); al=mix(al,vec3(.95,.97,1.),dl); em=max(dl*.55,smoothstep(.014,.0,md)*uS.z*.9)*k; } }
      // tail lamps
      if(p.z<-1.9&&n.z<-.2&&p.y>.742&&p.y<.856&&ax<.84){ vec3 q=p+vd*(.022/max(.25,-dot(vd,n))); vec2 u=vec2(abs(q.x),q.y); al=vec3(.012,.004,.004); ro=.07; co=1.; me=0.; ao=1.; float y1=min(st(u,vec2(.640,.797),vec2(.420,.797)),min(st(u,vec2(.640,.797),vec2(.800,.836)),st(u,vec2(.640,.797),vec2(.800,.758)))); float t=smoothstep(.0105,.0060,y1); float glow=exp(-y1*55.); al=mix(al,vec3(.95,.035,.018),max(t,glow*.35)); em=max(t*(.16+.84*uS.y),glow*.10*uS.y); if(ax<.34){ em=0.; al=vec3(.012); } }
      if(p.z<-2.0&&n.z<-.4&&ax<.27){ vec4 d2=texture(uDecal,vec2((.80-p.x)/1.6*.5,(p.y-.50)/.36*.0996+.002)); al=mix(al,d2.rgb*d2.rgb,d2.a); ro=mix(ro,.45,d2.a); if(d2.a>.5) ao=1.; }
    }
    // dirt thrown up by the wheels, never quite even
    float low=smoothstep(.85,.24,p.y),spray=max(smoothstep(.75,.1,length(p.zy-vec2(.80,.40))),smoothstep(.85,.15,length(p.zy-vec2(-1.85,.45)))); float d=sat((low*.85+spray*.9+(-n.z)*.40*step(p.z,-1.4)+max(n.y,0.)*.22)*(.45+dirtN)*uS.x*1.75-.30+uS.x*.16)*.9; vec3 mud=mix(vec3(.31,.245,.175),vec3(.18,.135,.09),z1.g); al=mix(al,mud*(.8+.4*z2.r),d*.92); ro=mix(ro,.93,d); me*=1.-d; co*=1.-smoothstep(.05,.5,d); em*=1.-d*.45;
  } else if(uKind>1){ float r=length(p.yz),a=atan(p.z,p.y),dd=uS.x,bl=uS.w,ns=ign(gl_FragCoord.xy+jit.z*5.1);
    if(uKind==2){ if(bl>.01&&ns<bl) discard; al=vec3(.040,.041,.044); me=.75; ro=.34; co=.6; float lip=smoothstep(.2385,.2405,r)*smoothstep(.095,.10,p.x); al=mix(al,vec3(.42),lip); if(r<.022&&p.x>.02){ al=vec3(.30,.19,.02); me=1.; } float nut=length(vec2((fract(a/TAU*5.+.5)-.5)/5.*TAU*r,r-.041)); al=mix(al,vec3(.012),smoothstep(.0072,.0060,nut)*step(.05,p.x)); }
    else if(uKind==5){ float av=r<.058?1.:r<.115?5.*.034/(TAU*r):10.*.022/(TAU*r); if(r>.234) av=1.; if(ns>bl*sat(av)) discard; al=vec3(.040,.041,.044); me=.75; ro=.40; co=.5; }
    else if(uKind==3){ al=vM.rgb*vM.rgb; ro=vQ.x; float tr=smoothstep(.326,.336,r); vec2 q=vec2(p.x*15.,a/TAU*44.); float rw=floor(q.x+.5); q.y+=mod(rw,2.)*.5+p.x*sign(p.x)*2.6; vec2 f=abs(fract(q+vec2(.5,0.))-.5); float gv=smoothstep(.33,.43,max(f.x,f.y)); al*=mix(1.,mix(1.3,.30,gv),tr); ao*=mix(1.,.40,gv*tr); if(bl<.5){ vec2 bb=(fract(q+vec2(.5,0.))-.5)*gv*tr*2.2; n=normalize(n+vec3(bb.x,vec2(-sin(a),cos(a))*bb.y)); float sh=smoothstep(.05,.45,abs(fract(a/TAU*44.)-.5))*smoothstep(.300,.318,r)*(1.-tr); n=normalize(n+vec3(0.,vec2(-sin(a),cos(a)))*(sh-.5)*.5*step(.300,r)*(1.-tr)); } float lt=smoothstep(.004,.002,abs(r-.283)-.009)*step(.45,sin(a*2.+.4)*.5+.5)*step(.10,p.x)*step(.25,fract(a*9.)); al=mix(al,vec3(.60,.58,.54),lt*.8*(1.-bl)); dd=max(dd,.25)*mix(1.1,.6,tr); }
    else { al=vM.rgb*vM.rgb; ro=vQ.x; me=vQ.y; co=vQ.z; dd*=.35; if(me>.5&&r<.19&&r>.092){ float h=smoothstep(.0042,.0030,length(vec2(fract(a/TAU*40.+floor(r*90.)*.33)-.5,fract(r*90.)-.5)*vec2(TAU*r/40.,1./90.))); al*=1.-h*.8*(1.-bl); } if(me>.5) em=uSpin; }
    float d=sat((.35+dirtN)*dd*1.25-.1); if(uKind==4||uKind==2||uKind==5) d*=.55; al=mix(al,vec3(.30,.24,.17),d*.85); ro=mix(ro,.94,d); co*=1.-d; }
  N=normalize(M*n); if(dot(bump,bump)>0.) N=normalize(M*(n+(T*bump.x+B*bump.y)*.35));
  vec3 dn=fwidth(N); ro=sqrt(sat(ro*ro+min(dot(dn,dn)*.25,.12))); if(em>0.&&uKind==4) al=vec3(1.,.16,.02);
#ifdef FWD
  gWP=vW; if(dot(clip.xyz,vW)+clip.w<0.) discard;
#endif
  writeG(al,ao,N,ro,me,0.,co,em,uId+(uKind<2||uId<100.?0.:2.));
#endif
}`;
  function programs() {
    for (const [k, d] of [['G', []], ['F', ['FWD']], ['D', ['DEPTH']]]) { prog('body' + k, VS, FS, ['NI=8', 'uKind=0', ...d]); prog('part' + k, VS, FS, ['NI=40', 'uKind=1', ...d]); prog('wheel' + k, VS, FS, ['NI=40', ...d]); } prog('crowdG', VS, FS, ['NI=1', 'uKind=1', 'CROWD']); prog('crowdF', VS, FS, ['NI=1', 'uKind=1', 'CROWD', 'FWD']); // one small shader per job, not one that does everything
    prog('glass', VS, `
#use frame hash fog shadow brdf
in vec3 vW; in vec3 vL; in vec3 vN; out vec4 o; uniform mat4 uM; uniform sampler2D uAux; uniform samplerCube uCar; uniform vec4 uS; uniform sampler3D uNz;
${SHAPE}
void main(){ vec3 n=normalize(vN); float g=glassD(vL,n); if(g>.001) discard; vec4 c=V*vec4(vW,1.); if(-c.z>textureLod(uAux,gl_FragCoord.xy*res.zw,0.).z*1.0015+.012) discard; vec3 N=normalize(mat3(uM)*n),Vv=normalize(eye.xyz-vW); if(dot(N,Vv)<0.) N=-N; float nv=sat(dot(N,Vv)),F=.05+.95*pow(1.-nv,5.); vec3 r=textureLod(uCar,reflect(-Vv,N),.2).rgb; vec3 H=normalize(sunDir.xyz+Vv); float sh=sunTap(vW)*carTap(vW+N*.03); vec3 sp=sunCol.rgb*sh*dGGX(sat(dot(N,H)),.005)*.25*F;
  float d=sat((textureLod(uNz,vL*1.3,0.).r*.8+textureLod(uNz,vL*5.,0.).g*.4)*uS.x*1.1-.30)*.55; if(vL.z>.1&&n.z>.1){ vec2 w=vec2(vL.x+.06,(1.09-vL.z)*1.06); float wr=length(w); d*=mix(1.,.12,smoothstep(.66,.63,wr)*smoothstep(.10,.13,wr)*step(-.9,w.x)); } vec3 dc=vec3(.29,.23,.165)*(sunCol.rgb*sh*max(dot(N,sunDir.xyz),0.)/PI+shE(N)); vec3 col=r*F+min(sp,vec3(60.)); float a=F+(1.-F)*(n.z>.1&&abs(n.x)<.45?.30:.55); if(vL.z>.1&&abs(vL.x)<.6&&n.z>.1&&vL.z<.30) a=max(a,.94); a=max(a,smoothstep(-.016,-.006,g)*.96); col=mix(col,dc,d); a=mix(a,1.,d); o=vec4(col,a); }`);
  }

  let sheet, arm, dashMesh; let hi, mid, lo, parts, wingM, form, formLo, wh; const made = {};
  // the other platforms are modelled the first time one is needed: a detailed and a light version, plus the cockpit
  const eras = {}; function shellOf(era, far) { if (!era || era === 'hybrid') return far ? formLo : form; const k = era + (far ? 'f' : 'n'); return eras[k] || (eras[k] = formula(far ? .08 : .036, era)); }
  function platform(t) { return made[t] || (made[t] = { near: R.platforms.make(t, .029, Parts, { smin, smax }), far: R.platforms.make(t, .075, Parts, { smin, smax }), cab: R.platforms.cabin(t, Parts), style: R.platforms.SHAPES[t].style }); }
  // the Lambo is only modelled when somebody looks at one
  function lambo() { if (hi) return; hi = meshBody(R.cfg.body || .026); mid = meshBody(.036); lo = meshBody(.055); parts = trim(); wingM = wing(); }
  async function init(tick) { if (document.fonts && document.fonts.load) { try { await Promise.race([document.fonts.load('800 60px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { } } form = formula(.036); arm = sleeve([.66, .65, .62]); await tick(); formLo = formula(.08); await tick(); wh = wheel(); decal = sheetFor(paint[3]); }

  const SEGMENTS=[[0,.020,.010,.0024],[.006,.011,.0024,.013],[.006,-.011,.0024,.013],[0,-.020,.010,.0024],[-.006,-.011,.0024,.013],[-.006,.011,.0024,.013],[0,0,.010,.0024]], DIGITS=['012345','12','01643','01236','5612','05623','056234','012','0123456','012356'];
  function wheelDash(p,it){if(!dashMesh){const meshes={};for(const [k,c] of Object.entries({cyan:[.22,.82,1],green:[.05,.9,.35],amber:[1,.63,.06],red:[1,.12,.05]})){const g=new Parts();g.mat(...c,.20,0,1,6);g.box([0,0,0],[1,1,1]);meshes[k]=g.build();}dashMesh=meshes;}const car=R.car,rpm=clamp(car.rpm/Math.max(1,car.sim.p.red),0,1),L={};const add=(x,y,sx,sy,col)=>{const a=M4.id();a[0]=sx;a[5]=sy;a[10]=.001;a[12]=x;a[13]=y;a[14]=-.017;const q={m:M4.mul(it.m,a),s:[0,.4,0,0],id:it.id};(L[col]||(L[col]=[])).push(q);};const digit=(d,x,y,scale)=>{const mask=d==='N'?'2465':d==='R'?'456':DIGITS[+d]||'';for(const i of mask){const [a,b,w,h]=SEGMENTS[+i];add(x+a*scale,y+b*scale,w*scale,h*scale,'cyan');}};digit(car.gear<0?'R':car.gear===0?'N':String(Math.min(9,car.gear)),-.031,.019,1.08);String(Math.round(Math.abs(car.speed)*3.6)).padStart(3,'0').slice(-3).split('').forEach((d,i)=>digit(d,-.004+i*.017,.019,.67));for(let i=0;i<10;i++)if(rpm>(i+1)/11)add(-.049+i*.011,.061,.007,.004,i<5?'green':i<8?'amber':'red');for(const k in L)batch(p,dashMesh[k],L[k]);}
  const cars = () => [R.car].concat(R.rivals ? R.rivals.list : []);
  // Batching: everything that shares a mesh goes out in one instanced draw, its poses and paint in uniform arrays.
  const MA = new Float32Array(640), SA = new Float32Array(160), XA = new Float32Array(160), PA = new Float32Array(160), QA = new Float32Array(160), ONE = [1, 1, 1];
  const batch = (p, m, L, max = 40) => { for (let o = 0; o < L.length; o += max) { const n = Math.min(max, L.length - o); for (let i = 0; i < n; i++) { const q = L[o + i]; MA.set(q.m, i * 16); SA.set(q.s, i * 4); XA[i * 4] = q.sx || 1; XA[i * 4 + 1] = q.id; XA[i * 4 + 2] = q.st || 0; XA[i * 4 + 3] = q.h || 0; PA.set(q.p1 || ONE, i * 4); QA.set(q.p2 || ONE, i * 4); } p.set({ uMA: MA.subarray(0, n * 16), uSA: SA.subarray(0, n * 4), uXA: XA.subarray(0, n * 4), uPA: PA.subarray(0, n * 4), uQA: QA.subarray(0, n * 4) }); draw(m, n); } };
  // forearms: from the turning wheel back to elbows that stay by the driver's sides
  function forearms(p, c, W, x0, y0, el) { const L = [1, -1].map(s => { const T = v => { const o = M4.mul(W, M4.trs([0, 0, 0, 1], v)); return [o[12], o[13], o[14]]; }, a = T([s * (x0 + .022), y0 - .060, -.056]), e4 = M4.mul(c.model, M4.trs([0, 0, 0, 1], [el[0] + s * el[3], el[1], el[2]])), b = [e4[12], e4[13], e4[14]], f = V3.sub(b, a), len = V3.len(f), z = V3.norm(f), xx = V3.norm(V3.cross([0, 1, 0], z)), yy = V3.cross(z, xx); return { m: new Float32Array([...xx, 0, ...yy, 0, ...V3.mul(z, len), 0, ...a, 1]), s: [0, 0, 0, 0], id: 200 }; }); batch(p, arm, L); }
  function begin(kind, job = 'part') { const gl = GLX.gl, p = GLX.progs[job + (kind === 'g' ? 'G' : kind === 'shadow' ? 'D' : 'F')].use(); p.tex('uDecal', decal).tex('uSheet', sheet || (sheet = R.people.sheet())).tex('uNz', R.sky.noise3); if (kind === 'refl') R.render.bindFwd(p); gl.vertexAttrib4f(2, .2, .2, .2, 1); gl.vertexAttrib4f(3, .5, 0, 0, 0); return p; }
  function render(kind, v) {
    if (kind === 'cube') return; const F = [], F2 = [], dr = [], dr2 = [], sw = [], PF = new Map(), B = [[], [], []], W = [], ty = [], t2 = [], rim = [], disc = [], hub = [];
    cars().forEach((c, k) => {
      if (!c.visible || kind === 'shadow' && k) return; const far = V3.len(V3.sub(c.pos, R.camera)), o = c.pos; if (far > (kind === 'refl' ? 60 : 500) || k && !boxVisible(v.planes, o[0] - 3, o[1] - 1, o[2] - 3, o[0] + 3, o[1] + 2, o[2] + 3) || k && kind === 'g' && R.props.hidden(o[0] - 3, o[2] - 3, o[0] + 3, o[2] + 3, o[1] + 1.5)) return;
      const pt = PAINTS[c.paint] || PAINTS.orange, fm = c.type === 'formula', near = kind === 'g' && far < 18, id = 200 + k * 4, it = { m: c.model, s: [c.dirt, c.brakeLight, c.lamps, 0], id, st: fm ? 1 : 0, era: c.spec.era, damage: c.sim && c.sim.dmg, flap: c.sim && c.sim.flap, p1: pt[1], p2: pt[2] };
      if (fm) { (far < 15 && kind === 'g' ? F : F2).push(it); if (k || !R.inside) (far < 12 && kind === 'g' ? dr : dr2).push(it); else if (kind === 'g') sw.push({ m: M4.mul(c.model, M4.trs(Q.mul(Q.axis([1, 0, 0], .30), Q.axis([0, 0, 1], -(c.steer || 0) * 3.2)), [0, .725, .43])), s: [0, .55, 0, 0], id }); }
      else if (R.platforms.SHAPES[c.type]) { const L = PF.get(c.type) || PF.set(c.type, { near: [], far: [], topN: [], topF: [], me: null }).get(c.type), det = far < 15 && kind === 'g', ins = !k && R.inside; it.st = R.platforms.SHAPES[c.type].style; (det ? L.near : L.far).push(it); if (!ins) (det ? L.topN : L.topF).push(it); else if (kind === 'g') L.me = [it, c]; }
      else { B[kind !== 'g' || far > 42 ? 2 : k || far > 14 ? 1 : 0].push(it); if (c.type === 'gt') W.push(it); }
      for (const w of c.wheels) { const bl = smooth(16, 44, Math.abs(w.spin)), shp = R.platforms.SHAPES[c.type], sx = fm ? (w.front ? 1.25 : 1.62) : shp ? shp.tyre[w.front ? 0 : 1] : w.front ? 1 : 1.16, rs = (c.spec.rw || DIM.radius) / DIM.radius, big = rs === 1 ? x => x : x => { const o = x.slice(); for (let j = 0; j < 12; j++) o[j] *= rs; return o; }, q = { m: big(w.model), s: [c.dirt, 0, 0, bl], id, sx }; (far < 20 && kind === 'g' ? ty : t2).push(q); const fine = near && far < (k ? 9 : 18); if (fine && bl < .99) rim.push(q); if (!fine || bl > .01) disc.push({ ...q, s: [c.dirt, 0, 0, fine ? bl : 1] }); if (near) hub.push({ m: big(w.hub), s: q.s, id, sx, h: w.heat * .06 }); }
    });
    let p; if (B[0].length + B[1].length + B[2].length) { lambo(); p = begin(kind, 'body'); [hi, mid, lo].forEach((m, i) => batch(p, m.body, B[i], 8)); }
    if (F.length + F2.length + W.length) { p = begin(kind); for (const e of ['hybrid', 'classic', 'next']) { const A = F.filter(q => (q.era || 'hybrid') === e), B2 = F2.filter(q => (q.era || 'hybrid') === e); for(const [L,far] of [[A,false],[B2,true]]) if(L.length){const sh=shellOf(e,far);batch(p,sh.body,L);for(const [key,z] of [['frontWing',2.45],['rearWing',-2.15]]){const k=key==='frontWing'?'fw':'rw',a=L.filter(q=>!q.damage||q.damage[k]<.83).map(q=>{const d=q.damage?q.damage[k]:0;if(d<.04)return q;const rot=Q.mul(Q.axis([0,0,1],d*.62),Q.axis([1,0,0],d*.38)),pivot=[0,.25,z],offset=V3.sub(pivot,Q.rot(rot,pivot));return {...q,m:M4.mul(q.m,M4.trs(rot,offset))};});if(a.length)batch(p,sh[key],a);}} } batch(p, form.driver, dr); if (kind !== 'shadow') batch(p, formLo.driver, dr2); batch(p, form.wheel, sw); if (sw.length) {forearms(p, R.car, sw[0].m, .146, 0, [0, .58, .02, .30]);if(kind==='g')wheelDash(p,sw[0]);} if (W.length) { batch(p, parts, W); batch(p, wingM, W); } }
    if (PF.size) { for (const t of PF.keys()) platform(t); p = begin(kind); for (const [t, L] of PF) { const q = platform(t); batch(p, q.near.body, L.near); batch(p, q.far.body, L.far); batch(p, q.near.top, L.topN); batch(p, q.far.top, L.topF); if (L.me) { const [it, c] = L.me, c0 = q.cab; batch(p, c0.room, [{ m: c.model, s: [0, .45, 0, 0], id: it.id }]); const wm = M4.mul(c.model, M4.trs(Q.mul(Q.axis([1, 0, 0], c0.tilt), Q.axis([0, 0, 1], -(c.steer || 0) * 4.2)), c0.at)); batch(p, c0.wheel, [{ m: wm, s: [0, .55, 0, 0], id: it.id }]); forearms(p, c, wm, c0.grip, 0, [c0.at[0], c0.at[1] - .20, c0.at[2] - .46, .22]); } } }
    if (ty.length + t2.length) { p = begin(kind, 'wheel'); for (const [k, m, L] of [[3, wh.tyre, ty], [3, wh.tyreLo, t2], [2, wh.rim, rim], [5, wh.disc, disc], [4, wh.hub, hub]]) if (L.length) { p.set({ uKind: k }); batch(p, m, L); } }
  }
  function glass(v, { T, bindFwd }) {
    const gl = GLX.gl, L = cars().filter(c => c.visible && (c.type === 'gt' || c.type === 'wedge') && V3.len(V3.sub(c.pos, R.camera)) < 70); if (!L.length || !hi) return; target(R.render.F.hdr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); const p = bindFwd(GLX.progs.glass.use()).tex('uAux', T.aux).tex('uCar', T.cube).tex('uNz', R.sky.noise3);
    for (const c of L) { p.set({ uM: c.model, uSx: 1, uS: [c.dirt, 0, 0, 0] }); draw(V3.len(V3.sub(c.pos, R.camera)) < 14 && c === R.car ? hi.glass : mid.glass); } gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
  }
  return { programs, init, render, glass, DIM, sdf, carShadow: true, PAINTS, setPaint, setNumber, platform, lambo, Parts, begin, batch };
})();
