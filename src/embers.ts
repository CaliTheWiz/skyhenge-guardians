/* SKYHENGE GUARDIANS / embers.ts
   What short-lived things are drawn with: sparks, smoke, debris, shockwaves, flashes, and the beams of the turret and the Titan. When and where they
   appear is `VFXPool` in world.ts. The flame, smoke and threads in them all come out of one picture, fumes.ts. */
import * as THREE from 'three';
import { FUME, FUMES, brew } from './fumes';
import { TIME } from './textures';

/** Colour already multiplied by how solid it is, so one material can both glow and cover. */
const LAID = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/** A spark: blunt and bright in front, drawn out to a dim point behind. It flies along z. */
export const splinter = () => {
  const ring = [0, 1, 2, 3].map(i => [Math.cos((i * Math.PI) / 2) * 0.62, Math.sin((i * Math.PI) / 2) * 0.62, 0.22]),
    nose = [0, 0, 0.5],
    tail = [0, 0, -0.85],
    p: number[] = [],
    c: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = ring[i],
      b = ring[(i + 1) % 4];
    p.push(...nose, ...a, ...b, ...a, ...tail, ...b);
    c.push(1.25, 1.25, 1.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.3, 0.24, 0.26, 1, 1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
};

/** Smoke: cards that always face you, each a billow lit by the sun on one side, that opens out and is eaten away as it thins.
    How old one is comes in the middle of its matrix, which a card has no other use for. */
export const smokeMaterial = () => {
  brew();
  const m = new THREE.MeshLambertMaterial({
    emissive: 0x33252e,
    transparent: true,
    depthWrite: false,
  });
  m.onBeforeCompile = s => {
    s.uniforms.uFume = FUME;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vCard;\nvarying vec2 vTurn;').replace(
      '#include <project_vertex>',
      `vec4 mvPosition=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
        float seed=float(gl_InstanceID), spin=seed*2.4+instanceMatrix[1][1]*(mod(seed,2.)-.5)*1.6;
        vTurn=vec2(cos(spin),sin(spin));
        vCard=vec4(position.xy,instanceMatrix[1][1],seed*3.7);
        mvPosition.xy+=mat2(vTurn.x,vTurn.y,-vTurn.y,vTurn.x)*position.xy*instanceMatrix[0][0];
        gl_Position=projectionMatrix*mvPosition;`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vCard;\nvarying vec2 vTurn;\n${FUMES}`)
      .replace(
        '#include <map_fragment>',
        `float r=length(vCard.xy), age=vCard.z;
        vec2 q=vCard.xy*1.25+vCard.w;
        float n=fume(q+age*.5)*.65+fume(q*2.2-age*.4)*.35;
        diffuseColor.a*=smoothstep(0.,.55,1.02-r-n*(.3+age*.8))*(1.-age)*.66*smoothstep(1.5,9.,length(vViewPosition));`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        vec2 lean=vCard.xy*.9+billow(q)*.9;
        lean=mat2(vTurn.x,vTurn.y,-vTurn.y,vTurn.x)*lean;
        normal=normalize(vec3(lean,.75));`,
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        #ifdef USE_FOG
          if(fogColor.r<0.) gl_FragColor.a=min(1.,gl_FragColor.a*1.35); // the desert has so much of it that it has to run together
        #endif`,
      );
  };
  return m;
};

/** A plate broken off something: five uneven sides, thinner at the rim, where the break is fresh and pale. */
export const shardShape = () => {
  const p: number[] = [],
    c: number[] = [],
    rim = [0, 1, 2, 3, 4].map(i => {
      const a = (i / 5) * Math.PI * 2,
        r = [1.25, 0.6, 0.85, 0.62, 0.9][i];
      return [Math.cos(a) * r * 0.62, Math.sin(a) * r, [0.05, -0.06, 0.08, -0.03, 0.04][i]];
    }),
    face = (s: number) => rim.map(q => [q[0] * 0.66, q[1] * 0.7, s * 0.2]),
    front = face(1),
    back = face(-1),
    tri = (a: number[], b: number[], d: number[], ca: number, cb: number, cd: number) => {
      p.push(...a, ...b, ...d);
      for (const k of [ca, cb, cd]) c.push(k, k, k);
    };
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5;
    tri(front[i], rim[i], rim[j], 0.9, 1.9, 1.9);
    tri(front[i], rim[j], front[j], 0.9, 1.9, 0.9);
    tri(back[i], rim[j], rim[i], 0.8, 1.9, 1.9);
    tri(back[i], back[j], rim[j], 0.8, 0.8, 1.9);
    if (i && i < 4) {
      tri(front[0], front[i], front[j], 0.9, 0.9, 0.9);
      tri(back[0], back[j], back[i], 0.8, 0.8, 0.8);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
};
/** The heat of the break still shows in the cracks of whatever flew off, and goes out as it falls. */
export const shardMaterial = () => {
  brew();
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.16,
    metalness: 0.35,
    flatShading: true,
    envMapIntensity: 2,
    vertexColors: true,
  });
  m.onBeforeCompile = s => {
    s.uniforms.uFume = FUME;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=vec3(position.xy*3.+float(gl_InstanceID)*2.3,length(instanceMatrix[0].xyz));');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${FUMES}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat worn=fume(vAt.xy);\nroughnessFactor+=worn*.45;\ndiffuseColor.rgb*=.55+worn*.8;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*thread(vAt.xy*.8)*1.6;');
  };
  return m;
};

