// What flies about while you work: water, bubbles, hearts and glints. Drawn over the painting with a fine brush.
import * as THREE from 'three';
import { V, hex } from './util.js';
import { mat, C } from './shaders.js';

export const DROP = 0, BUBBLE = 1, HEART = 2, GLINT = 3, DUST = 4;
const VS = /* glsl */`
attribute vec4 iP, iV, iC; varying vec2 vQ; varying vec4 vC; varying float vK; // iP: where, how big; iV: which way it flies, what it is; iC: colour, how much of it shows
void main(){ vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec2 d=vec2(dot(iV.xyz,R),dot(iV.xyz,Up)); float l=length(d); vK=iV.w; vQ=position.xy*2.; vC=iC;
  vec2 a=vK<.5&&l>.01?d/l:vec2(0.,1.), q=position.xy*iP.w*2.*(vK<.5?vec2(1.,1.+min(l*.55,3.4)):vec2(1.)); vec2 o=vec2(a.y,-a.x)*q.x+a*q.y; gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+R*o.x+Up*o.y,1.); if(iC.a<.004||iP.w<.0005) gl_Position=vec4(9.,9.,9.,1.); }`;
const FS = /* glsl */`
uniform highp sampler2D uDepthC; uniform vec2 uCres, uNFc; varying vec2 vQ; varying vec4 vC; varying float vK;
float linC(float d){ float z=d*2.-1.; return 2.*uNFc.x*uNFc.y/(uNFc.y+uNFc.x-z*(uNFc.y-uNFc.x)); }
void main(){ if(linC(gl_FragCoord.z)-.16>linC(texture2D(uDepthC,gl_FragCoord.xy/uCres).r)) discard; float l=length(vQ), e=fwidth(l)*1.4+.02, a=0.; vec3 c=vC.rgb;
  if(vK<.5){ a=smoothstep(1.,1.-e*2.,length(vQ*vec2(1.25+.55*vQ.y,1.))); c=mix(c,vec3(1.),smoothstep(.55,.1,length(vQ-vec2(-.2,-.25)))*.75); a*=.86; }
  else if(vK<1.5){ float r=smoothstep(1.,1.-e,l); a=r*(.16+.62*smoothstep(.62,.95,l)); c=mix(c,vec3(1.,.90,.96),smoothstep(-.3,.8,vQ.x)*.6); float g=smoothstep(.24,.12,length(vQ-vec2(-.38,.42))); c=mix(c,vec3(1.),g); a=max(a,g*.95); }
  else if(vK<2.5){ vec2 q=vQ*1.18; q.y=q.y*1.02+.12-sqrt(abs(q.x))*.52; float h=length(q*vec2(1.,1.15)), n=texture2D(uNoise,vQ*.13+vC.rg).b; e=fwidth(h)*1.4+.02; a=smoothstep(.80,.80-e,h+(n-.5)*.10); c=mix(c,vec3(1.,.93,.88),smoothstep(.5,.0,length(vQ-vec2(-.34,.34)))*.55); c*=.92+.20*n; a*=.95; }
  else if(vK<3.5){ float s=max(0.,1.-abs(vQ.x)*5.5*(.3+abs(vQ.y)))*max(0.,1.-abs(vQ.y))+max(0.,1.-abs(vQ.y)*5.5*(.3+abs(vQ.x)))*max(0.,1.-abs(vQ.x)); a=clamp(s*1.2,0.,1.); }
  else { a=smoothstep(1.,.2,l)*.45; }
  a*=vC.a; if(a<.01) discard; gl_FragColor=vec4(c,a); }`;

export class Motes {
  constructor(n = 420) {
    this.n = n; this.i = 0; this.a = Array.from({ length: n }, () => ({ life: 0 })); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['iP', 'iV', 'iC']) { const b = this[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, mat(VS, FS, { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, blendAlpha: .62, uniforms: { ...C } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
  // stop: a height at which a drop is gone; hit is told where
  add(kind, p, v, col, size, life, o = {}) { const b = this.a[this.i]; this.i = (this.i + 1) % this.n; b.stop = b.hit = undefined; Object.assign(b, { kind, p: p.clone(), v: v.clone(), col: Array.isArray(col) ? col : hex(col), size, life, full: life, ph: Math.random() * 6.3 }, o); return b; }
  clear() { for (const b of this.a) b.life = 0; }
  step(dt, t) {
    for (let i = 0; i < this.n; i++) {
      const b = this.a[i]; if (b.life > 0) {
        b.life -= dt; const k = b.kind; if (k === DROP) b.v.y -= 6.8 * dt; else if (k === BUBBLE) { b.v.y += (.34 - b.v.y) * dt * 1.4; b.v.x += (Math.sin(t * 1.4 + b.ph) * .16 - b.v.x) * dt * 1.6; b.v.z += (Math.cos(t * 1.1 + b.ph) * .16 - b.v.z) * dt * 1.6; } else if (k === HEART) { b.v.y += (.42 - b.v.y) * dt * 1.6; b.p.x += Math.sin(t * 2.2 + b.ph) * .10 * dt; } else b.v.multiplyScalar(Math.exp(-dt * 2));
        b.p.addScaledVector(b.v, dt); if (b.stop !== undefined && b.p.y < b.stop) { b.life = 0; b.hit?.(b.p); }
        const f = b.life / b.full, on = k === HEART ? Math.min(1, (1 - f) * 7) : k === GLINT ? Math.sin(Math.PI * Math.min(1, 1 - f)) : 1, out = k === BUBBLE ? (f < .04 ? f / .04 : 1) : Math.min(1, f * (k === DROP ? 5 : 3)); this.iP.setXYZW(i, b.p.x, b.p.y, b.p.z, b.size * (k === HEART ? on * (1 + .35 * Math.sin(Math.min(1, (1 - f) * 7) * Math.PI)) : k === BUBBLE ? Math.min(1, (1 - f) * 6) * (f < .04 ? 1.25 : 1) : on)); this.iV.setXYZW(i, b.v.x, b.v.y, b.v.z, k); this.iC.setXYZW(i, ...b.col, Math.max(0, out));
      } else this.iC.setW(i, 0);
    }
    this.iP.needsUpdate = this.iV.needsUpdate = this.iC.needsUpdate = true;
  }
}
