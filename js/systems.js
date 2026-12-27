'use strict';
// Shared engineering models: aerodynamic maps, the wake field, tyre compounds, hybrid modes. Pure functions and small state, so the tests can drive them directly.
R.systems = (() => {
  // ---- floor map ---------------------------------------------------------------
  // Floor downforce against front and rear ride height (metres), relative to standing height. Suction grows as the floor nears the road, then the
  // tunnels choke and the diffuser stalls. Stored as a table and read with bilinear interpolation.
  const NF = 25, NR = 25, HF = .10, HR = .15;
  function floorMap(gain, f0, r0) {
    const shape = (f, r) => { const a = 1 + gain * Math.exp(-(((f - .020) / .022) ** 2)) - .62 * sat((.011 - f) / .011) ** 1.4, b = 1 + gain * .8 * Math.exp(-(((r - .045) / .032) ** 2)) - .55 * sat((.020 - r) / .020) - .45 * sat((r - .095) / .06); return Math.max(.12, a * b * (1 - .5 * sat((f - .055) / .06))); };
    const T = new Float32Array(NF * NR), k = 1 / shape(f0, r0); for (let j = 0; j < NR; j++) for (let i = 0; i < NF; i++) T[j * NF + i] = shape(i / (NF - 1) * HF, j / (NR - 1) * HR) * k; return T;
  }
  function readMap(T, f, r) { const x = clamp(f / HF, 0, .9999) * (NF - 1), y = clamp(r / HR, 0, .9999) * (NR - 1), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, o = j * NF + i; return lerp(lerp(T[o], T[o + 1], a), lerp(T[o + NF], T[o + NF + 1], a), b); }
  const density = e => 1.225 * 288.15 / (273.15 + (e.temp === undefined ? 15 : e.temp)) * Math.exp(-(e.altitude || 0) / 8400);

  // ---- wake field ----------------------------------------------------------------
  // Every moving car writes where and when it passed each metre of track. A follower reads the disturbed air at its own wing and floor.
  const trails = new Map(); let clock = 0;
  function trail(id) { let t = trails.get(id); const n = R.stage.n; if (!t || t.u.length !== n) trails.set(id, t = { u: new Float32Array(n), at: new Float32Array(n).fill(-1e9), v: new Float32Array(n), last: -1 }); return t; }
  function pass(id, s, u, v) { const t = trail(id), n = R.stage.n, i = Math.floor(R.stage.wrap(s)); let k = t.last < 0 || R.stage.gap(i,t.last)<0 || R.stage.gap(i,t.last)>30 ? i : t.last; for (let q = 0; q < 32; q++) { t.u[k] = u; t.at[k] = clock; t.v[k] = v; if (k === i) break; k = (k + 1) % n; } t.last = i; }
  function wakeAt(me, s, u) {
    let w = 0; const i = Math.floor(R.stage.wrap(s)); for (const [id, t] of trails) {
      if (id === me) continue; const age = clock - t.at[i]; if (age < 0 || age > 2.2 || t.v[i] < 12) continue; const d = age * t.v[i], wide = .95 + d * .040, off = (u - t.u[i]) / wide; // the hole widens and fades with distance, and weakens at low speed
      w = Math.max(w, Math.exp(-d / 34) * Math.exp(-off * off * 1.1) * sat((t.v[i] - 12) / 30));
    } return w;
  }
  const wakeReset = () => { trails.clear(); clock = 0; }, tickWake = dt => { clock += dt; };

  // ---- tyres ---------------------------------------------------------------------
  // mu: peak grip; t: best temperature shift and window; heat: how fast it warms; wear; wet: grip kept on standing water; plane: speed where it floats (m/s)
  const TYRES = {
    soft: { name: 'Soft', mark: 'S', color: '#e8392c', mu: 1.035, dt: -6, win: .92, heat: 1.25, wear: 1.9, wet: .50, plane: 26 },
    medium: { name: 'Medium', mark: 'M', color: '#f2c230', mu: 1, dt: 0, win: 1, heat: 1, wear: 1, wet: .50, plane: 26 },
    hard: { name: 'Hard', mark: 'H', color: '#eceae2', mu: .965, dt: 9, win: 1.1, heat: .78, wear: .58, wet: .48, plane: 26 },
    inter: { name: 'Intermediate', mark: 'I', color: '#41b04e', mu: .87, dt: -30, win: 1.1, heat: 1.3, wear: 1.7, wet: .78, plane: 40 },
    wet: { name: 'Full wet', mark: 'W', color: '#3b82d6', mu: .82, dt: -40, win: 1.15, heat: 1.2, wear: 2.2, wet: .94, plane: 62 }
  };
  // ---- hybrid --------------------------------------------------------------------
  // deploy: share of motor power on the throttle; keep: charge the mode refuses to go below; lift: harvest with the throttle down
  const ERS = { harvest: { name: 'Harvest', deploy: 0, keep: 1, lift: .55 }, balanced: { name: 'Balanced', deploy: .55, keep: .30, lift: .20 }, attack: { name: 'Attack', deploy: 1, keep: .08, lift: 0 }, quali: { name: 'Qualifying', deploy: 1, keep: 0, lift: 0 } }, ERS_ORDER = ['harvest', 'balanced', 'attack', 'quali'];
  // ---- engine modes: power, fuel and heat against the normal race map -------------
  const MAPS = { quali: { name: 'Qualifying', pow: 1.025, fuel: 1.07, heat: 1.16 }, race: { name: 'Race', pow: 1, fuel: 1, heat: 1 }, save: { name: 'Fuel saving', pow: .90, fuel: .83, heat: .86 }, protect: { name: 'Engine protection', pow: .85, fuel: .90, heat: .68 } }, MAP_ORDER = ['protect', 'save', 'race', 'quali'];
  // ---- fictional regulations -------------------------------------------------------
  // allow: what the rulebook lets the car carry. Used when "Follow the rulebook" is on, and to lock setup items that the era fixes.
  const REGS = {
    classic: { name: 'Classic Formula', years: 'High-revving era', text: 'Naturally aspirated V10, 19,000 rpm, no battery and no moveable wings. Light, narrow and loud. Traction control is allowed, anti-lock brakes are not. Teams may change gear ratios.', abs: false, tc: true, drs: false, gears: true },
    hybrid: { name: 'Modern Hybrid Formula', years: 'Turbo hybrid era', text: 'Turbo V6 with a 120 kW motor on the rear axle. The rear flap (DRS) may open on straights, or only within one second of the car ahead if you choose that rule. No traction control or anti-lock brakes. Gear ratios are fixed for the season.', abs: false, tc: false, drs: true, gears: false },
    next: { name: 'Next-Generation Formula', years: 'Active aero era', text: 'Half the power is electric: a 350 kW motor that fades above 290 km/h unless you use the overtake button. Both wings flatten on straights and rise again for corners. No DRS, no traction control, no anti-lock brakes. Gear ratios are fixed.', abs: false, tc: false, drs: false, active: true, gears: false }
  };
  // seconds behind the last car that passed this metre of track
  function gapAhead(me, s) { let g = 99; const i = Math.floor(R.stage.wrap(s)); for (const [id, t] of trails) if (id !== me) { const a = clock - t.at[i]; if (a > 0 && a < g) g = a; } return g; }
  return { MAPS, MAP_ORDER, REGS, gapAhead, floorMap, readMap, density, pass, wakeAt, wakeReset, tickWake, TYRES, ERS, ERS_ORDER };
})();
