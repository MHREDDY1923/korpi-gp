'use strict';
// Frame graph. Deferred shading at a reduced internal resolution, then temporal upscaling and film-style finishing.
R.render = (() => {
  const { prog, chunk, tex, fbo, target, quad, free, freeFbo } = GLX;
  const FR = 264, buf = new Float32Array(FR), ubos = {}, layers = [];
  let gl, T = {}, F = {}, OW = 0, OH = 0, w = 0, h = 0, frame = 0, hist = 0, prev = null, volPrev = null, acc = 0, cubeFace = 0, S0 = null;
  // quality settings, replaced by presets in game.js
  const cfg = R.cfg = { scale: .66, dpr: 1, shadow: 1024, pcss: [5, 8], ao: 3, vol: 14, refl: 3, cube: 64, cubeFaces: 1, turns: 1, mb: 9, lodBias: 0, grass: 1 };
  const fx = R.fx = { noise: 1, normal: 1, rough: 1, ao: 1, sky: 1, soft: 1, refl: 1, sss: 1, particles: 1, vol: 1, mb: 1, grade: 1 };
  const env = R.env = { fog: [.0016, .11, 0, .00022], g: .72, wind: [.8, .6, .5], wet: .55, puddles: 1, cloud: [.50, .55], exposure: 1, motes: 1, time: 0, look: 0 };
  R.debug = 0; R.dof = null;

  // ---- shaders ---------------------------------------------------------------
  function programs() {
    prog('sky', null, `
#use frame
in vec2 uv; out vec4 o; uniform samplerCube uSky; void main(){ vec3 d=normalize(worldFromDepth(uv,1.)-eye.xyz); o=vec4(textureLod(uSky,d,1.5).rgb*fxB.x,1.); }`);

    prog('farz', 'void main(){ vec2 u=vec2(gl_VertexID<<1&2,gl_VertexID&2); gl_Position=vec4(u*2.-1.,.99998,1.); }', 'void main(){}');
    prog('aux', null, `
#use frame
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D gD,gM; uniform mat4 uCar[10]; // previous car pose times inverse of the current one
void main(){ float d=textureLod(gD,uv,0.).r; float z=min(-P[3][2]/((d*2.-1.)+P[2][2])*-1.,6e4); vec3 p=worldFromDepth(uv,d); float id=textureLod(gM,uv,0.).w*255.; // motion comes from the nearest surface around the pixel, which keeps edges clean
  vec2 vu=uv; float dm=d; for(int i=0;i<4;i++){ vec2 u=uv+vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)*res.zw; float q=textureLod(gD,u,0.).r; if(q<dm){dm=q;vu=u;} } float iv=id; if(dm<d){ p=worldFromDepth(vu,dm); iv=textureLod(gM,vu,0.).w*255.; }
  vec4 a=VP0*vec4(p,1.); if(iv>199.5&&dm<1.) p=(uCar[clamp(int((iv-199.5)*.25),0,9)]*vec4(p,1.)).xyz; vec4 b=PVP*vec4(p,1.); o=vec4((a.xy/a.w-b.xy/b.w)*.5,abs(z),d<1.?id:255.); }`);

    prog('gtao', null, `
#use frame hash oct
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D gD,gN,uAux; uniform vec4 uQ; // steps, radius
vec3 vpos(vec2 u){ float z=textureLod(uAux,u,0.).z; return vec3((u*2.-1.+vec2(P[2][0],P[2][1]))*z/vec2(P[0][0],P[1][1]),-z); }
void main(){ vec3 p=vpos(uv); if(-p.z>400.){o=vec4(1.);return;} vec3 N=normalize(mat3(V)*octD(textureLod(gN,uv,0.).xy)),E=normalize(-p); p+=N*.004*-p.z*.5;
  float rad=uQ.y,px=min(rad*P[1][1]*.5/-p.z,.22),n=fract(ign(gl_FragCoord.xy)+jit.z*.38196601),n2=fract(ign(gl_FragCoord.yx+37.)+jit.z*.7548776662); float vis=0.; const int SL=2; float asp=res.y*res.z;
  if(px<res.w*1.5){o=vec4(1.);return;}
  for(int s=0;s<SL;s++){ float ph=PI*(float(s)+n)/float(SL); vec2 om=vec2(cos(ph),sin(ph)); vec3 dv=vec3(om,0.),od=dv-dot(dv,E)*E,ax=normalize(cross(dv,E)),pn=N-ax*dot(N,ax); float pl=length(pn),cn=sat(dot(pn,E)/pl),g=sign(dot(od,pn))*acos(cn); float hz[2];
    for(int k=0;k<2;k++){ float sg=float(k)*2.-1.,lo=cos(g+sg*PI*.5),hc=lo; for(int i=0;i<min(int(uQ.x),32);i++){ float t=(float(i)+n2)/uQ.x; t=t*t+.012; vec3 q=vpos(uv+sg*om*vec2(asp,1.)*t*px)-p; float l=length(q),f=sat(1.-l*l/(rad*rad)); hc=max(hc,mix(lo,dot(q/l,E),f)); } hz[k]=acos(hc); }
    float h0=-hz[0],h1=hz[1]; h0=g+max(h0-g,-PI*.5); h1=g+min(h1-g,PI*.5); vis+=pl*.25*((cn+2.*h0*sin(g)-cos(2.*h0-g))+(cn+2.*h1*sin(g)-cos(2.*h1-g))); }
  o=vec4(sat(vis/float(SL)),0.,0.,1.); }`);
    prog('aoblur', null, `
#use frame
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uAO,uAux,uPrev; uniform vec2 uTx; uniform float uK;
void main(){ float z=textureLod(uAux,uv,0.).z,s=0.,w=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 u=uv+vec2(x,y)*uTx; float k=exp(-abs(textureLod(uAux,u,0.).z-z)/(z*.03+.02)); s+=textureLod(uAO,u,0.).r*k; w+=k; } float a=s/w; vec4 v=textureLod(uAux,uv,0.); vec2 pu=uv-v.xy; if(uK>0.&&pu==clamp(pu,0.,1.)) a=mix(a,textureLod(uPrev,pu,0.).r,uK); o=vec4(a,0.,0.,1.); }`);

    // Volumetric light: march the view ray through the fog, testing the sun's shadow map at every step.
    prog('vol', null, `
#use frame hash fog shadow cloudsh world
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uAux,uPrev; uniform vec4 uQ; // steps, history, on
float hg(float m,float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(1.+g2-2.*g*m,1.5)); }
void main(){ vec4 ax=textureLod(uAux,uv,0.); vec3 far=worldFromDepth(uv,.9999)-eye.xyz; vec3 rd=normalize(far); float cz=dot(rd,-vec3(V[0][2],V[1][2],V[2][2])),dist=min(ax.z/cz,3500.); vec3 pe=eye.xyz+rd*dist;
  if(uQ.z<.5){ float t=exp(-fogTau(eye.xyz,pe)); if(ax.w>254.) t=mix(1.,t,.0); o=vec4(fogColor(rd)*(1.-t),t); return; }
  float D=min(dist,130.),n=fract(ign(gl_FragCoord.xy)+jit.z*.61803399),mu=dot(rd,sunDir.xyz),ph=mix(hg(mu,fogB.w),hg(mu,.15),.35),T=1.,pt=0.; vec3 L=vec3(0.),am=SH[0].rgb*1.05; float vs=0.,vw=0.;
  for(int i=0;i<min(int(uQ.x),32);i++){ float a=(float(i)+n)/uQ.x,t=D*a*a,t1=D*sq((float(i)+1.)/uQ.x),dt=t1-pt; pt=t1; vec3 p=eye.xyz+rd*t; vec4 nz=textureLod(uN3,p*vec3(.021,.05,.021)+vec3(wind.x,0.,wind.y)*eye.w*.012,0.); float ld=textureLod(uLand,wuv(p.xz),0.).g;
    float s=fogA.x*exp(-max(p.y-fogA.z,-2.)*fogA.y)*(.35+1.5*nz.r*nz.g*1.6)+fogA.w; float v=sunTap(p)*cloudShadow(p); vs+=v*s*dt; vw+=s*dt; vec3 S=sunCol.rgb*ph*v+am*mix(ld,1.,sat((p.y-fogA.z)*.04)); float tr=exp(-s*dt); L+=T*S*(1.-tr); T*=tr; }
  if(dist>D){ float t2=exp(-fogTau(eye.xyz+rd*D,pe)); float lit=mix(.55,1.,vw>0.?vs/vw:1.); if(ax.w>254.) t2=mix(t2,1.,.92); L+=T*fogColor(rd)*mix(1.,lit,.5)*(1.-t2); T*=t2; }
  o=vec4(L,T); vec2 pu=uv-ax.xy; if(uQ.y>0.&&pu==clamp(pu,0.,1.)){ vec4 h=textureLod(uPrev,pu,0.); o=mix(o,h,uQ.y); } }`);

    prog('light', null, `
#use frame hash oct brdf shadow fog cloudsh world
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D gA,gN,gM,gD,uAO,uVol,uRefl; uniform samplerCube uSky,uCar; uniform mat4 uRVP,uCarI; uniform vec4 uOpt; uniform float uDbg; uniform float uRi[5]; uniform mat4 uRv[5]; uniform int uRn; uniform vec4 uHL[3]; // headlights: pos+on, dir, brake
float contact(vec3 p,vec3 N,float n,float z){ float len=.05+z*.030; vec3 q=p+N*(.004+z*.0014),st=sunDir.xyz*len/7.; float occ=0.; for(int i=0;i<7;i++){ vec3 r=q+st*(float(i)+n); vec4 c=VP*vec4(r,1.); vec2 u=c.xy/c.w*.5+.5; if(u!=clamp(u,0.,1.)) break; float d=textureLod(gD,u,0.).r,zs=P[3][2]/(d*2.-1.+P[2][2]); float df=c.w-abs(zs); if(df>.004*z&&df<.10+.03*z){ occ=1.-float(i)/9.; break; } } return 1.-occ*smoothstep(90.,30.,z); }
vec3 vol(vec3 c){ vec4 v=textureLod(uVol,uv,0.); return c*v.a+v.rgb; }
void main(){ float d=textureLod(gD,uv,0.).r; vec3 rd=normalize(worldFromDepth(uv,1.)-eye.xyz); vec3 L=sunDir.xyz;
  if(d>=1.){ vec3 c=mix(vec3(.30,.36,.45)*dot(SH[0].rgb,vec3(.4)),textureLod(uSky,rd,0.).rgb,fxB.x); float ca=dot(rd,L); float r=acos(min(ca,1.))/.0052; if(r<1.) c+=sunCol.rgb*260.*sqrt(max(0.,1.-r*r))*min(1.,3./max(c.r*.12,1.)); c=vol(c); o=vec4(uDbg>.5?vec3(0.):c,1.); return; }
  vec3 p=worldFromDepth(uv,d); vec4 A=textureLod(gA,uv,0.),G=textureLod(gN,uv,0.),M=textureLod(gM,uv,0.); int id=int(M.w*255.+.5); vec3 al=A.rgb*A.rgb,N=octD(G.xy),Vv=-rd; float rough=clamp(G.z,.045,1.),metal=G.w,sss=M.x*fxB.y,z=distance(p,eye.xyz); bool car=id>=200,fol=id==2;
  float nl=dot(N,L),nv=abs(dot(N,Vv))+1e-4,ns=fract(ign(gl_FragCoord.xy)+jit.z*.61803399); float hag=p.y-hBil(p.xz),sv=mix(textureLod(uLand,wuv(p.xz),0.).g,1.,smoothstep(.5,15.,hag));
  float sh=1.; if(nl>0.||sss>0.){ sh=sunShadow(p,fol?normalize(N+L):N,ns); if(sh>.01) sh*=cloudShadow(p); if(sh>.01&&!car) sh*=contact(p,N,ns,z); }
  float ao=mix(1.,textureLod(uAO,uv,0.).r,fxA.w)*A.a; if(!car&&uOpt.w>.5){ vec3 q=(uCarI*vec4(p,1.)).xyz; if(abs(q.x)<2.4&&abs(q.z)<3.6&&abs(q.y)<1.2){ vec2 b=abs(q.xz)-vec2(.62,1.75); float ds=length(max(b,0.))+min(max(b.x,b.y),0.); ao*=mix(1.,1.-.90*smoothstep(.85,-.45,ds)*smoothstep(1.,.0,q.y),fxA.w); } } for(int i=0;i<min(uRn,5);i++){ if(car&&(id-200)/4==int(uRi[i]+.5)) continue; vec3 q=(uRv[i]*vec4(p,1.)).xyz; if(abs(q.x)<9.&&abs(q.z)<11.&&abs(q.y)<3.){ vec2 b=abs(q.xz)-vec2(.62,1.75); float ds=length(max(b,0.))+min(max(b.x,b.y),0.); if(!car) ao*=1.-.88*smoothstep(.85,-.45,ds)*smoothstep(1.,.0,q.y)*fxA.w; vec3 rr=vec3(.93,.50,2.15),oc=(q-vec3(0.,.56,-.05))/rr,ld=(mat3(uRv[i])*L)/rr; float t=-dot(oc,ld)/dot(ld,ld); if(t>0.) sh*=smoothstep(.80,1.10,length(oc+ld*t)); } } vec3 aoC=max(vec3(ao),((ao*(2.0404*al-.3324)+(-4.7951*al+.6417))*ao+(2.7552*al+.6903))*ao);
  vec3 f0=mix(vec3(.04),al,metal),df=al*(1.-metal),c=vec3(0.),sun=sunCol.rgb; vec3 H=normalize(L+Vv); float nh=sat(dot(N,H)),vh=sat(dot(Vv,H)),a=rough*rough;
  // sun: diffuse + GGX
  float nll=max(nl,0.); c+=sun*sh*nll*(df/PI+dGGX(nh,a)*vSm(nv,nll,a)*fSch(f0,vh));
  // light scattered through thin leaves and blades, strongest looking towards the sun
  if(sss>0.){ vec3 tc=al*vec3(1.35,1.22,.55)+al*al*1.2; float th=pow(sat(dot(rd,normalize(L+N*.25))),5.)*1.5+.34*sat(.35-nl)+.12; c+=sun*sh*tc/PI*sss*th*1.7; c+=sun*sh*df/PI*sss*.30*sat(.5-abs(nl)); }
  // sky light with occlusion, tinted bounce under the canopy
  vec3 E=shE(N); c+=df*aoC*(E*sv+shE(vec3(0.,1.,0.))*(1.-sv)*vec3(.17,.20,.095)); if(sss>0.) c+=df*aoC*sss*.35*shE(-N)*sv;
  vec3 Rf=reflect(-Vv,N); float so=sat(pow(nv+ao,exp2(-14.*rough-1.))-1.+ao)*mix(sv,1.,sat(Rf.y*1.6-.1)); vec3 env;
  if(car) env=mix(textureLod(uCar,Rf,0.).rgb,textureLod(uSkyLow,Rf,rough*5.).rgb,smoothstep(.10,.45,rough)); else env=textureLod(uSkyLow,Rf,rough*5.).rgb*mix(vec3(.45,.5,.4),vec3(1.),so);
  float wat=id==3?M.y:0.; if(uOpt.z>.5&&(wat>0.||(id==1&&rough<.6))){ vec4 rc=uRVP*vec4(p,1.); vec2 ru=rc.xy/rc.w*.5+.5+vec2(dot(N.xz,vec2(V[0][0],V[2][0])),0.)*.10*(1.-wat*.6); vec3 pr=(wat>.5?textureLod(uRefl,ru,0.).rgb:(textureLod(uRefl,ru+vec2(cos(ns*6.28),sin(ns*6.28))*rough*.020,0.).rgb+textureLod(uRefl,ru-vec2(cos(ns*6.28),sin(ns*6.28))*rough*.020,0.).rgb+textureLod(uRefl,ru+vec2(-sin(ns*6.28),cos(ns*6.28))*rough*.011,0.).rgb+textureLod(uRefl,ru+vec2(sin(ns*6.28),-cos(ns*6.28))*rough*.011,0.).rgb)*.25); env=mix(env,pr,max(wat,smoothstep(.6,.3,rough))); so=mix(so,1.,wat); }
  vec2 ab=envAB(nv,rough); vec3 spc=env*(f0*ab.x+ab.y)*so;
  if(M.y>0.&&car){ // clear coat over paint
    float fc=(.05+.95*pow(1.-nv,5.))*M.y; c*=1.-fc; spc*=1.-fc; spc+=textureLod(uCar,Rf,.0).rgb*fc*mix(1.,ao,.6); c+=sun*sh*nll*dGGX(nh,.0045)*vSm(nv,nll,.0045)*(.04+.96*pow(1.-vh,5.))*M.y; }
  c+=spc;
  // headlights and brake glow
  if(uHL[0].w>0.){ vec3 q=p-uHL[0].xyz; float l=length(q); q/=l; float cn=dot(q,uHL[1].xyz),cone=smoothstep(.80,.985,cn)+.35*smoothstep(.55,.9,cn); float at=uHL[0].w*cone/(1.+l*l*.05)*smoothstep(75.,20.,l); c+=df*vec3(1.,.90,.74)*at*sat(dot(N,-q)*.85+.15); }
  if(uHL[2].w>0.&&!car){ vec3 q=p-uHL[2].xyz; float l=length(q); c+=df*vec3(1.,.03,.012)*uHL[2].w*sat(dot(N,-q/l)*.7+.3)/(.35+l*l); }
  c+=al*M.z*70.;
  c=vol(c);
  if(uDbg>.5){ int k=int(uDbg+.5); c=k==1?al:k==2?N*.5+.5:k==3?vec3(G.z):k==4?vec3(ao):k==5?vec3(sh):k==6?vec3(M.x,M.x*.7,.0):k==7?textureLod(uVol,uv,0.).rgb*.25:vec3(fract(z*.1)); }
  o=vec4(c,1.); }`);

    prog('taa', null, `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uC,uH,uAux; uniform vec4 uIn; uniform vec2 uJit; uniform vec4 uK; // blend, reset, still, sharp
vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 rg(vec3 y){ return vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z); }
vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 it(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
vec4 hist(vec2 u){ vec2 sz=vec2(textureSize(uH,0)),p=u*sz,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2; vec2 t0=(c-1.)/sz,t3=(c+2.)/sz,t12=(c+w2/w12)/sz;
  vec4 r=textureLod(uH,vec2(t12.x,t0.y),0.)*w12.x*w0.y+textureLod(uH,vec2(t0.x,t12.y),0.)*w0.x*w12.y+textureLod(uH,t12,0.)*w12.x*w12.y+textureLod(uH,vec2(t3.x,t12.y),0.)*w3.x*w12.y+textureLod(uH,vec2(t12.x,t3.y),0.)*w12.x*w3.y; float s=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return r/s; }
void main(){ vec2 ip=uv*uIn.xy,c0=floor(ip)+.5; vec3 m1=vec3(0.),m2=vec3(0.),s=vec3(0.),mn=vec3(1e9),mx=vec3(-1e9); float w=0.,wm=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=c0+vec2(x,y); vec2 u=clamp(q*uIn.zw,uIn.zw*.5,1.-uIn.zw*.5); vec3 c=yc(tm(max(textureLod(uC,u,0.).rgb,0.))); vec2 d=q-uJit-ip; float k=exp(-2.1*dot(d,d)); s+=c*k; w+=k; wm=max(wm,k); m1+=c; m2+=c*c; mn=min(mn,c); mx=max(mx,c); }
  s/=w; m1/=9.; m2/=9.; vec2 v=textureLod(uAux,uv,0.).xy,pu=uv-v; bool off=pu!=clamp(pu,0.,1.); if(off||uK.y>.5){ o=vec4(it(rg(s)),1.); return; }
  vec4 h=hist(pu); vec3 hy=yc(tm(max(h.rgb,0.))); 
  if(uK.z>.5){ float n=min(h.a+wm,4000.); o=vec4(max(it(rg(mix(hy,s,wm/n))),0.),n); return; }
  vec3 sd=sqrt(max(m2-m1*m1,0.))*1.15,lo=max(mn,m1-sd),hi=min(mx,m1+sd),ce=(lo+hi)*.5,ex=(hi-lo)*.5+1e-4,r=hy-ce; float t=max(max(abs(r.x/ex.x),abs(r.y/ex.y)),abs(r.z/ex.z)); if(t>1.) hy=ce+r/t;
  float sp=length(v*uIn.xy),k=mix(uK.x,uK.x*2.2,sat(sp*.04)); k=max(k*wm,.018); k=mix(k,.35,sat((t-1.)*.12)); o=vec4(max(it(rg(mix(hy,s,k))),0.),1.); }`.replace(/sat\(/g, 'clamp01(').replace('in vec2 uv;', 'in vec2 uv; float clamp01(float x){ return clamp(x,0.,1.); }'));

    prog('tilemax', null, `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uAux; uniform vec4 uS; uniform float uK;
void main(){ vec2 b=vec2(0.); float m=0.; for(int y=0;y<6;y++)for(int x=0;x<6;x++){ vec2 v=textureLod(uAux,uv+(vec2(x,y)/5.-.5)*uS.xy,0.).xy*uK; float l=dot(v*uS.zw,v*uS.zw); if(l>m){m=l;b=v;} } o=vec4(b,0.,1.); }`);
    prog('neighmax', null, `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uTile; uniform vec4 uS;
void main(){ vec2 b=vec2(0.); float m=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 v=textureLod(uTile,uv+vec2(x,y)*uS.xy,0.).xy; float l=dot(v*uS.zw,v*uS.zw); if(l>m){m=l;b=v;} } o=vec4(b,0.,1.); }`);
    prog('mblur', null, `
#use hash
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uC,uAux,uMax; uniform vec4 uS; uniform vec3 uK; // out size, scale, samples, frame
float cone(float d,float l){ return sat(1.-d/max(l,1e-3)); } float cyl(float d,float l){ return 1.-smoothstep(.95*l,1.05*l+1e-3,d); } float sz(float a,float b){ return sat(1.-(a-b)/(.08*min(a,b)+.05)); }
void main(){ vec3 c=textureLod(uC,uv,0.).rgb; float n=fract(ign(gl_FragCoord.xy)+uK.z*.61803399); vec2 tj=(vec2(n,fract(n*7.13))-.5)*.02; vec2 vm=textureLod(uMax,uv+tj,0.).xy; float lm=length(vm*uS.xy); if(lm<1.){ o=vec4(c,0.); return; } float cap=min(1.,.05*uS.x/lm); vm*=cap;
  vec4 a=textureLod(uAux,uv,0.); float lc=max(length(a.xy*uK.x*uS.xy),.5),w=1./lc; vec3 s=c*w; int N=int(uK.y);
  for(int i=0;i<N;i++){ float t=mix(-1.,1.,(float(i)+n)/float(N))*.5; vec2 u=uv+vm*t; if(u!=clamp(u,0.,1.)) continue; vec4 b=textureLod(uAux,u,0.); float d=length(vm*t*uS.xy),lb=max(length(b.xy*uK.x*uS.xy),.5); float k=sz(b.z,a.z)*cone(d,lb)+sz(a.z,b.z)*cone(d,lc)+cyl(d,lb)*cyl(d,lc)*2.; s+=textureLod(uC,u,0.).rgb*k; w+=k; }
  o=vec4(s/w,sat((w-1./lc)/w*1.4)); }`);
    prog('mbmix', null, `in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uC,uM; void main(){ vec4 m=textureLod(uM,uv,0.); o=vec4(mix(textureLod(uC,uv,0.).rgb,m.rgb,m.a),1.); }`);
    prog('dof', null, `
#use hash
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uC,uAux; uniform vec4 uS; uniform vec4 uF; // focus, aperture px, frame
float coc(float z){ return clamp((1./uF.x-1./max(z,.1))*uF.x*uF.y,-uF.y,uF.y); }
void main(){ float zc=textureLod(uAux,uv,0.).z,cc=abs(coc(zc)); vec3 s=textureLod(uC,uv,0.).rgb; float w=1.,n=ign(gl_FragCoord.xy+uF.z*5.588)*TAU; for(int i=0;i<30;i++){ float r=sqrt((float(i)+.5)/30.)*uF.y,t=float(i)*2.39996+n; vec2 u=uv+vec2(cos(t),sin(t))*r*uS.zw; float z=textureLod(uAux,u,0.).z,cs=abs(coc(z)); if(z>zc) cs=min(cs,cc*1.6+.5); float k=smoothstep(r-1.2,r+1.2,cs); vec3 c=min(textureLod(uC,u,0.).rgb,vec3(60.)); s+=c*k; w+=k; } o=vec4(s/w,1.); }`);
    prog('down', null, `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uC; uniform vec2 uTx; uniform float uFirst;
vec3 t(float x,float y){ vec3 c=textureLod(uC,uv+vec2(x,y)*uTx,0.).rgb; return uFirst>.5?min(c,vec3(900.)):c; } vec3 k4(vec3 a,vec3 b,vec3 c,vec3 d){ if(uFirst<.5) return (a+b+c+d)*.25; vec4 w=1./(1.+vec4(max(a.r,a.g),max(b.r,b.g),max(c.r,c.g),max(d.r,d.g))); return (a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.)); }
void main(){ vec3 a=t(-2.,2.),b=t(0.,2.),c=t(2.,2.),d=t(-2.,0.),e=t(0.,0.),f=t(2.,0.),g=t(-2.,-2.),h=t(0.,-2.),i=t(2.,-2.),j=t(-1.,1.),k=t(1.,1.),l=t(-1.,-1.),m=t(1.,-1.); o=vec4(max(k4(j,k,l,m)*.5+(k4(a,b,d,e)+k4(b,c,e,f)+k4(d,e,g,h)+k4(e,f,h,i))*.125,0.),1.); }`);
    prog('up', null, `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uC,uB; uniform vec2 uTx; uniform float uK;
void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) s+=textureLod(uB,uv+vec2(x,y)*uTx,0.).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(mix(textureLod(uC,uv,0.).rgb,s/16.,uK),1.); }`);
    prog('expo', null, `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uB,uP; uniform vec3 uK; // rate, reset, key
void main(){ float s=0.,w=0.; for(int y=0;y<9;y++)for(int x=0;x<14;x++){ vec2 u=(vec2(x,y)+.5)/vec2(14.,9.); float k=exp(-3.*dot(u-vec2(.5,.45),u-vec2(.5,.45))); s+=log(max(dot(textureLod(uB,u,0.).rgb,vec3(.2126,.7152,.0722)),1e-3))*k; w+=k; } float e=uK.z/max(exp(s/w),.02); float p=texelFetch(uP,ivec2(0),0).r; e=uK.y>.5||!(p>0.)?e:mix(p,e,uK.x); o=vec4(clamp(e,.02,6.),0.,0.,1.); }`);

    // Film finish: lens, bloom, AgX tone curve and grade.
    prog('final', null, `
#use hash
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uC,uB,uE; uniform vec4 uS,uG; uniform vec3 uLift,uGain; uniform vec4 uTone; uniform float uFade,uRaw,uSpeed;
vec3 agx(vec3 v){ v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v; v=(clamp(log2(max(v,1e-10)),-12.47393,4.026069)+12.47393)/16.5; vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232; return v; }
vec3 agxO(vec3 v){ return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v; }
void main(){ vec2 q=uv-.5; float r2=dot(q*vec2(1.,.8),q*vec2(1.,.8)); if(uRaw>.5){ vec3 c=textureLod(uC,uv,0.).rgb; o=vec4(uRaw>1.5?c:pow(sat(c),vec3(1./2.2)),1.); return; }
  vec2 ca=q*r2*uG.w; vec3 c=vec3(textureLod(uC,uv+ca,0.).r,textureLod(uC,uv,0.).g,textureLod(uC,uv-ca,0.).b); vec3 n=textureLod(uC,uv+vec2(0.,uS.w),0.).rgb,s=textureLod(uC,uv-vec2(0.,uS.w),0.).rgb,e=textureLod(uC,uv+vec2(uS.z,0.),0.).rgb,w=textureLod(uC,uv-vec2(uS.z,0.),0.).rgb; vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w))); c=clamp(c+(c-(n+s+e+w)*.25)*uTone.w,lo*.85,hi*1.1); c=max(c,0.);
  vec3 bl=textureLod(uB,uv,0.).rgb; c=mix(c,bl,uTone.z); float ex=texelFetch(uE,ivec2(0),0).r*uG.x; c*=ex; c*=1.-uG.y*smoothstep(.06,.55,r2);
  if(uG.z>.5){ c*=uGain; c=agx(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(uTone.x)); l=pow(max(l,0.),uTone.x); c=max(l+(c-l)*uTone.y,0.); c=agxO(c); l=sat(dot(c,vec3(.2126,.7152,.0722))); c+=uLift*(1.-l)*(1.-l)*l*4.; }
  else c=pow(c/(1.+c),vec3(1./2.2));
  float g=h33(ivec3(gl_FragCoord.xy,int(uFade*0.)+int(uSpeed))).x-.5; c+=g*(uG.z>.5?.030:.004)*(1.-.6*sat(c.g)); o=vec4(sat(c)*uFade,1.); }`);
  }

  // ---- render targets --------------------------------------------------------
  const OUT = new Set(['taa', 'mb', 'mbh', 'dof', 'blo', 'blu', 'exp']); let fresh = 1;
  // Render targets are pooled by size and swapped, never freed while driving: rebuilding them on the fly could hang Intel graphics.
  const FIXED = new Set(['sh', 'cube', 'cubeD']), pools = { out: new Map(), in: new Map() }, cur = {};
  function pool(name, key, mine) {
    const P = pools[name]; if (cur[name] === key) return true; const grab = O => { const o = {}; for (const k in O) if (mine(k)) { o[k] = O[k]; delete O[k]; } return o; }; if (cur[name]) P.set(cur[name], { T: grab(T), F: grab(F) }); cur[name] = key; GLX.unbind();
    const hit = P.get(key); if (hit) { P.delete(key); Object.assign(T, hit.T); Object.assign(F, hit.F); return true; }
return false;
  }
  function resize(W, H) {
    OW = Math.max(2, W | 0); OH = Math.max(2, H | 0); w = Math.max(2, Math.round(OW * cfg.scale)); h = Math.max(2, Math.round(OH * cfg.scale)); fresh = 1; acc = 0;
    const same = pool('out', [OW, OH, cfg.mbHalf].join(), k => OUT.has(k)), inn = pool('in', [w, h, cfg.refl].join(), k => !OUT.has(k) && !FIXED.has(k)); if (!same) { prev = null; hist = 0; }
    const N = { filter: 'n' }, mk = (n, a, b, fmt, o) => T[n] = tex({ w: a, h: b, fmt, ...o });
    if (!inn) {
    mk('gA', w, h, 'rgba8', N); mk('gN', w, h, 'rgba16f', N); mk('gM', w, h, 'rgba8', N); mk('gD', w, h, 'd24', N); F.g = fbo([T.gA, T.gN, T.gM], T.gD);
    mk('aux', w, h, 'rgba16f', N); F.aux = fbo([T.aux]);
    const hw = w + 1 >> 1, hh = h + 1 >> 1; mk('ao', hw, hh, 'r8'); F.ao = fbo([T.ao]); T.aob = [0, 1].map(() => tex({ w: hw, h: hh, fmt: 'r8' })); F.aob = T.aob.map(t => fbo([t]));
    const vw = Math.ceil(w / 3), vh = Math.ceil(h / 3); T.vol = [0, 1].map(() => tex({ w: vw, h: vh, fmt: 'rgba16f' })); F.vol = T.vol.map(t => fbo([t]));
    const rw = Math.ceil(w / cfg.refl * 1.2), rh = Math.ceil(h / cfg.refl * 1.2); mk('refl', rw, rh, 'rgba16f'); mk('reflD', rw, rh, 'd24', N); F.refl = fbo([T.refl], T.reflD); mk('lake', rw, rh, 'rgba16f'); mk('lakeD', rw, rh, 'd24', N); F.lake = fbo([T.lake], T.lakeD);
    mk('hdr', w, h, 'r11'); F.hdr = fbo([T.hdr]); mk('part', hw, hh, 'rgba16f'); F.part = fbo([T.part]);
    const tw = Math.ceil(w / 20), th = Math.ceil(h / 20); T.tile = [0, 1].map(i => tex({ w: tw, h: th, fmt: 'rg16f', filter: i ? 'l' : 'n' })); F.tile = T.tile.map(t => fbo([t])); } if (same) return;
    T.taa = [0, 1].map(() => tex({ w: OW, h: OH, fmt: 'rgba16f' })); F.taa = T.taa.map(t => fbo([t])); mk('mb', OW, OH, 'r11'); F.mb = fbo([T.mb]); mk('mbh', cfg.mbHalf ? OW + 1 >> 1 : OW, cfg.mbHalf ? OH + 1 >> 1 : OH, 'rgba16f'); F.mbh = fbo([T.mbh]); mk('dof', OW, OH, 'rgba16f'); F.dof = fbo([T.dof]);
    T.blo = []; T.blu = []; F.blo = []; F.blu = []; let bw = OW, bh = OH; for (let i = 0; i < 6; i++) { bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); T.blo.push(tex({ w: bw, h: bh, fmt: 'rgba16f' })); F.blo.push(fbo([T.blo[i]])); if (i < 5) { T.blu.push(tex({ w: bw, h: bh, fmt: 'rgba16f' })); F.blu.push(fbo([T.blu[i]])); } }
    T.exp = [0, 1].map(() => tex({ w: 1, h: 1, fmt: 'rgba16f', filter: 'n' })); F.exp = T.exp.map(t => fbo([t]));
  }
  const kept = {}; function shadowTargets() {
    if (T.sh && T.sh.w === cfg.shadow) return; if (T.sh) kept['s' + T.sh.w] = [T.sh, F.sh]; const old = kept['s' + cfg.shadow]; if (old) { [T.sh, F.sh] = old; casc.forEach(c => c.age = 1e9); return; }
    T.sh = tex({ w: cfg.shadow, h: cfg.shadow, d: 4, type: 'array', fmt: 'd24', filter: 'n' }); F.sh = [0, 1, 2, 3].map(i => fbo([], { t: T.sh, layer: i })); casc.forEach(c => c.age = 1e9);
  }
  function cubeTargets() {
    if (T.cube && T.cube.w === cfg.cube) return; if (T.cube) kept['c' + T.cube.w] = [T.cube, T.cubeD, F.cube]; const old = kept['c' + cfg.cube]; if (old) { [T.cube, T.cubeD, F.cube] = old; cubeFace = -1; return; }
    T.cube = tex({ w: cfg.cube, h: cfg.cube, type: 'cube', fmt: 'rgba16f' }); T.cubeD = tex({ w: cfg.cube, h: cfg.cube, fmt: 'd24', filter: 'n' }); F.cube = [0, 1, 2, 3, 4, 5].map(i => fbo([{ t: T.cube, face: i }], T.cubeD)); cubeFace = -1;
  }

  // ---- per-view constants ----------------------------------------------------
  function bindView(name, v) {
    const s = R.sky, b = buf; b.set(v.VP, 0); b.set(v.V, 16); b.set(v.P, 32); b.set(v.iVP || M4.inv(v.VP), 48); b.set(v.VP0 || v.VP, 64); b.set(v.PVP || v.VP, 80);
    casc.forEach((c, i) => c.m && b.set(c.m, 96 + i * 16)); b.set(env.lightFactor==null?s.sh:s.sh.map((v,i)=>i%4===3?v:v*env.lightFactor), 160); b.set([v.eye[0], v.eye[1], v.eye[2], env.time], 196); b.set([S0.eye[0], S0.eye[1], S0.eye[2], 0], 200); b.set([v.w, v.h, 1 / v.w, 1 / v.h], 204); b.set([v.jx || 0, v.jy || 0, frame % 1024, S0.dt], 208);
    b.set([...s.sun, 0], 212); b.set([...s.sunCol.map((v,i)=>v*(env.sunFactor??1)*(env.sunTint?env.sunTint[i]:1)), 0], 216); b.set(casc.map(c => c.size), 220); b.set(casc.map(c => c.range), 224); b.set(env.fog, 228); b.set([0, 0, 0, env.g], 232); b.set([...env.wind, 0], 236); b.set(v.clip || [0, 0, 0, 1], 240);
    b.set([env.wet, env.puddles, env.cloud[0], env.cloud[1]], 244); b.set([fx.soft ? 1 : 1, 0, 0, 0], 248); b.set([fx.noise, fx.normal, fx.rough, fx.ao], 252); b.set([fx.sky, fx.sss, 0, 0], 256);
    let u = ubos[name]; if (!u) { u = ubos[name] = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, u); gl.bufferData(gl.UNIFORM_BUFFER, FR * 4, gl.DYNAMIC_DRAW); }
    gl.bindBuffer(gl.UNIFORM_BUFFER, u); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, b); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, u);
  }
  let smpCmp, smpRaw;
  const bindShadow = p => p.tex('uShC', T.sh, smpCmp).tex('uShD', T.sh, smpRaw).set({ uShQ: [fx.soft ? cfg.pcss[0] : 1, fx.soft ? cfg.pcss[1] : 1, fx.soft ? .0135 : .0004, 1] });
  const bindFwd = p => bindShadow(p).tex('uSkyLow', R.sky.env).tex('uN3', R.sky.noise3);
  const bindWorld = p => p.tex('uH', R.stage.tH).tex('uRoad', R.stage.tRoad).tex('uLand', R.stage.tLand);

  // ---- shadows ---------------------------------------------------------------
  const casc = [{ r: 15, ahead: 9, every: 1, turn: 3 }, { r: 46, ahead: 34, every: 2, turn: 8 }, { r: 190, ahead: 140, every: 6, turn: 16 }, { r: 3.7, car: 1 }].map((c, i) => ({ ...c, i, age: 1e9, size: c.r * 2, range: 1 }));
  const BIAS = new Float32Array([.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1]);
  function drawCascade(c, ctr) {
    const L = R.sky.sun, rt = V3.norm(V3.cross([0, 1, 0], L)), up = V3.cross(L, rt), tx = c.r * 2 / cfg.shadow, a = Math.round(V3.dot(ctr, rt) / tx) * tx, b = Math.round(V3.dot(ctr, up) / tx) * tx, d = V3.dot(ctr, L), o = V3.add(V3.add(V3.mul(rt, a), V3.mul(up, b)), V3.mul(L, d)), zn = c.car ? c.r : c.r + 125, zf = c.car ? c.r + 9 : c.r + 45;
    const V = M4.look(V3.mad(o, L, zn), V3.mul(L, -1), up), P = M4.ortho(c.r, c.r, 0, zn + zf), VP = M4.mul(P, V); c.m = M4.mul(BIAS, VP); c.range = zn + zf; c.size = c.r * 2; c.age = 0; c.ctr = ctr;
    const v = { VP, V, P, eye: V3.mad(o, L, zn), planes: frustum(VP), w: cfg.shadow, h: cfg.shadow, casc: c.i }; v.planes.length = 5; // keep casters nearer the sun than the box
    target(F.sh[c.i]); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); bindView('sh' + c.i, v); gl.depthFunc(gl.ALWAYS); GLX.progs.farz.use(); quad(); gl.depthFunc(gl.LEQUAL);
    for (const l of layers) if (c.car ? l.carShadow : !l.carShadow) l.render('shadow', v); gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  // Forest shadows and mirrors are refreshed in turns so no single frame pays for all of them. The car's own shadow is always current.
  const turnAge = { refl: 1e9, lake: 1e9 };
  function plan(cam, all, rf) {
    const f = V3.norm([cam.fwd[0], 0, cam.fwd[2]]), jobs = []; for (const c of casc) { if (c.car) continue; c.age++; c.next = V3.mad(cam.pos, f, c.ahead); const far = !c.ctr || V3.len(V3.sub(c.next, c.ctr)) > c.r * .55, k = far || all || c.age > 1e8 ? 1e9 : c.age / (cfg.turns ? c.turn : c.every); if (k >= 1) jobs.push([k, c]); }
    for (const n of ['refl', 'lake']) { turnAge[n]++; if (!(n === 'refl' ? rf.puddle : rf.lake)) { turnAge[n] = 1e9; continue; } const k = all || !cfg.turns || turnAge[n] > 1e8 ? 1e9 : turnAge[n] / (n === 'refl' ? 2 : 3); if (k >= 1) jobs.push([k, n]); }
    jobs.sort((a, b) => b[0] - a[0]); return new Set(jobs.filter((j, i) => i === 0 || (hist < 3 ? j[0] >= 1e8 : i < 2 && j[0] >= 1e8) || !cfg.turns).map(j => j[1]));
  }
  function shadows(todo) {
    for (const c of casc) if (!c.car && todo.has(c)) drawCascade(c, c.next); const k = casc[3], on = R.car && R.car.visible && V3.len(V3.sub(R.car.pos, R.camera)) < 160;
    if (on) drawCascade(k, V3.add(R.car.pos, [0, .15, 0])); else k.m = new Float32Array(16);
  }

  const dl = new Float32Array(160), rv = new Float32Array(80), ri = new Float32Array(5); function carDeltas() { dl.set(R.car.delta, 0); const L = R.rivals ? R.rivals.list : []; for (let i = 0; i < 9; i++) dl.set(L[i] ? L[i].delta : M4.id(), 16 + i * 16); return dl; }
  // analytic shadows for the five nearest rivals
  function rivalMats() { const L = (R.rivals ? R.rivals.list : []).filter(c => c.visible).map(c => [V3.len(V3.sub(c.pos, R.camera)), c]).filter(q => q[0] < 130).sort((a, b) => a[0] - b[0]).slice(0, 5); L.forEach((q, i) => { rv.set(M4.inv(q[1].model), i * 16); ri[i] = q[1].id; }); return L.length; }
  function forwardScene(kind, v, F0, fw, fh) {
    target(F0, fw, fh); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); bindView(kind, v); gl.disable(gl.DEPTH_TEST); GLX.progs.sky.use().tex('uSky', R.sky.cube); quad(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); if (v.flip) gl.frontFace(gl.CW);
    for (const l of layers) l.render(v.kind, v); gl.frontFace(gl.CCW);
  }
  // Planar reflection: draw the world mirrored in the water plane.
  const RVP = {};
  function reflect(cam, V, P, n, d, name) {
    RVP[name] = M4.mul(P, V);
    const m = M4.mirror(n, d), Vr = M4.mul(V, m), VP = M4.mul(P, Vr), k = 2 * (V3.dot(n, cam.pos) + d), eye = V3.mad(cam.pos, n, -k), v = { VP, V: Vr, P, eye, planes: frustum(VP), clip: [...n, d - .02], w: F[name].w, h: F[name].h, kind: 'refl', flip: true, far: name === 'refl' ? 190 : 1200 };
    forwardScene(name, v, F[name]);
  }
  const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
  function envCube(at) {
    const first = cubeFace < 0, n = first ? 6 : cfg.cubeFaces; if (first) cubeFace = 0;
    for (let i = 0; i < n; i++) { const f = cubeFace; cubeFace = (cubeFace + 1) % 6; const V = M4.look(at, ...FACES[f]), P = M4.persp(Math.PI / 2, 1, .6, 900), VP = M4.mul(P, V); forwardScene('cube' + f, { VP, V, P, eye: at, planes: frustum(VP), w: cfg.cube, h: cfg.cube, kind: 'cube', far: 260 }, F.cube[f], cfg.cube, cfg.cube); }
    // no mipmaps here or for the mirror: every copy job in the running game is gone, because Intel's copy engine kept hanging. Rough surfaces use the pre-blurred sky instead.
  }

  // ---- GPU timing (developer overlay) ----------------------------------------
  const tm = { on: false, cur: null, pend: [], ms: {} };
  function mark(name) { if (!tm.on || !GLX.tq) return; const q = GLX.tq; if (tm.cur) { gl.endQuery(q.TIME_ELAPSED_EXT); tm.pend.push(tm.cur); tm.cur = null; } if (name) { const o = gl.createQuery(); gl.beginQuery(q.TIME_ELAPSED_EXT, o); tm.cur = { name, o }; } while (tm.pend.length && gl.getQueryParameter(tm.pend[0].o, gl.QUERY_RESULT_AVAILABLE)) { const p = tm.pend.shift(), v = gl.getQueryParameter(p.o, gl.QUERY_RESULT) / 1e6; tm.ms[p.name] = lerp(tm.ms[p.name] || v, v, .1); gl.deleteQuery(p.o); } }

  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  // cam: {pos, fwd, up, fov, cut, still}
  function frameDraw(cam, dt) {
    const Pg = GLX.progs, st = R.stage; frame++; R.stats = { draws: 0, tris: 0 }; const cut = cam.cut || !prev; if (cut || !cam.still) acc = 0; else acc++;
    shadowTargets(); cubeTargets(); GLX.unbind();
    const V = M4.look(cam.pos, cam.fwd, cam.up || [0, 1, 0]), P0 = M4.persp(cam.fov, OW / OH, cam.near || .18, 4200), VP0 = M4.mul(P0, V), n = cam.still ? 1 + (acc % 256) : 1 + frame % 16, jx = (halton(n, 2) - .5) * 2 / w, jy = (halton(n, 3) - .5) * 2 / h, P = P0.slice(); P[8] = -jx; P[9] = -jy; const VP = M4.mul(P, V);
    S0 = { eye: cam.pos, dt }; R.camera = cam.pos; const main = { VP, V, P, iVP: M4.inv(VP), VP0, PVP: cut ? VP0 : prev.VP0, eye: cam.pos, w, h, jx, jy, planes: frustum(VP0), kind: 'g', far: 4000, fwd: cam.fwd };
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    mark('setup'); R.terrain.select(cam.pos[0], cam.pos[2]); for (const l of layers) l.prepare && l.prepare(cam, main, dt); R.water && R.water.prepare(cam, main, dt);
    const rf = R.water && fx.refl && !cfg.flat ? R.water.planes(cam, main) : {}, todo = plan(cam, cut || fresh, rf); mark('shadow'); shadows(todo);
    mark('refl'); if (todo.has('refl')) { reflect(cam, V, P0, rf.puddle.n, rf.puddle.d, 'refl'); turnAge.refl = 0; } if (todo.has('lake')) { reflect(cam, V, P0, [0, 1, 0], 0, 'lake'); turnAge.lake = 0; }
    mark('cube'); if (R.car && R.car.visible && (cubeFace < 0 || !cfg.turns || frame & 1)) envCube(V3.add(R.car.pos, [0, 1.05, 0]));
    mark('gbuf'); target(F.g); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); bindView('main', main); layers.forEach((l, i) => { if (i) mark('g' + i); l.render('g', main); }); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    mark('aux'); target(F.aux); Pg.aux.use().set({ uCar: carDeltas() }).tex('gD', T.gD).tex('gM', T.gM); quad();
    mark('ao'); const i0 = frame & 1, i1 = 1 - i0;
    if (fx.ao && cfg.ao) { target(F.ao); Pg.gtao.use().set({ uQ: [cfg.ao, 1.5, 0, 0] }).tex('gD', T.gD).tex('gN', T.gN).tex('uAux', T.aux); quad(); target(F.aob[i0]); Pg.aoblur.use().set({ uTx: [1 / T.ao.w, 1 / T.ao.h], uK: cut || fresh ? 0 : .8 }).tex('uAO', T.ao).tex('uAux', T.aux).tex('uPrev', T.aob[i1]); quad(); }
    else { target(F.aob[i0]); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    mark('vol'); target(F.vol[i0]); bindWorld(bindFwd(Pg.vol.use())).set({ uQ: [cfg.vol, cut || fresh ? 0 : .88, fx.vol, 0] }).tex('uAux', T.aux).tex('uPrev', T.vol[i1]); quad();
    mark('light'); target(F.hdr); const C = R.car || {}; bindWorld(bindFwd(Pg.light.use())).set({ uOpt: [0, 0, fx.refl && rf.puddle ? 1 : 0, C.visible ? 1 : 0], uCarI: C.model ? M4.inv(C.model) : M4.id(), uRVP: RVP.refl || VP0, uRn: rivalMats(), uRv: rv, uRi: ri, uDbg: R.debug, uHL: C.lights || new Float32Array(12) }).tex('gA', T.gA).tex('gN', T.gN).tex('gM', T.gM).tex('gD', T.gD).tex('uAO', T.aob[i0]).tex('uVol', T.vol[i0]).tex('uRefl', T.refl).tex('uSky', R.sky.cube).tex('uCar', T.cube); quad();
    if (!R.debug) {
      mark('fwd'); if (R.water) R.water.render(main, { T, lake: fx.refl && !cfg.flat && rf.lake, rvp: RVP.lake || VP0, bindFwd, bindWorld }); if (R.car && R.car.glass) R.car.glass(main, { T, bindFwd, bindWorld });
      mark('part'); if (R.particles && fx.particles) { target(F.part); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); if (R.particles.render(main, { T, bindFwd, bindWorld })) { target(F.hdr); R.particles.composite(main, T); } target(F.hdr); R.particles.solids && R.particles.solids(main, { T, bindFwd, bindWorld }); }
    }
    mark('taa'); target(F.taa[i0]); Pg.taa.use().set({ uIn: [w, h, 1 / w, 1 / h], uJit: [jx * w / 2, jy * h / 2], uK: [.11, cut ? 1 : 0, cam.still && acc > 1 ? 1 : 0, 0] }).tex('uC', T.hdr).tex('uH', T.taa[i1]).tex('uAux', T.aux); quad(); let out = T.taa[i0];
    if (fx.mb && !cut && !R.debug && !cam.still) { mark('mb'); const k = Math.min(1, (cam.shutter || 1 / 50) / Math.max(dt, 1 / 240)); target(F.tile[0]); Pg.tilemax.use().set({ uS: [20 / w, 20 / h, OW, OH], uK: k }).tex('uAux', T.aux); quad(); target(F.tile[1]); Pg.neighmax.use().set({ uS: [1 / T.tile[0].w, 1 / T.tile[0].h, OW, OH] }).tex('uTile', T.tile[0]); quad(); target(F.mbh); Pg.mblur.use().set({ uS: [OW, OH, 1 / OW, 1 / OH], uK: [k, cfg.mb, frame % 64] }).tex('uC', out).tex('uAux', T.aux).tex('uMax', T.tile[1]); quad(); target(F.mb); Pg.mbmix.use().tex('uC', out).tex('uM', T.mbh); quad(); out = T.mb; }
    if (R.dof && !R.debug) { target(F.dof); Pg.dof.use().set({ uS: [OW, OH, 1 / OW, 1 / OH], uF: [R.dof[0], R.dof[1] * OH / 900, cam.still ? 0 : frame % 32, 0] }).tex('uC', out).tex('uAux', T.aux); quad(); out = T.dof; }
    mark('bloom'); let src = out; for (let i = 0; i < 6; i++) { target(F.blo[i]); Pg.down.use().set({ uTx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }).tex('uC', src); quad(); src = T.blo[i]; }
    for (let i = 4; i >= 0; i--) { target(F.blu[i]); Pg.up.use().set({ uTx: [1 / src.w, 1 / src.h], uK: .62 }).tex('uC', T.blo[i]).tex('uB', src); quad(); src = T.blu[i]; }
    target(F.exp[i0]); Pg.expo.use().set({ uK: [1 - Math.exp(-dt * 1.4), cam.cut || hist < 2 ? 1 : 0, .235] }).tex('uB', T.blo[3]).tex('uP', T.exp[i1]); quad(); hist++;
    mark('final'); const g = R.grade; target(null, OW, OH); Pg.final.use().set({ uS: [OW, OH, 1 / OW, 1 / OH], uG: [env.exposure, .34, fx.grade, .0015], uTone: [g.contrast, g.sat, fx.grade ? .055 : .02, R.debug ? 0 : .95], uLift: g.lift, uGain: g.gain, uFade: cam.fade === undefined ? 1 : cam.fade, uRaw: R.debug ? (R.debug === 1 || R.debug > 6.5 ? 1 : 2) : 0, uSpeed: frame % 997 }).tex('uC', out).tex('uB', src).tex('uE', T.exp[i0]); quad();
    mark(null); prev = { VP0 }; fresh = 0;
  }
  R.grade = { contrast: 1.22, sat: 1.22, lift: [-.006, .002, .012], gain: [1.03, 1, .955] };

  function init() {
    gl = GLX.gl; const u0 = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, u0); gl.bufferData(gl.UNIFORM_BUFFER, FR * 4, gl.STATIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, u0); smpCmp = gl.createSampler(); smpRaw = gl.createSampler(); const set = (s, k, v) => gl.samplerParameteri(s, gl[k], v);
    for (const s of [smpCmp, smpRaw]) { set(s, 'TEXTURE_WRAP_S', gl.CLAMP_TO_EDGE); set(s, 'TEXTURE_WRAP_T', gl.CLAMP_TO_EDGE); } set(smpCmp, 'TEXTURE_MIN_FILTER', gl.LINEAR); set(smpCmp, 'TEXTURE_MAG_FILTER', gl.LINEAR); set(smpCmp, 'TEXTURE_COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE); set(smpCmp, 'TEXTURE_COMPARE_FUNC', gl.LEQUAL); set(smpRaw, 'TEXTURE_MIN_FILTER', gl.NEAREST); set(smpRaw, 'TEXTURE_MAG_FILTER', gl.NEAREST);
  }
  return { programs, init, resize, frame: frameDraw, layers, bindFwd, bindWorld, bindShadow, bindView, tm, get size() { return [OW, OH, w, h]; }, get T() { return T; }, get F() { return F; }, invalidateShadows() { casc.forEach(c => c.age = 1e9); }, reset() { prev = null; } };
})();
