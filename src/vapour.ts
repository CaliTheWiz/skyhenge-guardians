/* SKYHENGE GUARDIANS / vapour.ts
   What wind is made of to look at: air thick enough to see, with the light falling on it. Each body of it is a cloud that is looked through, not a
   sheet: for every point of the screen the shader walks a few steps into it, and asks at each how thick the air is there and which way the billow
   it is in leans, so that one side of it is lit by the sun and the other by the ground.

     ring   a ring of smoke that rolls from the inside out, with what it tears off trailing behind it
     whirl  a whirlwind: a wall of streaks going round, a rope in the middle of it, and dust round its foot
     gust   a front of air that runs out ahead and breaks up
     burst  what a hit leaves: air that leaps away to all sides and curls over
     draw   arms of air drawn in to the middle from all round
     eye    a storm that goes round a calm middle
     front  a wall of it that rolls on ahead like a wave that breaks all round, thin in the middle to see through

   A body is cut into a few slices that stand one behind another and are drawn from the back. So what flies in it is in front of some of it and
   behind the rest. All of them are one program. Grit and the tunnel, which one flies inside, are lines and tubes with the same light on them. */
import * as THREE from 'three';
import { seeded } from './config';
import { FUME, brew } from './fumes';

/** The light where it blows. Set for every picture, by `lightOf`. */
export const LIGHT = { uSun: { value: new THREE.Vector3(0.42, 0.78, 0.46) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSkyC: { value: new THREE.Color(1, 1, 1) }, uLandC: { value: new THREE.Color(1, 1, 1) } };
const WHITE = new THREE.Color(1, 1, 1);
export function lightOf(sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
  // only the hue of the light, with a little white in it: how bright it is swings far more than an attack may
  const hue = (o: THREE.Color, c: THREE.Color, white: number) => o.copy(c).multiplyScalar(1 / Math.max(0.05, c.r, c.g, c.b)).lerp(WHITE, white);
  LIGHT.uSun.value.copy(sun.position).sub(sun.target.position).normalize();
  hue(LIGHT.uSunC.value, sun.color, 0.45);
  hue(LIGHT.uSkyC.value, hemi.color, 0.35);
  hue(LIGHT.uLandC.value, hemi.groundColor, 0.15);
}

/** How a whirlwind stands. Its height and how wide it is `h` of the way up. Written twice, here and for the shader, which also sways its middle. */
export const TALL = 40;
export const girth = (h: number) => 1.6 + 13 * h ** 1.5;
export const STANDS = `
  float girth(float h){ return 1.6+13.*pow(max(h,0.),1.5); }
  vec3 sway(float h,float t){ return vec3(sin(t*2.1-h*3.2)*(1.+2.6*h),0.,cos(t*1.7-h*2.7)*(1.+2.*h)); }`;

export type Form = 'ring' | 'whirl' | 'gust' | 'burst' | 'draw' | 'eye' | 'front';
/** For each: its number, and the box it stays inside, middle and half its size. */
const FORMS: Record<Form, readonly [number, readonly [number, number, number], readonly [number, number, number]]> = {
  ring: [0, [0, 0, 1], [2.3, 2.3, 2.2]],
  whirl: [1, [0, TALL * 0.5, 0], [20, TALL * 0.54, 20]],
  gust: [2, [0, 0, -0.5], [0.85, 0.85, 0.62]],
  burst: [3, [0, 0, 0.1], [1.7, 1.7, 0.9]],
  draw: [4, [0, 0, 0], [7.5, 7.5, 2.2]],
  eye: [5, [0, 0, 0], [1.3, 1.3, 1.3]],
  front: [7, [0, 0, -0.1], [1.35, 1.35, 0.5]],
};
const SLICES = 3,
  STEPS = 8;
let slices: THREE.InstancedBufferGeometry | null = null;
function quad() {
  if (slices) return slices;
  const plain = new THREE.PlaneGeometry(2, 2);
  slices = new THREE.InstancedBufferGeometry();
  slices.index = plain.index;
  slices.setAttribute('position', plain.attributes.position);
  // the farthest first
  slices.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: SLICES }, (_, i) => SLICES - 1 - i)), 1));
  return slices;
}
/** What every shader here asks the light. `n` is which way the air leans there, and `thick` how deep in it that is. */
const LIT = `
  uniform vec3 uSun,uSunC,uSkyC,uLandC;
  vec3 shade(vec3 n,float thick,vec3 tint){
    float s=dot(n,uSun), lit=smoothstep(-.35,1.,s), glow=smoothstep(.2,-1.,s);
    vec3 sky=mix(uLandC*.5,uSkyC*.62,n.y*.5+.5);
    return tint*(sky*mix(1.,.55,thick)+uSunC*(lit*.95+glow*.16*(1.-thick)));
  }`;
