'use strict';
// GLSL building blocks shared by every material and pass.
{
const C = GLX.chunk;

C('head', `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler3D;
precision highp samplerCube; precision highp sampler2DShadow; precision highp sampler2DArrayShadow;
#define PI 3.14159265359
#define TAU 6.28318530718
#define sat(x) clamp(x,0.,1.)
float sq(float x){ return x*x; }
float remap(float v,float a,float b,float c,float d){ return c+(v-a)*(d-c)/(b-a); }
mat2 rot2(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
`);

// Per-view constants. Offsets are mirrored in render.js (FRAME_*).
C('frame', `
layout(std140) uniform Frame {
  mat4 VP, V, P, iVP, VP0, PVP;
  mat4 SM[4];
  vec4 SH[9];
  vec4 eye, lod, res, jit, sunDir, sunCol, csmR, csmZ, fogA, fogB, wind, clip, wet, view, fxA, fxB;
};
vec3 worldFromDepth(vec2 uv,float d){ vec4 c=iVP*vec4(uv*2.-1.,d*2.-1.,1.); return c.xyz/c.w; }
vec3 shE(vec3 n){ return max(vec3(0.),SH[0].rgb+SH[1].rgb*n.y+SH[2].rgb*n.z+SH[3].rgb*n.x+SH[4].rgb*n.x*n.y+SH[5].rgb*n.y*n.z+SH[6].rgb*(3.*n.z*n.z-1.)+SH[7].rgb*n.x*n.z+SH[8].rgb*(n.x*n.x-n.y*n.y)); }
`);

C('hash', `
uvec3 pcg3(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h33(ivec3 p){ return vec3(pcg3(uvec3(p+70000)))*(1./4294967295.); }
vec3 h32(vec2 p){ return h33(ivec3(floor(p),7)); }
float h12(vec2 p){ return h33(ivec3(floor(p),3)).x; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`);

// Tileable noise: "per" is the integer period in cells.
C('noise', `
#use hash
vec2 g2(ivec2 i,int per,int s){ i=((i%per)+per)%per; float a=h33(ivec3(i,s)).x*TAU; return vec2(cos(a),sin(a)); }
float gn(vec2 p,int per,int s){ vec2 f=fract(p); ivec2 i=ivec2(floor(p)); vec2 u=f*f*f*(f*(f*6.-15.)+10.);
  return 1.5*mix(mix(dot(g2(i,per,s),f),dot(g2(i+ivec2(1,0),per,s),f-vec2(1,0)),u.x),mix(dot(g2(i+ivec2(0,1),per,s),f-vec2(0,1)),dot(g2(i+ivec2(1,1),per,s),f-vec2(1,1)),u.x),u.y); }
float fbmT(vec2 p,int per,int oct,int s){ float a=1.,r=0.,n=0.; for(int i=0;i<oct;i++){ r+=a*gn(p,per,s+i); n+=a; a*=.5; p*=2.; per*=2; } return r/n; }
// distance to nearest and second nearest feature point, plus a cell id
vec3 worl(vec2 p,int per,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); float a=9.,b=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 c=i+ivec2(x,y); c=((c%per)+per)%per; vec3 h=h33(ivec3(c,s)); float d=length(vec2(x,y)+h.xy-f); if(d<a){b=a;a=d;id=h.z;}else if(d<b)b=d; } return vec3(a,b,id); }
`);

C('oct', `
vec2 octE(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); vec2 e=n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); return e; }
vec3 octD(vec2 e){ vec3 n=vec3(e,1.-abs(e.x)-abs(e.y)); float t=max(-n.z,0.); n.xy+=vec2(n.x>=0.?-t:t,n.y>=0.?-t:t); return normalize(n); }
`);

C('brdf', `
float dGGX(float nh,float a){ float a2=a*a,d=(nh*a2-nh)*nh+1.; return a2/(PI*d*d); }
float vSm(float nv,float nl,float a){ return .5/max(mix(2.*nl*nv,nl+nv,a),1e-4); }
vec3 fSch(vec3 f0,float u){ float f=pow(1.-u,5.); return f0+(1.-f0)*f; }
vec2 envAB(float nv,float r){ vec4 c=vec4(-1.,-.0275,-.572,.022)*r+vec4(1.,.0425,1.04,-.04); float a=min(c.x*c.x,exp2(-9.28*nv))*c.x+c.y; return vec2(-1.04,1.04)*a+c.zw; }
`);

// Height fog plus thin haze, coloured by the baked sky so distance melts into the horizon.
C('fog', `
uniform samplerCube uSkyLow;
float fogTau(vec3 a,vec3 b){ float d=distance(a,b),dy=(b.y-a.y)*fogA.y; float e=exp(-clamp((a.y-fogA.z)*fogA.y,-3.,30.)); float k=abs(dy)>1e-3?(1.-exp(-clamp(dy,-20.,20.)))/dy:1.; return d*(fogA.x*e*k+fogA.w); }
vec3 fogColor(vec3 rd){ vec3 d=normalize(vec3(rd.x,max(rd.y,.035),rd.z)); return textureLod(uSkyLow,d,4.5).rgb; }
vec3 applyFog(vec3 c,vec3 p){ float t=exp(-fogTau(eye.xyz,p)); return c*t+fogColor(normalize(p-eye.xyz))*(1.-t); }
`);

// Sun shadows: cascaded maps with a blocker search, so penumbrae widen with distance to the caster.
C('shadow', `
uniform sampler2DArrayShadow uShC;
uniform sampler2DArray uShD;
uniform vec4 uShQ; // blocker taps, filter taps, light tangent, on
vec2 vogel(int i,float n,float phi){ float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996323+phi; return r*vec2(cos(t),sin(t)); }
int cascadeOf(vec3 p,float dith){ for(int i=0;i<3;i++){ vec3 q=abs((SM[i]*vec4(p,1.)).xyz-.5); if(max(q.x,q.y)<.485-dith*.05&&q.z<.5) return i; } return 3; }
float sunTap(vec3 p){ int c=cascadeOf(p,0.); if(c>2) return 1.; vec3 s=(SM[c]*vec4(p,1.)).xyz; return texture(uShC,vec4(s.xy,float(c),s.z-.0006)); }
float carTap(vec3 p){ vec3 s=(SM[3]*vec4(p,1.)).xyz,q=abs(s-.5); return max(q.x,max(q.y,q.z))<.495?texture(uShC,vec4(s.xy,3.,s.z-.0015)):1.; }
float pcss(vec3 s,float c,float size,float range,float tx,float phi,float wide){
  float search=max(uShQ.z*wide,tx*2.)/size,zb=0.,nb=0.;
  for(int i=0;i<min(int(uShQ.x),16);i++){ float z=texture(uShD,vec3(s.xy+vogel(i,uShQ.x,phi)*search,c)).r; if(z<s.z-.0002){zb+=z;nb++;} }
  if(nb<.5) return 1.;
  float pen=clamp((s.z-zb/nb)*range*uShQ.z,tx*.9,uShQ.z*40.+tx)/size,sum=0.;
  for(int i=0;i<min(int(uShQ.y),24);i++) sum+=texture(uShC,vec4(s.xy+vogel(i,uShQ.y,phi+1.7)*pen,c,s.z-pen*size*.35/range));
  return sum/uShQ.y; }
float sunShadow(vec3 p,vec3 N,float noise){
  if(uShQ.w<.5) return 1.;
  float phi=noise*TAU,nl=sat(dot(N,sunDir.xyz)),v=1.,res0=float(textureSize(uShD,0).x);
  int c=cascadeOf(p,noise); if(c<3){ float tx=csmR[c]/res0; vec3 q=p+N*tx*(1.2+1.6*(1.-nl))+sunDir.xyz*tx*.6; vec3 s=(SM[c]*vec4(q,1.)).xyz; v=pcss(s,float(c),csmR[c],csmZ[c],tx,phi,26.); if(c==2){ vec3 e=abs(s-.5); v=mix(v,1.,smoothstep(.42,.48,max(e.x,e.y))); } }
  if(v>.01){ vec3 k=abs((SM[3]*vec4(p,1.)).xyz-.5); if(max(k.x,max(k.y,k.z))<.49){ float tx=csmR.w/res0; vec3 q=p+N*tx*(1.5+2.*(1.-nl))+sunDir.xyz*(tx*.8+.004); v*=pcss((SM[3]*vec4(q,1.)).xyz,3.,csmR.w,csmZ.w,tx,phi,5.); } }
  return v;
}
`);

// Slow cloud shadows drifting over the landscape, from the same noise the sky clouds use.
C('cloudsh', `
uniform sampler3D uN3;
float cloudShadow(vec3 p){ vec2 q=(p.xz+sunDir.xz/max(sunDir.y,.15)*(500.-p.y))*.00042+wind.xy*eye.w*.0011; float n=textureLod(uN3,vec3(q,.31),1.).r*.65+textureLod(uN3,vec3(q*2.7,.71),0.).r*.35; return mix(1.,smoothstep(wet.z-.09,wet.z+.12,n),wet.w); }
`);

// Material output. Three variants of each material: deferred, forward (reflections, env cube) and depth only.
C('gbuf', `
#use oct
#ifdef DEPTH
void writeG(vec3 alb,float ao,vec3 N,float rough,float metal,float sss,float coat,float emis,float id){}
#elif defined(FWD)
#use fog shadow brdf cloudsh
layout(location=0) out vec4 oC;
vec3 gWP;
void writeG(vec3 alb,float ao,vec3 N,float rough,float metal,float sss,float coat,float emis,float id){
  vec3 L=sunDir.xyz,V=normalize(eye.xyz-gWP); float sh=(view.x>.5?sunTap(gWP+N*.15):1.)*cloudShadow(gWP);
  float nl=dot(N,L); vec3 c=alb*(1.-metal)*(sunCol.rgb/PI*sh*max(mix(nl,nl*.6+.4,sss),0.)+shE(N)*ao);
  c+=alb*alb*sunCol.rgb/PI*sh*sss*1.4*(pow(sat(dot(-V,L)),5.)+.25*sat(-nl));
  vec3 f0=mix(vec3(.04),alb,metal); vec2 ab=envAB(sat(dot(N,V)),rough);
  c+=(f0*ab.x+ab.y)*textureLod(uSkyLow,reflect(-V,N),rough*5.).rgb*ao;
  c+=alb*emis*60.;
  oC=vec4(applyFog(c,gWP),1.);
}
#else
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oM;
void writeG(vec3 alb,float ao,vec3 N,float rough,float metal,float sss,float coat,float emis,float id){
  oA=vec4(sqrt(sat(alb)),mix(1.,ao,fxA.w)); oN=vec4(octE(N),mix(.9,rough,fxA.z),metal); oM=vec4(sss,coat,emis,id/255.);
}
#endif
`);

// World maps baked by stage.js: height (1 m grid, read through a cubic B-spline), road distance, land cover.
C('world', `
uniform sampler2D uH,uRoad,uLand;
#define WN 2048.
vec2 wuv(vec2 xz){ return (xz+WN*.5+.5)/WN; }
float hBil(vec2 xz){ return textureLod(uH,wuv(xz),0.).r; }
float hSpl(vec2 xz){ vec2 p=xz+WN*.5,i=floor(p),f=p-i,f2=f*f,f3=f2*f,o=1.-f;
  vec2 w0=o*o*o/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,a=(w1/g0-.5+i)/WN,b=(w3/g1+1.5+i)/WN;
  return mix(mix(textureLod(uH,b,0.).r,textureLod(uH,vec2(a.x,b.y),0.).r,g0.x),mix(textureLod(uH,vec2(b.x,a.y),0.).r,textureLod(uH,a,0.).r,g0.x),g0.y); }
// signed lateral offset near the road, plain distance further out
float roadU(vec4 r){ return r.y>18.?r.y:r.x; }
float rutProfile(float u){ return 0.; }
`);
}
