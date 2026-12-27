'use strict';
// Procedural "photogrammetry": each surface is built by scattering thousands of small modelled objects (stones, needles,
// leaves, blades) with real heights onto a base, then deriving normal, roughness and occlusion maps from the relief.
R.textures = (() => {
  const { prog, tex, fbo, target, quad, mesh, instances, draw } = GLX;
  const MAT = { COMPACT: 0, LOOSE: 1, FOREST: 2, GRASS: 3, ROCK: 4, MUD: 5, PINE: 6, BIRCH: 7, WOOD: 8 };
  const TILE = [2.0, 2.0, 2.5, 2.5, 4.0, 2.5, 1.2, 1.2, 1.6]; // metres covered by one repeat
  const FOL = { SPRUCE: 0, SPRUCE2: 1, PINE: 2, BIRCH: 3, BIRCH2: 4, BERRY: 5, FERN: 6, TUFT: 7, FLOWER: 8 };
  const W = 2048;

  function programs() {
    prog('matbg', null, `
#use noise
in vec2 uv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oH; uniform int uKind; uniform float uTile;
void main(){
  vec2 p=uv; float h=0.,r=.9; vec3 c=vec3(.3); float big=fbmT(p*4.,4,6,1),mid=fbmT(p*16.,16,5,11),fine=fbmT(p*128.,128,3,21); vec3 g1=worl(p*420.,420,3),g2=worl(p*210.,210,5);
  if(uKind<=1){ // sand and dust between stones
    c=mix(vec3(.335,.285,.225),vec3(.40,.35,.285),sat(big+.5)); c*=1.+.22*mid+.20*fine; c*=mix(.72,1.12,g1.z)*mix(.86,1.08,g2.z);
    h=big*.006+mid*.0028+fine*.0009+(.6-g1.x)*.0016+(.6-g2.x)*.0014*step(.6,g2.z); r=.93; if(uKind==1){ c*=.86; h-=.003; } }
  else if(uKind==2){ float moss=smoothstep(-.02,.22,big*.8+mid*.35+.02); vec3 m=worl(p*260.,260,7),m2=worl(p*120.,120,8); c=vec3(.085,.055,.034)*(1.+.7*mid+.5*fine);
    vec3 mc=mix(vec3(.046,.062,.014),vec3(.115,.132,.032),sat(m.z*.6+.35*fine+.3)); mc*=mix(.35,1.15,smoothstep(.75,.1,m.x)); c=mix(c,mc,moss); h=big*.02+mid*.007+fine*.0016+moss*(.010+.007*(1.-m.x)+.007*(1.-m2.x)); r=mix(.95,.98,moss); }
  else if(uKind==3){ c=vec3(.062,.050,.028)*(1.+.6*mid+.5*fine); h=big*.018+mid*.006+fine*.002-.012; r=.96; }
  else if(uKind==4){ // weathered granite with cracks and lichen
    vec2 q=p+vec2(fbmT(p*4.,4,4,31),fbmT(p*4.,4,4,35))*.09; vec3 w=worl(q*vec2(3.,5.),15,41); float crack=smoothstep(.0,.05,w.y-w.x); float rd=1.-abs(fbmT(q*6.,6,6,43))*2.;
    crack=mix(1.,crack,smoothstep(-.1,.3,big+.3*mid)); h=big*.12+rd*.06+mid*.024+fine*.004+(crack-1.)*.03+(w.z-.5)*.05; float sp=g1.z; c=mix(vec3(.27,.255,.24),vec3(.36,.325,.30),sat(big+.5)); c*=mix(.62,1.32,sp)*(1.+.25*mid); c*=mix(.62,1.,crack);
    float li=smoothstep(.10,.26,fbmT(p*9.,9,5,51)+.25*fine); vec3 lc=mix(vec3(.36,.38,.29),vec3(.44,.40,.17),step(.62,worl(p*7.,7,53).z)); c=mix(c,lc*(1.+.5*fine),li*.72); h+=li*.003; float mo=smoothstep(.18,.34,fbmT(p*5.,5,5,57)); c=mix(c,vec3(.07,.10,.02)*(1.+fine),mo*.8); h+=mo*.012*(1.+fine); r=mix(.82,.96,max(li,mo)); }
  else if(uKind==5){ float s=fbmT(p*8.,8,5,61); c=vec3(.155,.115,.078)*(1.+.35*mid+.18*fine+.25*s); h=big*.02+s*.012+mid*.004+fine*.0007; vec3 w=worl(p*36.,36,63); h+=smoothstep(.12,.0,w.y-w.x)*-.0016*step(.35,big+.5); r=.72+.15*mid; }
  else if(uKind==6){ // plated conifer bark
    vec2 q=p*vec2(1.,.42)+vec2(fbmT(p*6.,6,4,71),fbmT(p*6.,6,4,73))*vec2(.035,.05); ivec2 per=ivec2(9,9); vec3 a=worl(vec2(q.x*9.,p.y*4.+fbmT(p*6.,6,4,73)*.6),36,75); float gap=smoothstep(.02,.24,a.y-a.x); vec3 b=worl(vec2(p.x*22.,p.y*11.),22*11,77); float fl=smoothstep(.0,.16,b.y-b.x);
    h=gap*.020+fl*gap*.005+mid*.005+fine*.0016+a.z*.006; c=mix(vec3(.050,.034,.024),mix(vec3(.205,.128,.082),vec3(.30,.235,.185),b.z),gap); c*=(1.+.45*mid+.35*fine)*mix(.72,1.,fl); r=.93; }
  else if(uKind==7){ // birch: white peeling bark, dark lenticels, black diamonds low down
    float le=0.; for(int k=0;k<3;k++){ float n=k==0?14.:k==1?26.:44.; vec2 q=vec2(p.x*n*.32,p.y*n); ivec2 i=ivec2(floor(q)); vec2 f=fract(q); vec3 hh=h33(ivec3(((i.x%int(n*.32+.5))+100)%100,((i.y%int(n))+100)%100,81+k)); float wd=mix(.12,.46,hh.x); float d=max(abs(f.x-.5)-wd,0.)*3.+abs(f.y-.3-.4*hh.y)*mix(9.,16.,hh.z); le=max(le,smoothstep(1.1,.3,d)*step(.76,hh.z)); }
    float bl=smoothstep(.22,.42,fbmT(p*vec2(5.,3.),15,5,85)+.22*mid); float pe=fbmT(p*vec2(3.,40.),120,3,87); c=mix(vec3(.60,.575,.53),vec3(.74,.72,.68),sat(big+.5+.3*pe)); c=mix(c,vec3(.52,.36,.24),smoothstep(.28,.6,pe)*.5); c=mix(c,vec3(.055,.045,.04),max(le*.9,bl)); c*=1.+.12*fine; h=pe*.0016-le*.0022+bl*(.010+.012*mid)+fine*.0006; r=mix(.62,.95,max(le,bl)); }
  else { float n=8.,x=p.x*n; float id=floor(x),fx=fract(x); vec3 hh=h33(ivec3(id,1,91)); float gr=fbmT(vec2(p.x*96.+hh.x*7.,p.y*3.+hh.y*3.),96,4,93); float gp=smoothstep(.0,.03,fx)*smoothstep(1.,.97,fx); c=mix(vec3(.30,.235,.17),vec3(.42,.35,.27),hh.z)*(1.+.55*gr+.15*fine); c*=mix(.12,1.,gp); h=gp*.012+gr*.0014+hh.y*.003; r=.85; }
  oA=vec4(sqrt(sat(c)),r); oH=vec4(h,0.,0.,1.); gl_FragDepth=clamp(.5-h*2.,0.,1.); }`);

    prog('splat', `
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; out vec2 q; flat out vec4 v1; flat out vec4 v2; flat out vec2 vr;
void main(){ vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.); q=c; v1=i1; v2=i2; vr=i0.zw; vec2 p=c*i0.zw; float s=sin(i1.x),k=cos(i1.x); gl_Position=vec4((i0.xy+vec2(p.x*k-p.y*s,p.x*s+p.y*k))*2.-1.,0.,1.); }`, `
#use noise
in vec2 q; flat in vec4 v1; flat in vec4 v2; flat in vec2 vr; layout(location=0) out vec4 oA; layout(location=1) out vec4 oH; uniform float uTile;
float smn(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
void main(){ int ty=int(v2.w+.5); int sd=int(v1.w*65536.); vec3 c=v2.rgb; float h=0.,r=.85;
  if(ty==0){ // faceted pebble
    float w=1.+.10*sin(atan(q.y,q.x)*3.+v1.w*40.)+.06*sin(atan(q.y,q.x)*5.+v1.w*90.); float d=dot(q,q)*w*w; if(d>1.) discard; h=sqrt(1.-d);
    for(int k=0;k<7;k++){ vec3 e=h33(ivec3(sd,k,5)); float a=e.x*TAU,t=mix(.12,1.2,e.y); vec3 n=vec3(cos(a)*sin(t),sin(a)*sin(t),cos(t)); h=smn(h,(mix(.55,.86,e.z)-dot(n.xy,q))/n.z,.10); } if(h<=0.) discard;
    vec2 np=q*vr*2048.*.35+v1.w*300.; float n=gn(np*.33,4096,3)+.5*gn(np,4096,4); h+=n*.03; c*=1.+.22*n; c*=mix(.8,1.1,sat(h)); c=mix(c,c*1.55,smoothstep(.45,.6,gn(np*.8+9.,4096,6))*.5); r=mix(.72,.93,fract(v1.w*37.)); }
  else if(ty==1){ // leaf with midrib, veins and curl
    float t=q.x*.5+.5; float w=pow(sat(sin(PI*pow(t,.72))),.75)*(1.02-.28*t); float se=.05*abs(fract(t*13.)-.5); float e=w-se-abs(q.y); if(e<0.||t<.03) discard;
    float vein=abs(fract((t*1.2-abs(q.y)*.55)*7.)-.5)*2.; float rib=smoothstep(.10,.0,abs(q.y)); c*=mix(.84,1.08,vein); c=mix(c,c*1.35,rib*.6); float sp=gn(q*3.+v1.w*50.,512,9); c=mix(c,c*vec3(.45,.33,.25),smoothstep(.2,.55,sp)*fract(v1.w*13.)); float cu=mix(-.5,1.,fract(v1.w*7.)); h=.25+cu*(q.y*q.y*.8+.45*q.x*q.x)+.10*vein*(1.-rib)-.12*rib; r=.55; }
  else if(ty==2){ float w=sqrt(max(0.,1.-pow(abs(q.x),5.))); if(abs(q.y)>w) discard; h=sqrt(max(0.,1.-q.y*q.y)); c*=mix(.55,1.18,h)*mix(.82,1.12,q.x*.5+.5); r=.6; }
  else if(ty==3){ float w=mix(1.,.5,q.x*.5+.5); if(abs(q.y)>w) discard; h=sqrt(max(0.,1.-sq(q.y/w)))*w; float n=gn(vec2(q.x*vr.x/vr.y*.7,q.y*1.5)+v1.w*99.,4096,8); h+=n*.18; c*=(1.+.5*n)*mix(.55,1.1,h); r=.9; }
  else if(ty==4){ // tapering curved blade
    float t=q.x*.5+.5; float bend=mix(-.6,.6,fract(v1.w*17.)); float y=q.y*1.6-bend*(t*t-.2); float w=.62*(1.-t*t*.92); if(abs(y)>w) discard; float cr=abs(y)/w; h=.35+.65*sin(PI*pow(t,.8))+.25*cr; c*=mix(.62,1.22,t)*mix(.86,1.06,cr); r=.62; }
  else if(ty==5){ float t=q.x*.5+.5,w=pow(sat(sin(PI*pow(t,.85))),.6); if(abs(q.y)>w) discard; h=.5+.35*(1.-q.y*q.y)-.18*smoothstep(.12,.0,abs(q.y)); c*=mix(.85,1.18,smoothstep(.0,.8,abs(q.y))); r=.38; }
  else { float d=dot(q,q); if(d>1.) discard; h=sqrt(1.-d); c*=mix(.6,1.15,h); r=.7; }
  float H=v1.y+h*v1.z; oA=vec4(sqrt(sat(c)),r); oH=vec4(H,1.,0.,1.); gl_FragDepth=clamp(.5-H*2.,0.,1.); }`);

    prog('matfin', null, `
in vec2 uv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; uniform sampler2D uA,uH; uniform float uTile; uniform vec3 uRng; // height min, max, normal strength
float H(vec2 o){ return textureLod(uH,uv+o,0.).r; }
void main(){ float e=1./1024.,m=uTile*e; vec4 a=textureLod(uA,uv,1.); float h=textureLod(uH,uv,1.).r;
  float gx=(H(vec2(e,0.))-H(vec2(-e,0.)))*2.+H(vec2(e,e))-H(vec2(-e,e))+H(vec2(e,-e))-H(vec2(-e,-e)),gy=(H(vec2(0.,e))-H(vec2(0.,-e)))*2.+H(vec2(e,e))-H(vec2(e,-e))+H(vec2(-e,e))-H(vec2(-e,-e));
  vec2 g=vec2(gx,gy)/(8.*m)*uRng.z; vec3 n=normalize(vec3(-g,1.)); float occ=0.; const int D=12;
  for(int i=0;i<D;i++){ float an=(float(i)+.5)/float(D)*TAU; vec2 d=vec2(cos(an),sin(an)); float mx=0.; for(int k=0;k<5;k++){ float ds=(k==0?1.5:k==1?3.5:k==2?7.:k==3?14.:28.); float dh=H(d*ds*e)-h; mx=max(mx,dh/sqrt(dh*dh+ds*ds*m*m)); } occ+=mx; }
  float ao=pow(sat(1.-occ/float(D)),1.35); oA=vec4(a.rgb,sat((h-uRng.x)/(uRng.y-uRng.x))); oN=vec4(n.xy*.5+.5,a.a,ao); }`);

    prog('folfin', null, `
in vec2 uv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; uniform sampler2D uA,uH; uniform float uTile;
void main(){ vec4 hh=textureLod(uH,uv,2.); float al=hh.g; vec3 c=vec3(0.); for(int i=2;i<10;i++){ vec4 a=textureLod(uA,uv,float(i)); float w=textureLod(uH,uv,float(i)).g; if(w>.03){ c=a.rgb/w; break; } }
  float e=2./2048.; float h=hh.r/max(al,.05); vec2 g=vec2(0.); float w=0.; for(int k=0;k<4;k++){ vec2 d=k==0?vec2(e,0.):k==1?vec2(-e,0.):k==2?vec2(0.,e):vec2(0.,-e); vec2 s=textureLod(uH,uv+d,1.).rg; if(s.g>.1){ g-=normalize(d)*(s.r/s.g-h)/(uTile*e); w++; } }
  vec3 n=normalize(vec3(g*.9,1.)); float th=textureLod(uH,uv,5.).g; oA=vec4(sat(c),al); oN=vec4(n.xy*.5+.5,sat(1.15-th*.75),mix(1.,.55,th)); }`);
  }

  // ---- splat lists ---------------------------------------------------------
  class List {
    constructor(tile) { this.a = []; this.t = tile; }
    add(x, y, rx, ry, rot, z, hs, seed, c, type, wrap = true) { // metres in, texture space out
      const t = this.t, m = Math.max(rx, ry) / t, put = (u, v) => this.a.push(u, v, rx / t, ry / t, rot, z, hs, seed, c[0], c[1], c[2], type);
      x /= t; y /= t;
      if (!wrap) return put(x, y);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (x + i + m > 0 && x + i - m < 1 && y + j + m > 0 && y + j - m < 1) put(x + i, y + j);
    }
  }
  const vary = (r, c, a) => { const k = 1 + r.range(-a, a), t = r.range(-a, a) * .35; return [c[0] * k * (1 + t), c[1] * k, c[2] * k * (1 - t)]; };
  const STONES = [[.30, .285, .265], [.36, .325, .28], [.22, .215, .21], [.40, .33, .275], [.45, .43, .40], [.27, .225, .185], [.17, .165, .165]];

  function stones(L, r, n, lo, hi, sink, dust) {
    for (let i = 0; i < n; i++) {
      const s = lo * Math.pow(hi / lo, Math.pow(r(), 1.6)), as = r.range(.68, 1), c = r.pick(STONES), d = [.36, .305, .24], k = dust * r.range(.5, 1.2);
      L.add(r() * L.t, r() * L.t, s, s * as, r() * TAU, -s * r.range(sink[0], sink[1]), s * .78, r(), vary(r, [0, 1, 2].map(j => lerp(c[j], d[j], sat(k))), .22), 0);
    }
  }
  const matSplats = {
    0: (L, r) => { stones(L, r, 13000, .0016, .0036, [-.6, .3], .5); stones(L, r, 3800, .0036, .008, [-.1, .5], .45); stones(L, r, 620, .008, .015, [.15, .6], .4); stones(L, r, 40, .015, .026, [.35, .7], .35); },
    1: (L, r) => { stones(L, r, 15000, .002, .005, [-.1, .5], .3); stones(L, r, 6500, .005, .0105, [-.2, .5], .25); stones(L, r, 1500, .0105, .019, [-.1, .5], .2); stones(L, r, 130, .019, .036, [.1, .6], .2); },
    2: (L, r) => {
      stones(L, r, 220, .004, .014, [.3, .8], 0);
      for (let i = 0; i < 9500; i++) L.add(r() * 2.5, r() * 2.5, r.range(.007, .013), .0009, r() * TAU, r.range(.004, .022), .0011, r(), vary(r, r() < .7 ? [.20, .115, .055] : [.30, .19, .09], .3), 2);
      for (let i = 0; i < 90; i++) L.add(r() * 2.5, r() * 2.5, r.range(.05, .22), r.range(.0018, .0042), r() * TAU, r.range(.010, .022), .005, r(), vary(r, [.17, .13, .095], .25), 3);
      for (let i = 0; i < 1500; i++) { const x = r() * 2.5, y = r() * 2.5; if (Noise.n2(x * 2.4, y * 2.4) < .05) continue; L.add(x, y, r.range(.006, .0105), r.range(.0036, .0058), r() * TAU, r.range(.018, .034), .003, r(), vary(r, [.055, .125, .022], .3), 5); }
      for (let i = 0; i < 520; i++) L.add(r() * 2.5, r() * 2.5, r.range(.013, .023), r.range(.010, .016), r() * TAU, r.range(.014, .028), .006, r(), vary(r, r.pick([[.46, .31, .055], [.36, .20, .05], [.24, .135, .06], [.52, .38, .08]]), .25), 1);
    },
    3: (L, r) => {
      for (let i = 0; i < 21000; i++) { const dead = r() < .30, g = r(); L.add(r() * 2.5, r() * 2.5, r.range(.03, .088), r.range(.0022, .0046), r() * TAU, -.006 + .034 * i / 21000, .006, r(), vary(r, dead ? [.30, .24, .105] : [lerp(.085, .150, g), lerp(.135, .185, g), .032], .22), 4); }
      for (let i = 0; i < 420; i++) L.add(r() * 2.5, r() * 2.5, r.range(.008, .015), r.range(.007, .012), r() * TAU, .022, .004, r(), vary(r, [.07, .15, .03], .25), 5);
      for (let i = 0; i < 130; i++) L.add(r() * 2.5, r() * 2.5, r.range(.014, .022), r.range(.010, .016), r() * TAU, .024, .006, r(), vary(r, [.45, .31, .06], .25), 1);
    },
    5: (L, r) => { stones(L, r, 900, .003, .009, [.3, .8], .8); stones(L, r, 70, .009, .02, [.4, .85], .8); },
  };
  const RNG = [[-.012, .022, 1.0], [-.012, .030, 1.0], [-.03, .055, .9], [-.03, .045, .85], [-.22, .22, .8], [-.035, .035, 1.0], [-.006, .036, 1.0], [-.006, .022, 1.1], [-.003, .02, 1.0]];

  // Foliage sprays, drawn root at the bottom centre and tip at the top.
  function foliage(kind, r) {
    const L = new List(1), needle = (x, y, a, len, w, z, c) => { const cx = x + Math.cos(a) * len / 2, cy = y + Math.sin(a) * len / 2; L.add(cx, cy, len / 2, w, a, z, .0012, r(), c, 2, false); };
    const twig = (x0, y0, a, len, w, bend, fn) => { let x = x0, y = y0; const n = Math.max(4, Math.ceil(len / .016)), ds = len / n; for (let i = 0; i < n; i++) { const t = i / n; L.add(x + Math.cos(a) * ds / 2, y + Math.sin(a) * ds / 2, ds * .62, w * (1 - t * .7), a, .001, .002, r(), vary(r, [.16, .105, .065], .15), 3, false); fn && fn(x, y, a, t, ds); x += Math.cos(a) * ds; y += Math.sin(a) * ds; a += bend * ds + r.range(-.05, .05); } };
    if (kind === FOL.SPRUCE || kind === FOL.SPRUCE2) {
      const dense = kind === FOL.SPRUCE ? 1 : .72, nd = (x, y, a, t, ds, L0) => { const k = Math.ceil(ds / .0034 * dense); for (let i = 0; i < k; i++) { const s = r.sign(), f = i / k * ds, tip = Math.pow(t, 3); needle(x + Math.cos(a) * f, y + Math.sin(a) * f, a + s * r.range(.45, 1.1), L0 * r.range(.75, 1.15), .00105, r.range(0, .012), vary(r, V3.lerp([.034, .066, .020], [.095, .150, .036], sat(tip * .75 + r() * .35)), .22)); } };
      const main = Math.PI / 2; let side = 1;
      twig(.5, .0, main, .97, .0062, 0, (x, y, a, t, ds) => {
        nd(x, y, a, t, ds, .0145);
        for (let q = 0; q < 2; q++) { side = -side; if (r() > .62 * dense || t < .04) continue; const len = (.44 * Math.pow(1 - t, .75) + .03) * r.range(.7, 1.08) * (t < .16 ? t / .16 * .7 + .3 : 1);
          twig(x, y, a + side * r.range(.78, 1.0), len, .0026, -side * r.range(.4, 1.5), (x2, y2, a2, t2, d2) => { nd(x2, y2, a2, t2, d2, .0125); if (len > .13 && r() < .36) { const s2 = r.sign(); twig(x2, y2, a2 + s2 * .75, len * .34 * (1 - t2) + .02, .0016, 0, (x3, y3, a3, t3, d3) => nd(x3, y3, a3, t3, d3, .011)); } }); }
      });
    } else if (kind === FOL.PINE) {
      const tuft = (x, y, a, R0) => { for (let i = 0; i < 120; i++) { const d = a + (r() + r() - 1) * 1.8; needle(x + r.range(-.012, .012), y + r.range(-.012, .012), d, R0 * r.range(.65, 1.1), .0014, r.range(0, .02), vary(r, V3.lerp([.050, .088, .034], [.110, .155, .060], r()), .2)); } };
      twig(.5, .0, Math.PI / 2, .80, .0075, 0, (x, y, a, t) => { if (t > .14 && r() < .55) { const s = r.sign(), len = r.range(.16, .46) * (1 - t * .5); twig(x, y, a + s * r.range(.5, 1.1), len, .004, -s * 1.5, (x2, y2, a2, t2) => { if (t2 > .35 && r() < .42) tuft(x2, y2, a2, .058); }); } if (t > .6 && r() < .5) tuft(x, y, a, .062); });
    } else if (kind === FOL.BIRCH || kind === FOL.BIRCH2) {
      const leaf = (x, y, a) => { const s = r.range(.0125, .0205), c = r() < .86 ? V3.lerp([.095, .185, .030], [.20, .27, .045], r()) : [.42, .34, .05]; L.add(x + Math.cos(a) * s, y + Math.sin(a) * s, s, s * r.range(.66, .8), a, r.range(0, .03), .004, r(), vary(r, c, .2), 1, false); };
      const n = kind === FOL.BIRCH ? 15 : 10;
      twig(.5, 0, Math.PI / 2, .95, .0040, 0, (x, y, a, t) => { if (r() < n / 26) { const s = r.sign(), len = r.range(.22, .52) * (1 - t * .6); twig(x, y, a + s * r.range(.45, 1.05), len, .0016, s * r.range(-.6, 1.4), (x2, y2, a2) => { if (r() < .74) leaf(x2, y2, a2 + r.sign() * r.range(.4, 1.2)); if (r() < .30) leaf(x2, y2, a2 + r.range(-.4, .4)); }); } if (t > .15 && r() < .7) leaf(x, y, a + r.sign() * r.range(.4, 1.1)); });
    } else if (kind === FOL.BERRY) {
      for (let s = 0; s < 24; s++) { const x0 = .5 + r.range(-.30, .30), a0 = Math.PI / 2 + (x0 - .5) * 1.7 + r.range(-.25, .25), len = r.range(.35, .86) * (1 - Math.abs(x0 - .5) * .9);
        twig(x0 * .5 + .25, 0, a0, len, .0032, r.range(-.8, .8), (x, y, a, t) => { if (t > .12) for (let k = 0; k < 2; k++) if (r() < .72) { const an = a + r.sign() * r.range(.4, 1.3), sz = r.range(.015, .026); L.add(x + Math.cos(an) * sz, y + Math.sin(an) * sz, sz, sz * .56, an, r.range(0, .03), .004, r(), vary(r, r() < .88 ? V3.lerp([.055, .125, .022], [.13, .21, .04], t * .6 + r() * .4) : [.40, .10, .04], .22), 5, false); } }); }
    } else if (kind === FOL.FERN) {
      for (let f = 0; f < 7; f++) { const a0 = Math.PI / 2 + (f - 3) * .30 + r.range(-.07, .07), len = r.range(.66, .92); let side = 1;
        twig(.5, 0, a0, len, .0040, (f - 3) * .32, (x, y, a, t, ds) => { if (t < .16 || (f + Math.round(t * 1000)) % 2) return; for (let q = 0; q < 2; q++) { side = -side; const pl = .155 * Math.sin(Math.PI * Math.pow(sat((t - .1) / .9), .65)) + .012; let px = x, py = y; const pa = a + side * 1.15, m = Math.ceil(pl / .0085); for (let k = 0; k < m; k++) { const u = k / m; px += Math.cos(pa) * .0085; py += Math.sin(pa) * .0085; for (const s of [-1, 1]) { const an = pa + s * 1.05, sz = .0088 * (1 - u * .75) + .002; L.add(px + Math.cos(an) * sz, py + Math.sin(an) * sz, sz, sz * .46, an, .004 + f * .003, .002, r(), vary(r, V3.lerp([.075, .165, .028], [.16, .25, .05], r()), .14), 5, false); } } } }); }
    } else if (kind === FOL.TUFT) {
      for (let i = 0; i < 95; i++) { const x0 = .5 + (r() + r() - 1) * .30, a = Math.PI / 2 + (x0 - .5) * 1.9 + r.range(-.22, .22), len = r.range(.42, .97), dry = r() < .45, c = vary(r, dry ? [.27, .225, .115] : V3.lerp([.085, .150, .032], [.17, .21, .055], r()), .18); let x = x0, y = 0, an = a; const n = 22, ds = len / n, k = (x0 - .5) * -2.2 + r.range(-1, 1);
        for (let j = 0; j < n; j++) { const t = j / n; L.add(x + Math.cos(an) * ds / 2, y + Math.sin(an) * ds / 2, ds * .7, .0036 * (1 - t * .85), an, r.range(0, .02), .002, r(), V3.mul(c, .5 + .7 * t), 2, false); x += Math.cos(an) * ds; y += Math.sin(an) * ds; an += k * ds * t * 1.6; }
        if (r() < .28) for (let j = 0; j < 26; j++) { const f = j / 26; L.add(x + Math.cos(an) * f * -.10 + r.range(-.006, .006), y + Math.sin(an) * f * -.10, .0062, .0026, an + r.sign() * .5, .02, .002, r(), vary(r, [.42, .33, .20], .2), 5, false); } }
    } else if (kind === FOL.FLOWER) {
      for (let s = 0; s < 9; s++) { const x0 = .5 + r.range(-.16, .16), a0 = Math.PI / 2 + (x0 - .5) * 1.2, len = r.range(.6, .95);
        twig(x0, 0, a0, len, .0042, r.range(-.3, .3), (x, y, a, t) => {
          if (t < .62) for (let k = 0; k < 2; k++) { const an = a + r.sign() * r.range(.6, 1.2), sz = r.range(.026, .045) * (1 - t * .5); L.add(x + Math.cos(an) * sz, y + Math.sin(an) * sz, sz, sz * .20, an, r.range(0, .02), .003, r(), vary(r, [.075, .155, .035], .22), 5, false); }
          else for (let k = 0; k < 4; k++) { const an = a + r.sign() * r.range(.7, 1.5), sz = .012 * (1.35 - t) * 1.8, d = .014 * (1.5 - t); L.add(x + Math.cos(an) * d, y + Math.sin(an) * d, sz, sz * .8, an, r.range(.01, .03), .003, r(), vary(r, V3.lerp([.34, .085, .25], [.46, .19, .37], r()), .15), 1, false); } }); }
    }
    return L;
  }

  let sm; // splat mesh
  function splats(list) {
    const gl = GLX.gl;
    if (!sm) { sm = mesh([]); sm.verts = 6; instances(sm, 4, 3); }
    gl.bindBuffer(gl.ARRAY_BUFFER, sm.ibuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.a), gl.STREAM_DRAW);
    draw(sm, list.a.length / 12);
  }

  async function bake(tick, size, aniso) {
    const gl = GLX.gl, P = GLX.progs, n = TILE.length, lv = 1 + Math.log2(size);
    const A = tex({ w: size, h: size, d: n, type: 'array', fmt: 'rgba8', mips: lv, wrap: 'r', aniso }), N = tex({ w: size, h: size, d: n, type: 'array', fmt: 'rgba8', mips: lv, wrap: 'r', aniso });
    const wA = tex({ w: W, h: W, fmt: 'rgba8', mips: 11, wrap: 'r' }), wH = tex({ w: W, h: W, fmt: 'rgba16f', mips: 11, wrap: 'r' }), wD = tex({ w: W, h: W, fmt: 'd24', filter: 'n' }), F = fbo([wA, wH], wD);
    for (let i = 0; i < n; i++) {
      target(F); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      P.matbg.use().set({ uKind: i, uTile: TILE[i] }); quad(); gl.depthFunc(gl.LESS);
      if (matSplats[i]) { const L = new List(TILE[i]); matSplats[i](L, rng(100 + i)); P.splat.use().set({ uTile: TILE[i] }); splats(L); }
      gl.disable(gl.DEPTH_TEST); GLX.mips(wA); GLX.mips(wH);
      const G = fbo([{ t: A, layer: i }, { t: N, layer: i }]); target(G); P.matfin.use().set({ uTile: TILE[i], uRng: RNG[i] }).tex('uA', wA).tex('uH', wH); quad(); GLX.freeFbo(G); gl.flush(); await tick();
    }
    GLX.mips(A); GLX.mips(N);
    const fs = 512, fn = Object.keys(FOL).length, FA = tex({ w: fs, h: fs, d: fn, type: 'array', fmt: 'rgba8', mips: 8, aniso: Math.min(4, aniso) }), FN = tex({ w: fs, h: fs, d: fn, type: 'array', fmt: 'rgba8', mips: 8 });
    for (let i = 0; i < fn; i++) {
      target(F); gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      P.splat.use().set({ uTile: 1 }); splats(foliage(i, rng(300 + i))); gl.disable(gl.DEPTH_TEST); GLX.mips(wA); GLX.mips(wH);
      const G = fbo([{ t: FA, layer: i }, { t: FN, layer: i }]); target(G); P.folfin.use().set({ uTile: 1 }).tex('uA', wA).tex('uH', wH); quad(); GLX.freeFbo(G); gl.flush(); await tick();
    }
    GLX.mips(FA); GLX.mips(FN);
    [wA, wH, wD].forEach(GLX.free); GLX.freeFbo(F);
    Object.assign(R.textures, { A, N, FA, FN });
  }
  return { programs, bake, MAT, TILE, FOL };
})();