export type Body = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
export function vapour(scene: THREE.Object3D, form: Form, seed = 0): Body {
  brew();
  const [id, mid, half] = FORMS[form],
    m = new THREE.Mesh(
      quad(),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          uFume: FUME,
          ...LIGHT,
          uForm: { value: id },
          uT: { value: seed * 7 },
          /** How much of it there is. */
          uA: { value: 1 },
          /** How far on it is, 0 to 1, for what comes and goes. */
          uK: { value: 0 },
          uSeed: { value: seed },
          /** How much power is in it, 0 to 3: it is thicker, more torn and darker, and glows from inside. */
          uMight: { value: 0 },
          /** For a ring: 0 is plain, 1 has arms like a hurricane's, and 2 is plaited out of strands. More of either with more power. */
          uMake: { value: 0 },
          uTint: { value: new THREE.Color(1, 1, 1) },
          uGlow: { value: new THREE.Color(0.75, 1, 0.82) },
          uMid: { value: new THREE.Vector3(...mid) },
          uHalf: { value: new THREE.Vector3(...half) },
        },
        vertexShader: `
          attribute float aI;
          uniform vec3 uMid,uHalf;
          varying vec3 vFrom,vTo;
          varying float vNear;
          varying vec3 vWay;
          void main(){
            // a ball round the box, in front of the lens
            vec3 c=(modelViewMatrix*vec4(uMid,1.)).xyz;
            vec3 size=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
            float R=length(uHalf*size), a=max(-c.z-R,.6), b=max(-c.z+R,a+.01);
            // slices of even depth. Each is drawn at its far side, so that what stands in it hides it
            float n=${SLICES.toFixed(1)}, z0=mix(a,b,aI/n), z1=mix(a,b,(aI+1.)/n);
            vec2 full=vec2(1./projectionMatrix[0][0],1./projectionMatrix[1][1])*z1, at=c.xy*z1/max(-c.z,.01), far=vec2(R*z1/max(-c.z-R,.01));
            vec2 lo=max(at-far,-full), hi=min(at+far,full);
            if(-c.z<R*1.05){ lo=-full; hi=full; }
            vec3 v=vec3(mix(lo,hi,position.xy*.5+.5),-z1);
            if(-c.z+R<.6||hi.x<lo.x||hi.y<lo.y) v=vec3(0.,0.,1.);
            mat4 back=inverse(modelViewMatrix);
            vFrom=(back*vec4(0.,0.,0.,1.)).xyz;
            vTo=(back*vec4(v,1.)).xyz;
            vNear=z0/z1;
            gl_Position=projectionMatrix*vec4(v,1.);
          }`,
        fragmentShader: `
          uniform float uForm,uT,uA,uK,uSeed,uMight,uMake;
          uniform vec3 uMid,uHalf,uGlow,uTint;
          uniform mat4 modelMatrix;
          uniform sampler2D uFume;
          varying vec3 vFrom,vTo;
          varying float vNear;
          ${STANDS}
          ${LIT}
          #define TURN 2.5464791 // sixteen over a whole turn: the picture of noise comes round every sixteen
          vec4 look(vec2 p){ return texture2D(uFume,p*.0625); }
          // how thick it is at p. Which way it leans there goes into n, and what glows in it into g
          float thick(vec3 p,out vec3 n,out float g,out float land){
            g=0.; land=0.;
            if(uForm<.5){
              float r=length(p.xy), a=atan(p.y,p.x);
              vec2 q=vec2(r-1.,p.z);
              float rho=length(q), b=atan(q.y,q.x), plait=0.;
              if(uMake>1.5){
                // strands wound round one another, each thin and packed hard
                float n_=1.+uMight, w=a*3.-uT*10., one=6.28318/n_, k=mod(b-w,one)-one*.5;
                float R=.15+.07*uMight;
                plait=sqrt(rho*rho+R*R-2.*rho*R*cos(k));
                rho=plait*2.5;
              }
              // most of its box is empty, and there the pictures of noise need not be read at all
              if(rho>.75&&!(p.z>0.&&abs(r-1.+.1*p.z)<.4+.11*p.z)&&!(uMake>.5&&uMake<1.5&&r<1.4+.35*uMight&&abs(p.z-.35*(r-1.))<.35)) return 0.;
              // it rolls: out in front, over the rim and back in through the middle
              vec2 uv=vec2(a*TURN+uSeed*5.+b*.6,b*TURN*.5+uT*9.);
              vec4 s=look(uv), f=look(uv*vec2(2.,1.)+vec2(uT*2.,3.7));
              float lump=s.r*.6+f.r*.4, d=smoothstep(.3,.02,rho+(s.r-.5)*.55+(f.r-.5)*.3)*2.2;
              land=-lump;
              // what it tears off streams after it
              float z=max(p.z,0.), w=abs(r-1.+.1*z-.25*(s.r-.5))/(.2+.1*z);
              vec4 t=look(vec2(a*TURN*2.+uSeed*3.+z*1.2,z*1.4-uT*8.));
              d+=step(0.,p.z)*smoothstep(1.,.1,w)*smoothstep(3.1,.2,z)*smoothstep(.45,.75,t.r)*(uMake>1.1?.2:1.5);
              vec3 o=vec3(p.xy/max(r,1e-3),0.);
              n=(o*q.x+vec3(0.,0.,q.y))/max(rho,1e-3)*.9+o*(s.b-.5)*1.3+vec3(0.,0.,s.a-.5)*1.3;
              g=(uMake>1.5?exp(-plait*plait*190.)*(.5+.25*uMight):exp(-rho*rho*(150.-uMight*25.))*(.7+.7*uMight)*smoothstep(.3,.7,f.r));
              if(uMake>.5&&uMake<1.5){
                // arms that trail after it as it turns, as many and as long as it is strong
                float arm=.5+.5*cos(a*(2.+uMight)+r*5.2-uT*13.), out_=smoothstep(.95,1.2,r)*smoothstep(1.35+.3*uMight,1.,r+.2*(lump-.5));
                d+=smoothstep(.45,.95,arm+(lump-.5)*.5)*out_*smoothstep(.34,.05,abs(p.z-.35*(r-1.)))*2.2;
              }
              // the lip it pushes ahead of itself is packed hard
              if(uMake<1.5) d+=smoothstep(.1,.0,abs(rho-.2-.1*(s.r-.5)))*smoothstep(.1,-.25,p.z)*smoothstep(.35,.6,lump)*1.6;
              return d*(1.+.25*uMight);
            }
            if(uForm<1.5){
              float h=p.y/${TALL.toFixed(1)};
              vec3 c=p-sway(h,uT);
              float r=length(c.xz), a=atan(c.z,c.x), R=girth(h)*(1.+.06*sin(a*2.+h*7.+uT*5.)), x=r/R;
              if(x>1.56&&(p.y>6.8||p.y<-1.5||dot(p.xz,p.xz)>163.)) return 0.;
              // streaks that climb as they go round, quicker toward the middle
              float w=a+uT*(4.2+2.5*(1.-h))+x*1.3;
              vec2 uv=vec2(w*TURN+h*26.,h*9.-uT*1.1-x*2.2);
              vec4 s=look(uv), f=look(uv*vec2(2.,2.6)+vec2(uT*1.7,x*3.));
              float lump=s.r*.62+f.r*.38;
              float wall=exp(-pow((x-.86)/(.2+.1*h),2.)), rope=exp(-x*x*26.)*.8*smoothstep(.95,.35,h);
              float d=(wall*smoothstep(.4,.74,lump)+rope*smoothstep(.2,.6,lump))*smoothstep(1.06,.72,h+(lump-.5)*.5);
              // it throws off shreds past its rim
              d+=smoothstep(1.,1.12,x)*smoothstep(1.55,1.1,x)*smoothstep(.55,.85,lump)*smoothstep(.15,.5,h)*smoothstep(1.,.7,h)*.9;
              // and the ground comes up round its foot
              float y=max(p.y,0.)/3.4, ring=length(p.xz)/8.5;
              vec4 e=look(vec2((atan(p.z,p.x)+uT*2.2)*TURN,ring*7.-uT*2.4+y*3.));
              float dust=smoothstep(1.5,.9,ring)*smoothstep(1.,0.,y-.7*e.r)*smoothstep(.25,.6,e.r)*1.25*step(-1.5,p.y);
              land=dust>d?dust/max(d+dust,1e-3):-lump;
              d+=dust;
              vec3 o=vec3(c.x,0.,c.z)/max(r,1e-3);
              n=o*(x-.55)*1.3+vec3(-o.z,0.,o.x)*(s.b-.5)*2.+vec3(0.,1.,0.)*((s.a-.5)*1.8+.15);
              g=rope*(.1+.3*uMight)+wall*smoothstep(.56,.8,lump)*uMight*.1;
              return d*(.2+.05*uMight);
            }
            if(uForm<2.5){
              // a front that runs out, and what it leaves behind itself
              float r=length(p), c=-p.z/max(r,1e-3), a=atan(p.y,p.x), at=.18+.82*uK, side=acos(clamp(c,-1.,1.))/.72;
              vec2 uv=vec2(a*TURN+r*3.+uSeed*5.,r*6.-uT*7.+side*2.);
              vec4 s=look(uv), f=look(uv*vec2(3.,1.4)+5.);
              float lump=s.r*.6+f.r*.4, front=smoothstep(at+.07,at-.02,r+(lump-.5)*.2), tail=smoothstep(at-.55-.2*uK,at-.02,r);
              float d=front*tail*tail*smoothstep(1.05,.55,side+(lump-.5)*.5)*smoothstep(.28,.62,lump+.12*(1.-uK));
              n=p/max(r,1e-3)*.7+vec3(-sin(a),cos(a),0.)*(s.b-.5)*1.8+vec3(0.,0.,s.a-.5)*1.4;
              g=front*smoothstep(at-.1,at,r)*(1.-uK)*(.25+.4*uMight);
              land=-lump; return d*.16*(1.+.3*uMight);
            }
            if(uForm<3.5){
              float r=length(p.xy), a=atan(p.y,p.x), at=.2+1.15*sqrt(uK);
              // jets of it, longer and shorter, that curl over at their ends
              vec4 j=look(vec2(a*TURN+uSeed*5.,1.7+uSeed*3.));
              float end=at*(.7+.75*j.r), lift=p.z-.32*r*r;
              vec2 uv=vec2(a*TURN*2.+r*1.5,r*4.5-uK*9.+lift*2.);
              vec4 s=look(uv), f=look(uv*2.+3.);
              float lump=s.r*.6+f.r*.4, wide=.16+.3*uK;
              float d=smoothstep(end,end-.28,r)*smoothstep(at*.25-.1,at*.75,r)*smoothstep(1.,.15,abs(lift)/wide+(lump-.5)*.9)*smoothstep(.25,.6,lump);
              n=vec3(p.xy/max(r,1e-3),0.)*(r-at*.7)*2.+vec3(0.,0.,1.)*lift/wide*.8+vec3(-sin(a),cos(a),0.)*(s.b-.5)*1.6;
              g=(1.-uK)*(1.-uK)*smoothstep(.2,0.,length(p))*1.1+smoothstep(.1,0.,abs(r-at*.9))*smoothstep(.2,0.,abs(lift))*(1.-uK)*.5;
              land=-lump; return d*1.7;
            }
            if(uForm<4.5){
              float r=length(p.xy), a=atan(p.y,p.x), l=log(max(r,.3));
              vec2 uv=vec2((a+l*2.1)*TURN+uT*18.,l*4.5+uT*9.);
              vec4 s=look(uv), f=look(uv*2.+1.7);
              float lump=s.r*.6+f.r*.4, out_=mix(7.2,4.4,uK);
              float d=smoothstep(out_,out_*.6,r+(lump-.5)*3.)*smoothstep(1.7,2.9,r)*smoothstep(1.,.1,abs(p.z+.25*r-.8)/(.5+.16*r))*smoothstep(.44,.72,lump);
              n=vec3(-p.xy/max(r,1e-3)*(s.a-.5)*1.8,.5)+vec3(-sin(a),cos(a),0.)*(s.b-.5)*1.8;
              g=smoothstep(3.4,2.2,r)*lump*.3*(1.+uMight);
              land=-lump; return d*.5;
            }
            if(uForm>6.5){
              float r=length(p.xy), a=atan(p.y,p.x);
              vec2 q=vec2(r-1.,p.z-.06);
              float rho=length(q), b=atan(q.y,q.x), lift=p.z+.38-.44*r*r;
              if(rho>.5&&(abs(lift)>.17||r>1.06||r<.3)) return 0.;
              vec2 uv=vec2(a*TURN*2.+uSeed*5.+r,r*7.-uT*6.+b*.5);
              vec4 s=look(uv), f=look(uv*vec2(2.,1.7)+vec2(uT,2.3));
              float lump=s.r*.6+f.r*.4;
              float roll=smoothstep(.27,.03,rho+(lump-.5)*.5)*2.4, sheet=smoothstep(.1,.0,abs(lift)+(lump-.5)*.14)*smoothstep(.3,1.,r)*smoothstep(1.06,.94,r)*smoothstep(.46,.72,lump)*1.5;
              vec3 o=vec3(p.xy/max(r,1e-3),0.);
              n=mix(vec3(0.,0.,.8),(o*q.x+vec3(0.,0.,q.y))/max(rho,1e-3),smoothstep(.3,.1,rho))+o*(s.b-.5)*1.5+vec3(-o.y,o.x,0.)*(s.a-.5)*1.5;
              g=smoothstep(.66,.9,lump)*roll*(.1+.14*uMight);
              land=-lump;
              return (roll+sheet)*(1.+.2*uMight);
            }
            float r=length(p), a=atan(p.y,p.x);
            vec2 uv=vec2((a+uT*6.+r*1.5)*TURN,p.z*5.+r*5.-uT*1.5);
            vec4 s=look(uv), f=look(uv*vec2(2.,2.3)+4.);
            float lump=s.r*.6+f.r*.4, band=abs(r-1.)/.24;
            if(band>1.45) return 0.;
            float d=smoothstep(1.,.2,band+(lump-.5)*1.1)*smoothstep(.42,.72,lump)*smoothstep(.95,.35,abs(p.z));
            n=p/max(r,1e-3)*(r-.95)*4.+vec3(-sin(a),cos(a),0.)*(s.b-.5)*1.8+vec3(0.,0.,s.a-.5)*1.4;
            g=smoothstep(.62,.9,lump)*(.15+.2*uMight)*d;
            land=-lump; return d*.9;
          }
          void main(){
            vec3 way=vTo-vFrom;
            // where the line of sight is inside the box
            vec3 iw=1./(way+vec3(equal(way,vec3(0.)))*1e-6), p0=(uMid-uHalf-vFrom)*iw, p1=(uMid+uHalf-vFrom)*iw, lo=min(p0,p1), hi=max(p0,p1);
            float a=max(max(lo.x,lo.y),max(lo.z,vNear)), b=min(min(hi.x,hi.y),min(hi.z,1.));
            if(a>=b) discard;
            float n=${STEPS.toFixed(1)}, step_=(b-a)/n, long_=length(way)*step_;
            float t=a+step_*(.2+.6*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+vNear*7.)+uT*37.)); // not in rows, and never the same twice, so that the eye evens it out
            mat3 turn=mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz));
            vec3 c=vec3(0.);
            float clear=1.;
            for(int i=0;i<${STEPS};i++){
              vec3 p=vFrom+way*t, lean; float g,land;
              float d=thick(p,lean,g,land)*uA;
              if(d+g>.002){
                float solid=1.-exp(-d*long_*3.2), deep=mix(1.,smoothstep(.28,.66,-land),step(land,-.01)); // the hollows between the billows are deep jade
                land=max(land,0.);
                vec3 tint=mix(mix(vec3(.9,.98,.95),vec3(.5,.62,.66),uMight*.14),uLandC*.8+.12,land*.75);
                c+=clear*solid*shade(normalize(turn*lean+vec3(0.,.001,0.)),solid,tint*uTint)*mix(vec3(.16,.52,.5),vec3(1.12),deep);
                c+=clear*uGlow*g*uA*min(long_*2.4,1.);
                clear*=1.-solid;
                if(clear<.03) break;
              }
              t+=step_;
            }
            float k=1.-clear;
            if(k<.004&&c.g<.004) discard;
            gl_FragColor=vec4(c,k);
          }`,
      }),
    );
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.visible = false;
  scene.add(m);
  return m;
}

