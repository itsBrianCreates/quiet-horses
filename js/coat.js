// How the horse is painted: its coat, mane and tail, the suds on it, and whatever it wears.
// Every point of it remembers four things, kept in a small picture (uState): soap, mud, water, and how sleek it has been brushed.
import * as THREE from 'three';
import { mat } from './shaders.js';
import { NB, STATE_W, HP } from './horse.js';

const POSE = /* glsl */`
uniform mat4 uB[${NB}]; uniform sampler2D uState; uniform float uShow, uBreath;
#define SW ${STATE_W}
vec4 stateOf(float i){ int n=int(i+.5); return texelFetch(uState,ivec2(n%SW,n/SW),0); }
mat4 poseOf(vec3 b){ return uB[int(b.x+.5)]*(1.-b.z)+uB[int(b.y+.5)]*b.z; }
vec3 breathe(vec3 p){ float k=uBreath*exp(-pow((p.x+.02)/.36,2.))*smoothstep(1.75,1.2,p.y); p.z*=1.+.030*k; p.y-=.010*k*smoothstep(1.2,.8,p.y); return p; }
`;
const SHOWN = /* glsl */`
uniform float uShow;
bool unseen(vec3 p){ if(uShow>=1.) return false; float n=texture2D(uNoise,p.xy*.55+p.z*.21).r*.55+texture2D(uNoise,p.xy*vec2(.4,1.3)+.3).b*.45; return n>uShow*1.25-.12; }
`;
// mud, water and lather over any colour. S: soap, mud, water, sleek; n: broken-up noise
const STATE = /* glsl */`
// the side away from the sun still gets light from the grass and the sky, more than a stone would
vec3 kind(vec3 c, vec3 a, vec3 N, float sh){ return mix(c, a*vec3(.80,.755,.76)+vec3(.02,.015,.0), .52*(1.-sh*smoothstep(-.05,.45,dot(N,uSun)))); }
vec3 mudOn(vec3 c, float d, vec4 n){ float k=smoothstep(.0,.34,d*1.28-n.r*.55-n.a*.30+.02); return mix(c, mix(vec3(.36,.255,.165),vec3(.56,.43,.30),smoothstep(.25,.75,n.b*.6+n.a*.4)), k*.94*step(.004,d)); }
vec3 wetOn(vec3 c, float w){ return c*mix(vec3(1.),vec3(.54,.56,.64),w*.86); }
float latherOn(float s, vec4 n){ return smoothstep(.10,.42,s*1.25-n.a*.42)*step(.004,s); }
`;
const HORSE_VS = POSE + /* glsl */`
attribute vec3 aCol, aBw; attribute float aKind;
varying vec3 vN, vW, vC, vP, vO; varying vec4 vS; varying float vK, vFine;
void main(){
  vec3 p=breathe(position); vS=aKind>1.5&&aKind<2.5?vec4(0.,0.,0.,1.):stateOf(float(gl_VertexID)); p+=normal*vS.x*.006;
  mat4 M=poseOf(aBw); vP=position; vO=normal; vN=mat3(M)*normal; vC=aCol; vK=aKind; vFine=aBw.x>2.5&&aBw.x<5.5||aBw.x>22.5?1.:0.;
  vec4 w=M*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const HORSE_FS = SHOWN + STATE + /* glsl */`
