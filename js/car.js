'use strict';
// Car dynamics at 240 Hz: rigid body, four dampers, combined-slip tyres, V10, all-wheel drive, downforce and a yaw controller
// that makes the car follow the wheel, so it can be driven with arrow keys.
R.car = (() => {
  const { DIM } = R.carModel, COM = [0, .38, -.04], M0 = 1430, I0 = [2050, 2200, 620], g = 9.81, H = 1 / 240, DROOP = .15, BUMP = .13, KS = M0 * g / 4 / DROOP; let M = M0, I = I0;
  const TQ = [[0, 160], [1000, 330], [2000, 410], [3000, 455], [4000, 490], [5000, 525], [6500, 560], [7500, 535], [8300, 490], [8700, 400], [9000, 60]], GEAR = [3.10, 2.26, 1.74, 1.40, 1.16, .98, .84], FINAL = 4.75, IW = 1.5;
  const c = {
    visible: true, pos: [0, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0], w: [0, 0, 0], model: M4.id(), delta: M4.id(), dirt: .12, brakeLight: 0, lamps: 1, lights: new Float32Array(12),
    wheels: [0, 1, 2, 3].map(i => ({ i, front: i < 2, side: i % 2 ? -1 : 1, lp: [(i % 2 ? -1 : 1) * DIM.track, DIM.radius, i < 2 ? DIM.front : DIM.rear], d: 0, pd: 0, spin: 0, angle: 0, steer: 0, load: 0, slip: 0, long: 0, lat: 0, ground: true, heat: 0, surf: 0, cp: [0, 0, 0], model: M4.id(), hub: M4.id() })),
    input: { throttle: 0, brake: 0, steer: 0, hand: 0 }, steer: 0, rpm: 1000, gear: 1, shift: 0, boost: 0, auto: true, speed: 0, fwd: [0, 0, 1], slipAngle: 0, impact: 0, air: 0, landing: 0, bang: 0, inWater: 0, offroad: 0, contacts: [], road: null, acc: 0, engineOn: true, assist: 1, rmax: .5, rref: 0, spec: { pow: 1, grip: 1, aero: 1.1, drag: .46, front: DIM.front, rear: DIM.rear, track: DIM.track, rw: DIM.radius }
  };
  const lut = r => { for (let i = 1; i < TQ.length; i++) if (r < TQ[i][0]) return lerp(TQ[i - 1][1], TQ[i][1], (r - TQ[i - 1][0]) / (TQ[i][0] - TQ[i - 1][0])); return 0; };
  const L = v => Q.rot(Q.conj(c.q), v), Wd = v => Q.rot(c.q, v);
  const ground = (x, z) => R.stage.heightAt(x, z);
  function setSpec(s) { Object.assign(c.spec, s); for (const w of c.wheels) w.lp = [(w.i % 2 ? -1 : 1) * c.spec.track, c.spec.rw, w.front ? c.spec.front : c.spec.rear]; }
  function place(s, u = 0, speed = 0) {
    const S = R.stage, p = S.at(s), x = p.x + Math.cos(p.h) * u, z = p.z - Math.sin(p.h) * u, n = S.normalAt(x, z, 1.2), f0 = [Math.sin(p.h), 0, Math.cos(p.h)], lft = V3.norm(V3.cross(n, f0)), f = V3.cross(lft, n);
    c.q = Q.basis(lft, n, f); c.pos = V3.add([x, S.heightAt(x, z) + .03, z], Wd(COM)); c.vel = V3.mul(f, speed); c.w = [0, 0, 0]; c.steer = 0; c.gear = 1; c.rpm = 1000; c.shift = 0; c.boost = 0; c.acc = 0; c.impact = 0; for (const w of c.wheels) { w.d = w.pd = 0; w.spin = speed / c.spec.rw; w.heat = 0; w.slip = 0; } sim.reset(); c.road = S.onRoad(x, z, Math.round(s)); pose(true);
  }
  let F = [0, 0, 0], Tq = [0, 0, 0];
  const push = (f, p) => { F = V3.add(F, f); Tq = V3.add(Tq, V3.cross(V3.sub(p, c.pos), f)); }, velAt = p => V3.add(c.vel, V3.cross(c.w, V3.sub(p, c.pos)));

  function arcade() {
    { const m = c.sim; if (m.drs && (c.input.brake > .05 || c.speed < 20 || !sim.p.flap)) m.drs = 0; m.flap += clamp(m.drs - m.flap, -H * 10, H * 10); }
    const S = R.stage, inp = c.input, up = Wd([0, 1, 0]), fw = Wd([0, 0, 1]), lf = Wd([1, 0, 0]), lv = L(c.vel), v = lv[2], sp = Math.hypot(lv[0], lv[2]); c.speed = v; c.fwd = fw; F = [0, -M * g, 0]; Tq = [0, 0, 0];
    // steering asks for a front slip angle; the wheels follow the direction of travel, which gives natural opposite lock
    // the wheel asks for a turning rate the tyres can actually deliver; front wheels are set to match, with automatic opposite lock
    const P = c.spec, wl = L(c.w)[1], av = Math.abs(v), grass = c.offroad > 2 ? .55 : 1, aLat = (1.58 * P.grip * g + P.aero * v * v / M) * grass, rmax = Math.min(aLat / Math.max(av, 1), av / 7.2) * Math.sign(v || 1), rref = inp.steer * rmax; c.rmax = Math.abs(rmax); c.rref = rref;
    const want = clamp(Math.atan2((P.front - P.rear) * rref * Math.sign(v || 1), Math.max(av, 3)) + (sp > 4 ? clamp((rref - wl) * .16, -.22, .22) : 0) + (av < 4 ? inp.steer * .34 * (1 - av / 4) : 0), -.55, .55); c.steer += clamp(want - c.steer, -H * 6, H * 6); c.yawRate = wl; c.slipAngle = sp > 3 ? Math.atan2(lv[0], av) : 0;
    // engine and gearbox
    const W = c.wheels, avg = (W[0].spin + W[1].spin + W[2].spin + W[3].spin) / 4, rev = c.gear < 0, ratio = (rev ? -3.4 : GEAR[c.gear - 1]) * FINAL, wr = Math.abs(avg * ratio) * 9.549; let thr = inp.throttle, brk = inp.brake;
    if (c.auto) { if (v < 1.2 && brk > .1 && thr < .05) { if (v > -.6 && c.gear > 0) { c.gear = -1; } } if (rev) { const t = thr; thr = brk * .55; brk = t; if (t > .1 && v > -1) c.gear = 1; } }
    c.shift = Math.max(0, c.shift - H); const clutch = c.shift > 0 ? 0 : 1, slipRpm = Math.max(wr, lerp(1050, 5200, thr * sat(1 - Math.abs(v) / 9))), target = clutch ? slipRpm : wr; c.rpm = lerp(c.rpm, Math.min(target, 8700), 1 - Math.exp(-H * 38)); const cut = c.rpm > 8560 ? 0 : 1;
    if (c.boost > .7 && thr < .1 && c.rpm > 5200 && c.bang <= 0) c.bang = .35; c.bang -= H; c.boost += (thr - c.boost) * (1 - Math.exp(-H * 14));
    let T = P.pow * lut(c.rpm) * (.25 + .75 * c.boost) * thr * cut * clutch * ratio * .90; if (thr < .05 && Math.abs(v) > 1) T -= Math.sign(avg) * (28 + c.rpm * .010) * Math.abs(ratio) * clutch;
    if (c.auto && !rev && c.shift <= 0) { const gr = k => Math.abs(v) / c.spec.rw * GEAR[k - 1] * FINAL * 9.549; if (c.gear < 7 && c.rpm > 8150 && gr(c.gear) > 6000) { c.gear++; c.shift = .06; } else if (c.gear > 1 && gr(c.gear) < (brk > .2 ? 5200 : 4300) && gr(c.gear - 1) < 7600) { c.gear--; c.shift = .05; } }
    const wf = (W[0].spin + W[1].spin) / 2, wb = (W[2].spin + W[3].spin) / 2, ctr = inp.hand > .3 ? 0 : clamp((wf - wb) * 170, -1500, 1500);
    let contacts = 0, water = 0, off = 0; const arb = [(W[0].d - W[1].d) * 10500, (W[2].d - W[3].d) * 8500];
    for (const w of W) {
      const c0 = V3.add(c.pos, Wd(V3.sub(w.lp, COM))), h0 = ground(c0[0], c0[2]), n = S.normalAt(c0[0], c0[2], .35), rough = R.stage.sample2 && w.i >= 0 ? Noise.n2(c0[0] * 1.9, c0[2] * 1.9) * .010 * sat(sp * .2) : 0, dl = (h0 + rough + c.spec.rw / Math.max(n[1], .5) - c0[1]) / Math.max(up[1], .3); w.ground = dl > -DROOP && up[1] > .15; w.pd = w.d; const T0 = (w.front ? .47 : .53) * T / 2 + (w.front ? -ctr : ctr) / 2, mate = W[w.i ^ 1], lsd = clamp((mate.spin - w.spin) * 95, -900, 900); let drive = T0 + lsd, bt2 = brk * P.grip * (w.front ? 3900 : 1900) + (w.front ? 0 : inp.hand * 3500);
      if (!w.ground) { w.d = Math.max(w.d - H * 2.2, -DROOP); w.load = 0; w.slip = 0; w.lat = w.long = 0; w.spin += drive * H / IW; w.spin -= clamp(w.spin, -bt2 * H / IW, bt2 * H / IW); w.steer = w.front ? c.steer : 0; continue; }
      contacts++; w.d = Math.min(dl, BUMP + .03); const x = w.d + DROOP, xd = clamp((w.d - w.pd) / H, -4, 4); let fz = KS * x + (xd > 0 ? 2650 : 3850) * xd - (w.side > 0 ? 1 : -1) * arb[w.front ? 0 : 1] * -1; if (w.d > BUMP * .55) fz += (w.d - BUMP * .55) * 140000; if (dl > BUMP + .03) fz += (dl - BUMP - .03) * 160000; fz = clamp(fz, 0, 26000); w.load = fz; w.steer = w.front ? c.steer : 0;
      const cp = V3.mad([c0[0], h0 + rough, c0[2]], n, 0), vp = velAt(cp); w.cp = cp; const st = w.steer * (1 + (w.front ? w.side * w.steer * .12 : 0)), dir = V3.add(V3.mul(fw, Math.cos(st)), V3.mul(lf, Math.sin(st))), fd = V3.norm(V3.mad(dir, n, -V3.dot(dir, n))), sd = V3.cross(n, fd), vl = V3.dot(vp, fd), vs = V3.dot(vp, sd);
      // surface
      const rd = S.sample2(c0[0], c0[2]), pd = S.puddleAt(c0[0], c0[2]); let mu = 1.76 * P.grip, rr = .012; w.surf = 0; w.wet = 0; if (rd > 7.15) { const tr = S.trapAt(c0[0], c0[2]) < -.4; mu = tr ? .80 : .92; rr = tr ? .22 : .07; w.surf = tr ? 2 : 1; off++; } else if (pd > .55) { mu *= .9; w.wet = .7; } if (h0 < 0) { water = Math.max(water, -h0); w.wet = Math.max(w.wet, sat(-h0 * 8)); rr += Math.min(-h0, .7) * .35; }
      const e = 2.2 + Math.abs(vl) * .0, den = Math.max(Math.abs(vl), e), kp = .105, ap = w.front ? .105 : .112, sl = (w.spin * c.spec.rw - vl) / den, sa = -vs / Math.max(Math.abs(vl), e * .8); let a = sl / kp, b = sa / ap; const s = Math.hypot(a, b), fq = fz + P.aero * v * v * .2, fg = fq < 12000 ? fq : 12000 + (fq - 12000) * .3, f = s > 1e-4 ? mu * fg * Math.sin(1.35 * Math.atan(2.2 * s)) / s : mu * fg * 2.97; let fl = a * f, fs = b * f;
      // brakes with a touch of anti-lock, wheel spin solved semi-implicitly
      if (inp.hand < .3 || w.front) if (sl < (w.front ? -.20 : -.12) && Math.abs(vl) > 4) bt2 *= .25; const slope = f / kp * c.spec.rw / den * c.spec.rw, net = drive - fl * c.spec.rw; w.spin += net * H / (IW + slope * H); const bd = bt2 * H / (IW + slope * H * .5); w.spin -= clamp(w.spin, -bd, bd); if (sp < .6 && thr < .05) { fl = -vl * M * 2.2; fs = -vs * M * 2.2; const m = mu * fz, t = Math.hypot(fl, fs); if (t > m) { fl *= m / t; fs *= m / t; } w.spin = vl / c.spec.rw; }
      fl -= Math.sign(vl) * rr * fz * sat(Math.abs(vl)); w.slip = Math.hypot((w.spin * c.spec.rw - vl), vs); w.long = fl; w.lat = fs; w.sl = sl; w.sa = sa; push(V3.add(V3.mul(n, fz), V3.mul(fd, fl)), V3.mad(cp, up, .10)); push(V3.mul(sd, fs), V3.mad(cp, up, .27)); w.heat = Math.max(0, w.heat + H * (brk * Math.abs(w.spin) * .0105 - w.heat * .55));
    }
    c.contacts4 = contacts; c.inWater = water; c.offroad = off; if (!contacts) c.air += H; else { if (c.air > .22) { c.landing = Math.max(c.landing, clamp(-c.vel[1] * .16, .1, 1)); c.lastAir = c.air; } c.air = 0; }
    const va = V3.len(c.vel); F = V3.mad(F, c.vel, -P.drag * va * (1 - .26 * c.sim.tow) * (c.sim.wing === 0 ? .90 : c.sim.wing === 2 ? 1.10 : 1) * (1 - .17 * c.sim.flap)); F = V3.mad(F, up, -P.aero * .2 * va * va * sat(contacts)); if (contacts) { const hb = inp.hand > .3, k = contacts / 4 * smooth(2, 9, sp) * (hb ? .25 : 1); Tq = V3.mad(Tq, up, clamp((rref * (hb ? 1.5 : 1) - wl) * I[1] * lerp(5, 9, c.assist) * k, -16000, 16000)); F = V3.mad(F, lf, -lv[0] * M * lerp(.8, 2.4, c.assist) * k * grass); } else { const lw = L(c.w); Tq = V3.add(Tq, Wd([-lw[0] * 1500 + (thr - brk) * 380, -lw[1] * 700, -lw[2] * 1300])); }
    { const n = S.normalAt(c.pos[0], c.pos[2], 2), tilt = V3.cross(up, n), k = contacts > 2 ? 0 : contacts ? 2600 : 3600; if (up[1] > .1) Tq = V3.add(Tq, V3.mad(V3.mul(tilt, k), up, -V3.dot(tilt, up) * k)); }
    for (const w of W) w.angle = (w.angle + w.spin * H) % TAU; finish();
  }
  // shared by every profile: bodywork contact, integration, solid objects
  function finish() { const S = R.stage;
    // bodywork touching the ground
    for (const lp of [[.80, .25, 2.08], [-.80, .25, 2.08], [.80, .36, -2.15], [-.80, .36, -2.15], [.92, .21, 0], [-.92, .21, 0], [.52, 1.16, .05], [-.52, 1.16, .05], [.50, 1.12, -.65], [-.50, 1.12, -.65], [.86, .80, 1.5], [-.86, .80, 1.5], [.90, .93, -1.6], [-.90, .93, -1.6]]) { const p = V3.add(c.pos, Wd(V3.sub(lp, COM))), h = S.heightAt(p[0], p[2]), pen = h - p[1]; if (pen > 0) { const n = S.normalAt(p[0], p[2]), vp = velAt(p), vn = V3.dot(vp, n), t = V3.mad(vp, n, -vn), fn = clamp(pen * 95000 - vn * 5200, 0, 60000), tl = V3.len(t); push(V3.add(V3.mul(n, fn), tl > .05 ? V3.mul(t, -Math.min(fn * .45, M * tl * 12) / tl) : [0, 0, 0]), p); if (vn < -2) c.impact = Math.max(c.impact, sat(-vn * .075)); } }
    c.vel = V3.mad(c.vel, F, H / M); let lw = L(c.w); const lt = L(Tq); lw = [lw[0] + (lt[0] - (I[2] - I[1]) * lw[1] * lw[2]) / I[0] * H, lw[1] + (lt[1] - (I[0] - I[2]) * lw[2] * lw[0]) / I[1] * H, lw[2] + (lt[2] - (I[1] - I[0]) * lw[0] * lw[1]) / I[2] * H]; const ml = V3.len(lw); if (ml > 9) lw = V3.mul(lw, 9 / ml); c.w = Wd(lw);
    c.pos = V3.mad(c.pos, c.vel, H); const q = Q.mul([c.w[0] * H / 2, c.w[1] * H / 2, c.w[2] * H / 2, 0], c.q); c.q = Q.norm([c.q[0] + q[0], c.q[1] + q[1], c.q[2] + q[2], c.q[3] + q[3]]);
    collide(); walls();
  }
  // Arcade keeps the steering controller above. Sport and Simulation run the physical model in dynamics.js.
  const sim = R.dynamics.create(c, { push, velAt, L, Wd, begin(m) { M = m; F = [0, -M * g, 0]; Tq = [0, 0, 0]; }, turn(t) { Tq = V3.add(Tq, t); }, finish(m, i) { M = m; I = i; finish(); } });
  c.profile = 'arcade'; c.classId = 'f4';
  function setProfile(name, id) { c.profile = name; if (id) c.classId = id; sim.use(c.classId); const p = sim.p, phys = name !== 'arcade'; M = phys ? p.m : M0; I = phys ? p.I : I0; COM[1] = phys ? p.com[0] : .38; COM[2] = phys ? c.spec.rear + p.com[1] * (c.spec.front - c.spec.rear) : -.04; }
  const step = () => c.profile === 'arcade' ? arcade() : sim.step(c.profile === 'sport' ? 1 : 0);
  // Trees and boulders are vertical posts against three discs along the car.
  function collide() {
    const G = R.stage.cgrid, bx = Math.floor(c.pos[0] / 8), bz = Math.floor(c.pos[2] / 8);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const l = G.get((bx + i) + ',' + (bz + j)); if (l) for (const [x, z, r, h] of l) for (const o of [1.38, .1, -1.32]) { const p = V3.add(c.pos, Wd([0, 0, o])), dx = p[0] - x, dz = p[2] - z, d = Math.hypot(dx, dz), m = r + .92; if (d > m || d < 1e-4) continue; if (p[1] - R.stage.heightAt(x, z) > h + .6) continue; const n = [dx / d, 0, dz / d]; c.pos = V3.mad(c.pos, n, m - d); const cp = V3.mad(p, n, -.92), vn = V3.dot(velAt(cp), n); if (vn < 0) { const ra = V3.sub(cp, c.pos), rn = V3.cross(ra, n), k = 1 / M + rn[1] * rn[1] / I[1], J = -vn * 1.22 / k; c.vel = V3.mad(c.vel, n, J / M); c.w = [c.w[0], c.w[1] + rn[1] * J / I[1], c.w[2]]; if (h < 2) c.vel[1] += Math.min(-vn * .10, 1.2); c.impact = Math.max(c.impact, sat(-vn / 11)); c.hit = { p: cp, v: -vn }; } } }
  }
  // Barriers: slide along them, lose a little speed, never stick.
  function walls() {
    const S = R.stage; for (const o of [2.0, -2.0]) { const p = V3.add(c.pos, Wd([0, 0, o])), r = S.onRoad(p[0], p[2]); if (!r) { const q = S.at(c.road ? c.road.s : 0); c.pos = V3.add(c.pos, V3.mul(V3.norm([q.x - c.pos[0], 0, q.z - c.pos[2]]), .5)); continue; } const sg = r.u > 0 ? 1 : -1, lim = (sg > 0 ? S.wallL : S.wallR)[r.i] - .98, m = r.d - lim; if (m <= 0) continue;
      const h = S.h[r.i], n = [-Math.cos(h) * sg, 0, Math.sin(h) * sg], cp = V3.mad(p, n, -.9); c.pos = V3.mad(c.pos, n, Math.min(m, .5)); const vn = V3.dot(velAt(cp), n); if (vn < 0) { const ra = V3.sub(cp, c.pos), rn = V3.cross(ra, n), J = -vn * 1.12 / (1 / M + rn[1] * rn[1] / I[1]); c.vel = V3.mad(c.vel, n, J / M); c.vel = V3.mul(c.vel, 1 - Math.min(.10, -vn * .008)); c.w = [c.w[0], c.w[1] + rn[1] * J / I[1] * .7, c.w[2]]; if (-vn > .8) { c.impact = Math.max(c.impact, sat(-vn / 14)); c.hit = { p: cp, v: -vn, metal: 1 }; } } }
  }
  function pose(cut) {
    const o = V3.sub(c.pos, Wd(COM)), old = c.model; c.model = M4.trs(c.q, o); c.delta = cut ? M4.id() : M4.mul(old, M4.inv(c.model));
    for (const w of c.wheels) { const p = V3.add(o, Wd([w.lp[0], w.lp[1] + clamp(w.d, -DROOP, BUMP), w.lp[2]])), st = Q.axis([0, 1, 0], w.steer), qs = Q.mul(c.q, w.side > 0 ? st : Q.mul(st, Q.axis([0, 1, 0], Math.PI))); w.pos = p; w.hub = M4.trs(qs, p); w.model = M4.trs(Q.mul(qs, Q.axis([1, 0, 0], w.angle * w.side)), p); }
    const f = Wd([0, 0, 1]), lp = V3.add(o, Wd([0, .60, 2.32])), bp = V3.add(o, Wd([0, .74, -2.42])); c.lights.set([...lp, c.lamps * 5.5, ...V3.norm(V3.add(f, [0, -.075, 0])), 0, ...bp, c.brakeLight * .16 + c.lamps * .01]);
  }
  function update(dt) { { const a = R.dynamics.air(c, 0); for (let i = 0; i < 2; i++) c.sim.wake[i] = damp(c.sim.wake[i], a[i], 9, dt); if (c.profile === 'arcade') c.sim.tow = c.sim.wake[1]; if (c.road) R.systems.pass(0, c.road.s, c.road.u, Math.abs(c.speed)); } c.acc = Math.min(c.acc + dt, .1); while (c.acc >= H) { step(); c.acc -= H; } c.road = R.stage.onRoad(c.pos[0], c.pos[2], c.road ? c.road.i : 0); c.brakeLight = damp(c.brakeLight, c.input.brake > .05 && c.gear > 0 ? 1 : 0, 30, dt); c.dirt = clamp(c.dirt + dt * (c.offroad ? .02 : -.002), .03, .4); pose(false); }
  // Compact snapshots drive the replay and ghost.
  c.snap = () => [...c.pos, ...c.q, c.steer, c.rpm, c.gear, c.brakeLight, c.input.throttle, c.boost, c.speed, c.dirt, ...c.wheels.flatMap(w => [w.d, w.spin, w.angle, w.slip, w.load, w.surf, w.wet || 0, w.ground ? 1 : 0]), ...c.vel];
  c.restore = (a, b, t, cut) => { const m = i => lerp(a[i], b[i], t); c.pos = [m(0), m(1), m(2)]; c.q = Q.nlerp(a.slice(3, 7), b.slice(3, 7), t); c.steer = m(7); c.rpm = m(8); c.gear = a[9]; c.brakeLight = m(10); c.input.throttle = m(11); c.boost = m(12); c.speed = m(13); c.dirt = m(14); c.fwd = Wd([0, 0, 1]); c.wheels.forEach((w, i) => { const k = 15 + i * 8; w.d = m(k); w.spin = m(k + 1); w.angle = a[k + 2] + wrapPi(b[k + 2] - a[k + 2]) * t; w.slip = m(k + 3); w.load = m(k + 4); w.surf = a[k + 5]; w.wet = a[k + 6]; w.ground = !!a[k + 7]; w.steer = w.front ? c.steer : 0; }); const k = 47; c.vel = [m(k), m(k + 1), m(k + 2)]; c.road = R.stage.onRoad(c.pos[0], c.pos[2], c.road ? c.road.i : 0); pose(cut); c.wheels.forEach(w => { w.cp = [w.pos[0], w.pos[1] - c.spec.rw, w.pos[2]]; }); };
  return Object.assign(c, { setSpec, setProfile, shiftGear: d => sim.shift(d), repair: () => sim.repair(), hurt: h => sim.hurt(h), pedals: (i, dt) => sim.pedals(i, dt), steerFor: r => sim.steerFor(r), update, place, pose, step, glass: (v, o) => R.carModel.glass(v, o), local: v => Wd(v), COM });
})();