/* ---------------- the grit in it, and what one flies inside ---------------- */
/** How a tunnel of it runs: `wide` metres to its side at the bow, and `more` for every metre on. Written for the shader and used by who is swept. */
export const PIPE = { wide: 5, more: 0.06 } as const;
const PIPES = `
  uniform float uLong,uWide;
  uniform vec3 uBend;
  float pipe(float h){ return uWide*( ${PIPE.wide.toFixed(1)}+6.*pow(1.-min(h*3.,1.),2.)+h*uLong*${PIPE.more.toFixed(3)}); }`;
/** Flecks of dust, seed and gold that the air carries, each drawn out along the way it goes. This is what shows how fast it is. */
export type Carried = Form | 'pipe';
const CARRIES: Record<Carried, number> = { ring: 26, whirl: 150, gust: 90, burst: 44, draw: 70, eye: 60, pipe: 110, front: 90 };
const lines = new Map<number, THREE.InstancedBufferGeometry>();
export type Grit = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
export function grit(scene: THREE.Object3D, form: Carried, seed = 0, n = CARRIES[form]): Grit {
  let g = lines.get(n);
  if (!g) {
    const r = seeded(n + 5);
    g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => r()), 4));
    lines.set(n, g);
  }
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...LIGHT,
        uForm: { value: form === 'pipe' ? 6 : FORMS[form][0] },
        uT: { value: seed * 7 },
        uA: { value: 1 },
        uK: { value: 0 },
        uSeed: { value: seed },
        uMight: { value: 0 },
        uLong: { value: 1 },
        uWide: { value: 1 },
        uBend: { value: new THREE.Vector3() },
      },
      vertexShader: `
        attribute vec4 aQ;
        uniform float uForm,uT,uA,uK,uSeed,uMight;
        varying float vA,vS;
        varying vec2 vU;
        varying vec3 vC;
        uniform vec3 uSunC,uSkyC,uLandC;
        ${PIPES}
        ${STANDS}
        float fade;
        vec3 path(float t){
          float a=aQ.x*6.28318;
          fade=1.;
          if(uForm<.5){
            float on=fract(aQ.z+t*(1.1+aQ.w)), b=aQ.y*6.28318+t*13.;
            if(aQ.w>.45){ float r=.16+.28*aQ.z; a+=t*1.5; return vec3(cos(a)*(1.+cos(b)*r),sin(a)*(1.+cos(b)*r),sin(b)*r); }
            fade=on*(1.-on)*4.;
            a+=on*.8;
            float r=1.+.25*(aQ.y-.5)-.15*on;
            return vec3(cos(a)*r,sin(a)*r,on*3.2);
          }
          if(uForm<1.5){
            float h=fract(aQ.y+t*.3*(.5+aQ.z)), r=girth(h)*(.72+aQ.w*.62);
            a-=t*(9.5-4.5*h)*(1.25-.4*aQ.w);
            fade=smoothstep(0.,.06,h)*smoothstep(.95,.7,h);
            return sway(h,t)+vec3(cos(a)*r,h*${TALL.toFixed(1)},sin(a)*r);
          }
          if(uForm<2.5){
            float r=(.16+.86*t)*(.55+.5*aQ.z), c=aQ.y*.62+.1*t;
            a+=t*1.6*(aQ.w-.3);
            return vec3(cos(a)*sin(c),sin(a)*sin(c),-cos(c))*r;
          }
          if(uForm<3.5){
            float r=(.1+1.75*sqrt(max(t,0.)))*(.35+.75*aQ.z);
            a+=t*.9*(aQ.w-.5);
            return vec3(cos(a)*r,sin(a)*r,.34*r*r+(aQ.y-.5)*.7*t);
          }
          if(uForm<4.5){
            float on=fract(aQ.y+t*(1.6+aQ.w)), r=1.1+6.6*pow(1.-on,1.4);
            a+=on*2.6+aQ.z;
            fade=smoothstep(0.,.3,on)*smoothstep(1.,.85,on);
            return vec3(cos(a)*r,sin(a)*r,-.25*r+.8+(aQ.z-.5)*1.6);
          }
          if(uForm<5.5){
            float l=(aQ.y-.5)*1.5, r=.86+.34*aQ.z;
            a-=t*(5.+4.*aQ.w);
            return vec3(cos(a)*r*cos(l),sin(a)*r*cos(l),sin(l)*r);
          }
          if(uForm>6.5){
            float on=fract(aQ.y+t*(1.+.8*aQ.w)), r=.25+on*.95;
            a+=on*(aQ.z-.5);
            fade=smoothstep(0.,.3,on)*smoothstep(1.,.85,on);
            return vec3(cos(a)*r,sin(a)*r,-.4+.45*r*r);
          }
          float h=pow(fract(aQ.y+t*(.55+.5*aQ.w)),1.25);
          a+=h*(5.+2.*aQ.z)-t*2.5;
          float r=pipe(h)*(.72+.4*aQ.z);
          fade=smoothstep(.02,.2,h)*smoothstep(1.,.55,h);
          return vec3(cos(a)*r,sin(a)*r,2.-h*uLong)+uBend*h*h;
        }
        void main(){
          bool once=uForm>1.5&&uForm<3.5;
          float t=once?uK:uT, back=once?.07:uForm<.5?.03:uForm>5.5?.028:uForm>4.5?.05:uForm>3.5?.05:.035;
          back*=.6+.8*aQ.w;
          vec3 o=path(t-back);
          float f=fade;
          vec3 p=path(t);
          fade=min(fade,f);
          if(distance(p,o)>(uForm>5.5?uLong*.3:uForm<1.5&&uForm>.5?9.:3.)) fade=0.; // it has just gone round to the start again
          vec4 A=modelViewMatrix*vec4(o,1.), B=modelViewMatrix*vec4(p,1.);
          float gold=step(.86-uMight*.06,fract(aQ.w*7.31)), size=(.022+.05*aQ.z*aQ.z)*(1.+gold*.7)*(uForm<.5?.55:1.);
          vec3 v=mix(A.xyz,B.xyz,position.y), w=normalize(cross(B.xyz-A.xyz+vec3(1e-4,0.,0.),v));
          // never thinner than a picture can show, and fainter for what was added
          float far=max(-v.z,.1), least=far*.0011, k=max(size,least);
          v+=w*position.x*k;
          vU=position.xy;
          vS=gold;
          vC=mix(mix(uSkyC,uSunC,.6)*mix(vec3(.96,1.,.95),uLandC,.4*aQ.y),vec3(2.3,1.45,.5),gold);
          vA=uA*fade*min(1.,size/least+.25)*smoothstep(1.5,6.,far)*(once?1.-uK*uK:1.)*(.45+.55*aQ.z);
          // all four corners leave the picture together, or what is left of the line is drawn out across all of it
          gl_Position=uA*fade<.01||min(-A.z,-B.z)<.3?vec4(2.,2.,2.,1.):projectionMatrix*vec4(v,1.);
        }`,
      fragmentShader: `
        varying float vA,vS;
        varying vec2 vU;
        varying vec3 vC;
        void main(){
          float a=vA*(1.-vU.x*vU.x)*smoothstep(0.,.9,vU.y);
          gl_FragColor=vec4(vC*a,a*(1.-.5*vS));
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 4;
  m.visible = false;
  scene.add(m);
  return m;
}
/** The tunnel one flies inside, along -z: three walls of streaming air one within another, each torn, so that one looks out through the holes. */
export type Pipe = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
export function pipe(scene: THREE.Object3D, walls = 3): Pipe {
  brew();
  const plain = new THREE.PlaneGeometry(1, 1, 36, 26),
    g = new THREE.InstancedBufferGeometry();
  g.index = plain.index;
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array([2, 1, 0].slice(-walls)), 1));
  const at = new Float32Array(plain.attributes.uv.count * 3);
  for (let i = 0; i < plain.attributes.uv.count; i++) at.set([plain.attributes.uv.getX(i), plain.attributes.uv.getY(i), 0], i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uFume: FUME, ...LIGHT, uT: { value: 0 }, uA: { value: 1 }, uMight: { value: 0 }, uRifle: { value: 0 }, uWide: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uLong: { value: 1 }, uBend: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Color(0.75, 1, 0.82) } },
      vertexShader: `
        attribute float aI;
        uniform float uT,uMight;
        varying vec2 vU;
        varying vec3 vO;
        varying float vI,vFar;
        ${PIPES}
        void main(){
          float h=position.y*position.y, a=position.x*6.28318;
          float r=pipe(h)*(.86+.2*aI)*(1.+.07*sin(a*2.+h*9.-uT*6.+aI)+.05*sin(a*3.-h*15.+uT*9.));
          vec3 o=vec3(cos(a),sin(a),0.);
          vU=vec2(position.x,h);
          vI=aI;
          vO=mat3(modelMatrix)*o;
          vec4 mv=modelViewMatrix*vec4(o*r+vec3(0.,0.,4.-h*uLong)+uBend*h*h,1.);
          vFar=smoothstep(4.,16.,-mv.z);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform float uT,uA,uMight,uLong,uRifle;
        uniform vec3 uGlow,uTint;
        uniform sampler2D uFume;
        varying vec2 vU;
        varying vec3 vO;
        varying float vI,vFar;
        ${LIT}
        void main(){
          float h=vU.y, a=vU.x, far=pow(h,.7), here=smoothstep(.03,.2,h)*smoothstep(1.,.5,h)*vFar;
          if(here<.02) discard;
          // long streaks that wind round as they run
          vec2 uv=vec2((a+h*(.8-.15*vI)-uT*(.35-.06*vI))*16.,far*9.-uT*(3.4-.7*vI)+vI*5.);
          vec4 s=texture2D(uFume,uv*.0625), f=texture2D(uFume,uv*vec2(.1875,.05)+.3), e=texture2D(uFume,uv*vec2(.4375,.07)+.7);
          float lump=s.r*.5+f.r*.32+e.r*.18, d=smoothstep(.46,.78,lump+.05*uMight)*here;
          // rifled: bands that wind down it as in the barrel of a gun, hot at their edges
          float turn=fract(a*(1.+uRifle)+h*5.-uT*1.7), band=smoothstep(.0,.12,turn)*smoothstep(.5,.3,turn)*step(.5,uRifle)*smoothstep(.05,.25,h)*smoothstep(1.,.6,h)*vFar*step(vI,.5), hot=smoothstep(.34,.42,turn)*smoothstep(.52,.45,turn)*band;
          d+=band*smoothstep(.3,.6,lump)*.8;
          float k=min(d*uA*(.62-.08*vI),.8);
          if(k<.004) discard;
          vec3 side=normalize(cross(vO,vec3(0.,1.,.01)));
          vec3 n=normalize(-vO*.55+side*(s.b-.5)*2.2+vec3(0.,1.,0.)*(s.a-.5)*2.2);
          vec3 c=shade(n,d,vec3(.92,1.,.96)*uTint)*mix(vec3(.3,.6,.58),vec3(1.1),smoothstep(.45,.75,lump))+uGlow*smoothstep(.66,.9,lump)*(.12+.1*uMight)+vec3(2.4,1.5,.5)*hot*(.5+.5*lump);
          gl_FragColor=vec4(c*k,k);
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.visible = false;
  scene.add(m);
  return m;
}

/** What burns in the heart of a ring. */
export const GOLD = [2, 1.25, 0.4] as const;
export const JADE = [0.5, 1.7, 1.15] as const;
/** And how dark and how full of colour the air gets as it gains in power, by level: a storm green, or dust in the evening sun. */
export const STORM = [
    [1, 1, 1],
    [0.82, 1.06, 1],
    [0.46, 0.86, 0.8],
    [0.28, 0.57, 0.6],
  ] as const,
  DUST = [
    [1, 1, 1],
    [1.1, 0.98, 0.78],
    [1.15, 0.78, 0.45],
    [1.15, 0.5, 0.3],
  ] as const;
/** A body of air together with what it carries. Both are told the same. */
export class Gust {
  readonly body: Body;
  readonly grit: Grit;
  constructor(
    scene: THREE.Object3D,
    readonly form: Form,
    seed = 0,
    n?: number,
  ) {
    this.body = vapour(scene, form, seed);
    if (form === 'ring' || form === 'eye' || form === 'burst') this.glow(GOLD);
    this.grit = grit(scene, form, seed, n);
  }
  get shown() {
    return this.body.visible;
  }
  set shown(on: boolean) {
    this.body.visible = this.grit.visible = on;
  }
  /** Where it is, which way it faces, and how big. */
  put(p: THREE.Vector3, q: THREE.Quaternion, size: number) {
    for (const m of [this.body, this.grit]) {
      m.position.copy(p);
      m.quaternion.copy(q);
      m.scale.setScalar(size);
    }
  }
  /** `t` is its clock, `a` how much of it there is, and `k` how far on it is, 0 to 1. */
  set(t: number, a: number, k = 0) {
    for (const m of [this.body, this.grit]) {
      const u = m.material.uniforms;
      u.uT.value = t;
      u.uA.value = a;
      u.uK.value = k;
    }
  }
  /** What burns inside it. */
  glow(c: readonly [number, number, number]) {
    this.body.material.uniforms.uGlow.value.setRGB(...c);
  }
  /** What the air itself is dyed by what it carries. */
  tint(c: readonly [number, number, number]) {
    this.body.material.uniforms.uTint.value.setRGB(...c);
  }
  set make(k: number) {
    const u = this.body.material.uniforms;
    u.uMake.value = k;
    if (this.form !== 'ring') return;
    // plaited, or as the top of a whirlwind, it has no tail to leave room for, and all the steps into it go where it is
    u.uMid.value.z = k > 1 ? 0 : 1;
    u.uHalf.value.z = k > 1 ? 0.6 : 2.2;
  }
  /** How much power is in it, 0 to 3. */
  set might(k: number) {
    this.body.material.uniforms.uMight.value = this.grit.material.uniforms.uMight.value = k;
  }
}
