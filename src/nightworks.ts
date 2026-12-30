/* SKYHENGE GUARDIANS / nightworks.ts
   What the Shadow wears as it is upgraded (fittings.ts). It is the same dark glider, and it has caught fire: black fire, with deep space inside it.
     hide   the wings are broken off short, and the rest of them burns: in long low tongues, or in two that stand apart
     turn   a crest of the same behind the canopy: one tall one, or a pair that lean away from each other
     rise   more loose tips behind the two it always had, burning too: small ones in a line, or one long pair
     whole  stars that come loose from the ends of the flames
   The stars stand still in the sky while the ship moves over them, so that the fire looks like a hole burnt through to them.
   It is judged from behind, where it is flown from. */
import * as THREE from 'three';
import { lerp } from './config';
import { slab } from './arrowworks';
import { TIME } from './textures';
import { M } from './world';
import { along, blade, panel, rod, sides } from './yard';
import type { Build, Suit } from './fittings';
import type { Chord } from './yard';

const WHITE = 0xffffff,
  NIGHT = 0x453b70,
  DEEP = 0x29224c,
  PALE = 0x9c8bd0,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  SOLID = ['paint', 'gold'] as const;

/** Black fire, and deep space inside it. `uv.y` runs from where it burns off the stone to the ends of its tongues. */
const FIRE = new THREE.ShaderMaterial({
  transparent: true,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending, // laid over the picture, so that it is dark against a bright sky
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uTime: TIME },
  vertexShader: `
    varying vec2 vU; varying vec3 vD; uniform float uTime;
    void main(){
      vU=uv; vec3 p=position; float k=uv.y*uv.y;
      p.y+=(sin(uTime*5.-uv.y*5.+uv.x*4.)*.22+sin(uTime*8.3-uv.y*9.+uv.x*9.)*.08)*k; p.x+=sin(uTime*4.1-uv.y*4.+uv.x*3.)*.12*k;
      vec4 w=modelMatrix*vec4(p,1.); vD=w.xyz-cameraPosition;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: `
    varying vec2 vU; varying vec3 vD; uniform float uTime;
    float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ return vn(p)*.6+vn(p*2.1+7.)*.4; }
    float stars(vec2 p,float cut,float r){
      vec2 i=floor(p),f=fract(p)-.5; float h=h2(i); vec2 o=(vec2(h2(i+3.1),h2(i+8.7))-.5)*.6;
      return step(cut,h)*smoothstep(r,0.,length(f-o))*(.65+.35*sin(uTime*(2.+h*5.)+h*40.));
    }
    void main(){
      float v=vU.y; vec2 p=vec2(vU.x*6.5,v*1.9-uTime*1.7);
      float n=fbm(p+vec2(fbm(p*1.3+4.)*.9,0.)),side=smoothstep(0.,.12,vU.x)*smoothstep(1.,.88,vU.x);
      float body=n*1.25+.46-v*1.05-(1.-side)*.5;
      float a=smoothstep(.28,.4,body),rim=smoothstep(.28,.34,body)*smoothstep(.47,.36,body);
      if(a<.02) discard;
      // the stars are laid out on the six sides of a box round the camera, so that they stay round overhead and in a dive
      vec3 d=normalize(vD),b=abs(d); vec2 q=b.y>max(b.x,b.z)?d.xz/b.y+3.:b.x>b.z?d.zy/b.x+vec2(sign(d.x)*6.,0.):d.xy/b.z+vec2(0.,sign(d.z)*6.),m=d.xy+d.z*vec2(.62,-.86);
      float cloud=smoothstep(.5,.86,fbm(m*5.+2.)),far=smoothstep(.5,.88,fbm(m*8.+11.));
      vec3 c=vec3(.006,.004,.022)+vec3(.21,.04,.42)*cloud+vec3(.02,.17,.36)*far+vec3(.42,.07,.3)*cloud*far;
      c+=stars(q*55.,.70,.16)*vec3(1.6,1.5,2.1)+stars(q*110.+5.,.6,.2)*vec3(.65,.65,1.)+stars(q*24.+9.,.84,.1)*vec3(3.4,3.,3.8);
      // it burns in the colours of what is behind it: violet, and blue where that is blue
      vec3 hot=mix(vec3(.95,.32,2.4),vec3(.35,.85,2.6),far*.8);
      c=mix(c,hot,rim*.75)+vec3(1.3,.8,2.4)*pow(rim,4.)*.22+vec3(.4,.14,1.05)*(1.-smoothstep(0.,.1,v))*.5;
      gl_FragColor=vec4(c*a,a);
    }`,
});

/** A flame. `line` says where it starts and where it ends, from one side at 0 to the other at 1. */
const flame = (parent: THREE.Object3D, line: (u: number) => readonly [THREE.Vector3, THREE.Vector3], U = 14, W = 14) => {
  const pos: number[] = [],
    uv: number[] = [],
    at: number[] = [];
  for (let i = 0; i <= U; i++) {
    const [p, q] = line(i / U);
    for (let j = 0; j <= W; j++) {
      const v = p.clone().lerp(q, j / W);
      pos.push(v.x, v.y, v.z);
      uv.push(i / U, j / W);
      if (i < U && j < W) {
        const a = i * (W + 1) + j;
        at.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(at);
  const m = new THREE.Mesh(g, FIRE);
  m.renderOrder = 1;
  m.frustumCulled = false;
  parent.add(m);
};

/** The wings, broken off short, and the rest of them on fire. What leaves one decoy burns in long low tongues; what leaves two has them stand apart, up and down. */
const wings: Build = (y, _k, way) => {
  const twin = way === 'double';
  y.piece(y.group, b => {
    const C: readonly Chord[] = [[0.3, -3.0, 1.2, 0.2, 0.02], [1.0, -1.8, 0.5, 0.17, 0.02], [1.5, -0.95, 0.75, 0.13, 0.0], [2.15, 0.0, 0.9, 0.1, -0.03], [2.75, 0.95, 1.5, 0.05, -0.08]]; // prettier-ignore
    for (const k of sides)
      for (let i = 0; i < 4; i++) {
        const p = C[i],
          q = C[i + 1];
        panel(b.paint, k, p, q, i % 2 ? DEEP : NIGHT, PALE);
        rod(b.glow, V(k * p[0], p[4], p[1]), V(k * q[0], q[4], q[1]), 0.045, 0.045, 4);
        blade(b.paint, 0.9 - i * 0.1, 0.5, 0.12, i % 2 ? NIGHT : DEEP, along(V(k * lerp(p[0], q[0], 0.5), 0.03, lerp(p[2], q[2], 0.5) - 0.3), V(k * 0.2, 0, 1)), 0, 0.3); // the broken edge
      }
  }, SOLID);
  const fires = sides.map(k => {
    const g = y.hinge(0, 0, 0.3),
      burn = (h0: number, h1: number, x0: number, x1: number, rise: number, far: number, z0: number, z1: number) =>
        flame(g, u => {
          const x = lerp(x0, x1, u),
            h = lerp(h0, h1, u),
            z = lerp(z0, z1, u) - 0.3;
          return [V(k * x, h, z), V(k * (x + 0.4 + u * 0.8), h + rise * (0.4 + u), z + far * (0.8 + 0.35 * Math.sin(u * 5)))];
        });
    if (twin) {
      burn(0.1, 0.0, 0.35, 3.0, 1.35, 4.4, -0.6, 0.9);
      burn(0.05, -0.05, 0.35, 3.0, -0.6, 4.6, -0.5, 0.9);
    } else {
      burn(0.12, 0.0, 0.7, 3.0, 0.95, 4.2, -0.5, 0.7);
      burn(0.08, -0.02, 0.35, 3.0, 0.25, 5.4, -0.6, 0.9);
      burn(0.05, 0.0, 0.5, 2.6, -0.4, 4.2, -0.2, 0.9);
    }
    return { g, k };
  });
  return m => {
    for (const { g, k } of fires) {
      g.scale.set(1, 1 - m.boost * 0.35, 1 + m.boost * 0.18);
      g.rotation.set(m.rise * 0.1, m.steer * -0.06, k * Math.sin(m.t * 1.6) * 0.02);
    }
  };
};

/** What burns behind the canopy: one tall crest for what possesses, two that turn from each other for what sets enemies on each other. */
const crest: Build = (y, _k, way) => {
  const pair = way === 'feud',
    list = (pair ? sides : [0]).map(k => {
      const g = y.hinge(k * 0.3, 0.3, -0.5),
        lean = k * 0.75,
        tall = pair ? 0.95 : 1.1,
        up = (h: number, z: number) => V(Math.sin(lean) * h, Math.cos(lean) * h, z),
        root = up(0, 0),
        tip = up(tall, 1.0);
      flame(g, u => {
        const p = root.clone().lerp(tip, u);
        return [p, p.clone().add(up(0.35 + u * 0.85, lerp(2.4, 2.8, u)))];
      }, 10, 12); // prettier-ignore
      y.piece(g, b => {
        rod(b.paint, root, tip, 0.15, 0.03, 5);
        rod(b.gold, root.clone().lerp(tip, 0.34), root.clone().lerp(tip, 0.52), 0.15, 0.125, 5);
        rod(b.glow, root.clone().add(V(0, 0.05, -0.13)), tip.clone().add(V(0, 0.03, -0.03)), 0.03, 0.015, 4);
      }, SOLID);
      return { g, k };
    });
  return m => {
    for (const { g, k } of list) g.rotation.set(m.boost * 0.16 + Math.sin(m.t * 1.4 + k) * 0.015, 0, m.steer * -0.08 + k * m.boost * -0.12);
  };
};

/** Loose tips, in line behind the two it always had. What guards flies in a line of small ones; what throws itself at enemies is one long pair. */
const tips: Build = (y, _k, way) => {
  const pack = way === 'guard' ? [[3.35, 0.42, 2.9, 0.95], [3.15, 0.78, 4.3, 0.75]] : [[3.3, 0.5, 2.6, 1.2]],
    list = sides.flatMap(k =>
      pack.map(([x, h, z, s], i) => {
        const g = y.hinge();
        y.piece(g, b => {
          const line = [[-0.12, -0.62], [0.42, 0.02], [0.9, 1.5], [0.3, 0.75], [-0.1, 0.5]].map(([a, c]) => [a * s, c * s] as const);
          slab(b.gold, line, k, -0.02, 0.03, WHITE, 0.05, 0.9);
          slab(b.paint, line, k, 0, 0.09 * s, i ? DEEP : NIGHT, 0.12, 0.86);
          rod(b.glow, V(k * -0.13 * s, 0.03, -0.66 * s), V(k * 0.45 * s, 0.03, 0), 0.04, 0.035, 4);
          rod(b.glow, V(k * 0.45 * s, 0.03, 0), V(k * 0.93 * s, 0.03, 1.52 * s), 0.035, 0.015, 4);
          b.gem.add(new THREE.OctahedronGeometry(0.12 * s, 0), M(k * 0.2 * s, 0.13 * s, 0.22 * s, 0, 0, 0, 1, 0.7, 1.9), WHITE);
        }, []);
        flame(g, u => [V(k * lerp(-0.12, 0.88, u) * s, 0.02, lerp(0.2, 1.3, u) * s), V(k * lerp(0.05, 1.25, u) * s, 0.12 + u * 0.2, lerp(2.5, 2.9, u) * s)], 8, 10);
        return { g, k, i, x, h, z };
      }),
    );
  return m => {
    for (const { g, k, i, x, h, z } of list) {
      const lag = Math.sin(m.t * 1.5 - i * 0.9 + k),
        far = i + 1; // the further back, the later it follows
      g.position.set(k * (x - m.boost * 0.35 * far) - m.steer * 0.16 * far, h * (1 - m.boost * 0.4) + lag * 0.07 - m.rise * 0.14 * far - m.steer * k * 0.1 * far, z + m.boost * 0.3);
      g.rotation.set(m.rise * 0.1, 0, k * (0.12 + i * 0.08) + lag * 0.05 - m.steer * 0.12);
    }
  };
};

/** Stars that come loose from the ends of the flames, and gold along the front of what is left of the wings. */
const embers: Build = y => {
  y.piece(y.group, b => {
    for (const k of sides) {
      rod(b.gold, V(k * 0.32, 0.07, -3.0), V(k * 1.52, 0.05, -0.92), 0.05, 0.05, 4);
      rod(b.gold, V(k * 1.52, 0.05, -0.92), V(k * 2.78, -0.03, 0.98), 0.05, 0.03, 4);
    }
  }, []);
  const list = sides.flatMap(k =>
    Array.from({ length: 9 }, (_, i) => {
      const g = y.hinge();
      y.piece(g, b => {
        const s = 0.05 + (i % 3) * 0.018;
        b.glow.add(new THREE.OctahedronGeometry(s, 0), M(0, 0, 0, 0, 0, 0, 1, 1, 1.6), WHITE);
        for (const [a, c] of [[1, 0], [0, 1]] as const) rod(b.glow, V(-a * s * 2.6, -c * s * 2.6, 0), V(a * s * 2.6, c * s * 2.6, 0), 0.012, 0.012, 3);
      }, []);
      return { g, k, i };
    }),
  );
  return m => {
    for (const { g, k, i } of list) {
      const f = (m.t * 0.42 + i * 0.37 + (k > 0 ? 0.19 : 0)) % 1,
        out = ((i * 0.618) % 1) * 2.7;
      g.position.set(k * (0.8 + out + f * 0.7), Math.sin(i * 2.3) * 0.5 + f * 0.5 + Math.sin(m.t * 2.4 + i * 2) * 0.1, 2.2 + f * 4.2);
      g.scale.setScalar(Math.sin(f * Math.PI) * (0.8 + 0.2 * Math.sin(m.t * 9 + i * 3)));
    }
  };
};

export const NIGHTFIRE: Suit = {
  surface: 'dusk',
  hide: [['core', wings]],
  turn: [['core', crest]],
  rise: [['core', tips]],
  whole: [['core', embers]],
  sheds: { hide: ['sail'] },
};