varying vec3 vN, vW, vC, vP, vO; varying vec4 vS; varying float vK, vFine;
vec4 grain(vec3 p, vec3 b){ return texture2D(uNoise,p.zy)*b.x+texture2D(uNoise,p.xz)*b.y+texture2D(uNoise,p.xy)*b.z; }
void main(){
  if(unseen(vP)) discard;
#ifdef SHADOW
  gl_FragColor=vec4(1.);
#else
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW), H=normalize(uSun+V);
  if(vK>1.5&&vK<2.5){ // the eye: dark, deep and wet, with the light of the sky in it
    vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    float f=max(dot(N,V),0.); vec3 c=mix(vC*.55,vC*1.9+vec3(.10,.045,.01),smoothstep(.2,-.75,dot(N,up))*smoothstep(.25,.7,f)); c=mix(c,vec3(.03,.02,.03),smoothstep(.80,.93,f));
    vec3 L=normalize(V+up*.52-right*.40), L2=normalize(V-up*.55+right*.38); c=mix(c,vec3(1.,.99,.96),smoothstep(.958,.978,dot(N,L))); c=mix(c,vec3(.80,.84,.92),smoothstep(.972,.985,dot(N,L2))*.75);
    gl_FragColor=vec4(c,.0); return; }
  if(vFine>.5&&dot(N,V)<-.05) N=-N; vec3 b=abs(normalize(vO)); b*=b; b/=b.x+b.y+b.z; vec4 n=grain(vP*1.25,b), n2=grain(vP*4.1+.37,b), st=texture2D(uNoise,vec2(vP.x*.9+vP.y*.25,vP.y*2.6-vP.x*.5+vP.z*1.2));
  float sleek=vS.w, rough=1.-sleek; vec3 Np=normalize(N+(vec3(n2.r,n2.a,n2.b)-.5)*mix(.16,.62,rough)*(1.-vFine*.5));
  float sh=shadowAt(vW+N*.045+(n.rab-.5)*.05,.0016); bool hoof=vK>.5&&vK<1.5, bare=vK>2.5;
  vec3 alb=vC*(.90+.20*(n.b*.5+st.b*.5)); if(!bare) alb*=1.-rough*.30*smoothstep(.42,.70,n2.a*.6+n.a*.4);
  if(hoof) alb=vC*(.80+.40*texture2D(uNoise,vec2(vP.y*3.,vP.x*.7+vP.z*.7)).b);
  alb=mudOn(alb,vS.y,n); alb=wetOn(alb,vS.z);
  vec3 c=kind(paint(alb,Np,sh),alb,Np,sh); c*=mix(1.,.80,smoothstep(-.2,-.95,N.y)); c+=alb*vec3(.26,.27,.22)*smoothstep(.1,-.9,N.y)*.5; // light comes back up from the grass
  float gl=pow(max(dot(Np,H),0.),mix(14.,46.,vS.z)); c+=(vC*.55+.24)*gl*(sleek*.42+vS.z*.55)*(.35+.65*sh)*(.55+.9*st.b)*(hoof?1.4:1.); // a brushed coat shines
  c+=vC*vec3(.30,.27,.24)*pow(1.-max(dot(N,V),0.),3.)*(.3+.7*sleek)*.55;
  if(bare&&vFine>.5) c=mix(c,alb*(.78+.30*sh),.6);
  float l=latherOn(vS.x,n2); c=mix(c,mix(vec3(.74,.80,.90),vec3(1.,.995,.985),smoothstep(-.35,.60,dot(Np,uSun))*(.45+.55*sh))*(.94+.10*n.a),l*.93);
  c=mix(c,vec3(.22,.20,.17),.30*smoothstep(.16,.0,vP.y));
  gl_FragColor=vec4(c,mix(.62,bare?.02:.10,vFine));
#endif
}`;
export const horseMat = u => mat(HORSE_VS, HORSE_FS, { uniforms: u });
export const horseShadowMat = u => mat(HORSE_VS, HORSE_FS, { uniforms: u, defines: { SHADOW: 1 } });

// strokes lie along the hair of a brushed coat, and every which way on a rough one
export const furMat = u => mat(POSE + STATE + /* glsl */`
attribute vec3 iP,iN,iT,iC,iBw; attribute vec4 iS; attribute float iV; varying vec2 vUv; varying vec3 vC; varying float vShow;
void main(){
  vec4 S=stateOf(iV); mat4 M=poseOf(iBw); float sd=iS.w, j=fract(sd*17.3), r=(1.-S.w)*(j-.5)*2.4, fine=iBw.x>2.5&&iBw.x<5.5||iBw.x>22.5?1.:0.;
  vec3 N=iN, T=iT*cos(r)+cross(iN,iT)*sin(r); T=normalize(T+N*(1.-S.w)*.22*step(.55,j)); vec3 P=(M*vec4(breathe(iP),1.)).xyz; float k=length(M[0].xyz); N=normalize(mat3(M)*N); T=normalize(mat3(M)*T);
  vec2 sz=iS.xy*k*mix(.82,1.,S.w)*(1.-smoothstep(.12,.38,S.x)); sz*=step(sd*.9+.05,uShow*2.8-.84); vec3 Bi=normalize(cross(N,T)); vec2 q=position.xy*sz; float cv=dot(q,q)*.9/max(sz.x,.05); vec3 w=P+T*q.x+Bi*q.y+N*(.004+sd*.010*k*.5-cv*.25);
  vec4 n=vec4(j,fract(j*7.),fract(j*13.),fract(j*29.)); vec3 a=iC*mix(mix(.74,1.10,n.b),1.,S.w); a=mudOn(a,S.y,.32+n*.36); a=wetOn(a,S.z);
  vec3 Np=normalize(N+(n.xyz-.5)*mix(.55,.24,S.w)), Vv=normalize(cameraPosition-w); float sh=shadowAt(P+N*.06,.0022); vC=kind(paint(a,Np,sh),a,Np,sh); vC*=mix(1.,.82,smoothstep(-.2,-.95,N.y)); vC+=a*vec3(.26,.27,.22)*smoothstep(.1,-.9,N.y)*.5;
  vC+=(iC*.55+.22)*pow(max(dot(Np,normalize(uSun+Vv)),0.),mix(14.,40.,S.z))*(S.w*.40+S.z*.4); vUv=(position.xy+.5)*.5*.985+.0037+vec2(mod(iS.z,2.),floor(iS.z*.5))*.5; vShow=mix(.62,.16,fine);
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, /* glsl */`
varying vec2 vUv; varying vec3 vC; varying float vShow;
void main(){ vec4 b=texture2D(uBrush,vUv); float a=(b.r-.5)/max(fwidth(b.r),.001)+.5; if(a<.05) discard; gl_FragColor=vec4(vC*(.86+.28*b.g)+(b.g-.5)*.03,clamp(a,0.,1.)); }`, { alphaToCoverage: true, uniforms: u });

