'use strict';
// Racing brain shared by the rivals, the title run and the driving help: a speed plan for the racing line and a point to aim at.
R.driver = (() => {
  let V; const sq = x => x * x;
  // fastest speed at each metre for a car of this spec
  function speeds(p, k = 1) {
    const S = R.stage, n = S.n, o = new Float32Array(n), M = 1430; for (let i = 0; i < n; i++) { const c = Math.abs(S.lk[i]), q = 1.36 * p.grip * 9.81 * k, d = c - p.aero * k / M; o[i] = d > 1e-4 ? Math.min(100, Math.sqrt(q / d)) : 100; }
    if (p.phys) { // physical model: braking and turning share one friction budget
      const top = o.slice(); for (let j = 0; j < 2; j++) for (let i = n - 1; i >= 0; i--) { const v = o[(i + 1) % n], use = Math.min(.97, sq(v / top[(i + 1) % n])), dec = (8.6 * p.grip + .0024 * v * v * p.aero) * k * Math.sqrt(1 - use * use); o[i] = Math.min(o[i], Math.sqrt(v * v + 2 * dec)); } return o; }
    for (let j = 0; j < 2; j++) for (let i = n - 1; i >= 0; i--) { const v = o[(i + 1) % n]; o[i] = Math.min(o[i], Math.sqrt(v * v + 2 * (9.6 * p.grip + .004 * v * v * p.aero) * k)); } return o;
  }
  function plan(k = 1) { V = speeds(R.car.spec, k); }
  const vAt = s => V[Math.floor(R.stage.wrap(s))], lineAt = s => R.stage.line[Math.floor(R.stage.wrap(s))];
  // turning rate that meets lateral offset u some way ahead, as a share of what the car can do
  function aim(c, uf, ahead = .42) {
    const S = R.stage, v = Math.abs(c.speed), s = c.road ? c.road.s : 0, la = 6 + v * ahead, t = S.at(s + la), u = uf(s + la), dx = t.x + Math.cos(t.h) * u - c.pos[0], dz = t.z - Math.sin(t.h) * u - c.pos[2], hd = v > 4 && c.speed > 0 ? Math.atan2(c.vel[0], c.vel[2]) : Math.atan2(c.fwd[0], c.fwd[2]), e = wrapPi(Math.atan2(dx, dz) - hd); return clamp(2 * Math.sin(clamp(e, -1.5, 1.5)) / Math.hypot(dx, dz) * Math.max(v, 3) / Math.max(c.rmax || .5, .05), -1, 1);
  }
  function drive(c, stop) { const v = Math.abs(c.speed), s = c.road ? c.road.s : 0, vt = stop ? 0 : vAt(s + 3 + v * .06), i = c.input; i.steer = aim(c, lineAt); if (c.profile !== 'arcade') i.steer = c.steerFor(i.steer * (c.rmax || .5)); const dv = vt - v, lat = c.profile === 'arcade' ? 0 : sat(Math.abs(c.sim.g[0]) * 9.81 / Math.max(c.rmax * v / .92, 5)); i.throttle = stop ? 0 : clamp(dv * .5 + .35, 0, 1) * Math.sqrt(Math.max(.02, 1 - lat * lat));  i.brake = stop ? .5 : clamp((-dv - (c.profile === 'arcade' ? .7 : .2)) * (c.profile === 'arcade' ? .25 : .6), 0, 1) * (c.profile === 'arcade' ? 1 : Math.sqrt(Math.max(.04, 1 - lat * lat))); i.hand = 0; }
  // Driving help: follows the bend for you, leaves the choice of line to you, and brakes when a corner is coming too fast.
  function help(c, inp) {
    const v = Math.abs(c.speed), S = R.stage, r = c.road; if (!r || c.speed < 2 || inp.hand > .3) return inp; const hd = Math.abs(wrapPi(S.h[r.i] - Math.atan2(c.fwd[0], c.fwd[2]))), k = smooth(2, 8, v) * (1 - smooth(.8, 1.2, hd)), u = inp.steer, keep = clamp(r.u, -4.4, 4.4), mix = .55 * (1 - Math.abs(u) * .8), a = aim(c, s => lerp(keep, lineAt(s), mix)), o = { ...inp };
    const against = Math.abs(u) > .05 && Math.sign(u) !== Math.sign(a) ? lerp(1, .25, Math.abs(u)) : 1; o.steer = clamp(u * lerp(1, .62, k) + a * 1.04 * k * against, -1, 1); const over = v - (vAt(r.s + 4 + v * .10) * .955 + .5); if (over > 0) { o.throttle *= 1 - sat(over / 2) * k; o.brake = Math.max(o.brake, sat((over - .4) / 5) * k); } return o;
  }
  // drive without drawing, for tuning
  function trial(k = 1, max = 200, laps = 1) { const c = R.car, S = R.stage, o = { t: 0, hits: 0, off: 0, top: 0, maxU: 0, log: [] }; plan(k); c.place(0, 0, 20); let d = 0, last = 0, st = 0; while (o.t < max && d < S.len * laps) { drive(c); c.update(1 / 60); o.t += 1 / 60; const g = S.gap(c.road ? c.road.s : last, last); d += g; last = c.road ? c.road.s : last; if (c.impact > .05) { o.hits++; o.log.push([last | 0, +c.impact.toFixed(2)]); } c.impact = 0; if (c.offroad) o.off += 1 / 60; if (c.road && c.road.d > o.maxU) { o.maxU = c.road.d; o.at = last | 0; } o.top = Math.max(o.top, c.speed); if (Math.abs(c.speed) < 1) { if ((st += 1 / 60) > 5) { o.stuck = last | 0; break; } } else st = 0; } return o; }
  return { plan, speeds, drive, help, trial, aim, get V() { return V; } };
})();
