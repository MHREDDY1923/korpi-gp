'use strict';
// Quadtree terrain: one 16x16 patch instanced at many scales, morphing between levels so there are no cracks.
R.terrain = (() => {
  const { prog, mesh, instances, draw } = GLX, RANGE0 = 22, LEVELS = 9, MAXI = 2400;
  let hi, lo, mm = [], nodes = [], data = new Float32Array(MAXI * 4);

  const VS = `
#use frame world
layout(location=0) in vec2 aP; layout(location=4) in vec4 iN; out vec3 vW;
void main(){ vec2 xz=iN.xy+aP*iN.z; float d=distance(xz,lod.xz),e=${RANGE0.toFixed(1)}*exp2(iN.w),k=sat((d/e-.70)/.25); xz-=fract(aP*.5)*2.*iN.z*k;
  float h=hSpl(xz); float nr=1.-smoothstep(22.,46.,d);
  vW=vec3(xz.x,h,xz.y); gl_Position=VP*vec4(vW,1.);
#ifdef DEPTH
  gl_Position.z=max(gl_Position.z,-gl_Position.w*.9999);
#endif
}`;
  const FS = `
#ifdef DEPTH
void main(){}
#else
#use frame gbuf world hash
#ifndef FWD
#use noiseTex
#else
#define N3(u) textureLod(uN3,u,1.)
#endif
in vec3 vW; uniform sampler2DArray uMA,uMN; uniform sampler2D uNrm;
const float TL[9]=float[](2.,2.,2.5,2.5,4.,2.5,1.2,1.2,1.6);
vec3 tint(vec2 p){ vec4 n=N3(vec3(p*.011,.2)); vec4 m=N3(vec3(p*.063,.6)); return mix(vec3(.80,.90,.72),vec3(1.22,1.10,.98),sat(n.r*1.1-.1))*(.80+.42*m.g); }
struct Mt{ vec3 a; float h; vec3 g; float r,ao; };
Mt fetch(int id,vec2 p,vec2 dx,vec2 dy,float mixer){ float s=1./TL[id]; vec4 a=textureGrad(uMA,vec3(p*s,float(id)),dx*s,dy*s),n=textureGrad(uMN,vec3(p*s,float(id)),dx*s,dy*s); vec2 g=n.xy*2.-1.;
#ifndef FWD
  // second, rotated and larger sample hides repetition
  if(mixer>.02){ mat2 m=mat2(.7986,.6018,-.6018,.7986)*.73; float s2=s; vec4 a2=textureGrad(uMA,vec3(m*p*s2+.37,float(id)),m*dx*s2,m*dy*s2),n2=textureGrad(uMN,vec3(m*p*s2+.37,float(id)),m*dx*s2,m*dy*s2); vec2 g2=(n2.xy*2.-1.)*(m/.73); float k=smoothstep(.35,.65,mixer+(a2.a-a.a)*.6); a=mix(a,a2,k); g=mix(g,g2,k); n=mix(n,n2,k); }
#endif
  return Mt(a.rgb*a.rgb,a.a,vec3(g,sqrt(max(.05,1.-dot(g,g)))),n.b,n.a); }
void main(){
#ifdef FWD
  if(dot(clip.xyz,vW)+clip.w<0.) discard;
#endif
  vec2 xz=vW.xz,uv=wuv(xz); vec4 rd=texture(uRoad,uv),land=texture(uLand,uv); vec2 ng=texture(uNrm,uv).rg; vec3 Ng=vec3(ng.x,sqrt(max(.04,1.-dot(ng,ng))),ng.y); vec2 dx=dFdx(xz)*mix(900.,1.,fxA.x),dy=dFdy(xz)*mix(900.,1.,fxA.x);
  float dist=distance(vW,eye.xyz); vec4 n0=N3(vec3(xz*.045,.4)),n1=N3(vec3(xz*.23,.8)); float u=roadU(rd),a=abs(u),ed=a+(n0.g-.55)*2.2+(n1.g-.5)*1.1;
  // height-map slope of the wheel ruts, which are finer than the 1 m grid
  vec2 sl=Ng.xz/Ng.y;
  if(a<6.02&&rd.y<18.){
    Mt t=fetch(0,xz*1.25,dx*1.25,dy*1.25,0.); vec4 n2=N3(vec3(xz*1.7,.35)),n3=N3(vec3(u*.35,rd.w*.0+xz.x*.012+xz.y*.012,.7)); float rb=max(rd.w,0.)*(.75+.5*n1.r),fw=fwidth(u)+1e-4,near=smoothstep(60.,8.,dist); vec3 al=vec3(.066,.067,.071)*(.62+.42*n0.r+.36*n3.g)*(.82+.36*n2.r)*mix(1.,.40+1.25*t.h,near); al+=vec3(.055,.052,.048)*smoothstep(.70,.86,t.h)*near; al*=1.-.30*smoothstep(.030+fw,.0,abs(u+.15))-.18*smoothstep(.5,.56,n0.g)*smoothstep(.62,.56,n0.g); al*=1.-.62*rb; float r=mix(.90,.62,rb)-.08*n0.g; { float cr=abs(n1.r-.5)+abs(n2.g-.5)*.10; al*=1.-.45*smoothstep(.016,.004,cr)*smoothstep(.52,.62,n0.r); }
    float ln=smoothstep(.080+fw,.080-fw*.4,abs(a-5.70)); al=mix(al,vec3(.60,.60,.57)*(.70+.35*n1.g),ln*(.93-.30*rb)); r=mix(r,.55,ln);
    float pf=rd.z+(n1.g-.5)*.30+(n0.g-.5)*.12-t.h*.06,damp=sat(wet.x*.22*smoothstep(.50,.80,n0.b)+smoothstep(.05,.45,rd.z)*wet.y),water=smoothstep(.50,.57,pf)*step(.01,wet.y); al*=mix(1.,.55,damp); r*=mix(1.,.55,damp); al=mix(al,vec3(.016,.017,.018),water*.92); r=mix(r,.035,water);
    float str=.62*near*(1.-water)*(1.-.6*rb)*fxA.y; vec3 N=normalize(vec3(sl.x+t.g.x/t.g.z*str,1.,sl.y+t.g.y/t.g.z*str)); if(water>.01) N=normalize(mix(N,vec3(sl.x,1.,sl.y),water)+vec3(n1.b-.5,0.,n1.a-.5)*.005*water); vec3 dn=fwidth(N); r=sqrt(sat(r*r+min(dot(dn,dn)*.35,.2)*(1.-water)));
#ifdef FWD
    gWP=vW;
#endif
    writeG(al,mix(1.,t.ao,.5*near),N,r,0.,0.,water,0.,water>.5?3.:1.); return; }
  float road=0.,track=0.,slope=1.-Ng.y,trap=smoothstep(.30,.60,-rd.w+(n1.g-.5)*.35)*step(rd.y,18.);
  float w[6]; float woods=land.r*smoothstep(15.5,20.,ed+(n1.r-.5)*3.);
  float rock=smoothstep(.17,.27,slope+(n1.g-.5)*.10)*(1.-road),shore=smoothstep(.95,.30,vW.y+(n1.g-.5)*.6)*(1.-road);
  float verge=max(trap,.55*smoothstep(7.5,6.2,a+(n1.r-.5)*1.4));
  w[0]=road*sat(track*1.15+.12+(n0.g-.55)*.9); w[0]=0.; w[1]=verge; float rest=max(1.-w[0]-w[1],0.); w[5]=rest*shore; w[4]=(rest-w[5])*rock; rest-=w[5]+w[4]; w[2]=rest*sat(woods*1.25); w[3]=rest-w[2];
  // height blending: the taller detail wins where materials meet
  Mt m[6]; float mxh=0.; float mixr=smoothstep(.40,.62,n0.b); for(int i=0;i<6;i++) if(w[i]>.015){ m[i]=fetch(i,xz,dx,dy,mixr); w[i]=w[i]+min(w[i]*2.,1.)*m[i].h*.65; mxh=max(mxh,w[i]); }
  vec3 al=vec3(0.),g=vec3(0.); float r=0.,ao=0.,hh=0.,sum=0.; for(int i=0;i<6;i++) if(w[i]>.015){ float k=max(w[i]-mxh+.28,0.); vec3 c=m[i].a; if(i==3) c*=tint(xz)*1.05; if(i==2) c*=mix(vec3(1.),tint(xz),.6); al+=c*k; g+=m[i].g*k; r+=m[i].r*k; ao+=m[i].ao*k; hh+=m[i].h*k; sum+=k; }
  al/=sum; g/=sum; r/=sum; ao/=sum; hh/=sum;
  al*=mix(1.,.82+.36*n0.r,.8*fxA.x); al*=mix(1.,.90,track*road);
  // damp ground, then standing water that fills the low spots first
  float pf=rd.z+(n1.g-.5)*.34+(n0.g-.5)*.12-hh*.16-(1.-road)*2.; float wetA=sat(wet.x*(.45+.75*track*road+.35*(n0.g-.3)*2.)+smoothstep(.12,.5,rd.z)*wet.y*road+w[5]*.7+smoothstep(.45,.05,vW.y)); 
  float water=smoothstep(.50,.56,pf)*step(.01,wet.y)*road; al*=mix(1.,.46,wetA*(1.-.25*(1.-r))); r=mix(r,r*.62,wetA); al=mix(al,vec3(.050,.040,.028),water*.9); r=mix(r,.035,water); ao=mix(ao,1.,water);
  float str=mix(1.15,.35,smoothstep(25.,140.,dist))*(1.-water)*fxA.y; vec3 N=normalize(vec3(sl.x+g.x/g.z*str,1.,sl.y+g.y/g.z*str)); if(water>.01) N=normalize(mix(N,vec3(sl.x,1.,sl.y),water)+vec3(n1.b-.5,0.,n1.a-.5)*.006*water);
  // widen highlights where normals vary inside a pixel
  vec3 dn=fwidth(N); r=sqrt(sat(r*r+min(dot(dn,dn)*.35,.2)*(1.-water)));
#ifdef FWD
  gWP=vW; al*=mix(1.,.8,0.);
#endif
  writeG(al,ao*mix(.72,1.,smoothstep(.0,.03,0.05+rutProfile(u)*road)),N,r,0.,0.,water,0.,water>.5?3.:1.);
}
#endif`;
  GLX.chunk('noiseTex', `uniform sampler3D uN3;
#define N3(u) textureLod(uN3,u,0.)`);

  function programs() { prog('terG', VS, FS); prog('terF', VS, FS, ['FWD']); prog('terD', VS, FS, ['DEPTH']); }

  function init() {
    const gl = GLX.gl, grid = n => { const p = [], ix = [], st = 16 / n; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i * st, j * st); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); } return mesh([[0, 2, new Float32Array(p)]], new Uint16Array(ix)); };
    hi = grid(16); lo = grid(8); instances(hi, 4, 1, null, MAXI * 4); instances(lo, 4, 1, hi.ibuf);
    // min/max pyramid for culling, starting at 4 m cells
    const S = R.stage, H = S.height, N = S.N; let n = N / 4, a = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let lo2 = 1e9, hi2 = -1e9; for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) { const h = H[Math.min(j * 4 + y, N - 1) * N + Math.min(i * 4 + x, N - 1)]; if (h < lo2) lo2 = h; if (h > hi2) hi2 = h; } a[(j * n + i) * 2] = lo2; a[(j * n + i) * 2 + 1] = hi2; }
    mm = [{ n, a }]; while (n > 1) { const p = mm[mm.length - 1], q = n / 2, b = new Float32Array(q * q * 2); for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { let l = 1e9, h = -1e9; for (let k = 0; k < 4; k++) { const o = ((j * 2 + (k >> 1)) * n + i * 2 + (k & 1)) * 2; l = Math.min(l, p.a[o]); h = Math.max(h, p.a[o + 1]); } b[(j * q + i) * 2] = l; b[(j * q + i) * 2 + 1] = h; } mm.push({ n: q, a: b }); n = q; }
  }

  // Pick patches for the main camera; every pass reuses this list so shadows match the visible surface.
  function select(ex, ez) {
    nodes.length = 0;
    const HALF = R.stage.HALF, dst = (x, z, s) => Math.hypot(Math.max(x - ex, 0, ex - x - s), Math.max(z - ez, 0, ez - z - s));
    const add = (x, z, s, l) => { const L = mm[l], c = 4 << l, i = Math.floor((x + HALF) / c), j = Math.floor((z + HALF) / c), o = (j * L.n + i) * 2; nodes.push([x, z, s / 16, l, L.a[o] - .3, L.a[o + 1] + .3, s]); };
    const quad = (x, z, s, l) => { const h = s / 2; add(x, z, h, l); add(x + h, z, h, l); add(x, z + h, h, l); add(x + h, z + h, h, l); };
    const sel = (x, z, s, l) => { // node of size s = 8<<l; its quarters are single patches of level l
      const d = dst(x, z, s); if (d > RANGE0 * (1 << l) * .95) return false; if (l === 0 || d > RANGE0 * (1 << l - 1) * .95) { quad(x, z, s, l); return true; }
      const h = s / 2; for (let k = 0; k < 4; k++) { const cx = x + (k & 1) * h, cz = z + (k >> 1) * h; if (!sel(cx, cz, h, l - 1)) add(cx, cz, h, l); } return true;
    };
    sel(-HALF, -HALF, 2048, 8);
  }

  function render(kind, v) {
    const gl = GLX.gl, P = GLX.progs, p = P[kind === 'g' ? 'terG' : kind === 'shadow' ? 'terD' : 'terF'].use(), S = R.stage; let n = 0;
    for (const q of nodes) { if (n >= MAXI) break; if (kind === 'cube' && q[3] < 2) { } if (!boxVisible(v.planes, q[0], q[4], q[1], q[0] + q[6], q[5], q[1] + q[6]) || kind === 'g' && R.props.hidden(q[0], q[1], q[0] + q[6], q[1] + q[6], q[5])) continue; data[n * 4] = q[0]; data[n * 4 + 1] = q[1]; data[n * 4 + 2] = q[2]; data[n * 4 + 3] = q[3]; n++; }
    if (!n) return;
    p.tex('uH', S.tH).tex('uRoad', S.tRoad).tex('uLand', S.tLand).tex('uNrm', S.tNrm).tex('uMA', R.textures.A).tex('uMN', R.textures.N).tex('uN3', R.sky.noise3); if (kind === 'refl' || kind === 'cube') R.render.bindFwd(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, hi.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 4); draw(kind === 'g' ? hi : lo, n);
  }
  return { programs, init, select, render, get count() { return nodes.length; } };
})();
