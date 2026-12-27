'use strict';
// Dust, spray, gravel, drifting leaves and motes. Soft particles are lit by the sun, its shadow map and the sky.
R.particles = (() => {
  const { prog, mesh, instances, draw, quad } = GLX, MAX = 560, HM = 640, r = rng(3);
  let soft = [], hard = [], sm, hm, fly, tripple = 0; const sd = new Float32Array(MAX * 12), hd = new Float32Array(HM * 12), acc = new Float32Array(16);
  const QV = 'vec2 q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);';
  const HFS = `
#use frame
in vec2 vT; in vec4 vC; in float vZ; layout(location=0) out vec4 o; uniform sampler2D uAux;
void main(){ float r2=dot(vT,vT); if(r2>1.) discard; if(vZ>textureLod(uAux,gl_FragCoord.xy*res.zw,0.).z+.02) discard; float a=vC.a*smoothstep(1.,.45,r2); o=vec4(vC.rgb*a,a); }`;
  function programs() {
    prog('soft', `
#use frame hash shadow cloudsh
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; out vec2 vT; out vec3 vL; flat out vec4 vI; flat out vec4 vJ; out float vZ;
void main(){ ${QV} vec3 rt=vec3(V[0][0],V[1][0],V[2][0]),up=vec3(V[0][1],V[1][1],V[2][1]),of=(rt*q.x+up*q.y)*i0.w,p=i0.xyz+of; vT=q; vI=i1; vJ=vec4(i0.w,i2.yzw); vec4 c=V*vec4(p,1.); vZ=-c.z; gl_Position=P*c;
  float sh=(sunTap(i0.xyz+of*.6)*.7+sunTap(i0.xyz)*.3)*(.4+.6*carTap(i0.xyz+of*.4))*cloudShadow(i0.xyz); float mu=dot(normalize(p-eye.xyz),sunDir.xyz),ph=.55+1.5*pow(sat(mu),6.)+.25*sat(-mu); vL=sunCol.rgb/PI*sh*ph*(dot(normalize(of),sunDir.xyz)*.35+.75)+shE(normalize(of+vec3(0.,i0.w*.8,0.)))*.95; }`, `
#use frame
in vec2 vT; in vec3 vL; flat in vec4 vI; flat in vec4 vJ; in float vZ; layout(location=0) out vec4 o; uniform sampler2D uAux; uniform sampler3D uNz; uniform vec2 uPx;
void main(){ float r2=dot(vT,vT); if(r2>1.) discard; float z=textureLod(uAux,gl_FragCoord.xy*uPx,0.).z,s=sat((z-vZ)/(vJ.x*.8+.05))*sat((vZ-.4)*1.1); if(s<=0.) discard; float c=cos(vJ.w),n0=sin(vJ.w); vec2 t=mat2(c,n0,-n0,c)*vT; vec4 n=textureLod(uNz,vec3(t*.16+vI.z*9.,vI.z*5.+vI.x*.22),0.),m=textureLod(uNz,vec3(t*.47+vI.z*3.,vI.x*.4),0.);
  float a=sat((1.-r2)*1.9-(1.-n.r)*1.35-(1.-m.g)*.55+.28)*vI.y*s; int k=int(vJ.y+.5); vec3 al=k==0?vec3(.42,.335,.235):k==1?vec3(.56,.57,.55):vec3(.30); vec3 cl=k==3?vec3(9.,3.2,.7)*(1.-vI.x)*4.:al*vL; o=vec4(cl*a,a); }`);
    prog('partcomp', null, `in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uP; void main(){ o=textureLod(uP,uv,0.); }`);
    prog('hard', `
#use frame hash shadow cloudsh
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; out vec2 vT; out vec4 vC; out float vZ;
void main(){ ${QV} vec3 p=i0.xyz,vd=normalize(p-eye.xyz),st=i1.xyz*.010; float L=length(st); vec3 ax=L>1e-4?st/L:vec3(0.,1.,0.),sd=normalize(cross(ax,vd)+1e-5); float px=distance(p,eye.xyz)*2./(P[1][1]*res.y),w=max(i0.w,px*.6); p+=sd*q.x*w+ax*q.y*(w+L*.5); vT=q; vec4 c=V*vec4(p,1.); vZ=-c.z; gl_Position=P*c; float sh=sunTap(i0.xyz)*cloudShadow(i0.xyz),mu=sat(dot(vd,sunDir.xyz));
  vec3 li=sunCol.rgb/PI*sh*(.55+(i1.w>.5?3.*pow(mu,8.):0.))+SH[0].rgb*1.1; vC=vec4(i2.rgb*li,i2.a*min(1.,w/(w+L*.35))*sq(min(1.,i0.w/w))); }`, HFS);
    prog('fly', `
#use frame hash shadow cloudsh world
uniform vec4 uF; out vec2 vT; out vec4 vC; out float vZ; // kind, box, time, size
void main(){ ${QV} int k=int(uF.x); vec3 h=h33(ivec3(gl_InstanceID,11,k)),g=h33(ivec3(gl_InstanceID,23,k)); float B=uF.y,t=uF.z; vec3 fw=-vec3(V[0][2],V[1][2],V[2][2]),v=k==0?vec3(wind.x*.35,-.02,wind.y*.35):vec3(wind.x*.8,-(.55+.35*g.x),wind.y*.8);
  vec3 p=h*B+v*t+vec3(sin(t*(.6+g.x)+g.y*6.),sin(t*.7+g.z*6.)*.3,cos(t*(.5+g.y)+g.x*6.))*(k==0?.35:.55),c0=eye.xyz+fw*B*.36; p=c0+mod(p-c0,B)-B*.5; vec4 ld=textureLod(uLand,wuv(p.xz),0.); float d=distance(p,eye.xyz),sh=sunTap(p)*cloudShadow(p),mu=sat(dot(normalize(p-eye.xyz),sunDir.xyz)),px=d*2./(P[1][1]*res.y),s=max(uF.w*(.6+g.z*.8),px*.55),cv=sq(min(1.,uF.w*(.6+g.z*.8)/s)),ed=smoothstep(.5,.40,max(abs(p.x-c0.x),max(abs(p.y-c0.y),abs(p.z-c0.z)))/B); vT=q; vec3 a=vec3(V[0][0],V[1][0],V[2][0]),b=vec3(V[0][1],V[1][1],V[2][1]);
  if(k==1){ float r1=t*(2.+3.*g.y)+g.x*6.,r2=t*(1.4+2.*g.z)+g.y*6.; a=vec3(cos(r1),sin(r1)*sin(r2),sin(r1)*cos(r2)); b=normalize(cross(a,vec3(sin(r2),cos(r2),.3))); vec3 n=cross(a,b); vC=vec4(mix(vec3(.62,.40,.035),vec3(.50,.20,.03),g.x*g.x)*(sunCol.rgb/PI*sh*(abs(dot(n,sunDir.xyz))*.7+.3+1.5*pow(mu,5.))+SH[0].rgb),cv*step(.22,ld.r)*ed); }
  else vC=vec4(vec3(.8,.72,.55)*sunCol.rgb/PI*sh*(.10+2.6*pow(mu,6.)),cv*ed); p+=(a*q.x+b*q.y*(k==1?.66:1.))*s; vec4 c=V*vec4(p,1.); vZ=-c.z; gl_Position=p.y<hBil(p.xz)?vec4(2.,2.,2.,1.):P*c; }`, HFS);
  }
  function init() { sm = mesh([]); sm.verts = 6; instances(sm, 4, 3, null, MAX * 12); hm = mesh([]); hm.verts = 6; instances(hm, 4, 3, null, HM * 12); fly = mesh([]); fly.verts = 6; }
  const puff = (p, v, size, grow, life, alpha, kind = 0) => { if (soft.length >= MAX) soft.shift(); soft.push({ p, v, size, grow, life, t: 0, a: alpha, kind, seed: r(), rot: r() * TAU, dr: r.range(-.5, .5) }); };
  const chip = (p, v, size, life, col, a = 1, kind = 0) => { if (hard.length >= HM) hard.shift(); hard.push({ p, v, size, life, t: 0, col, a, kind }); };
  const J = k => [r.range(-k, k), r.range(-k, k), r.range(-k, k)];
  function sparks(p, n, v) { for (let i = 0; i < n; i++) chip(p, V3.add(V3.mul(v, r.range(.3, .9)), [r.range(-3, 3), r.range(.5, 4), r.range(-3, 3)]), r.range(.004, .008), r.range(.25, .7), [9, 4.2, 1.1], 1); }
  function burst(p, n, power, col) { for (let i = 0; i < n; i++) chip(V3.add(p, J(.3)), V3.add(V3.mul(V3.norm([r.range(-1, 1), r.range(.2, 1.4), r.range(-1, 1)]), power * r.range(.3, 1)), V3.mul(R.car.vel, .25)), r.range(.004, .016), r.range(.6, 1.6), col, 1); for (let i = 0; i < n / 6; i++) puff(V3.add(p, J(.3)), V3.add(J(.8), [0, .6, 0]), .3, 1.6, 1.6, .3); }
  let vap = 0; function update(dt) {
    const c = R.car, S = R.stage, dry = lerp(1.15, .5, R.env.wet), wv = R.env.wind, wx = wv[0] * wv[2] * 1.5, wz = wv[1] * wv[2] * 1.5;
    if (c.visible) {
      const sp = Math.abs(c.speed), fw = c.fwd;
      c.wheels.forEach((w, i) => {
        if (!w.ground) return; const p = w.cp, sl = w.slip || 0, wet = w.wet || 0, ex = w.spin * .325 - c.speed, th = V3.mul(fw, -clamp(ex, -14, 14)), dv = V3.mul(c.vel, .26), rear = w.front ? .55 : 1;
        if (wet < .5) {
          acc[i] += dt * (w.surf ? (sat((sp - 4) / 24) * 9 + sat((sl - .8) / 7) * 21) * (w.surf > 1 ? 1.4 : .7) : sat((sl - 5) / 7) * 15) * rear; while (acc[i] > 1) { acc[i]--; puff(V3.add(p, [r.range(-.12, .12), r.range(.02, .18), r.range(-.12, .12)]), V3.add(V3.add(dv, V3.mul(th, .10)), [r.range(-.5, .5), r.range(.3, 1.1), r.range(-.5, .5)]), r.range(.16, .30), r.range(.65, 1.25), r.range(1.4, 3.2), .30 * dry * lerp(.55, 1, sat(sl / 6)), 0); }
          acc[4 + i] += dt * (w.surf ? sat((sl - 1.5) / 7) * 58 + sat((sp - 9) / 30) * 13 : 0) * rear; while (acc[4 + i] > 1) { acc[4 + i]--; const g = r.range(.10, .24), grass = w.surf && r() < .5; chip(V3.add(p, [r.range(-.1, .1), .03, r.range(-.1, .1)]), V3.add(V3.add(V3.mul(c.vel, r.range(.25, .8)), V3.mul(th, r.range(.1, .8))), [r.range(-1.3, 1.3), r.range(.6, 1.5 + sl * .42), r.range(-1.3, 1.3)]), r.range(.003, .0125), r.range(.5, 1.3), grass ? [.10, .14, .035] : [g * 1.12, g, g * .84]); }
        } else {
          const k = sat(sp / 14); acc[8 + i] += dt * k * (w.wet > .9 ? 130 : 85); while (acc[8 + i] > 1) { acc[8 + i]--; const sd = r.range(-1, 1); chip(V3.add(p, [r.range(-.12, .12), .05, r.range(-.12, .12)]), V3.add(V3.mul(c.vel, r.range(.35, .95)), [fw[2] * sd * sp * .20 + r.range(-.8, .8), r.range(.8, 1.4 + sp * .21), -fw[0] * sd * sp * .20 + r.range(-.8, .8)]), r.range(.004, .015), r.range(.5, 1.2), [.75, .76, .76], .75, 1); }
          acc[12 + i] += dt * k * 24; while (acc[12 + i] > 1) { acc[12 + i]--; puff(V3.add(p, [r.range(-.2, .2), .15, r.range(-.2, .2)]), V3.add(V3.mul(c.vel, r.range(.3, .7)), [r.range(-1.4, 1.4), r.range(.8, 2.6), r.range(-1.4, 1.4)]), r.range(.22, .4), r.range(1, 1.9), r.range(.5, 1.2), .30, 1); }
          tripple -= dt / 4; if (w.wet > .9 && tripple < 0 && p[1] < .3) { tripple = .1; R.water.ripple(p[0], p[2], .5); }
        }
      });
    }
    if (c.sim && c.sim.scrape > .15 && Math.abs(c.speed) > 15 && r() < dt * 40 * sat(c.sim.scrape)) sparks(V3.sub(c.pos, c.local([r.range(-.25, .25), c.COM[1] - .02, .9])), 3, c.vel); // plank on the road
    // vapour curling off the wing tips when the wings work hard
    if (c.visible && c.sim && !R.inside) { const v = Math.abs(c.speed), w = R.dynamics.CLASS[c.classId]; if (w && w.aero[0] > 1.5 && v > 48) { vap += dt * sat((v - 48) / 25) * 46 * (.35 + .65 * sat(Math.abs(c.yawRate || 0) * v / 26)); while (vap > 1) { vap--; const s = r() < .5 ? 1 : -1, o = V3.add(V3.sub(c.pos, c.local(c.COM)), c.local([s * (c.type === 'proto' || c.type === 'gt' ? .90 : .51), .93, -2.30])); puff(o, V3.mul(c.vel, .86), .022, .16, .34, .085, 0); } } }
    for (let i = soft.length - 1; i >= 0; i--) { const q = soft[i]; q.t += dt; if (q.t > q.life) { soft.splice(i, 1); continue; } const k = Math.exp(-dt * 1.9); q.v = [wx + (q.v[0] - wx) * k, (q.v[1] - .12) * k + .12, wz + (q.v[2] - wz) * k]; q.p = V3.mad(q.p, q.v, dt); q.size += q.grow * dt * Math.exp(-q.t * .55); q.rot += q.dr * dt; }
    for (let i = hard.length - 1; i >= 0; i--) { const q = hard[i]; q.t += dt; if (q.t > q.life) { hard.splice(i, 1); continue; } const k = Math.exp(-dt * .35); q.v = [q.v[0] * k, q.v[1] * k - 9.81 * dt, q.v[2] * k]; q.p = V3.mad(q.p, q.v, dt); if (q.v[1] < 0) { const h = Math.max(S.heightAt(q.p[0], q.p[2]), q.kind ? 0 : -9); if (q.p[1] < h + q.size) { if (q.kind || Math.abs(q.v[1]) < .7) { q.life = q.kind ? 0 : Math.min(q.life, q.t + .5); q.v = [0, 0, 0]; } else q.v = [q.v[0] * .5, -q.v[1] * .3, q.v[2] * .5]; q.p[1] = h + q.size; } } }
  }
  function render(v, { T, bindFwd }) {
    if (!soft.length) return false; const gl = GLX.gl, e = v.eye, f = v.fwd; for (const q of soft) q.d = (q.p[0] - e[0]) * f[0] + (q.p[1] - e[1]) * f[1] + (q.p[2] - e[2]) * f[2]; const L = soft.filter(q => q.d > -q.size && q.d < 160).sort((a, b) => b.d - a.d); if (!L.length) return false;
    L.forEach((q, i) => { const a = q.t / q.life; sd.set([...q.p, q.size, a, q.a * Math.min(1, q.t * 9) * (1 - a) * (1 - a * .4), q.seed, 0, 0, q.kind, 0, q.rot], i * 12); }); gl.bindBuffer(gl.ARRAY_BUFFER, sm.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sd, 0, L.length * 12);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); bindFwd(GLX.progs.soft.use()).set({ uPx: [1 / T.part.w, 1 / T.part.h] }).tex('uAux', T.aux).tex('uNz', R.sky.noise3); draw(sm, L.length); gl.disable(gl.BLEND); return true;
  }
  function composite(v, T) { const gl = GLX.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); GLX.progs.partcomp.use().tex('uP', T.part); quad(); gl.disable(gl.BLEND); }
  function solids(v, { T, bindFwd, bindWorld }) {
    const gl = GLX.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (hard.length) { hard.forEach((q, i) => hd.set([...q.p, q.size, ...q.v, q.kind, ...q.col, q.a * Math.min(1, (q.life - q.t) * 5)], i * 12)); gl.bindBuffer(gl.ARRAY_BUFFER, hm.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hd, 0, hard.length * 12); bindFwd(GLX.progs.hard.use()).tex('uAux', T.aux); draw(hm, hard.length); }
    const p = bindWorld(bindFwd(GLX.progs.fly.use())).tex('uAux', T.aux); p.set({ uF: [0, 9, R.env.time, .0021] }); draw(fly, 150); p.set({ uF: [1, 26, R.env.time, .026] }); draw(fly, 70); gl.disable(gl.BLEND);
  }
  return { programs, init, update, render, composite, solids, puff, burst, sparks, clear() { soft = []; hard = []; }, get count() { return [soft.length, hard.length]; } };
})();
