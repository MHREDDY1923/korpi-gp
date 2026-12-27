'use strict';
// Forest: modelled trees up close, baked multi-angle impostors further out, plus undergrowth cards and boulders.
R.veg = (() => {
  const { prog, chunk, tex, fbo, target, quad, mesh, instances, draw } = GLX, UP = [0, 1, 0];
  const LEAF = `
float leafLod(vec2 uv){ vec2 a=dFdx(uv*512.),b=dFdy(uv*512.); return max(0.,.5*log2(max(dot(a,a),dot(b,b)))); }`;
  const TREE_VS = `
#use frame hash
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aU; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1;
out vec3 vW; out vec3 vN; out vec4 vU; flat out vec4 vI; uniform mat4 uBVP;
void main(){ float c=cos(i0.w),s=sin(i0.w); vec3 p=aP.xyz*i1.x; p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s); vec3 n=vec3(aN.x*c+aN.z*s,aN.y,aN.z*c-aN.x*s); vW=p+i0.xyz;
#ifndef BAKE
  float t=eye.w,g=wind.z*(.7+.5*sin(t*.55+i0.x*.03+i0.z*.02)),h=p.y*.06; vec2 sw=wind.xy*(sin(t*1.1+i1.z*40.)*.35+.5)*g*h*h*.35; float f=aP.w*g; vec3 q=vW; vW.xz+=sw; vW+=vec3(sin(t*3.1+q.x*1.7+q.y),sin(t*3.7+q.z*1.9+q.x),cos(t*2.9+q.y*1.6))*f*.045;
#endif
  vN=n; vU=aU; vI=vec4(aN.w,i1.y,i1.z,i1.w);
#ifdef BAKE
  gl_Position=uBVP*vec4(vW,1.);
#else
  gl_Position=VP*vec4(vW,1.);
#endif
#ifdef DEPTH
  gl_Position.z=max(gl_Position.z,-gl_Position.w*.9999);
#endif
}`;
  const TREE_FS = `
#use frame hash
#ifdef BAKE
layout(location=0) out vec4 bA; layout(location=1) out vec4 bN;
void writeG(vec3 al,float ao,vec3 N,float r,float m,float sss,float c,float e,float id){ bA=vec4(sqrt(sat(al)),1.); bN=vec4(N*.5+.5,ao); }
#else
#use gbuf
#endif
in vec3 vW; in vec3 vN; in vec4 vU; flat in vec4 vI; uniform sampler2DArray uFA,uFN,uMA,uMN;
${LEAF}
void main(){ float L=vI.x; 
#ifndef BAKE
  if(vI.w<.999&&ign(gl_FragCoord.xy+jit.z*3.7)>vI.w) discard;
#endif
  if(L<-.5){
#ifndef DEPTH
    vec3 g=vec3(vU.xy,-L-1.); vec4 a=texture(uMA,g),n=texture(uMN,g); vec3 N=normalize(vN),T=normalize(cross(UPV,N)),B=cross(N,T); vec2 q=n.xy*2.-1.; vec3 M=normalize(T*q.x+B*q.y+N*.75); vec3 al=a.rgb*a.rgb; if(L<-6.5&&L>-7.5) al=mix(al,al*vec3(1.9,1.25,.80),smoothstep(.35,.6,vU.w)); float ms=smoothstep(.35,.0,vU.w)*sat(N.z*.7+.4)*a.a; al=mix(al,vec3(.05,.075,.018),ms*.75); writeG(al,n.a*vU.z,M,n.b,0.,0.,0.,0.,1.);
#endif
    return; }
  vec3 g=vec3(vU.xy,L); vec4 a=texture(uFA,g); float lod=leafLod(vU.xy);
#ifdef BAKE
  if(a.a<.42) discard;
#elif defined(DEPTH)
  if(a.a*(1.+lod*.22)<.40) discard;
#else
  if(a.a*(1.+lod*.22)<.26+.34*ign(gl_FragCoord.xy+jit.z*5.3)) discard;
#endif
#ifndef DEPTH
  vec4 n=texture(uFN,g); vec3 dx=dFdx(vW),dy=dFdy(vW); vec2 ux=dFdx(vU.xy),uy=dFdy(vU.xy); vec3 T=normalize(dx*uy.y-dy*ux.y+1e-6),B=normalize(dy*ux.x-dx*uy.x+1e-6); vec2 q=(n.xy*2.-1.); vec3 N=normalize(vN);
#ifndef BAKE
  q*=fxA.y;
#endif
  N=normalize(N+(T*q.x+B*q.y)*.75); vec3 al=a.rgb*a.rgb; al*=mix(.72,1.28,fract(vU.w*7.3+vI.y));
  if(L>2.5&&L<4.5) al=mix(al,al.g*vec3(2.5,1.75,.20),smoothstep(.62,.95,vI.y)); else al*=mix(vec3(.86,.94,.95),vec3(1.16,1.06,.86),vI.y);
  writeG(al,n.a*vU.z,N,.58,0.,n.b*(L<2.5?.42:.85),0.,0.,2.);
#endif
}`.replace(/UPV/g, 'vec3(0.,1.,0.)');

  const IMP_VS = `
#use frame hash
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; uniform vec4 uDim[8]; uniform vec4 uI; // near cut, fade band, shadow, thinning gain
out vec3 vW; out vec2 vT; flat out vec4 vI; flat out vec4 vR;
void main(){ int v=int(i1.w+.5); vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:0.); vec3 o=i0.xyz; float d=distance(o.xz,lod.xz); vec2 dir=uI.z>.5?normalize(sunDir.xz):normalize(eye.xz-o.xz+1e-3);
  float near=uI.x>0.?sat((d-uI.x)/uI.y):1.; if(fract(i1.z*7.13)>mix(1.,.5,sat((d-260.)/700.))) near=0.; float sc=i1.x*(1.+uI.w*smoothstep(260.,900.,d)); float w=uDim[v].x*sc,h=uDim[v].y*sc; vec3 rt=vec3(dir.y,0.,-dir.x); vW=o+rt*c.x*w+vec3(0.,c.y*h,0.)+vec3(wind.x,0.,wind.y)*c.y*h*.004*sin(eye.w*1.1+i1.z*40.)*wind.z; if(uI.z<.5) vW+=vec3(dir.x,0.,dir.y)*w*.35; 
  vT=vec2(c.x*.5+.5,c.y); float a=atan(dir.x,dir.y)-i0.w; vI=vec4(float(v),fract(a/TAU)*8.,near,i1.y); vR=vec4(cos(i0.w),sin(i0.w),i1.z,h); gl_Position=near<=0.?vec4(2.,2.,2.,1.):VP*vec4(vW,1.);
#ifdef DEPTH
  gl_Position.z=max(gl_Position.z,-gl_Position.w*.9999);
#endif
}`;
  const IMP_FS = `
#use frame hash gbuf
in vec3 vW; in vec2 vT; flat in vec4 vI; flat in vec4 vR; uniform sampler2DArray uIA,uIN;
void main(){
#ifdef FWD
  if(dot(clip.xyz,vW)+clip.w<0.) discard; float ns=ign(gl_FragCoord.xy);
#else
  float ns=ign(gl_FragCoord.xy+jit.z*4.1);
#endif
  if(vI.z<.999&&fract(ns*7.+.31)>vI.z) discard; float f=mod(floor(vI.y+ns),8.); vec2 cell=vec2(mod(f,4.),floor(f/4.)); vec2 uv=(cell+clamp(vT,.004,.996))/vec2(4.,2.); vec2 q=vT*vec2(192.,384.),a0=dFdx(q),b0=dFdy(q); float ld=max(0.,.5*log2(max(dot(a0,a0),dot(b0,b0)))); vec4 a=textureLod(uIA,vec3(uv,vI.x),min(ld,5.)*.85);
#ifdef DEPTH
  if(a.a<.34) discard;
#else
  if(a.a*(1.+ld*.28)<.24+.36*ns) discard; vec4 n=textureLod(uIN,vec3(uv,vI.x),min(ld,5.)); vec3 N=normalize(n.xyz*2.-1.+1e-3); N=vec3(N.x*vR.x+N.z*vR.y,N.y,N.z*vR.x-N.x*vR.y); vec3 al=a.rgb*a.rgb; float br=step(4.5,vI.x); al=mix(al*mix(vec3(.86,.94,.95),vec3(1.16,1.06,.86),vI.w),mix(al,al.g*vec3(2.5,1.75,.20),smoothstep(.62,.95,vI.w)*step(al.b,al.g*.8)),br);
#ifdef FWD
  gWP=vW;
#endif
  writeG(al,n.a,normalize(N+vec3(0.,.12,0.)),.65,0.,.62,0.,0.,2.);
#endif
}`;

  const CARD_VS = `
#use frame hash
layout(location=0) in vec4 aP; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; out vec3 vW; out vec3 vN; out vec4 vU; flat out vec4 vI;
void main(){ float c=cos(i0.w),s=sin(i0.w); float d=distance(i0.xyz,lod.xyz),fade=1.-smoothstep(52.,70.,d); vec2 xz=aP.xy*i1.x; vec3 p=vec3(xz.x*c+xz.y*s,aP.z*i1.x*(.7+.3*fade),xz.y*c-xz.x*s); float g=wind.z*(.7+.5*sin(eye.w*.55+i0.x*.03)); p.xz+=wind.xy*aP.z*aP.z*g*(.10+.10*sin(eye.w*2.3+i1.z*30.+i0.x)); vW=p+i0.xyz; vN=normalize(vec3(p.x,.9,p.z)); vU=vec4(aP.w,aP.z,mix(.38,1.,aP.z),i1.z); vI=vec4(i1.w,i1.y,i1.z,fade); gl_Position=fade<=0.?vec4(2.,2.,2.,1.):VP*vec4(vW,1.); }`;

  const ROCK_VS = `
#use frame
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; out vec3 vW; out vec3 vN; out vec3 vL;
void main(){ float c=cos(i0.w),s=sin(i0.w); vec3 p=aP*vec3(1.,i1.y,1.)*i1.x,n=aN/vec3(1.,i1.y,1.); vL=p+i1.z*17.; vW=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s)+i0.xyz; vN=vec3(n.x*c+n.z*s,n.y,n.z*c-n.x*s); gl_Position=VP*vec4(vW,1.); }`;
  const ROCK_FS = `
#use frame gbuf
in vec3 vW; in vec3 vN; in vec3 vL; uniform sampler2DArray uMA,uMN;
void main(){
#ifndef DEPTH
  vec3 N=normalize(vN),w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z; vec3 q=vL*.42; vec4 ax=texture(uMA,vec3(q.zy,4.)),ay=texture(uMA,vec3(q.xz,4.)),az=texture(uMA,vec3(q.xy,4.)),nx=texture(uMN,vec3(q.zy,4.)),ny=texture(uMN,vec3(q.xz,4.)),nz=texture(uMN,vec3(q.xy,4.)); vec4 a=ax*w.x+ay*w.y+az*w.z,n=nx*w.x+ny*w.y+nz*w.z; vec3 g=vec3(0.,nx.y*2.-1.,nx.x*2.-1.)*w.x+vec3(ny.x*2.-1.,0.,ny.y*2.-1.)*w.y+vec3(nz.xy*2.-1.,0.)*w.z; vec3 al=a.rgb*a.rgb; float ms=smoothstep(.45,.85,N.y+a.a*.4-.2); al=mix(al,vec3(.075,.095,.024)*(.6+a.a),ms*.8);
#ifdef FWD
  gWP=vW;
#endif
  writeG(al,n.a,normalize(N+g*.9),n.b,0.,ms*.15,0.,0.,1.);
#endif
}`;

  function programs() {
    prog('treeG', TREE_VS, TREE_FS); prog('treeD', TREE_VS, TREE_FS, ['DEPTH']); prog('treeB', TREE_VS, TREE_FS, ['BAKE']);
    prog('impG', IMP_VS, IMP_FS); prog('impF', IMP_VS, IMP_FS, ['FWD']); prog('impD', IMP_VS, IMP_FS, ['DEPTH']);
    prog('cardG', CARD_VS, TREE_FS); prog('rockG', ROCK_VS, ROCK_FS); prog('rockD', ROCK_VS, ROCK_FS, ['DEPTH']);
    prog('impfin', null, `
in vec2 uv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; uniform sampler2D uA,uN;
void main(){ vec4 a=textureLod(uA,uv,1.); vec3 c=a.rgb,n=vec3(.5,.8,.5); float ao=.6; for(int i=1;i<8;i++){ vec4 q=textureLod(uA,uv,float(i)); if(q.a>.04){ vec4 m=textureLod(uN,uv,float(i)); c=q.rgb/q.a; n=m.rgb/q.a; ao=m.a/q.a; break; } } oA=vec4(c,a.a); oN=vec4(n,ao); }`);
  }

  // ---- tree modelling --------------------------------------------------------
  const F = R.textures.FOL, M = R.textures.MAT;
  class Geo {
    constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
    v(p, fl, n, layer, u, v, ao, t) { this.p.push(p[0], p[1], p[2], fl); this.n.push(n[0], n[1], n[2], layer); this.u.push(u, v, ao, t); return this.p.length / 4 - 1; }
    tube(path, sides, layer, ao, vscale = .8) {
      const rows = path.map((q, k) => { const a = path[Math.max(k - 1, 0)], b = path[Math.min(k + 1, path.length - 1)], d = V3.norm(V3.sub(b.p, a.p)), s = V3.norm(V3.cross(Math.abs(d[1]) > .9 ? [1, 0, 0] : UP, d)), t = V3.cross(d, s), row = []; for (let i = 0; i <= sides; i++) { const an = i / sides * TAU, n = V3.add(V3.mul(s, Math.cos(an)), V3.mul(t, Math.sin(an))); row.push(this.v(V3.mad(q.p, n, q.r), 0, n, layer, i / sides * Math.max(1, Math.round(q.r0 * 5.2)), q.l * vscale, ao, q.t)); } return row; });
      for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < sides; i++) this.i.push(rows[k][i], rows[k][i + 1], rows[k + 1][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]);
    }
    card(o, dir, right, len, wid, droop, segs, layer, flut, ao, ctr, tint) {
      let pv; for (let k = 0; k <= segs; k++) { const t = k / segs, c = V3.add(V3.mad(o, dir, len * t), [0, -droop * len * t * t, 0]), row = []; for (const sd of [-1, 1]) { const p = V3.mad(c, right, sd * wid / 2), n = V3.norm(V3.add(V3.norm([p[0] - ctr[0], (p[1] - ctr[1]) * .55, p[2] - ctr[2]]), [0, .35, 0])); row.push(this.v(p, flut * t, n, layer, sd * .5 + .5, t, lerp(ao, 1, t * t * .8 + .1), tint)); } if (pv) this.i.push(pv[0], pv[1], row[0], pv[1], row[1], row[0]); pv = row; }
    }
    build() { const m = mesh([[0, 4, new Float32Array(this.p)], [1, 4, new Float32Array(this.n)], [2, 4, new Float32Array(this.u)]], new Uint32Array(this.i)); return m; }
  }
  const trunk = (g, H, r0, bendx, bendz, layer, sides, segs, top = .12) => { const path = []; let l = 0; for (let k = 0; k <= segs; k++) { const t = Math.pow(k / segs, 1.25), y = t * H, fl = k === 0 ? 1.55 : 1; path.push({ p: [bendx * t * t * H, y - (k === 0 ? .25 : 0), bendz * t * t * H], r: lerp(r0, r0 * top, Math.pow(t, .85)) * fl, r0, l: y, t }); } g.tube(path, sides, layer, .85); return y => { const t = y / H; return [bendx * t * t * H, y, bendz * t * t * H]; }; };

  function spruce(seed, lod) {
    const r = rng(seed), g = new Geo(), H = 17 + r() * 3, at = trunk(g, H, .17, r.range(-.01, .01), r.range(-.01, .01), -1 - M.PINE, lod ? 4 : 7, lod ? 2 : 6), n = lod ? 54 : 132, R0 = r.range(1.9, 2.5); let a = r() * TAU;
    for (let i = 0; i < n; i++) { const t = Math.pow((i + .5) / n, .88), y = lerp(.9, H * .985, t); a += 2.39996 + r.range(-.3, .3); const L = (R0 * Math.pow(1 - t, .74) + .30) * r.range(.80, 1.14), el = lerp(-.10, .62, t * t), d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)], rt = V3.norm(V3.cross(UP, d)), o = at(y), W = (L * .44 + .22) * (lod ? 1.6 : 1), dr = lerp(.40, .04, t), ao = lerp(.40, .8, t), roll = r.range(-.35, .35), rr = V3.norm(V3.add(V3.mul(rt, Math.cos(roll)), V3.mul(V3.cross(d, rt), Math.sin(roll)))), c = at(Math.max(y - 1.2, 0)), ly = r() < .5 ? F.SPRUCE : F.SPRUCE2, vt = V3.norm(V3.cross(d, rt));
      g.card(o, d, rr, L, W, dr, lod || t > .6 ? 1 : 2, ly, .5, ao, c, r()); if (!lod || i % 2) g.card(V3.add(o, [0, -.05, 0]), d, vt, L * .96, W * .85, dr, 1, F.SPRUCE2, .5, ao * .9, c, r()); }
    return { g, H: H + .4, W: R0 + .6 };
  }
  function pine(seed, lod) {
    const r = rng(seed), g = new Geo(), H = 17.5 + r() * 3, bx = r.range(-.05, .05), bz = r.range(-.05, .05), at = trunk(g, H * .97, .185, bx, bz, -1 - M.PINE, lod ? 4 : 8, lod ? 3 : 8, .2), n = lod ? 20 : 46; let a = r() * TAU;
    const ctr = at(H * .74); for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = lerp(H * .50, H * .97, t); a += 2.39996 + r.range(-.4, .4); const L = 2.7 * Math.sqrt(Math.max(.05, 1 - Math.pow(Math.abs(t * 1.5 - .62), 2))) * r.range(.55, 1.05), el = lerp(.10, .85, t), d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)], o = at(y), e = V3.mad(o, d, L * .72), rt = V3.norm(V3.cross(UP, d)); if (!lod && i % 2) g.tube([{ p: o, r: .05, r0: .05, l: 0, t: .7 }, { p: V3.mad(o, d, L * .85), r: .016, r0: .05, l: L, t: .9 }], 3, -1 - M.PINE, .7);
      const S = r.range(.95, 1.55) * (lod ? 1.55 : 1); for (let k = 0; k < (lod ? 2 : 3); k++) { const an = k * Math.PI / (lod ? 2 : 3) + r(), rr = V3.norm(V3.add(V3.mul(rt, Math.cos(an)), V3.mul(V3.norm(V3.cross(d, rt)), Math.sin(an)))); g.card(V3.mad(e, d, -S * .42), V3.norm(V3.add(d, [0, .25, 0])), rr, S, S * .92, .06, 1, F.PINE, .45, .62, ctr, r()); } }
    for (let i = 0; i < (lod ? 0 : 5); i++) { const y = H * r.range(.24, .48), an = r() * TAU, o = at(y), L = r.range(.4, 1.1); g.tube([{ p: o, r: .025, r0: .05, l: 0, t: .3 }, { p: V3.add(o, [Math.sin(an) * L, -.1, Math.cos(an) * L]), r: .008, r0: .05, l: L, t: .3 }], 3, -1 - M.PINE, .7); }
    return { g, H: H + .8, W: 3.4 };
  }
  function birch(seed, lod) {
    const r = rng(seed), g = new Geo(), H = 14 + r() * 3.5, bx = r.range(-.09, .09), bz = r.range(-.09, .09), at = trunk(g, H * .96, .115, bx, bz, -1 - M.BIRCH, lod ? 4 : 7, lod ? 3 : 8, .14), n = lod ? 44 : 92, ctr = at(H * .62); let a = r() * TAU;
    if (!lod) for (let i = 0; i < 13; i++) { const y = H * lerp(.24, .86, i / 13), an = i * 2.4 + r(), o = at(y), L = 2.0 * (1 - i / 17) * r.range(.7, 1.1); g.tube([{ p: o, r: .032 * (1 - i / 20), r0: .05, l: 0, t: .6 }, { p: V3.add(o, [Math.sin(an) * L * .6, L * .62, Math.cos(an) * L * .6]), r: .017, r0: .05, l: L * .6, t: .6 }, { p: V3.add(o, [Math.sin(an) * L, L * .85, Math.cos(an) * L]), r: .006, r0: .05, l: L, t: .6 }], 3, -1 - M.BIRCH, .75); }
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = lerp(H * .24, H * .99, Math.pow(t, .9)); a += 2.39996 + r.range(-.5, .5); const rad = 2.35 * Math.pow(Math.sin(Math.PI * Math.pow(sat((y / H - .16) / .86), .72)), .8) * Math.sqrt(r.range(.12, 1)), o0 = at(y), o = [o0[0] + Math.sin(a) * rad, y + .3, o0[2] + Math.cos(a) * rad], hang = r.range(-1.25, .15), d = [Math.sin(a) * Math.cos(hang), Math.sin(hang), Math.cos(a) * Math.cos(hang)], rt = V3.norm(V3.cross(UP, d)), an = r.range(-1.2, 1.2), rr = V3.norm(V3.add(V3.mul(rt, Math.cos(an)), V3.mul(V3.norm(V3.cross(d, rt)), Math.sin(an)))), S = r.range(1.15, 1.85) * (lod ? 1.40 : 1);
      g.card(o, d, rr, S, S * .82, .22, lod ? 1 : 2, r() < .5 ? F.BIRCH : F.BIRCH2, 1, lerp(.55, .85, rad / 2.4), ctr, r()); }
    return { g, H: H + .6, W: 3.5 };
  }
  const SPEC = [s => l => spruce(11, l), s => l => spruce(12, l), s => l => spruce(13, l), s => l => pine(21, l), s => l => pine(22, l), s => l => birch(31, l), s => l => birch(32, l), s => l => birch(33, l)];

  let lods = [], dims = new Float32Array(32), nearBuf, nearData = new Float32Array(3000 * 8), bins = [], impMesh, IA, IN, blocks = [], card, cardInst, rocks = [], rockBuf, rockData, NEAR = 46;
  const ident = new Float32Array([0, 0, 0, 0, 1, .4, 0, 1]);
  const mats = p => p.tex('uFA', R.textures.FA).tex('uFN', R.textures.FN).tex('uMA', R.textures.A).tex('uMN', R.textures.N);

  async function init(tick) {
    const gl = GLX.gl; nearBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nearBuf); gl.bufferData(gl.ARRAY_BUFFER, nearData.byteLength, gl.DYNAMIC_DRAW);
    const variants = SPEC.map(s => [0, 1].map(l => s()(l))); variants.forEach((v, i) => { dims[i * 4] = v[0].W; dims[i * 4 + 1] = v[0].H; });
    // bake impostors: eight viewing angles per variant
    const one = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, one); gl.bufferData(gl.ARRAY_BUFFER, ident, gl.STATIC_DRAW);
    const Z = 768, wA = tex({ w: Z * 2, h: Z * 2, fmt: 'rgba8', mips: 8 }), wN = tex({ w: Z * 2, h: Z * 2, fmt: 'rgba8', mips: 8 }), wD = tex({ w: Z * 2, h: Z * 2, fmt: 'd24', filter: 'n' }), FB = fbo([wA, wN], wD);
    IA = tex({ w: Z, h: Z, d: 8, type: 'array', fmt: 'rgba8', mips: 6 }); IN = tex({ w: Z, h: Z, d: 8, type: 'array', fmt: 'rgba8', mips: 6 });
    for (let i = 0; i < 8; i++) {
      lods[i] = variants[i].map(v => v.g.build()); const m = lods[i][0]; instances(m, 4, 2, one);
      target(FB); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const p = mats(GLX.progs.treeB.use()), W = dims[i * 4], H = dims[i * 4 + 1];
      for (let f = 0; f < 8; f++) { const a = f / 8 * TAU, dir = [Math.sin(a), 0, Math.cos(a)], V = M4.look([dir[0] * 30, H / 2, dir[2] * 30], V3.mul(dir, -1), UP), P = M4.ortho(W, H / 2, 1, 60); gl.viewport((f % 4) * Z / 2, (f >> 2) * Z, Z / 2, Z); p.set({ uBVP: M4.mul(P, V) }); draw(m, 1); }
      gl.disable(gl.DEPTH_TEST); GLX.mips(wA); GLX.mips(wN); const G = fbo([{ t: IA, layer: i }, { t: IN, layer: i }]); target(G); GLX.progs.impfin.use().tex('uA', wA).tex('uN', wN); quad(); GLX.freeFbo(G); await tick();
      lods[i].forEach(q => instances(q, 4, 2, nearBuf));
    }
    GLX.mips(IA); GLX.mips(IN); [wA, wN, wD].forEach(GLX.free); GLX.freeFbo(FB);
    // static instance streams, grouped by block
    const S = R.stage, r = rng(9), T = [], U = []; blocks = [];
    // blocks follow a Hilbert curve, so neighbours sit together in the buffer and can share one draw call
    const hil = (x, y) => { let d = 0; for (let s = 16; s > 0; s >>= 1) { const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = 31 - x; y = 31 - y; } [x, y] = [y, x]; } } return d; }, ord = S.blocks.map((_, k) => k).sort((a, b) => hil(a % 32, a >> 5) - hil(b % 32, b >> 5));
    ord.forEach(k => { const b = S.blocks[k]; for (let i = b.t.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b.t[i], b.t[j]] = [b.t[j], b.t[i]]; } let lo = 1e9, hi = -1e9; const o = { t0: T.length / 8, tn: b.t.length, u0: U.length / 8, un: b.u.length, x: k % S.CC * S.CH - S.HALF, z: Math.floor(k / S.CC) * S.CH - S.HALF, list: b.t }; for (const q of b.t) { T.push(...q); lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1] + 24); } for (const q of b.u) { U.push(...q); lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1] + 2); } o.lo = lo; o.hi = hi; if (o.tn || o.un) blocks.push(o); });
    const sb = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return b; };
    impMesh = mesh([]); impMesh.verts = 6; instances(impMesh, 4, 2, sb(T));
    const cp = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, c = Math.cos(a) * .5, s = Math.sin(a) * .5; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) cp.push(c * x, s * x, y, x * .5 + .5); } card = mesh([[0, 4, new Float32Array(cp)]]); instances(card, 4, 2, sb(U));
    boulders();
  }
  function boulders() {
    const gl = GLX.gl, S = R.stage; rockData = new Float32Array(S.rocks.length * 8); rockBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, rockBuf); gl.bufferData(gl.ARRAY_BUFFER, rockData.byteLength, gl.DYNAMIC_DRAW);
    for (let v = 0; v < 4; v++) { // subdivided cube cut by random planes, then roughened
      const r = rng(70 + v), n = 12, P = [], I = [], cuts = Array.from({ length: 11 }, () => { const a = r() * TAU, z = r.range(-.6, 1), s = Math.sqrt(1 - z * z); return [[Math.cos(a) * s, z, Math.sin(a) * s], r.range(.58, .92)]; });
      const f = d => { let R0 = 1.05; for (const [q, o] of cuts) { const c = V3.dot(d, q); if (c > .05) R0 = Math.min(R0, o / c); } return R0 + Noise.n2(d[0] * 2.3 + v * 7 + d[1], d[2] * 2.3 - d[1] * 1.7) * .13 + Noise.n2(d[0] * 6 + d[1] * 3, d[2] * 6 + v) * .045; };
      for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const b = P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const q = [0, 0, 0]; q[ax] = sg; q[(ax + 1) % 3] = (i / n * 2 - 1) * sg; q[(ax + 2) % 3] = j / n * 2 - 1; const d = V3.norm(q.map(x => Math.tan(x * Math.PI / 4))); P.push(...V3.mul(d, f(d))); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } }
      const Nn = new Float32Array(P.length), e = .02; for (let i = 0; i < P.length; i += 3) { const d = V3.norm([P[i], P[i + 1], P[i + 2]]), t = V3.norm(V3.cross(Math.abs(d[1]) > .9 ? [1, 0, 0] : UP, d)), b = V3.cross(d, t), at = q => { const u = V3.norm(q); return V3.mul(u, f(u)); }, a = V3.sub(at(V3.mad(d, t, e)), at(V3.mad(d, t, -e))), c = V3.sub(at(V3.mad(d, b, e)), at(V3.mad(d, b, -e))), m = V3.norm(V3.cross(a, c)); Nn[i] = m[0]; Nn[i + 1] = m[1]; Nn[i + 2] = m[2]; }
      const m = mesh([[0, 3, new Float32Array(P)], [1, 3, Nn]], new Uint16Array(I)); instances(m, 4, 2, rockBuf); rocks.push({ m, list: S.rocks.filter(q => q[7] === v), n: 0, o: 0 });
    }
  }

  // Sort nearby trees into variant / detail bins once per frame.
  function prepare(cam) {
    const gl = GLX.gl, [ex, ey, ez] = cam.pos, B = Array.from({ length: 16 }, () => []), D0 = 19 * (1 + R.cfg.lodBias), D1 = NEAR = 46 * (1 + R.cfg.lodBias), f = V3.norm([cam.fwd[0], 0, cam.fwd[2]]);
    for (const b of blocks) { if (!b.tn || ex < b.x - D1 || ex > b.x + 64 + D1 || ez < b.z - D1 || ez > b.z + 64 + D1) continue; for (const t of b.list) { const dx = t[0] - ex, dz = t[2] - ez, d = Math.hypot(dx, dz); if (d > D1) continue; const l = d < D0 ? 0 : 1; if (dx * f[0] + dz * f[2] < -6 && d > 26) continue; B[t[7] * 2 + l].push([t, sat((D1 - d) / 7)]); } }
    let n = 0; bins = []; for (let k = 0; k < 16; k++) { const o = n; for (const [t, fade] of B[k]) { if (n >= 2990) break; nearData.set(t, n * 8); nearData[n * 8 + 7] = fade; n++; } if (n > o) bins.push([k >> 1, k & 1, o, n - o]); }
    gl.bindBuffer(gl.ARRAY_BUFFER, nearBuf); if (n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, nearData, 0, n * 8);
    let o = 0; for (const r of rocks) { r.o = o; for (const q of r.list) if (Math.hypot(q[0] - ex, q[2] - ez) < 60 + q[4] * 130) { rockData.set(q, o * 8); o++; } r.n = o - r.o; } gl.bindBuffer(gl.ARRAY_BUFFER, rockBuf); if (o) gl.bufferSubData(gl.ARRAY_BUFFER, 0, rockData, 0, o * 8);
  }
  function render(kind, v) {
    const P = GLX.progs, sh = kind === 'shadow', g = kind === 'g'; let near = 0;
    if (g) { mats(P.treeG.use()); for (const [s, l, o, n] of bins) draw(lods[s][l], n, o); near = NEAR; }
    else if (sh && v.casc === 0) { mats(P.treeD.use()); for (const [s, l, o, n] of bins) if (!l) draw(lods[s][1], n, o); near = 19 * (1 + R.cfg.lodBias) + 7; }
    if (g || sh && v.casc < 2) { const p = P[g ? 'rockG' : 'rockD'].use().tex('uMA', R.textures.A).tex('uMN', R.textures.N); for (const r of rocks) if (r.n) draw(r.m, r.n, r.o); }
    const [ex, , ez] = R.camera, far = v.far || 1e9, vis = blocks.filter(b => { const dx = Math.max(b.x - ex, 0, ex - b.x - 64), dz = Math.max(b.z - ez, 0, ez - b.z - 64); b.d = Math.hypot(dx, dz); return b.d < far && boxVisible(v.planes, b.x - 4, b.lo - 1, b.z - 4, b.x + 68, b.hi, b.z + 68) && !(g && R.props.hidden(b.x - 4, b.z - 4, b.x + 68, b.z + 68, b.hi)); });
    if (g) { const p = P.cardG.use().tex('uFA', R.textures.FA).tex('uFN', R.textures.FN).tex('uMA', R.textures.A).tex('uMN', R.textures.N); for (const b of vis) if (b.un && b.d < 70) draw(card, b.un, b.u0); }
    const p = P[g ? 'impG' : sh ? 'impD' : 'impF'].use().tex('uIA', IA).tex('uIN', IN).set({ uDim: dims, uI: [near ? near - 7 : 0, 7, sh ? 1 : 0, .30] }); if (!g && !sh) R.render.bindFwd(p);
    const CUT = g ? 130 : 0, close = [], away = []; for (const b of vis) { if (!b.tn || near && Math.hypot(Math.max(Math.abs(b.x - ex), Math.abs(b.x + 64 - ex)), Math.max(Math.abs(b.z - ez), Math.abs(b.z + 64 - ez))) < near - 7) continue; b.d < CUT ? close.push(b) : away.push(b); }
    close.sort((a, b) => a.d - b.d); for (const b of close) draw(impMesh, b.tn, b.t0); let s0 = -1, s1 = 0; for (const b of away) { if (s0 >= 0 && b.t0 - s1 < 130) { s1 = b.t0 + b.tn; continue; } if (s0 >= 0) draw(impMesh, s1 - s0, s0); s0 = b.t0; s1 = b.t0 + b.tn; } if (s0 >= 0) draw(impMesh, s1 - s0, s0);
  }
  return { programs, init, prepare, render, get blocks() { return blocks; }, Geo };
})();

