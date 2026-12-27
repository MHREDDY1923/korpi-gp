'use strict';
// The stage: route, terrain, lakes, puddles, land cover and where everything grows.
R.stage = (() => {
  const N = 2048, HALF = N / 2, ROAD = 6;
  // corner points of the lap and the radius each is rounded to
  const PTS = [[400, -235, 34], [405, -60, 46], [540, 20, 62], [520, 230, 74], [330, 300, 42], [290, 185, 36], [150, 240, 46], [60, 345, 62], [-150, 350, 58], [-330, 300, 48], [-300, 130, 38], [-420, 60, 42], [-440, -110, 80], [-480, -225, 46]];
  // lakes: x, z, radius x, radius z, rotation, depth
  const LAKES = [[545, 585, 150, 98, .5, 11], [40, 40, 120, 80, -.6, 9], [-470, -300, 0, 0, .3, 9], [760, -420, 170, 210, .2, 12], [-620, 520, 230, 170, .5, 12], [150, 830, 210, 90, .1, 10]].filter(l => l[2]);
  const S = { N, HALF, ROAD, start: 0, corners: [], crests: [], ford: -999, stands: [[-232, -6, -1], [12, 330, -1], [104, 480, 1], [1180, 1262, -1], [2384, 2500, 1]] }; // stands: grandstand stretches [from, to, side]
  const wrap = s => { s %= S.len; return s < 0 ? s + S.len : s; }, gap = (a, b) => { let d = (a - b) % S.len; if (d > S.len / 2) d -= S.len; if (d < -S.len / 2) d += S.len; return d; };
  const ring = (a, w) => { const n = a.length, o = new Float32Array(n); let s = 0; for (let i = -w; i <= w; i++) s += a[(i + n) % n]; for (let i = 0; i < n; i++) { o[i] = s / (2 * w + 1); s += a[(i + w + 1) % n] - a[(i - w + n) % n]; } return o; };

  function route() {
    // straights and arcs, then a light smoothing so every corner eases in and out
    const m = PTS.length, raw = []; for (let i = 0; i < m; i++) {
      const p = PTS[(i + m - 1) % m], c = PTS[i], q = PTS[(i + 1) % m], a = V3.norm([p[0] - c[0], 0, p[1] - c[1]]), b = V3.norm([q[0] - c[0], 0, q[1] - c[1]]), half = Math.acos(clamp(V3.dot(a, b), -1, 1)) / 2, t = c[2] / Math.tan(half), bi = V3.norm(V3.add(a, b)), o = [c[0] + bi[0] * c[2] / Math.sin(half), c[1] + bi[2] * c[2] / Math.sin(half)], e = [c[0] + a[0] * t, c[1] + a[2] * t], f = [c[0] + b[0] * t, c[1] + b[2] * t], a0 = Math.atan2(e[1] - o[1], e[0] - o[0]), da = wrapPi(Math.atan2(f[1] - o[1], f[0] - o[0]) - a0), k = Math.max(6, Math.ceil(Math.abs(da) * c[2] / 2)); for (let j = 0; j <= k; j++) raw.push([o[0] + Math.cos(a0 + da * j / k) * c[2], o[1] + Math.sin(a0 + da * j / k) * c[2]]);
    }
    const resample = (P, step) => { const n = P.length, D = [0]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; D.push(D[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const L = D[n], k = Math.round(L / step), o = []; let j = 0; for (let i = 0; i < k; i++) { const d = i * L / k; while (D[j + 1] < d) j++; const t = (d - D[j]) / Math.max(D[j + 1] - D[j], 1e-9), a = P[j], b = P[(j + 1) % n]; o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } return o; };
    let P = resample(raw, 1); for (let p = 0; p < 3; p++) { const X = ring(P.map(q => q[0]), 7), Z = ring(P.map(q => q[1]), 7); P = P.map((_, i) => [X[i], Z[i]]); } P = resample(P, 1);
    let st = 0, bd = 1e9; P.forEach((q, i) => { const d = Math.hypot(q[0] + 40, q[1] + 230); if (d < bd) { bd = d; st = i; } }); P = P.slice(st).concat(P.slice(0, st));
    const n = S.n = S.len = P.length; S.x = new Float32Array(P.map(q => q[0])); S.z = new Float32Array(P.map(q => q[1])); S.h = new Float32Array(n); for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[(i + 1) % n]; S.h[i] = Math.atan2(b[0] - a[0], b[1] - a[1]); }
    S.k = ring(new Float32Array(n).map((_, i) => wrapPi(S.h[(i + 1) % n] - S.h[(i + n - 1) % n]) / 2), 3); S.finish = n;
    for (let i = 0; i < n; i++) if (Math.abs(S.k[i]) > .008 && Math.abs(S.k[(i + n - 1) % n]) <= .008) { let j = i, m2 = 0; while (Math.abs(S.k[j % n]) > .008 && j < i + n) { m2 = Math.max(m2, Math.abs(S.k[j % n])); j++; } if (j - i > 12) S.corners.push({ s: i, end: j, r: 1 / m2, dir: Math.sign(S.k[(i + j >> 1) % n]) }); }
    // racing line: the least curved path that stays on the asphalt
    const st4 = 4, M = Math.floor(n / st4), U = new Float32Array(M), lim = ROAD - 1.45, nx = [], nz = [], bx = [], bz = []; for (let i = 0; i < M; i++) { const k = Math.round(i * n / M) % n; nx.push(Math.cos(S.h[k])); nz.push(-Math.sin(S.h[k])); bx.push(S.x[k]); bz.push(S.z[k]); }
    for (let it = 0; it < 6000; it++) for (let i = 0; i < M; i++) { const a = (i + M - 2) % M, b = (i + M - 1) % M, c = (i + 1) % M, d = (i + 2) % M, px = j => bx[j] + nx[j] * U[j], pz = j => bz[j] + nz[j] * U[j], ex = px(a) - 4 * px(b) + 6 * px(i) - 4 * px(c) + px(d), ez = pz(a) - 4 * pz(b) + 6 * pz(i) - 4 * pz(c) + pz(d); U[i] = clamp(U[i] - (ex * nx[i] + ez * nz[i]) * .16, -lim, lim); }
    S.line = ring(new Float32Array(n).map((_, i) => { const f = i * M / n, a = Math.floor(f) % M, t = f - Math.floor(f); return lerp(U[a], U[(a + 1) % M], t); }), 3);
    const lx = i => S.x[(i + n) % n] + Math.cos(S.h[(i + n) % n]) * S.line[(i + n) % n], lz = i => S.z[(i + n) % n] - Math.sin(S.h[(i + n) % n]) * S.line[(i + n) % n]; S.lk = ring(new Float32Array(n).map((_, i) => { const a = Math.atan2(lx(i) - lx(i - 5), lz(i) - lz(i - 5)), b = Math.atan2(lx(i + 5) - lx(i), lz(i + 5) - lz(i)); return wrapPi(b - a) / Math.hypot(lx(i + 2.5 | 0) - lx(i - 3), lz(i + 2.5 | 0) - lz(i - 3)); }), 4);
    // barriers: close on the inside, further back where cars run wide
    const wide = sg => ring(ring(new Float32Array(n).map((_, i) => { let w = 0; for (let j = -8; j < 34; j += 6) { const k = S.k[(i - j + n) % n] * sg; if (k > w) w = k; } return 9.8 + 6.2 * smooth(.006, .017, w); }), 14), 10); S.wallL = wide(-1); S.wallR = wide(1);
  }

  async function build(tick) {
    route();
    const n = S.n, { fbm, n2 } = Noise, base = new Float32Array(N * N), G = 4, gn = N / G + 1, coarse = new Float32Array(gn * gn);
    // broad landforms on a 4 m lattice, detail added at full resolution
    const land = (x, z) => {
      let h = 13 + fbm(x * .00115 + 3.1, z * .00115 - 1.7, 4, .5) * 40 + fbm(x * .0052, z * .0052, 3) * 7;
      for (const [cx, cz, rx, rz, ro, dp] of LAKES) { const dx = x - cx, dz = z - cz, c = Math.cos(ro), s = Math.sin(ro), u = (dx * c + dz * s) / rx, v = (dz * c - dx * s) / rz, r = Math.hypot(u, v) + n2(x * .018, z * .018) * .22; if (r < 1.9) { const t = smooth(1.75, .62, r); h = lerp(h, -dp * smooth(1.06, .1, r) + 1.1 * smooth(.9, 1.35, r), t); } }
      return h;
    };
    for (let j = 0; j < gn; j++) for (let i = 0; i < gn; i++) coarse[j * gn + i] = land(i * G - HALF, j * G - HALF);
    await tick();
    const det = new Float32Array(256 * 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let s = 0; for (const [f, a] of [[8, .55], [16, .30], [32, .16]]) { const u = i / 256 * f, v = j / 256 * f, a0 = u / f, b0 = v / f; s += a * lerp(lerp(n2(u, v), n2(u - f, v), a0), lerp(n2(u, v - f), n2(u - f, v - f), a0), b0); } det[j * 256 + i] = s; }
    const cAt = (x, z) => { const u = (x + HALF) / G, v = (z + HALF) / G, i = clamp(Math.floor(u), 0, gn - 2), j = clamp(Math.floor(v), 0, gn - 2), a = u - i, b = v - j, k = j * gn + i; return lerp(lerp(coarse[k], coarse[k + 1], a), lerp(coarse[k + gn], coarse[k + gn + 1], a), b); };

    // track profile: follow the land, limit the gradient
    let y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = Math.max(cAt(S.x[i], S.z[i]), 1.7);
    y = ring(ring(ring(y, 60), 45), 30); for (let p = 0; p < 30; p++) for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const k = q ? n - 1 - i : i, j = (k + (q ? 1 : n - 1)) % n; y[k] = clamp(y[k], y[j] - .05, y[j] + .05); }
    y = ring(ring(y, 30), 24); for (let i = 0; i < n; i++) y[i] = Math.max(y[i], 1.7); y = ring(y, 14); S.y = y; const bk = ring(ring(S.k, 14), 10);

    // rasterise distance to the road centre line
    const RD = 54, dist = new Float32Array(N * N).fill(99), idx = new Int16Array(N * N).fill(-1), side = new Int8Array(N * N), frac = new Float32Array(N * N);
    for (let i = 0; i < n; i++) {
      const cx = S.x[i] + HALF, cz = S.z[i] + HALF, x0 = Math.max(0, Math.ceil(cx - RD)), x1 = Math.min(N - 1, Math.floor(cx + RD)), z0 = Math.max(0, Math.ceil(cz - RD)), z1 = Math.min(N - 1, Math.floor(cz + RD)), sh = Math.sin(S.h[i]), ch = Math.cos(S.h[i]);
      for (let zz = z0; zz <= z1; zz++) { const dz = zz - cz; for (let xx = x0; xx <= x1; xx++) { const dx = xx - cx, al = dx * sh + dz * ch; if (al > .75 || al < -.75) continue; const u = dx * ch - dz * sh, d = Math.abs(u), k = zz * N + xx; if (d < dist[k]) { dist[k] = d; idx[k] = i; side[k] = u < 0 ? -1 : 1; frac[k] = al; } } }
      if (i % 800 === 799) await tick();
    }
    S.idx = idx;

    // a few puddles left from the last shower, mostly off the racing line
    const r = rng(77), pud = []; for (let s = 60; s < n - 60; s += r.range(24, 85)) { const i = Math.round(s), side2 = -Math.sign(S.line[i] || 1), u = side2 * r.range(3.6, 5.6); for (let q = 0; q < 1 + r() * 2; q++) { const o = r.range(-5, 5); pud.push([S.x[i] + Math.cos(S.h[i]) * u + Math.sin(S.h[i]) * o, S.z[i] - Math.sin(S.h[i]) * u + Math.cos(S.h[i]) * o, S.h[i] + r.range(-.12, .12), r.range(1.4, 4.2), r.range(.4, 1.0)]); } }
    const puddle = new Float32Array(N * N); for (const [px, pz, a, l, w] of pud) { const R0 = Math.ceil(l * 1.8), cx = Math.round(px + HALF), cz = Math.round(pz + HALF), sa = Math.sin(a), ca = Math.cos(a); for (let j = -R0; j <= R0; j++) for (let i = -R0; i <= R0; i++) { const X = cx + i, Z = cz + j; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const dx = X - HALF - px, dz = Z - HALF - pz, al = (dx * sa + dz * ca) / l, ac = (dx * ca - dz * sa) / (w + .35), v = 1.15 - Math.hypot(al, ac) * .72; if (v > puddle[Z * N + X]) puddle[Z * N + X] = v; } }

    // combine: carve the road, ditches and banks into the land
    const hgt = S.height = new Float32Array(N * N), road = new Float32Array(N * N * 4);
    for (let zz = 0; zz < N; zz++) {
      for (let xx = 0; xx < N; xx++) {
        const k = zz * N + xx, x = xx - HALF, z = zz - HALF; let h = cAt(x, z); const d = dist[k];
        const m = det[(zz & 255) * 256 + (xx & 255)]; h += m * lerp(.25, 1.1, sat(h / 3 + .4)) + n2(x * .06, z * .06) * .5;
        let rub = 0; if (d < 52) {
          const i = idx[k], t = frac[k], j = (i + (t > 0 ? 1 : n - 1)) % n, ry = lerp(y[i], y[j], Math.min(Math.abs(t), 1)), u = d * side[k], bank = clamp(-bk[i] * 2.2, -.045, .045) * clamp(u, -15, 15), prof = ry + bank - .012 * smooth(5.8, 8, d) - .10 * smooth(8, 14, d) + n2(x * .11, z * .11) * .06 * smooth(9, 16, d);
          h = lerp(prof, h, smooth(19, 46, d)); if (d < 6.5) rub = Math.exp(-sq2((u - S.line[i]) / 1.25)) * (.35 + .65 * sat(Math.abs(S.lk[i]) * 55)); else { const w = u > 0 ? S.wallL[i] : S.wallR[i]; rub = -smooth(12.3, 13.6, w) * smooth(8.2, 9.2, d) * smooth(w + 1.5, w + .5, d); }
        }
        hgt[k] = h; const o = k * 4; road[o] = clamp(d * side[k], -20, 20); road[o + 1] = Math.min(d, 60); road[o + 2] = puddle[k]; road[o + 3] = rub;
      }
      if (zz % 256 === 255) await tick();
    }
    S.road = road;
    cover(tick); await tick();
    plant(); await tick();
    shade();
    upload();
  }
  const sq2 = x => x * x;

  // ---- queries (match the GPU B-spline) -------------------------------------
  function height(x, z) {
    const H = S.height, px = clamp(x + HALF, 2, N - 3), pz = clamp(z + HALF, 2, N - 3), i = Math.floor(px), j = Math.floor(pz), f = px - i, g = pz - j, o = 1 - f, q = 1 - g, k = (j - 1) * N + i - 1;
    const a0 = o * o * o / 6, a3 = f * f * f / 6, a1 = (4 - 6 * f * f + 3 * f * f * f) / 6, a2 = 1 - a0 - a1 - a3, b0 = q * q * q / 6, b3 = g * g * g / 6, b1 = (4 - 6 * g * g + 3 * g * g * g) / 6, b2 = 1 - b0 - b1 - b3;
    const r = m => a0 * H[m] + a1 * H[m + 1] + a2 * H[m + 2] + a3 * H[m + 3]; return b0 * r(k) + b1 * r(k + N) + b2 * r(k + 2 * N) + b3 * r(k + 3 * N);
  }
  function normal(x, z, e = .4) { return V3.norm([height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)]); }
  // nearest road sample: {i, s, u (left positive), d}
  function onRoad(x, z, hint) {
    const xi = Math.round(x + HALF), zi = Math.round(z + HALF); let i = xi >= 0 && zi >= 0 && xi < N && zi < N ? S.idx[zi * N + xi] : -1;
    if (i < 0) { if (hint === undefined) return null; let b = 1e9; i = hint; for (let q = hint - 90; q < hint + 90; q++) { const j = (q % S.n + S.n) % S.n, d = (S.x[j] - x) ** 2 + (S.z[j] - z) ** 2; if (d < b) { b = d; i = j; } } }
    const dx = x - S.x[i], dz = z - S.z[i], sh = Math.sin(S.h[i]), ch = Math.cos(S.h[i]), u = dx * ch - dz * sh; return { i, s: wrap(i + dx * sh + dz * ch), u, d: Math.abs(u) };
  }
  function at(s) { s = wrap(s); const i = Math.floor(s) % S.n, j = (i + 1) % S.n, t = s - Math.floor(s); return { x: lerp(S.x[i], S.x[j], t), y: lerp(S.y[i], S.y[j], t), z: lerp(S.z[i], S.z[j], t), h: S.h[i] + wrapPi(S.h[j] - S.h[i]) * t, k: lerp(S.k[i], S.k[j], t) }; }
  function sample(ch, x, z) { const u = clamp(x + HALF, 0, N - 1.01), v = clamp(z + HALF, 0, N - 1.01), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = (j * N + i) * 4 + ch, A = S.road; return lerp(lerp(A[k], A[k + 4], a), lerp(A[k + N * 4], A[k + N * 4 + 4], a), b); }

  // ---- land cover: tree density, meadow, moisture ---------------------------
  const CN = 512;
  function cover() {
    const { fbm } = Noise, den = S.density = new Float32Array(CN * CN), mea = S.meadow = new Float32Array(CN * CN);
    for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) {
      const x = i * 4 - HALF + 2, z = j * 4 - HALF + 2, h = S.height[(j * 4 + 2) * N + i * 4 + 2], f = fbm(x * .0042 + 11, z * .0042 + 4, 4), m = smooth(.10, .30, f), sl = Math.abs(S.height[(j * 4 + 2) * N + i * 4 + 3] - h);
      mea[j * CN + i] = m; den[j * CN + i] = (1 - m * .985) * smooth(.5, 1.6, h) * smooth(.95, .55, sl);
    }
  }
  const cov = (A, x, z) => { const u = clamp((x + HALF) / 4 - .5, 0, CN - 1.01), v = clamp((z + HALF) / 4 - .5, 0, CN - 1.01), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * CN + i; return lerp(lerp(A[k], A[k + 1], a), lerp(A[k + CN], A[k + CN + 1], a), b); };

  // ---- planting -------------------------------------------------------------
  // Trees go into 64 m blocks: [x, y, z, yaw, scale, hue, seed, variant] with nearer-to-road planted denser.
  const CH = 64, CC = N / CH;
  function plant() {
    const r = rng(4242), { n2 } = Noise, blocks = S.blocks = Array.from({ length: CC * CC }, () => ({ t: [], u: [] })), grid = S.cgrid = new Map();
    const put = (x, z, list, rec) => { const c = clamp(Math.floor((x + HALF) / CH), 0, CC - 1) + clamp(Math.floor((z + HALF) / CH), 0, CC - 1) * CC; blocks[c][list].push(rec); };
    const collide = (x, z, rad, h) => { const k = Math.floor(x / 8) + ',' + Math.floor(z / 8); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, z, rad, h]); };
    S.collide = collide;
    const step = 3.7;
    for (let gz = -HALF + 6; gz < HALF - 6; gz += step) for (let gx = -HALF + 6; gx < HALF - 6; gx += step) {
      const x = gx + r.range(-1.7, 1.7), z = gz + r.range(-1.7, 1.7), k = (Math.round(z + HALF) * N + Math.round(x + HALF)) * 4, d = S.road[k + 1];
      const far = d >= 58, dn = cov(S.density, x, z) * (far ? .34 : lerp(.80, .42, sat((d - 12) / 40))); if (r() > dn) continue;
      const edge = 18.6 + 1.9 * (n2(x * .05, z * .05) + 1); if (d < edge) continue; if (d < 50) { const q = S.idx[Math.round(z + HALF) * N + Math.round(x + HALF)]; if (S.stands.some(t => q >= 0 && Math.abs(S.gap(q, (t[0] + t[1]) / 2)) < (t[1] - t[0]) / 2 + 14)) continue; }
      const sp = n2(x * .011 + 40, z * .011 - 8) + r.range(-.42, .42); let v, s;
      if (sp < -.02) { v = Math.floor(r() * 3); s = r.range(.55, 1.22) * (r() < .24 ? .48 : 1); } else if (sp < .24) { v = 3 + Math.floor(r() * 2); s = r.range(.8, 1.2); } else { v = 5 + Math.floor(r() * 3); s = r.range(.62, 1.15); }
      if (d < edge + 2.2 && r() < .6) s *= .62;
      const y = height(x, z) - .12; put(x, z, 't', [x, y, z, r() * TAU, s, r(), r(), v]); 
    }
    // undergrowth cards: berries and ferns in the woods, tall grass and fireweed on the verges
    for (let i = 0; i < S.n; i += .34) {
      const p = at(i), sd = r.sign(), u = sd * (16.5 + Math.pow(r(), 1.35) * 22), x = p.x + Math.cos(p.h) * u, z = p.z - Math.sin(p.h) * u, k = (Math.round(z + HALF) * N + Math.round(x + HALF)) * 4, d = S.road[k + 1]; if (!(d > 16.8)) continue;
      const y = height(x, z); if (y < .35) continue; const dn = cov(S.density, x, z), q = r(), nn = n2(x * .09, z * .09); let L, s;
      if (d < 19) { if (q < .60) { L = 7; s = r.range(.55, 1.05); } else if (q < .60 + .22 * sat(nn * 2 + .4)) { L = 8; s = r.range(.75, 1.25); } else { L = nn > 0 ? 6 : 5; s = r.range(.4, .7); } } else if (dn > .3) { L = nn > .12 ? 6 : 5; s = L === 6 ? r.range(.55, 1.0) : r.range(.30, .55); } else { L = q < .85 ? 7 : 8; s = r.range(.6, 1.05); }
      put(x, z, 'u', [x, y - .04, z, r() * TAU, s, r(), r(), L]);
    }
    // boulders
    S.rocks = []; for (let i = 0; i < S.n; i += 6.5) { const p = at(i), u = r.sign() * (18 + Math.pow(r(), 1.6) * 26), x = p.x + Math.cos(p.h) * u, z = p.z - Math.sin(p.h) * u, k = (Math.round(z + HALF) * N + Math.round(x + HALF)) * 4, d = S.road[k + 1]; if (!(d > 17.6)) continue; const s = Math.pow(r(), 2.4) * (d > ROAD + 5 ? 1.25 : .24) + .16, y = height(x, z); if (y < -.6) continue; S.rocks.push([x, y - s * .28, z, r() * TAU, s, r.range(.55, .95), r(), Math.floor(r() * 4)]);  }
  }
  // Sky visibility from the actual trees, so woods are darker than clearings.
  function shade() {
    const occ = new Float32Array(CN * CN); for (const b of S.blocks) for (const t of b.t) { const i = clamp(Math.floor((t[0] + HALF) / 4), 0, CN - 1), j = clamp(Math.floor((t[2] + HALF) / 4), 0, CN - 1); occ[j * CN + i] += t[4] * (S.road[(Math.round(t[2] + HALF) * N + Math.round(t[0] + HALF)) * 4 + 1] >= 58 ? 1.35 : .85); }
    const bl = (a, w) => { const o = new Float32Array(CN * CN), t = new Float32Array(CN * CN); for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { let s = 0; for (let q = -w; q <= w; q++) s += a[j * CN + clamp(i + q, 0, CN - 1)]; t[j * CN + i] = s / (2 * w + 1); } for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { let s = 0; for (let q = -w; q <= w; q++) s += t[clamp(j + q, 0, CN - 1) * CN + i]; o[j * CN + i] = s / (2 * w + 1); } return o; };
    const o = bl(bl(occ, 1), 1); S.skyvis = o.map(v => 1 - .72 * smooth(0, .85, v));
  }
  function upload() {
    const { tex } = GLX, land = new Uint8Array(CN * CN * 4), nrm = new Float32Array(N * N * 2), H = S.height;
    for (let k = 0; k < CN * CN; k++) { land[k * 4] = sat(S.density[k]) * 255; land[k * 4 + 1] = S.skyvis[k] * 255; land[k * 4 + 2] = S.meadow[k] * 255; land[k * 4 + 3] = 255; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = H[j * N + Math.max(i - 1, 0)], b = H[j * N + Math.min(i + 1, N - 1)], c = H[Math.max(j - 1, 0) * N + i], d = H[Math.min(j + 1, N - 1) * N + i], x = a - b, z = c - d, l = Math.sqrt(x * x + 4 + z * z), k = (j * N + i) * 2; nrm[k] = x / l; nrm[k + 1] = z / l; }
    S.tH = tex({ w: N, h: N, fmt: 'r32f', data: H }); S.tRoad = tex({ w: N, h: N, fmt: 'rgba16f', data: S.road, float: true }); S.tNrm = tex({ w: N, h: N, fmt: 'rg16f', data: nrm, float: true, mips: true }); S.tLand = tex({ w: CN, h: CN, fmt: 'rgba8', data: land });
  }
  const sample2 = (x, z) => { const d = sample(1, x, z); return d > 18 ? d : Math.abs(sample(0, x, z)); };
  return Object.assign(S, { build, sample2, heightAt: height, normalAt: normal, onRoad, at, wrap, gap, ring, puddleAt: (x, z) => sample(2, x, z), trapAt: (x, z) => sample(3, x, z), cov, CH, CC, CN });
})();