/** A wave of pressure: a hard bright front that breaks up as it spreads, with a fainter one chasing it. */
export const shockMaterial = () => {
  brew();
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uC: { value: new THREE.Color() },
      uT: { value: 0 },
      uFume: FUME,
    },
    vertexShader: `
      varying vec2 vP;
      void main(){
        vP=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform vec3 uC;
      uniform float uT;
      varying vec2 vP;
      ${FUMES}
      void main(){
        float r=length(vP);
        vec2 d=vP/r;
        // streaks thrown outward: the noise is read round the ring, and hardly at all along the way out
        float n=fume(d*4.6+r*.7), e=clamp((r+(n-.5)*.1-.55)/.45,0.,1.);
        float front=pow(e,5.)*(1.-smoothstep(.9,.98,e)), after=smoothstep(.1,0.,abs(e-.52))*.35;
        float left=smoothstep(uT*.95-.25,uT*.95+.2,n+.12);
        gl_FragColor=vec4(uC*(front*(.6+n*.9)+after*n)*left,1.);
      }
    `,
  });
};

/** A burst of light: a white heart, uneven rays thrown out of it, and a soft glow round both. */
export const flashMaterial = () => {
  brew();
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uC: { value: new THREE.Color() },
      uT: { value: 0 },
      uFume: FUME,
    },
    vertexShader: `
      varying vec2 v;
      varying float vSeed;
      void main(){
        v=uv*2.-1.;
        vec4 m = modelViewMatrix*vec4(0,0,0,1);
        m.xy += position.xy*length(modelMatrix[0].xyz);
        vSeed=dot(modelMatrix[3].xyz,vec3(.7,1.3,.9));
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform vec3 uC;
      uniform float uT;
      varying vec2 v;
      varying float vSeed;
      ${FUMES}
      void main(){
        float r=length(v), in1=max(1.-r,0.);
        vec2 d=v/max(r,1e-3);
        float n=fume(d*2.6+vSeed), fine=fume(d*7.+vSeed+4.);
        // each ray has a length of its own, and they leave the middle as it dies
        float ray=smoothstep(0.,.5,n*1.35+fine*.35-.32-r)*in1*smoothstep(uT*.5-.1,uT*.5+.25,r+.12);
        float g=pow(in1,3.)*1.1+ray*1.15+in1*in1*.18;
        gl_FragColor=vec4(uC*g+dot(uC,vec3(.25))*pow(in1,6.),1.);
      }
    `,
  });
};

/** The turret's beam lies along z from 0 to 1. More rings near the mouth, where it flares. */
export const rayShape = () => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 10, 9, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) ** 2.2);
  return g;
};
/** Turret beam, instanced: a dashed thread while it follows you, solid once it commits, and then a thin white-hot rod in a torn sheath of
    red threads, with barbs of light running round it, which breaks up into beads as it dies. aK = charge, stage, length. */
export const rayMaterial = () => {
  brew();
  return new THREE.ShaderMaterial({
    ...LAID,
    side: THREE.FrontSide,
    uniforms: { uTime: TIME, uFume: FUME },
    vertexShader: `
      attribute vec3 aK;
      uniform float uTime;
      varying vec3 vK,vN,vV,vP;
      varying float vNear;
      void main(){
        vK=aK;
        vP=position;
        float z=position.z*aK.z, hot=step(1.5,aK.y);
        // it bursts from the mouth wide, and splashes a little where it lands
        vec3 p=position;
        p.xy*=1.+hot*(1.5*exp(-z*.42)+.8*exp((z-aK.z)*.7)+.12*sin(z*1.1-uTime*70.)*aK.x);
        vec4 m=modelViewMatrix*instanceMatrix*vec4(p,1.);
        vN=normalMatrix*mat3(instanceMatrix)*vec3(position.xy,0.);
        vec3 w=normalize((modelViewMatrix*instanceMatrix*vec4(0.,0.,1.,0.)).xyz);
        vV=-m.xyz+w*dot(m.xyz,w);
        vNear=mix(1.,smoothstep(3.,20.,-m.z),hot); // over your own ship it is only its rod
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vK,vN,vV,vP;
      varying float vNear;
      ${FUMES}
      void main(){
        vec3 N=normalize(vN), V=normalize(vV);
        float f=abs(dot(N,V)), z=vP.z*vK.z;
        float dash=.4+.6*smoothstep(.2,.5,abs(fract(z*.12-uTime*3.)-.5)*2.);
        float lock=step(.5,vK.y), hot=step(1.5,vK.y);
        vec3 c=mix(vec3(2.2,.25,.55)*dash*(.35+vK.x*.8), vec3(3.4,.9,1.), lock)*pow(f,1.4);
        // fired. Across it from -1 to 1, wound a little as it goes, and torn into threads that stream away from the mouth
        float s=sqrt(max(0.,1.-f*f))*sign(vN.x*vV.z-vN.z*vV.x+vN.y*.3), a=atan(vP.y,vP.x), left=vK.x;
        float n=fume(vec2(s*2.4+z*.05,z*.16-uTime*9.))*.6+fume(vec2(s*5.-z*.09,z*.4-uTime*17.))*.4;
        float x=abs(s+(n-.5)*.22);
        float rod=smoothstep(.34,.14,x+(1.-left)*.12);
        float barb=smoothstep(.5,.95,sin(a*3.+z*.9-uTime*60.)+(n-.5)*.8);
        float torn=smoothstep(.1,.5,1.36-abs(s)-n*(.85+(1.-left)*.6));
        float bead=smoothstep(1.-left*1.6,1.25-left*1.6,.5+.5*sin(z*1.7));
        vec3 bar=mix(vec3(1.7,.06,.12),vec3(2.7,.7,.25),smoothstep(.6,.25,x)*.6+barb*.7)*(torn*(.5+n*.5)+barb*.45*smoothstep(1.,.6,abs(s)))*vNear
          +mix(vec3(2.6,1.2,.8),vec3(2.6,2.4,2.1),smoothstep(.2,.08,x))*rod;
        float cover=max(torn*.8*vNear,rod*.9)*bead;
        gl_FragColor=mix(vec4(c,.35*f*lock),vec4(bar*bead,cover),hot);
      }
    `,
  });
};
/** The Titan's sweeping beam, its falling lances and the tethers to its anchors: a tear in the air with the void showing through,
    burning violet and pink along both edges, and a thread of white light down the middle. uHot 0 is a dashed warning, 1 is the
    tear wide open. It covers what is behind it instead of only adding light, or the glow would wash out the whole picture. */