// ---- grass --------------------------------------------------------------------
// Blades live in repeating tiles; the vertex shader plants them on the terrain and hides them where nothing should grow.
R.grass = (() => {
  const { prog, mesh, instances, draw } = GLX, T = 6, tiles = new Float32Array(1200 * 4); let near, mid, buf, n0 = 0, n1 = 0;
  const VS = `
#use frame hash world
layout(location=0) in vec4 aP; layout(location=1) in vec4 aB; layout(location=4) in vec4 iT; out vec3 vW; out vec3 vN; out vec4 vC;
uniform vec4 uG; uniform sampler3D uN3; // near end, far end, width, density
void main(){ vec2 r=aP.xy; float q=iT.z; if(q>2.5) r=vec2(${T.toFixed(1)}-r.y,r.x); else if(q>1.5) r=${T.toFixed(1)}-r; else if(q>.5) r=vec2(r.y,${T.toFixed(1)}-r.x); vec2 o=iT.xy+r; float d=distance(o,lod.xz); vec4 rd=textureLod(uRoad,wuv(o),0.),ld=textureLod(uLand,wuv(o),0.); vec4 n=textureLod(uN3,vec3(o*.045,.4),0.),m=textureLod(uN3,vec3(o*.21,.7),0.); float a=roadU(rd); a=abs(a);
  float e=a+(n.g-.55)*2.2+(m.g-.5)*1.1; float dens=smoothstep(7.0,7.5,a)*(1.-smoothstep(.15,.4,-rd.w))*mix(1.,mix(.34,.10,ld.r)+.5*smoothstep(.55,.75,m.r),smoothstep(17.,21.,e)*(1.-ld.b)); dens*=mix(1.,.55+.8*m.r,.7);
  float h=hSpl(o),fade=smoothstep(uG.x,uG.x+3.,d+1e-3)*(1.-smoothstep(uG.y*.72,uG.y,d)); if(uG.x<=0.) fade=1.-smoothstep(uG.y*.80,uG.y,d); float keep=step(aB.x,dens*uG.w*fade)*step(.22,h); float len=aB.y*mix(.55,1.25,m.r)*(.34+.8*smoothstep(12.,19.,e))*mix(.7,1.,ld.b+(1.-ld.r)*.6); float t=aP.z; float an=aB.z*TAU+q*1.57; vec2 dir=vec2(cos(an),sin(an)),sd=vec2(-dir.y,dir.x);
  float w=uG.z*(1.-t*t*.9)*aP.w; float gust=textureLod(uN3,vec3(o*.012-wind.xy*eye.w*.055,.15),0.).r; float lean=.22+aB.w*.75; vec2 bend=dir*lean*len*t*t+wind.xy*wind.z*len*t*t*(gust*1.25-.25+.12*sin(eye.w*5.+o.x*3.+aB.z*30.)); 
  vec3 p=vec3(o.x,h-.02,o.y); p.xz+=bend+sd*w; p.y+=len*t*(1.-.32*lean*t); if(keep<.5||len<.02) p=vec3(0.,-9e3,0.); vW=p; vec3 bn=normalize(vec3(-dir.x*(.5+lean*t),1.05,-dir.y*(.5+lean*t))+vec3(sd.x,0.,sd.y)*aP.w*.55); vN=bn; float dry=smoothstep(.45,.9,fract(aB.x*91.7)+n.r*.5-.28)*(.35+.65*t); vec3 g=mix(vec3(.060,.105,.018),vec3(.165,.225,.045),t*.8+aB.w*.25)*mix(vec3(.86,.95,.8),vec3(1.2,1.08,.95),n.r); vC=vec4(mix(g,vec3(.36,.285,.125)*(.55+.6*t),dry),mix(.16,1.,sqrt(t))); gl_Position=VP*vec4(p,1.); }`;
  const FS = `
#use frame gbuf
in vec3 vW; in vec3 vN; in vec4 vC; void main(){ writeG(vC.rgb,vC.a,normalize(vN),.52,0.,.85,0.,0.,2.); }`;
  function programs() { prog('grassG', VS, FS); }
  function tile(count, segs, wide) {
    const r = rng(5), P = [], B = [], I = []; for (let i = 0; i < count; i++) { let x = r() * T, z = r() * T; const k = P.length / 4, b = [r(), Math.pow(r(), 1.4) * .34 + .10, r(), r()]; for (let s = 0; s < segs; s++) { P.push(x, z, s / segs, -1, x, z, s / segs, 1); B.push(...b, ...b); if (s) I.push(k + s * 2 - 2, k + s * 2 - 1, k + s * 2, k + s * 2 - 1, k + s * 2 + 1, k + s * 2); } P.push(x, z, 1, 0); B.push(...b); const e = k + segs * 2; I.push(e - 2, e - 1, e); }
    return mesh([[0, 4, new Float32Array(P)], [1, 4, new Float32Array(B)]], new Uint32Array(I));
  }
  function init() { const gl = GLX.gl; near = tile(2900, 2); mid = tile(520, 2); buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, tiles.byteLength, gl.DYNAMIC_DRAW); instances(near, 4, 1, buf); instances(mid, 4, 1, buf); }
  function prepare(cam, v) {
    const gl = GLX.gl, [ex, , ez] = cam.pos, S = R.stage, K = R.cfg.grass || 1, N0 = 11 * Math.min(K, 1.35), N1 = 46 * Math.min(K, 1.5), i0 = Math.floor((ex - N1) / T), i1 = Math.floor((ex + N1) / T), j0 = Math.floor((ez - N1) / T), j1 = Math.floor((ez + N1) / T), A = [], B = []; R.grass.rng = [N0, N1];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * T, z = j * T, d = Math.hypot(Math.max(x - ex, 0, ex - x - T), Math.max(z - ez, 0, ez - z - T)); if (d > N1) continue; const h = S.heightAt(x + 3, z + 3); if (!boxVisible(v.planes, x - .5, h - 3, z - .5, x + T + .5, h + 3, z + T + .5)) continue; const q = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 5 & 3; if (d < N0) A.push(x, z, q, 0); if (Math.hypot(Math.max(Math.abs(x - ex), Math.abs(x + T - ex)), Math.max(Math.abs(z - ez), Math.abs(z + T - ez))) > N0 - 3) B.push(x, z, q, 0); }
    n0 = Math.min(A.length / 4, 200); n1 = Math.min(B.length / 4, 990); tiles.set(A.slice(0, n0 * 4), 0); tiles.set(B.slice(0, n1 * 4), n0 * 4); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, tiles, 0, (n0 + n1) * 4);
  }
  function render(kind) {
    if (kind !== 'g' || R.cfg.grass === 0) return; const p = R.render.bindWorld(GLX.progs.grassG.use()).tex('uN3', R.sky.noise3), [a, b] = R.grass.rng, K = Math.min(R.cfg.grass || 1, 1);
    p.set({ uG: [0, a, .0042, .92 * K] }); if (n0) draw(near, n0, 0); p.set({ uG: [a - 3, b, .0125, .95 * K] }); if (n1) draw(mid, n1, n0);
  }
  return { programs, init, prepare, render, rng: [15, 46] };
})();