// a hair is a ribbon that always shows you its flat side. uHair holds each one combed, and next to that, tangled
const HAIR_VS = POSE + STATE + /* glsl */`
uniform sampler2D uHair; uniform vec3 uSway[3]; uniform float uSize; attribute vec4 iA; attribute vec4 iM; attribute vec3 iC, iE, iN; // iA: row, width, first cell, seed  iM: part, root, clump, -
varying vec3 vC; varying vec2 vQ; varying vec3 vP; varying float vLa;
vec3 at(int i, float k, out mat4 M){ ivec2 q=ivec2(i,int(iA.x+.5)); vec4 c=texelFetch(uHair,q,0), t=texelFetch(uHair,q+ivec2(${HP},0),0); float b1=floor(c.a/32.), b0=floor(c.a-b1*32.), w=fract(c.a)/.98; M=poseOf(vec3(b0,b1,w)); vec3 p=mix(t.xyz,c.xyz,k); return (M*vec4(p,1.)).xyz; }
void main(){
  float t=position.y; int i=int(t*${(HP - 1).toFixed(1)}+.5); float s=t*3., f=floor(min(s,2.)); vec4 S=mix(stateOf(iA.z+f),stateOf(iA.z+f+1.),s-f); int part=int(iM.x+.5);
  float comb=smoothstep(0.,1.,S.w); mat4 M, M1; vec3 p=at(i,comb,M), q=at(i<${HP - 1}?i+1:i-1,comb,M1); vec3 T=normalize(i<${HP - 1}?q-p:p-q), N=normalize(mat3(M)*iN);
  float free=part==2?t*t*(1.6-.6*t):t*t, wn=sin(uTime*1.15+iA.w*2.6+iM.y*7.)*.6+sin(uTime*2.3+iA.w*5.+iM.y*12.)*.35; vec3 sw=part==2?uSway[1]:part==3?vec3(0.):uSway[0];
  p+=(sw+vec3(wn,0.,wn*.6)*.045*uWind*(part==3?.15:1.))*free*uSize*(part==1?.5:1.)*(1.-.5*S.z);
  vec3 V=normalize(cameraPosition-p), side=normalize(cross(T,V)); float w=iA.y*uSize*(.42+.58*smoothstep(0.,.12,t))*pow(max(1.-t,0.),.55)*1.15*mix(1.,.66,S.z)*mix(.74,1.,comb); w*=step(fract(iA.w*7.7)*.9+.05,uShow*3.2-1.15);
#ifdef SHADOW
  w*=.5; // light finds its way through hair
#endif
  p+=side*position.x*w; vQ=vec2(position.x,t); vP=vec3(iA.w,iM.y,0.);
  float h=fract(iA.w*31.7), sh=shadowAt(p+N*.05,.0024); vec3 a=mix(iC,iE,smoothstep(.25,1.,t+.2*(h-.5)))*(.84+.30*h); a*=mix(.72,1.,smoothstep(0.,.35,t)); vec4 n=vec4(h,fract(h*7.),fract(h*13.),fract(h*5.));
  a=mudOn(a,S.y*.9,.25+n*.45); a=wetOn(a,S.z); vec3 Nh=normalize(N+(n.xyz-.5)*.7+V*.25); vC=kind(paint(a,Nh,sh),a,Nh,sh); float tl=dot(T,normalize(uSun+V)); vC+=(a*.6+.20)*pow(sqrt(max(0.,1.-tl*tl)),mix(16.,40.,S.z))*(.06+.36*comb+.3*S.z)*(.4+.6*sh)*step(.35,h); // light runs down combed hair
  vLa=latherOn(S.x,.2+n*.5); vC=mix(vC,mix(vec3(.76,.82,.91),vec3(1.),smoothstep(-.3,.6,dot(Nh,uSun))*(.45+.55*sh)),vLa*.88);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const hairMat = u => mat(HAIR_VS, /* glsl */`varying vec3 vC; varying vec2 vQ; varying vec3 vP; varying float vLa; void main(){ float s=texture2D(uNoise,vec2(vQ.y*.35+vP.x,vQ.x*.10+vP.y*3.)).b; gl_FragColor=vec4(vC*(.80+.40*s)*(1.-.16*vQ.x*vQ.x),.34); }`, { uniforms: u });
export const hairShadowMat = u => mat(HAIR_VS, `void main(){ gl_FragColor=vec4(1.); }`, { uniforms: u, defines: { SHADOW: 1 } });

// suds: heaps of small round bubbles, that grow where the soap has been
export const sudsMat = u => mat(POSE + /* glsl */`
attribute vec3 iP, iN, iBw; attribute vec3 iS; varying vec2 vQ; varying float vSd, vSh, vA; varying vec3 vR, vUp, vF; // iS: cell, size, seed
void main(){ vec4 S=stateOf(iS.x); float k=smoothstep(iS.z*.62+.06,iS.z*.62+.40,S.x); mat4 M=poseOf(iBw); float sz=iS.y*length(M[0].xyz)*k*(1.+.05*sin(uTime*1.7+iS.z*40.)); vec3 N=normalize(mat3(M)*iN), P=(M*vec4(breathe(iP),1.)).xyz+N*sz*.42;
  vR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vF=cross(vR,vUp); vQ=position.xy*2.; vSd=iS.z; vA=k; vSh=k>0.?shadowAt(P+N*.08,.003):1.; P+=vR*position.x*sz*2.+vUp*position.y*sz*2.+vF*sz*.3; if(k<.01||uShow<.9) P=vec3(0.,-99.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`, /* glsl */`
varying vec2 vQ; varying float vSd, vSh, vA; varying vec3 vR, vUp, vF;
void main(){ float a=atan(vQ.y,vQ.x), l=length(vQ), rim=.90+.10*sin(a*5.+vSd*40.)*sin(a*3.+vSd*17.); if(l>rim) discard; vec3 N=vR*vQ.x+vUp*vQ.y+vF*sqrt(max(0.,1.-l*l)); vec2 q=vQ*2.3+vSd*31.; vec2 g=fract(q)-.5; float c0=smoothstep(.46,.30,length(g+.18*sin(q.yx*2.3)));
  float lit=smoothstep(-.55,.75,dot(N,uSun))*(.42+.58*vSh); vec3 c=mix(vec3(.64,.72,.86),vec3(1.,.995,.98),lit); c=mix(c,vec3(.90,.84,.95),smoothstep(.55,.95,l)*.30*fract(vSd*9.)); c=mix(c,vec3(.80,.92,.95),smoothstep(.5,.9,l)*.25*fract(vSd*5.)); c*=.94+.09*c0; c+=.16*smoothstep(.34,.12,length(vQ-vec2(-.34,.38))); gl_FragColor=vec4(min(c,vec3(1.)),.30); }`, { uniforms: u });

// ---------------------------------------------------------------- things it wears: cloth, leather, metal
// aMat: 0 first colour, 1 second, 2 trim, 3 metal, 4 the pattern of the blanket, 5 stitching. aUv: across the cloth, in its own measure
const WEAR_VS = POSE + /* glsl */`
attribute vec3 aBw; attribute vec2 aUv; attribute float aMat; varying vec3 vN, vW, vO; varying vec2 vU; varying float vM; uniform float uDrop;
void main(){ mat4 M=poseOf(aBw); vec3 p=breathe(position); vO=position; vU=aUv; vM=aMat; vN=normalize(mat3(M)*normal); vec4 w=M*vec4(p,1.); w.y+=uDrop; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const WEAR_FS = SHOWN + /* glsl */`
uniform vec3 uCol[4]; uniform float uPat, uIn; varying vec3 vN, vW, vO; varying vec2 vU; varying float vM;
float box(float x, float w){ float e=fwidth(x)+.002; return smoothstep(w+e,w-e,abs(x)); }
vec2 turn(vec2 p, float a){ return vec2(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y); }
vec3 pattern(vec2 u, vec3 A, vec3 B, vec3 C){ // u in metres, from the middle of the back
  vec3 c=A; vec2 q; float e;
  if(uPat<.5){ c=mix(c,A*.86,box(fract((u.x+u.y)*9.)-.5,.03)); c=mix(c,A*.86,box(fract((u.x-u.y)*9.)-.5,.03)); } // quilted
  else if(uPat<1.5){ float s=abs(u.y)*1.; c=mix(c,B,box(fract(s*5.2)-.5,.17)); c=mix(c,C,box(fract(s*5.2)-.5,.05)); c=mix(c,C,box(fract(s*5.2+.32)-.5,.022)); } // striped
  else if(uPat<2.5){ float a=box(fract(u.x*5.5)-.5,.20), b=box(fract(u.y*5.5)-.5,.20); c=mix(c,B,.5*a+.5*b); c=mix(c,C,.7*max(box(fract(u.x*5.5)-.5,.022),box(fract(u.y*5.5)-.5,.022))); } // checked
  else if(uPat<3.5){ q=u*7.; float o=mod(floor(q.y),2.)*.5; vec2 id=floor(vec2(q.x+o,q.y)); q=vec2(fract(q.x+o),fract(q.y))-.5; q=turn(q,fract(sin(dot(id,vec2(12.9,78.2)))*43.)*1.2); float a=atan(q.x,q.y), r=length(q), k=abs(fract(a/6.28318*5.+.5)-.5)*2.; e=fwidth(r)+.02; c=mix(c,C,smoothstep(e,-e,r-mix(.13,.31,k*k*.9+.1*k))); } // stars
  else if(uPat<4.5){ q=u*6.; float o=mod(floor(q.y),2.)*.5; vec2 id=floor(vec2(q.x+o,q.y)); q=vec2(fract(q.x+o),fract(q.y))-.5; q=turn(q,fract(sin(dot(id,vec2(12.9,78.2)))*43.)*6.); float a=atan(q.x,q.y), r=length(q), k=abs(cos(a*3.)); e=fwidth(r)+.02; c=mix(c,mix(B,C,step(.5,fract(id.x*.5+id.y*.25+.1))),smoothstep(e,-e,r-(.14+.17*k))); c=mix(c,vec3(.98,.82,.36),smoothstep(e,-e,r-.085)); } // flowers
  else { q=u*6.4; float o=mod(floor(q.y),2.)*.5; q=vec2(fract(q.x+o),fract(q.y))-.5; q.y=-q.y*sign(u.y+1e-4); q*=2.5; q.y-=.10; float r=length(vec2(q.x,q.y+.0-sqrt(abs(q.x)+.02)*.62)); e=fwidth(r)+.03; c=mix(c,C,smoothstep(e,-e,r-.58)); } // hearts
  return c; }
void main(){
  if(unseen(vO)||uIn<.001) discard;
#ifdef SHADOW
  gl_FragColor=vec4(1.);
#else
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N; vec3 b=abs(N); b/=b.x+b.y+b.z; vec4 n=texture2D(uNoise,vO.zy*1.6)*b.x+texture2D(uNoise,vO.xz*1.6)*b.y+texture2D(uNoise,vO.xy*1.6)*b.z; int m=int(vM+.5);
  float sh=shadowAt(vW+N*.05,.0016); vec3 Np=normalize(N+(n.rab-.5)*(m==4?.34:.20)), H=normalize(uSun+V), a=m==4?pattern(vU,uCol[0],uCol[1],uCol[2]):uCol[min(m,3)]; if(m==5) a=mix(uCol[0],vec3(1.,.95,.82),.72);
  float cloth=m==4?1.:0.; a*=mix(.88+.24*n.a,.90+.20*(.5+.5*sin(vU.x*420.)*sin(vU.y*420.)),cloth*.35);
  vec3 c=paint(a,Np,sh); c*=mix(1.,.86,smoothstep(-.1,-.9,N.y)); float g=max(dot(Np,H),0.);
  if(m==3){ float r=dot(reflect(-V,Np),normalize(vec3(-.3,.8,.5))); c=mix(a*.50,a*1.12,smoothstep(-.5,.5,r)); c=mix(c,vec3(1.,.985,.93),smoothstep(.72,.92,r)*.9); c*=.72+.28*sh; } else if(m<4) c+=(a*.5+.20)*pow(g,22.)*.62*(.35+.65*sh); else c+=a*.10*pow(1.-max(dot(N,V),0.),2.);
  gl_FragColor=vec4(c,m==4?.22:.12);
#endif
}`;
// the girl who rides it: aMat says which of her twelve colours
const GIRL_FS = SHOWN + STATE + /* glsl */`
uniform vec3 uCol[12]; varying vec3 vN, vW, vO; varying vec2 vU; varying float vM;
void main(){
  if(unseen(vO)) discard;
#ifdef SHADOW
  gl_FragColor=vec4(1.);
#else
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N; vec3 b=abs(N); b/=b.x+b.y+b.z; vec4 n=texture2D(uNoise,vO.zy*2.1)*b.x+texture2D(uNoise,vO.xz*2.1)*b.y+texture2D(uNoise,vO.xy*2.1)*b.z; int m=int(vM+.5);
  bool face=m<2||m==3||m==4||m==11; float sh=shadowAt(vW+N*.05,.0016), hair=m==2?sin(vO.y*150.+n.r*14.)*.5+.5:0.; vec3 a=uCol[m]*(face?.96+.08*n.a:.84+.30*n.a), Np=normalize(N+(n.rab-.5)*(face?.10:.30)), H=normalize(uSun+V); a*=1.-.22*hair;
  vec3 c=kind(paint(a,Np,sh),a,Np,sh); if(m==0||m==1) c+=vec3(.05,.018,.01); float g=max(dot(Np,H),0.); if(m==2) c+=a*pow(g,16.)*.5*sh; if(m==8||m==9) c+=(a*.4+.14)*pow(g,20.)*.6*(.35+.65*sh); if(m==3) c=a;
  gl_FragColor=vec4(c,face?.03:.12);
#endif
}`;
export const girlMat = u => mat(WEAR_VS, GIRL_FS, { uniforms: u });
export const girlShadowMat = u => mat(WEAR_VS, GIRL_FS, { uniforms: u, defines: { SHADOW: 1 } });
export const wearMat = u => mat(WEAR_VS, WEAR_FS, { uniforms: u });
export const wearShadowMat = u => mat(WEAR_VS, WEAR_FS, { uniforms: u, defines: { SHADOW: 1 } });

// bows, ribbons, bells and flowers: many of each, one drawing. iX: the frame it is tied on with; iC, iD: its colours
export const charmMat = u => mat(/* glsl */`
uniform float uShow; attribute vec3 aCol; attribute float aSoft, aMat; attribute mat4 iX; attribute vec3 iC, iD; attribute vec4 iW; varying vec3 vN, vW, vC; varying float vM, vS; // aCol: how much of each colour; iW: how it swings, seed, size
void main(){ float k=fract(iW.z*7.3)*.14; vec3 p=position*iW.w*smoothstep(.38+k,.52+k,uShow); p.xz+=(iW.xy+vec2(sin(uTime*1.6+iW.z*9.),cos(uTime*1.3+iW.z*7.))*.010*uWind)*aSoft; vec4 w=iX*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(iX)*normal); vM=aMat; vC=aMat>1.5?aCol:mix(iC,iD,aCol.x)*aCol.y; vS=shadowAt(vW+vN*.03,.002); gl_Position=projectionMatrix*viewMatrix*w; }`, /* glsl */`
varying vec3 vN, vW, vC; varying float vM, vS;
void main(){
#ifdef SHADOW
  gl_FragColor=vec4(1.);
#else
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N; vec3 c=paint(vC,N,vS); if(vM>.5&&vM<1.5||vM>2.5){ float r=dot(reflect(-V,N),normalize(vec3(-.3,.8,.5))); c=mix(vC*.55,vC*1.15,smoothstep(-.4,.5,r)); c=mix(c,vec3(1.,.99,.92),smoothstep(.70,.90,r)*.95); c*=.78+.22*vS; } else c+=(vC*.5+.2)*pow(max(dot(N,normalize(uSun+V)),0.),18.)*.40;
  gl_FragColor=vec4(c,.05);
#endif
}`, { uniforms: u });
export const charmShadowMat = u => { const m = charmMat(u); m.defines.SHADOW = 1; m.fragmentShader = m.fragmentShader; return m; };
