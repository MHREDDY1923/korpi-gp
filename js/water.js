'use strict';
// Lakes and the ford. Water is solved per pixel against the y = 0 plane, with planar reflections and wind ripples.
R.water = (() => {
  const { prog, quad, target } = GLX;
  function programs() {
    prog('water', null, `
#use frame hash fog shadow cloudsh brdf world
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uAux,uRefl; uniform vec4 uW[8]; uniform float uOn; uniform mat4 uRVP;
vec2 rip(vec2 p,float s,vec2 v){ vec4 n=textureLod(uN3,vec3(p*s+v*eye.w,.23+eye.w*.012),0.),m=textureLod(uN3,vec3(p*s+v*eye.w+vec2(.004,0.),.23+eye.w*.012),0.),k=textureLod(uN3,vec3(p*s+v*eye.w+vec2(0.,.004),.23+eye.w*.012),0.); return vec2(n.g-m.g,n.g-k.g)/.004; }
void main(){ vec3 rd=normalize(worldFromDepth(uv,.9999)-eye.xyz); if(rd.y>-1e-4||eye.y<.0) discard; float t=-eye.y/rd.y; vec3 p=eye.xyz+rd*t; if(max(abs(p.x),abs(p.z))>1022.) discard; vec4 ax=textureLod(uAux,uv,0.); float z=dot(rd,-vec3(V[0][2],V[1][2],V[2][2]))*t; if(z>ax.z*1.001+.01) discard;
  float bed=hSpl(p.xz); float dep=max(-bed,0.); vec3 q=eye.xyz+rd*(ax.z/max(dot(rd,-vec3(V[0][2],V[1][2],V[2][2])),.01)); float path=min(distance(p,q),dep/max(-rd.y,.06)+.02); 
  float far=smoothstep(400.,20.,t),calm=smoothstep(.0,1.2,dep); vec2 g=(rip(p.xz,.42,wind.xy*.05)*.0046+rip(p.xz,.115,wind.yx*vec2(-.02,.03))*.0045*calm+rip(p.xz,.021,wind.xy*.004)*.0024*calm)*mix(.22,1.,far)*fxA.y; 
  for(int i=0;i<8;i++){ vec2 d=p.xz-uW[i].xy; float r=length(d),a=uW[i].z,w=uW[i].w; if(w>0.) g+=d/max(r,.1)*cos((r-a*2.6)*7.)*exp(-abs(r-a*2.6)*1.6)*w*exp(-a*1.1); }
  vec3 N=normalize(vec3(g.x,1.,g.y)),Vv=-rd; float nv=max(dot(N,Vv),.02),F=.02+.98*pow(1.-nv,5.); vec3 Rf=reflect(rd,N); Rf.y=abs(Rf.y); vec3 sk=textureLod(uSkyLow,Rf,.6).rgb,rf=sk; if(uOn>.5){ vec4 rc=uRVP*vec4(p,1.); vec2 ru=rc.xy/rc.w*.5+.5+vec2(dot(N.xz,vec2(V[0][0],V[2][0]))*.42,-abs(dot(N.xz,vec2(V[0][2],V[2][2])))*.20)*mix(1.,.5,far); rf=textureLod(uRefl,clamp(ru,.002,.998),0.).rgb; }
  float sh=sunTap(p)*cloudShadow(p); vec3 H=normalize(sunDir.xyz+Vv); float rg=mix(.16,.055,far); vec3 sp=sunCol.rgb*sh*dGGX(sat(dot(N,H)),rg)*.25*F/max(nv,.1)*sat(sunDir.y*6.); 
  vec3 body=vec3(.020,.032,.022)*(sunCol.rgb*sunDir.y*sh*.6+SH[0].rgb*3.)/PI*2.2; float op=1.-exp(-path*1.15); vec3 c=rf*F+min(sp,vec3(40.))+body*op*(1.-F); float foam=smoothstep(.10,.0,dep)*smoothstep(.35,.7,textureLod(uN3,vec3(p.xz*.5+eye.w*.01,.6),0.).g)*.18; c+=foam*(sunCol.rgb*sunDir.y*sh+SH[0].rgb)/PI; float al=1.-(1.-op)*(1.-F)*(1.-foam); al*=smoothstep(0.,.035,dep+.01);
  float f=exp(-fogTau(eye.xyz,p)); c=c*f+fogColor(rd)*(1.-f)*al; o=vec4(c*smoothstep(0.,.02,dep+.008),al); }`);
  }
  const rings = new Float32Array(32); let ri = 0;
  function ripple(x, z, k) { rings.set([x, z, 0, k], ri * 4); ri = (ri + 1) % 8; }
  function planes(cam, v) {
    const S = R.stage, p = cam.pos, out = {}, f = cam.fwd, ax = p[0] + f[0] * 9, az = p[2] + f[2] * 9, r = S.onRoad(ax, az);
    if (R.env.puddles > 0 && r && r.d < 16) { const a = S.at(r.s - 3), b = S.at(r.s + 3), h = Math.hypot(b.x - a.x, b.z - a.z) || 1, g = (b.y - a.y) / h, n = V3.norm([-(b.x - a.x) / h * g, 1, -(b.z - a.z) / h * g]), c = S.at(r.s), y = S.heightAt(c.x, c.z) - .035; if (p[1] > y + .05) out.puddle = { n, d: -(n[0] * c.x + n[1] * y + n[2] * c.z) }; }
    if (p[1] > .05) for (const [x, z, rx, rz] of [[545, 585, 150, 98], [40, 40, 120, 80], [760, -420, 170, 210], [-620, 520, 230, 170], [150, 830, 210, 90]]) { const R0 = Math.max(rx, rz) * 1.15; if (Math.hypot(x - p[0], z - p[2]) < R0 + 420 && boxVisible(v.planes, x - R0, -.5, z - R0, x + R0, .5, z + R0)) { out.lake = true; break; } }
    return out;
  }
  function prepare(cam, v, dt) { for (let i = 0; i < 8; i++) { rings[i * 4 + 2] += dt; rings[i * 4 + 3] *= Math.exp(-dt * .9); } }
  function render(v, { T, lake, rvp, bindFwd, bindWorld }) {
    if (!planes({ pos: v.eye, fwd: v.fwd }, v).lake) return; const gl = GLX.gl; target(R.render.F.hdr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    bindWorld(bindFwd(GLX.progs.water.use())).set({ uW: rings, uOn: lake ? 1 : 0, uRVP: rvp }).tex('uAux', T.aux).tex('uRefl', T.lake); quad(); gl.disable(gl.BLEND);
  }
  return { programs, planes, render, prepare, ripple };
})();
