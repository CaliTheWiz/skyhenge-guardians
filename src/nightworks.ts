/* SKYHENGE GUARDIANS / nightworks.ts
   What the Shadow wears as it is upgraded (fittings.ts). It is the same dark glider, and what was stone in it turns to deep space:
     hide   the wings come off as six loose plates each, over a sheet of night that is torn off behind them
     turn   fins of the same night behind the canopy: one tall one, or a pair that lean away from each other
     rise   more loose tips behind the two it always had, small ones in a line or one long pair
     whole  the brightest stars in the wings are joined up with lines of light
   The stars stand still in the sky while the ship moves over them, as if it were a hole cut to its shape.
   It is judged from behind, where it is flown from. */
import * as THREE from 'three';
import { lerp } from './config';
import { slab } from './arrowworks';
import { TIME } from './textures';
import { M } from './world';
import { rod, sides } from './yard';
import type { Build, Suit } from './fittings';

const WHITE = 0xffffff,
  NIGHT = 0x453b70,
  DEEP = 0x29224c,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  SOLID = ['paint', 'gold'] as const;

/** Deep space, seen through a hole in the shape of what it is on. `edge` is 1 where that is whole and 0 where it is torn away. */
const SPACE = new THREE.ShaderMaterial({
  transparent: true,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending, // laid over the picture, so that it is dark against a bright sky
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uTime: TIME },
  vertexShader: `
    attribute float edge; varying float vE; varying vec3 vD; varying vec2 vP; uniform float uTime;
    void main(){
      vE=edge; vP=position.xz+position.y;
      vec3 p=position; p.y+=sin(uTime*2.2+position.z*1.3+position.x)*.07*(1.-edge);
      vec4 w=modelMatrix*vec4(p,1.); vD=w.xyz-cameraPosition;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: `
    varying float vE; varying vec3 vD; varying vec2 vP; uniform float uTime;
    float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ return vn(p)*.6+vn(p*2.1+7.)*.4; }
    float stars(vec2 p,float cut,float r){
      vec2 i=floor(p),f=fract(p)-.5; float h=h2(i); vec2 o=(vec2(h2(i+3.1),h2(i+8.7))-.5)*.6;
      return step(cut,h)*smoothstep(r,0.,length(f-o))*(.65+.35*sin(uTime*(2.+h*5.)+h*40.));
    }
    void main(){
      // stars are laid out on the six sides of a box round the camera, so that they stay round overhead and in a dive
      vec3 d=normalize(vD),a=abs(d); vec2 q=a.y>max(a.x,a.z)?d.xz/a.y+3.:a.x>a.z?d.zy/a.x+vec2(sign(d.x)*6.,0.):d.xy/a.z+vec2(0.,sign(d.z)*6.),m=d.xy+d.z*vec2(.62,-.86);
      vec3 c=vec3(.006,.004,.022)+vec3(.20,.05,.42)*smoothstep(.45,.85,fbm(m*5.+2.))+vec3(.03,.16,.36)*smoothstep(.5,.9,fbm(m*9.+11.));
      c+=stars(q*55.,.72,.16)*vec3(1.5,1.4,2.)+stars(q*110.+5.,.62,.2)*vec3(.6,.6,.95)+stars(q*24.+9.,.86,.1)*vec3(3.2,2.8,3.6);
      float torn=smoothstep(.0,.5,vE-(fbm(vP*2.6+vec2(0.,-uTime*.5))-.25)*(1.-vE)*1.5),lip=torn*(1.-torn)*4.;
      if(torn<.02) discard;
      c=mix(c,vec3(1.2,.75,2.6),lip*.55);
      gl_FragColor=vec4(c*torn,torn);
    }`,
});

/** A sheet of it. `line` says where its front and its back edge are, from one side at 0 to the other at 1; `whole` how whole it is there. */
const sheet = (parent: THREE.Object3D, line: (u: number) => readonly [THREE.Vector3, THREE.Vector3], U: number, W: number, whole: (u: number, w: number) => number) => {
  const pos: number[] = [],
    edge: number[] = [],
    at: number[] = [];
  for (let i = 0; i <= U; i++) {
    const [p, q] = line(i / U);
    for (let j = 0; j <= W; j++) {
      const v = p.clone().lerp(q, j / W);
      pos.push(v.x, v.y, v.z);
      edge.push(whole(i / U, j / W));
      if (i < U && j < W) {
        const a = i * (W + 1) + j;
        at.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex(at);
  const m = new THREE.Mesh(g, SPACE);
  m.renderOrder = 1;
  m.frustumCulled = false;
  parent.add(m);
};

/** What the stone of one wing broke into, as the right one lies: x out, z back. */
const PLATES = [
  [[0.35, -2.95], [1.0, -1.95], [0.86, -0.95], [0.42, -1.15]],
  [[1.1, -1.8], [1.66, -0.9], [1.5, 0.05], [0.98, -0.78]],
  [[0.45, -0.88], [0.84, -0.7], [1.32, 0.22], [1.0, 1.3], [0.5, 1.15]],
  [[1.8, -0.7], [2.45, 0.38], [2.15, 0.95], [1.6, 0.2]],
  [[1.44, 0.36], [2.05, 1.12], [1.95, 1.7], [1.16, 1.55]],
  [[2.6, 0.58], [2.95, 1.1], [2.8, 1.85], [2.18, 1.78], [2.28, 1.15]],
] as const;
/** The wings. What leaves one decoy trails one long sheet from each; what leaves two has each split into two tails. */
const wings: Build = (y, _k, way) => {
  const split = way === 'double',
    list = sides.flatMap(k => {
      sheet(
        y.group,
        u => {
          const x = lerp(0.2, 3.35, u),
            lead = x < 1.6 ? lerp(-3.25, -1.0, (x - 0.2) / 1.4) : lerp(-1.0, 1.35, (x - 1.6) / 1.75),
            tail = split ? lerp(5.6, 4.9, u) - Math.sin(u * Math.PI) ** 4 * 3.1 : lerp(5.0, 4.0, u) + Math.sin(u * 9) * 0.35;
          return [V(k * x * 1.08, 0.02 + u * 0.05, lead), V(k * (x * 1.08 + u * (split ? 0.9 : 0.5)), -0.05 + u * 0.1, tail)];
        },
        split ? 22 : 14,
        12,
        (u, w) => Math.min(1, (1 - w) * 2.1) * Math.min(1, (1 - u) * 6 + 0.35),
      );
      y.piece(y.group, b => {
        const e = [V(k * 0.22, 0.03, -3.25), V(k * 1.72, 0.05, -1.0), V(k * 3.6, 0.08, 1.35)];
        rod(b.glow, e[0], e[1], 0.05, 0.05, 4);
        rod(b.glow, e[1], e[2], 0.05, 0.03, 4);
      }, []);
      return PLATES.map((line, i) => {
        const g = y.hinge(),
          mid = (n: 0 | 1) => line.reduce((s, p) => s + p[n], 0) / line.length,
          cx = mid(0),
          cz = mid(1);
        y.piece(g, b => {
          const at = line.map(([x, z]) => [x - cx, z - cz] as const);
          slab(b.gold, at, k, -0.02, 0.03, WHITE, 0.05, 0.9);
          slab(b.paint, at, k, 0, 0.07, i % 2 ? DEEP : NIGHT, 0.12, 0.86);
        }, SOLID);
        return { g, k, i, cx, cz };
      });
    });
  return m => {
    for (const { g, k, i, cx, cz } of list) {
      const s = 1.2 - m.boost * 0.14;
      g.position.set(k * cx * s, 0.14 + i * 0.02 + Math.sin(m.t * 1.7 + i * 1.3 + k) * 0.05, cz * s);
      g.rotation.set(Math.sin(m.t * 1.3 + i * 2) * 0.05, 0, k * (0.06 + Math.sin(m.t * 1.1 + i) * 0.05));
    }
  };
};

/** Fins behind the canopy: a stone spine in front, and night streaming back from it. One for what possesses, two that turn from each other for what sets enemies on each other. */
const fins: Build = (y, _k, way) => {
  const pair = way === 'feud',
    list = (pair ? sides : [0]).map(k => {
      const g = y.hinge(k * 0.3, 0.3, -0.5),
        lean = k * 0.62,
        tall = pair ? 1.75 : 2.15,
        root = V(0, 0, 0),
        tip = V(Math.sin(lean) * tall, Math.cos(lean) * tall, 2.0),
        knee = V(Math.sin(lean) * tall * 0.42, Math.cos(lean) * tall * 0.42, 0.55),
        back = 2.5;
      sheet(
        g,
        u => {
          const p = u < 0.45 ? root.clone().lerp(knee, u / 0.45) : knee.clone().lerp(tip, (u - 0.45) / 0.55);
          return [p, p.clone().add(V(0, -0.1, lerp(back, 1.5, u) + Math.sin(u * 7) * 0.2))];
        },
        10,
        8,
        (u, w) => Math.min(1, (1 - w) * 2) * Math.min(1, (1 - u) * 5 + 0.4),
      );
      y.piece(g, b => {
        rod(b.paint, root, knee, 0.15, 0.11, 5);
        rod(b.paint, knee, tip, 0.11, 0.02, 5);
        rod(b.gold, root.clone().lerp(knee, 0.72), root.clone().lerp(knee, 1.04), 0.16, 0.15, 5);
        rod(b.glow, root.clone().add(V(0, 0.02, -0.14)), knee.clone().add(V(0, 0.05, -0.11)), 0.03, 0.03, 4);
        rod(b.glow, knee.clone().add(V(0, 0.05, -0.11)), tip.clone().add(V(0, 0.02, -0.03)), 0.03, 0.015, 4);
      }, SOLID);
      return { g, k };
    });
  return m => {
    for (const { g, k } of list) g.rotation.set(m.boost * 0.16 + Math.sin(m.t * 1.4 + k) * 0.015, 0, m.steer * -0.08 + k * m.boost * -0.12);
  };
};

/** Loose tips, in line behind the two it always had. What guards flies in a line of small ones; what throws itself at enemies is one long pair. */
const tips: Build = (y, _k, way) => {
  const pack = way === 'guard' ? [[3.35, 0.42, 2.9, 0.95], [3.15, 0.78, 4.3, 0.75]] : [[3.35, 0.5, 2.7, 1.4]],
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
        sheet(
          g,
          u => [V(k * lerp(-0.12, 0.88, u) * s, -0.02, lerp(0.2, 1.3, u) * s), V(k * lerp(0, 1.05, u) * s, -0.06, lerp(2.3, 2.5, u) * s)],
          8,
          6,
          (u, w) => Math.min(1, (1 - w) * 1.7) * Math.min(1, u * 3 + 0.3, (1 - u) * 3 + 0.3),
        );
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

/** Six bright stars over each wing, and the lines between them. */
const STARS = [[0.62, 0.42, 1.75], [1.3, 0.5, 0.75], [1.9, 0.5, 2.05], [2.55, 0.52, 1.55], [2.2, 0.46, 3.0], [3.35, 0.55, 2.65]] as const;
const LINES = [[0, 1], [1, 3], [1, 2], [2, 4], [3, 5]] as const;
const joined: Build = y => {
  const g = y.hinge(),
    gems = sides.flatMap(k =>
      STARS.map(([x, h, z], i) => {
        const o = y.hinge(k * x, h, z, g);
        y.piece(o, b => {
          const s = i % 3 === 0 ? 0.13 : 0.085;
          b.gold.add(new THREE.OctahedronGeometry(s, 0), M(0, 0, 0, 0, 0, 0, 1, 1, 1.5), WHITE);
          for (const [a, c] of [[1, 0], [0, 1]] as const) rod(b.glow, V(-a * s * 1.9, -c * s * 1.9, 0), V(a * s * 1.9, c * s * 1.9, 0), 0.01, 0.01, 3);
        }, []);
        return { o, i };
      }),
    );
  y.piece(g, b => {
    for (const k of sides)
      for (const [p, q] of LINES) {
        const [a, c] = [STARS[p], STARS[q]].map(([x, h, z]) => V(k * x, h, z));
        rod(b.glow, a.clone().lerp(c, 0.14), a.clone().lerp(c, 0.86), 0.013, 0.013, 3);
      }
  }, []);
  return m => {
    g.position.y = Math.sin(m.t * 1.2) * 0.05;
    for (const { o, i } of gems) o.scale.setScalar(1 + 0.22 * Math.sin(m.t * 2.6 + i * 1.9));
  };
};

export const STARLIT: Suit = {
  surface: 'dusk',
  hide: [['core', wings]],
  turn: [['core', fins]],
  rise: [['core', tips]],
  whole: [['core', joined]],
  sheds: { hide: ['sail'] },
};
