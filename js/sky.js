'use strict';
// Bakes an HDR sky: physically based scattering, ray-marched clouds and distant hills into a float cubemap,
// then derives ambient light (spherical harmonics) and blurred reflections from it.
R.sky = (() => {
  const { chunk, prog, tex, fbo, target, quad } = GLX;
  const ATM = { bR: [5.802e-3, 13.558e-3, 33.1e-3], bMs: 3.996e-3, bMa: 4.4e-3, bO: [.65e-3, 1.881e-3, .085e-3], Rg: 6360, Rt: 6460 };

  chunk('atm', `
const float Rg=6360.,Rt=6460.; const vec3 bR=vec3(5.802,13.558,33.1)*1e-3,bO=vec3(.650,1.881,.085)*1e-3; const float bMs=3.996e-3,bMa=4.4e-3;
uniform float uMie; uniform vec3 uSun;
float hitS(vec3 o,vec3 d,float r,bool far){ float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c; if(h<0.) return -1.; h=sqrt(h); return far?-b+h:-b-h; }
void media(float h,out vec3 sR,out vec3 sM,out vec3 ext){ float m=exp(-h/1.2)*uMie; sR=bR*exp(-h/8.); sM=vec3(bMs*m); ext=sR+sM+vec3(bMa*m)+bO*max(0.,1.-abs(h-25.)/15.); }
vec2 lutUV(float h,float mu){ return vec2(mu*.5+.5,sqrt(sat(h/100.))); }
float pRay(float m){ return 3./(16.*PI)*(1.+m*m); }
float pHG(float m,float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(1.+g2-2.*g*m,1.5)); }
`);
  chunk('atm2', `
#use atm
uniform sampler2D uT,uMS;
vec3 sunT(vec3 p){ float r=length(p); return texture(uT,lutUV(r-Rg,dot(p,uSun)/r)).rgb; }
vec3 scatter(vec3 ro,vec3 rd,float tm,int N,out vec3 T){ T=vec3(1.); vec3 L=vec3(0.); float m=dot(rd,uSun),pr=pRay(m),pm=mix(pHG(m,.78),pHG(m,.2),.25),pt=0.;
  for(int i=0;i<N;i++){ float t1=tm*sq((float(i)+1.)/float(N)),dt=t1-pt; vec3 p=ro+rd*(pt+dt*.5); pt=t1; float r=length(p); vec3 sR,sM,e; media(max(r-Rg,0.),sR,sM,e);
    vec3 tr=exp(-e*dt),S=sunT(p)*(sR*pr+sM*pm)+texture(uMS,lutUV(r-Rg,dot(p,uSun)/r)).rgb*(sR+sM); L+=T*(S-S*tr)/max(e,1e-7); T*=tr; }
  return L; }
`);

  const N3 = 96;
  function programs() {
    prog('noise3', null, `
#use noise
in vec2 uv; out vec4 o; uniform float uZ;
float w3(vec3 p,int per,int s){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float d=1.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec3 c=i+ivec3(x,y,z); c=((c%per)+per)%per; vec3 h=h33(c+ivec3(s*131)); vec3 q=vec3(x,y,z)+h-f; d=min(d,dot(q,q)); } return 1.-sqrt(d); }
float g3(vec3 p,int per,int s){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p),u=f*f*(3.-2.*f); float r=0.; for(int k=0;k<8;k++){ ivec3 o=ivec3(k&1,k>>1&1,k>>2); ivec3 c=((i+o)%per+per)%per; vec3 g=h33(c+ivec3(s*197))*2.-1.; vec3 w=mix(1.-u,u,vec3(o)); r+=w.x*w.y*w.z*dot(g,f-vec3(o)); } return r; }
void main(){ vec3 p=vec3(uv,uZ); float pf=0.,a=1.,n=0.; for(int i=0;i<4;i++){ int q=4<<i; pf+=a*g3(p*float(q),q,i); n+=a; a*=.55; } pf=sat(pf/n*1.1+.5);
  float a4=w3(p*4.,4,1),a8=w3(p*8.,8,2),a16=w3(p*16.,16,3),a32=w3(p*32.,32,4);
  float wf=a4*.625+a8*.25+a16*.125; o=vec4(sat(remap(pf,0.,1.,wf*.72,1.)),sat(wf),sat(a8*.625+a16*.25+a32*.125),sat(a16*.7+a32*.3)); }`);
    prog('lutT', null, `
#use atm
in vec2 uv; out vec4 o;
void main(){ float mu=uv.x*2.-1.,h=uv.y*uv.y*100.; vec3 p=vec3(0.,Rg+h+.001,0.),d=vec3(sqrt(1.-mu*mu),mu,0.); if(hitS(p,d,Rg,false)>0.){o=vec4(0.);return;}
  float tm=hitS(p,d,Rt,true),dt=tm/48.; vec3 s=vec3(0.),a,b,e; for(int i=0;i<48;i++){ media(max(length(p+d*dt*(float(i)+.5))-Rg,0.),a,b,e); s+=e*dt; } o=vec4(exp(-s),1.); }`);
    prog('lutMS', null, `
#use atm
in vec2 uv; out vec4 o; uniform sampler2D uT;
void main(){ float mu=uv.x*2.-1.,h=uv.y*uv.y*100.; vec3 S=vec3(sqrt(1.-mu*mu),mu,0.),p0=vec3(0.,Rg+h+.01,0.),L2=vec3(0.),F=vec3(0.); const int K=8;
  for(int i=0;i<K;i++)for(int j=0;j<K;j++){ float ct=1.-2.*(float(i)+.5)/float(K),ph=TAU*(float(j)+.5)/float(K),st=sqrt(1.-ct*ct); vec3 d=vec3(st*cos(ph),ct,st*sin(ph));
    float g=hitS(p0,d,Rg,false),tm=g>0.?g:hitS(p0,d,Rt,true),dt=tm/20.; vec3 T=vec3(1.),l=vec3(0.),f=vec3(0.);
    for(int k=0;k<20;k++){ vec3 p=p0+d*dt*(float(k)+.5); float r=length(p); vec3 sR,sM,e; media(max(r-Rg,0.),sR,sM,e); vec3 tr=exp(-e*dt),s=sR+sM,q=(1.-tr)/max(e,1e-7); vec3 ts=texture(uT,lutUV(r-Rg,dot(p,S)/r)).rgb; l+=T*s*ts*q/(4.*PI); f+=T*s*q; T*=tr; }
    if(g>0.){ vec3 p=p0+d*g; l+=T*texture(uT,lutUV(0.,dot(normalize(p),S))).rgb*sat(dot(normalize(p),S))*.3/PI; }
    L2+=l; F+=f; }
  float n=float(K*K); o=vec4(L2/n/(1.-min(F/n,.95)),1.); }`);

    prog('skybake', null, `
#use atm2 noise
in vec2 uv; layout(location=0) out vec4 o; uniform int uFace; uniform float uI,uClouds; uniform vec4 uCov; // coverage, density, cirrus, detail
uniform vec3 uGround,uAmb; uniform sampler3D uN3;
vec3 faceDir(vec2 q){ if(uFace==0)return vec3(1.,-q.y,-q.x); if(uFace==1)return vec3(-1.,-q.y,q.x); if(uFace==2)return vec3(q.x,1.,q.y); if(uFace==3)return vec3(q.x,-1.,-q.y); if(uFace==4)return vec3(q.x,-q.y,1.); return vec3(-q.x,-q.y,-1.); }
const float CB=1.35,CT=3.3;
float covAt(vec2 x){ float n=textureLod(uN3,vec3(x*.021,.13),0.).r*.6+textureLod(uN3,vec3(x*.055+.37,.57),0.).r*.4; return sat(uCov.x+(n-.62)*1.9); }
float cden(vec3 p,bool det){ float r=length(p),h=(r-Rg-CB)/(CT-CB); if(h<0.||h>1.) return 0.; float c=covAt(p.xz); if(c<.02) return 0.;
  vec3 q=vec3(p.x,r-Rg,p.z)*.145+vec3(0.,0.,h*.05); vec4 n=textureLod(uN3,q,0.); float top=mix(.35,1.,c); float g=smoothstep(0.,.08,h)*(1.-smoothstep(top*.45,top,h));
  float d=sat(remap(n.r*g,1.-c*.92,1.,0.,1.)); if(d<=0.) return 0.;
  if(det){ vec4 e=textureLod(uN3,q*5.3+vec3(.11,.27,.0),0.); float hf=e.g*.5+e.b*.3+e.a*.2; hf=mix(1.-hf,hf,sat(h*4.)); d=sat(remap(d,hf*uCov.w,1.,0.,1.)); }
  return d*uCov.y; }
float ridge(vec3 d,float f,int s){ float a=atan(d.z,d.x)/TAU+.5; return fbmT(vec2(a*f,1.7),int(f),6,s); }
void main(){
  vec3 rd=normalize(faceDir(uv*2.-1.)); float hz=h12(gl_FragCoord.xy+float(uFace)*977.);
  vec3 ro=vec3(0.,Rg+.06,0.),vd=normalize(vec3(rd.x,max(rd.y,.0015),rd.z)); vec3 T; vec3 sky=scatter(ro,vd,hitS(ro,vd,Rt,true),40,T)*uI; vec3 col=sky;
  if(uClouds>.5&&rd.y>.004){
    // thin high cirrus, combed by the wind
    float tc=hitS(ro,rd,Rg+9.,true); vec3 pc=ro+rd*tc; vec2 cu=rot2(.5)*pc.xz*vec2(.012,.045); vec2 wp=vec2(fbmT(cu*.7,64,4,31),fbmT(cu*.7+5.,64,4,37)); float ci=fbmT(cu*1.6+wp*1.4,128,6,41)*.5+.5;
    float ca=smoothstep(.46,.86,ci)*uCov.z*smoothstep(.01,.16,rd.y); float mu=dot(rd,uSun); vec3 cT=sunT(pc);
    vec3 cirr=uI*cT*(pHG(mu,.55)*.75+pHG(mu,-.1)*.25)*1.6+uAmb*.5; col=mix(col,cirr,ca*.55);
    float t0=hitS(ro,rd,Rg+CB,true),t1=min(hitS(ro,rd,Rg+CT,true),t0+26.); const int NS=72; float dt=(t1-t0)/float(NS),tr=1.,zd=0.,zw=0.; vec3 L=vec3(0.); float t=t0+dt*hz;
    if(t0<130.) for(int i=0;i<NS;i++,t+=dt){ vec3 p=ro+rd*t; float d=cden(p,true); if(d<=0.) continue; float s=d*34.;
      float od=0.,ls=.035; vec3 lp=p; for(int j=0;j<6;j++){ lp+=uSun*ls; od+=cden(lp,j<3)*34.*ls; ls*=1.85; }
      float en=0.,a=1.,b=1.,g=1.; for(int k=0;k<4;k++){ en+=b*exp(-od*a)*mix(pHG(mu,.82*g),pHG(mu,-.22*g),.42); a*=.42;b*=.56;g*=.55; }
      float h=sat((length(p)-Rg-CB)/(CT-CB)); vec3 S=(uI*sunT(p)*en*1.25+uAmb*(.30+.62*h))*s; float st=exp(-s*dt); L+=tr*(S-S*st)/s; zd+=tr*(1.-st)*t; zw+=tr*(1.-st); tr*=st; if(tr<.01) break; }
    if(zw>0.){ float z=zd/zw,hazeA=1.-exp(-z/38.); float a=(1.-tr)*(1.-hazeA*.92); a*=smoothstep(.004,.05,rd.y); col=mix(col,L/max(1.-tr,1e-3),a); }
  }
  // wooded ridges fading into haze, then ground
  float el=rd.y; vec3 hc=sky; float px=1.2/1024.;
  for(int k=0;k<3;k++){ float f=k==0?13.:k==1?19.:29.,hh=(k==0?.052:k==1?.036:.021)+ridge(rd,f,60+k*9)*(k==0?.034:k==1?.024:.014); float a=atan(rd.z,rd.x)/TAU+.5; float tf=k==0?2600.:k==1?3800.:5200.; hh+=(k==2?.0011:.0008*float(2-k)+.0008)*(gn(vec2(a*tf,.5),int(tf),90+k)*.8+gn(vec2(a*tf*2.,.5),int(tf)*2,95+k)*.5);
    float haze=k==0?.93:k==1?.80:.56; vec3 tree=uGround*(.55+.3*gn(vec2(a*tf*.21,el*900.),int(tf*.21),99+k)); vec3 lc=mix(tree,hc,haze); float m=smoothstep(-px,px,hh-el); col=mix(col,lc,m); }
  if(rd.y<0.){ float hz2=exp(-.02/max(-rd.y,1e-4)*.35); vec3 g=mix(hc*.75,uGround,sat(-rd.y*3.)); col=mix(col,g,smoothstep(0.,-.02,rd.y)); }
  o=vec4(min(col*(1.+(hz-.5)*.012),vec3(3e4)),1.);
}`);
    prog('prefilt', null, `
#use hash
in vec2 uv; out vec4 o; uniform int uFace; uniform float uR,uSize; uniform samplerCube uC;
vec3 faceDir(vec2 q){ if(uFace==0)return vec3(1.,-q.y,-q.x); if(uFace==1)return vec3(-1.,-q.y,q.x); if(uFace==2)return vec3(q.x,1.,q.y); if(uFace==3)return vec3(q.x,-1.,-q.y); if(uFace==4)return vec3(q.x,-q.y,1.); return vec3(-q.x,-q.y,-1.); }
float rad(uint b){ b=(b<<16u)|(b>>16u); b=((b&0x55555555u)<<1u)|((b&0xAAAAAAAAu)>>1u); b=((b&0x33333333u)<<2u)|((b&0xCCCCCCCCu)>>2u); b=((b&0x0F0F0F0Fu)<<4u)|((b&0xF0F0F0F0u)>>4u); b=((b&0x00FF00FFu)<<8u)|((b&0xFF00FF00u)>>8u); return float(b)*2.3283064365386963e-10; }
void main(){ vec3 N=normalize(faceDir(uv*2.-1.)); if(uR<.02){ o=vec4(textureLod(uC,N,log2(uSize/128.)).rgb,1.); return; }
  vec3 up=abs(N.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.),X=normalize(cross(up,N)),Y=cross(N,X),s=vec3(0.); float w=0.,a=uR*uR; const uint K=64u;
  for(uint i=0u;i<K;i++){ vec2 x=vec2((float(i)+.5)/float(K),rad(i)); float ph=TAU*x.x,ct=sqrt((1.-x.y)/(1.+(a*a-1.)*x.y)),st=sqrt(1.-ct*ct); vec3 H=X*st*cos(ph)+Y*st*sin(ph)+N*ct,L=reflect(-N,H); float nl=dot(N,L);
    if(nl>0.){ float d=(ct*a*a-ct)*ct+1.,D=a*a/(PI*d*d),pdf=D*.25+1e-4,l=.5*log2(6.*uSize*uSize/(4.*PI*float(K)*pdf))+1.; s+=textureLod(uC,L,max(l,0.)).rgb*nl; w+=nl; } }
  o=vec4(s/w,1.); }`);
  }

  // Sunlight colour after crossing the atmosphere, integrated on the CPU with the same media model.
  function sunTransmittance(sy, mie) {
    const { bR, bMs, bMa, bO, Rg, Rt } = ATM, o = [0, Rg + .06], d = [Math.sqrt(1 - sy * sy), sy], b = o[1] * sy, tm = -b + Math.sqrt(b * b - (o[1] * o[1] - Rt * Rt)), n = 200, dt = tm / n, s = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const t = (i + .5) * dt, h = Math.hypot(d[0] * t, o[1] + d[1] * t) - Rg, m = Math.exp(-h / 1.2) * mie * (bMs + bMa), r = Math.exp(-h / 8), z = Math.max(0, 1 - Math.abs(h - 25) / 15);
      for (let k = 0; k < 3; k++) s[k] += (bR[k] * r + m + bO[k] * z) * dt;
    }
    return s.map(x => Math.exp(-x));
  }

  // Project a small cube level onto spherical harmonics, returned as albedo=1 diffuse radiance.
  function project(cube, level) {
    const gl = GLX.gl, n = cube.w >> level, buf = new Float32Array(n * n * 4), c = Array.from({ length: 9 }, () => [0, 0, 0]);
    let up = [0, 0, 0], W = 0;
    for (let f = 0; f < 6; f++) {
      const F = fbo([{ t: cube, face: f, level }]); gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, buf); GLX.freeFbo(F);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const u = (i + .5) / n * 2 - 1, v = (j + .5) / n * 2 - 1, d = [[1, -v, -u], [-1, -v, u], [u, 1, v], [u, -1, -v], [u, -v, 1], [-u, -v, -1]][f], l2 = 1 + u * u + v * v, l = Math.sqrt(l2), x = d[0] / l, y = d[1] / l, z = d[2] / l, w = 4 / (n * n * l2 * l), k = (j * n + i) * 4;
        W += w;
        const Y = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)];
        for (let q = 0; q < 3; q++) { const r = Math.min(buf[k + q], 400) * w; for (let b = 0; b < 9; b++) c[b][q] += r * Y[b]; if (y > 0) up[q] += r * y; }
      }
    }
    const A = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25], K = [.282095, .488603, .488603, .488603, 1.092548, 1.092548, .315392, 1.092548, .546274], sh = new Float32Array(36);
    for (let b = 0; b < 9; b++) for (let q = 0; q < 3; q++) sh[b * 4 + q] = c[b][q] * A[b] * K[b] * (4 * Math.PI / W);
    return { sh, up }; // up = irradiance on a flat surface from the upper half
  }

  let lutT, lutMS, cube, env, noise3;
  async function setup(tick) {
    const gl = GLX.gl;
    noise3 = tex({ w: N3, h: N3, d: N3, type: '3d', fmt: 'rgba8', mips: 4, wrap: 'r' });
    for (let z = 0; z < N3; z++) { const F = fbo([{ t: noise3, layer: z }]); target(F); GLX.progs.noise3.use().set({ uZ: (z + .5) / N3 }); quad(); GLX.freeFbo(F); if (z % 24 === 23) { gl.flush(); await tick(); } }
    GLX.mips(noise3);
    R.sky.noise3 = noise3;
  }

  async function bake(w, tick, size) {
    const gl = GLX.gl, P = GLX.progs, el = w.sunEl * Math.PI / 180, az = w.sunAz * Math.PI / 180, sun = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], I = 22;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    for (const t of [lutT, lutMS, cube, env]) GLX.free(t);
    lutT = tex({ w: 256, h: 64, fmt: 'rgba16f' }); let F = fbo([lutT]); target(F); P.lutT.use().set({ uMie: w.mie, uSun: sun }); quad(); GLX.freeFbo(F);
    lutMS = tex({ w: 32, h: 32, fmt: 'rgba16f' }); F = fbo([lutMS]); target(F); P.lutMS.use().set({ uMie: w.mie, uSun: sun }).tex('uT', lutT); quad(); GLX.freeFbo(F);
    const T = sunTransmittance(sun[1], w.mie), sunCol = T.map(x => x * I * w.sunK);
    const face = (cb, f, u) => { const FB = fbo([{ t: cb, face: f }]); target(FB); P.skybake.use().set({ uFace: f, uSun: sun, uMie: w.mie, uI: I, ...u }).tex('uT', lutT).tex('uMS', lutMS).tex('uN3', noise3); return FB; };
    // small cloudless bake first, to know the ambient level that lights clouds and ground
    const small = tex({ w: 32, h: 32, type: 'cube', fmt: 'rgba16f' });
    for (let f = 0; f < 6; f++) { const FB = face(small, f, { uClouds: 0, uGround: [0, 0, 0], uAmb: [0, 0, 0], uCov: [0, 0, 0, 0] }); quad(); GLX.freeFbo(FB); }
    const pre = project(small, 0); GLX.free(small);
    const amb = pre.up.map(x => x / Math.PI), ground = [.085, .092, .04].map((a, i) => a * (sunCol[i] * sun[1] + pre.up[i]) / Math.PI);
    cube = tex({ w: size, h: size, type: 'cube', fmt: 'rgba16f', mips: true });
    gl.enable(gl.SCISSOR_TEST);
    const tiles = 4, ts = size / tiles; let c = 0;
    for (let f = 0; f < 6; f++) {
      const FB = face(cube, f, { uClouds: 1, uGround: ground, uAmb: amb, uCov: w.cov });
      for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
        gl.scissor(x * ts, y * ts, ts, ts); quad(); gl.flush();
        if (++c % 6 === 0) { await tick(); target(FB); P.skybake.use(); gl.enable(gl.SCISSOR_TEST); }
      }
      GLX.freeFbo(FB);
    }
    gl.disable(gl.SCISSOR_TEST);
    GLX.mips(cube);
    const { sh, up } = project(cube, Math.log2(size / 32));
    env = tex({ w: 128, h: 128, type: 'cube', fmt: 'rgba16f', mips: 6 });
    for (let m = 0; m < 6; m++) for (let f = 0; f < 6; f++) { const FB = fbo([{ t: env, face: f, level: m }]); target(FB); P.prefilt.use().set({ uFace: f, uR: m / 5, uSize: size }).tex('uC', cube); quad(); GLX.freeFbo(FB); }
    Object.assign(R.sky, { cube, env, sh, sun, sunCol, up, ground, amb });
  }
  return { programs, setup, bake };
})();