export const beamMaterial = () => {
  brew();
  return new THREE.ShaderMaterial({
    ...LAID,
    side: THREE.FrontSide,
    uniforms: { uTime: TIME, uHot: { value: 0 }, uA: { value: 1 }, uL: { value: 1 }, uFume: FUME },
    vertexShader: `
      varying vec3 vP,vN,vV;
      varying float vNear;
      void main(){
        vP=position;
        vec4 m=modelViewMatrix*vec4(position,1.);
        vN=normalMatrix*vec3(position.xy,0.);
        // seen square on to its length, wherever you look from, or a wide one near you shows its middle as a blob
        vec3 w=normalize((modelViewMatrix*vec4(0.,0.,1.,0.)).xyz);
        vV=-m.xyz+w*dot(m.xyz,w);
        vNear=.4+.6*smoothstep(4.,22.,-m.z); // thinner close to the lens, or it hides the fight
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform float uTime,uHot,uA,uL;
      varying vec3 vP,vN,vV;
      varying float vNear;
      ${FUMES}
      void main(){
        vec3 v=normalize(vV);
        float f=abs(dot(normalize(vN),v));
        float z=vP.z*uL;
        // the warning: a dashed thread
        float dash=.35+.65*step(.5,fract(z*.13-uTime*2.2));
        vec4 thin=vec4(vec3(1.5,.16,.42)*dash*f*.75,dash*f*.3);
        // how far across it this is, 0 in the middle and 1 at the edge
        float r=sqrt(max(0.,1.-f*f));
        vec2 q=vP.xy*1.7+vec2(z*.21-uTime*8.,z*.09-uTime*3.);
        float n=fume(q)*.6+fume(q*2.6+4.)*.4;
        // its edges are torn, and burn in threads that are dragged along it
        float edge=1.-smoothstep(.72,.96,r+n*.5-.08);
        float burn=smoothstep(.34,.78,r+n*.36)*edge;
        float wire=thread(vec2(vP.x*2.+vP.y*1.4,z*.3-uTime*11.))*edge;
        // two strands wound round it, running outward
        float a=atan(vP.y,vP.x), wind=abs(sin(a+z*.32-uTime*17.));
        float strand=smoothstep(.13,.02,wind)*edge;
        float white=smoothstep(.2,.02,r-.05*sin(z*.7-uTime*40.));
        vec2 g=vec2(a*2.6,z*.55-uTime*5.), c=floor(g);
        float star=step(.72,fract(sin(dot(c,vec2(12.9,78.2)))*437.5))*smoothstep(.3,.05,length(fract(g)-.5));
        vec3 col=vec3(.03,.008,.07)+vec3(.8,.7,1.5)*star;
        col=mix(col,mix(vec3(1.7,.12,.55),vec3(.75,.2,2.),smoothstep(.3,.7,n)),burn);
        col+=vec3(.9,.55,2.2)*wire*(.35+burn);
        col+=vec3(1.7,.45,1.1)*strand*.7+vec3(1.5,1.1,1.5)*white;
        float solid=edge*max(max(.78,burn*.9)*vNear,white);
        vec4 full=vec4(col*edge*mix(vNear,1.,white),solid);
        gl_FragColor=mix(thin,full,smoothstep(0.,.6,uHot))*uA;
      }
    `,
  });
};
