/* SKYHENGE GUARDIANS / mist.ts
   Flying through the clouds. A ship tears a gap in them that closes behind it, throws up soft wisps where it goes in and comes
   out, and trails a little mist for a moment after. The mist over the lens is in the last step of the picture, in main.ts.
   Nothing here is solid, slows a ship or hurts it. */
import * as THREE from 'three';
import { CFG, clamp, damp, lerp, rand, TAU } from './config';
import { CLOUD_CUT, GL_NOISE, TIME } from './textures';

const N = 56,
  GAP = 4.3, // metres from the ship's path to the edge of the gap
  SHUT = -2.2, // the edge is ragged by this much, so it is only shut when it is this far in
  TAIL = 26; // and how long the gap can get

const wispMaterial = (ship: THREE.Vector3, tint: THREE.Color) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: TIME, uShip: { value: ship }, uTint: { value: tint } },
    vertexShader: `
      uniform float uTime;
      uniform vec3 uShip;
      attribute vec4 aFrom; // where it starts, and when
      attribute vec4 aGo; // which way, and how long it lasts
      attribute vec2 aLook; // how big, and a number of its own
      varying vec2 vP;
      varying vec3 vLook; // alpha, age, its number
      #include <fog_pars_vertex>
      void main(){
        float age=uTime-aFrom.w, t=age/max(aGo.w,.01);
        vec3 o=aFrom.xyz+aGo.xyz*(1.-exp(-2.6*age))/2.6; // the air stops it
        o+=vec3(sin(age*3.+aLook.y*40.),cos(age*2.3+aLook.y*31.),cos(age*2.7+aLook.y*23.))*.4*t;
        float size=aLook.x*(.55+1.5*sqrt(clamp(t,0.,1.))), a=step(0.,age)*step(t,1.)*smoothstep(0.,.12,t)*smoothstep(1.,.25,t);
        // one that hangs between the lens and the ship thins, so the ship stays in sight
        vec3 d=uShip-cameraPosition, q=o-cameraPosition;
        float k=dot(q,d)/max(dot(d,d),1.);
        a*=mix(1.,mix(.2,1.,smoothstep(size*.4,size+2.,length(q-d*clamp(k,0.,1.)))),smoothstep(1.1,.85,k));
        vec4 mvPosition=viewMatrix*vec4(o,1.);
        a*=smoothstep(1.5,7.,-mvPosition.z);
        vP=position.xy;
        vLook=vec3(a,t,aLook.y);
        mvPosition.xy+=position.xy*size*step(.004,a);
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTint;
      varying vec2 vP;
      varying vec3 vLook;
      ${GL_NOISE}
      #include <fog_pars_fragment>
      void main(){
        float r=length(vP);
        if(r>1.) discard;
        vec2 q=vP*1.5+vLook.z*37.;
        float n=vn(q+vLook.y*.8)*.6+vn(q*2.7-vLook.y*1.3)*.4;
        float a=smoothstep(.15+vLook.y*.25,.95,(1.-r)*1.1+(n-.5)*1.1)*smoothstep(0.,.3,1.-r);
        vec3 c=mix(vec3(.72,.60,.86),vec3(1.08,.98,.93),smoothstep(-.7,.6,vP.y+(n-.5)*1.4)); // lit from above, like the clouds it came off
        c=mix(c,c*vec3(.42,.34,.60),fogColor.r);
        gl_FragColor=vec4(c*uTint,a*vLook.x*.62);
      #include <fog_fragment>
      }
    `,
  });

export class Mist {
  /** How much of it still clings to the hull, 0 to 1. */
  cling = 0;
  /** What it is torn off: its colour, and how much larger than at home it all is. */
  readonly tint = new THREE.Color(1, 1, 1);
  big = 1;
  /** How much of it there is over the lens. Less where the air itself is already in the way. */
  near = 1;
  /** How thick it is over the lens, and how far it has streamed past. */
  readonly lens = new THREE.Vector2();
  private inside = false;
  private hush = 0;
  private owed = 0;
  private sprayed = 0;
  private next = 0;
  private until = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(-99), 4);
  private readonly go = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  private readonly ship = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aGo', this.go);
    g.setAttribute('aLook', this.look);
    g.instanceCount = N;
    this.mesh = new THREE.Mesh(g, wispMaterial(this.ship, this.tint));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  /** Whether there is any of it to draw, and the gap in the clouds, for the test. */
  get drawn() {
    return this.mesh.visible;
  }
  get gap() {
    const { x, y, z, w } = CLOUD_CUT.line.value;
    return { from: { x, z: y }, to: { x: z, z: w }, wide: CLOUD_CUT.r.value };
  }
  clear() {
    this.cling = this.owed = this.until = this.hush = 0;
    this.inside = false;
    this.lens.x = 0;
    CLOUD_CUT.r.value = SHUT;
  }
  private wisp(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) {
    const i = this.next++ % N;
    this.from.setXYZW(i, x, y, z, TIME.value);
    this.go.setXYZW(i, vx, vy, vz, life);
    this.look.setXY(i, size * this.big, Math.random());
    this.from.needsUpdate = this.go.needsUpdate = this.look.needsUpdate = true;
    this.until = Math.max(this.until, TIME.value + life);
  }
  /** Low over cloud, or through its top: it is thrown up and out to both sides. `k` is how many a second. */
  spray(dt: number, p: THREE.Vector3, v: THREE.Vector3, up: THREE.Vector3, k: number) {
    this.sprayed += dt * k;
    this.side.crossVectors(v, up).normalize();
    for (; this.sprayed > 1; this.sprayed--) {
      const s = Math.random() < 0.5 ? -1 : 1,
        o = s * rand(3, 6.5),
        out = s * rand(9, 20),
        rise = rand(5, 17);
      this.wisp(p.x + this.side.x * o - up.x * 3, p.y + this.side.y * o - up.y * 3, p.z + this.side.z * o - up.z * 3, v.x * 0.42 + this.side.x * out + up.x * rise, v.y * 0.42 + this.side.y * out + up.y * rise, v.z * 0.42 + this.side.z * out + up.z * rise, rand(0.7, 1.4), rand(1, 1.9));
    }
  }
  /** A ring of wisps thrown out round the ship's path. */
  private crown(p: THREE.Vector3, v: THREE.Vector3, many: number, out: number, on: number) {
    this.side.set(-v.z, 0, v.x);
    if (this.side.lengthSq() < 1) this.side.set(1, 0, 0);
    this.side.normalize();
    this.up.crossVectors(this.side, v).normalize();
    for (let i = 0; i < many; i++) {
      const a = ((i + rand(0.8)) / many) * TAU,
        c = Math.cos(a),
        s = Math.sin(a),
        k = out * rand(0.7, 1.3),
        x = this.side.x * c + this.up.x * s,
        y = this.up.y * s,
        z = this.side.z * c + this.up.z * s;
      this.wisp(p.x + x * 2.6, p.y + y * 1.8, p.z + z * 2.6, v.x * on + x * k, v.y * on + y * k, v.z * on + z * k, rand(0.7, 1.2), rand(1.1, 2));
    }
  }
  /** `thick` is how deep in cloud the ship is, 0 to 1, or less than nothing when there is no ship to speak of. Says so when it goes in, for the sound of it. `share` is how much a phone is asked to draw. */
  update(dt: number, p: THREE.Vector3, v: THREE.Vector3, lens: THREE.Vector3, thick: number, share: number): boolean {
    const was = this.inside,
      speed = v.length(),
      cut = CLOUD_CUT.line.value;
    this.ship.copy(p);
    this.inside = thick > (was ? 0.3 : 0.5);
    this.hush = Math.max(0, this.hush - dt);
    const met = this.inside && !was && speed > 8 && !this.hush;
    if (met) {
      this.hush = 0.5;
      this.crown(p, v, Math.round(12 * share), 5 + speed * 0.09, 0.45);
    }
    if (was && !this.inside && speed > 8) this.crown(p, v, Math.round(7 * share), 2.5, 0.75); // what it pulls out with it
    this.cling = this.inside ? 1 : Math.max(0, this.cling - dt / 1.1);
    if (this.cling > 0.05 && speed > 8) {
      this.owed += dt * 20 * this.cling * share;
      this.side.set(-v.z, 0, v.x).normalize();
      for (; this.owed > 1; this.owed--) {
        const w = (Math.random() < 0.5 ? -1 : 1) * rand(1.6, 3.2);
        this.wisp(p.x + this.side.x * w, p.y + rand(-0.4, 0.4), p.z + this.side.z * w, v.x * 0.6 + rand(-1, 1), v.y * 0.6 + rand(-1, 1), v.z * 0.6 + rand(-1, 1), rand(0.45, 0.85), rand(0.5, 1));
      }
    }
    // the gap runs from behind the lens to just ahead of the ship, so that no cloud comes between the two
    const across = thick >= 0 && (p.y - CFG.seaY) * (lens.y - CFG.seaY) < 0 && Math.abs(p.y - lens.y) < 30;
    if (this.inside || across) {
      const x = p.x + v.x * 0.1,
        z = p.z + v.z * 0.1;
      if (CLOUD_CUT.r.value <= SHUT + 0.05) cut.set(lens.x, lens.z, x, z);
      cut.z = x;
      cut.w = z;
      const far = Math.hypot(cut.x - x, cut.y - z);
      if (far > TAIL) {
        cut.x = lerp(x, cut.x, TAIL / far);
        cut.y = lerp(z, cut.y, TAIL / far);
      }
      CLOUD_CUT.r.value = damp(CLOUD_CUT.r.value, GAP, 14, dt);
    } else CLOUD_CUT.r.value = Math.max(SHUT, CLOUD_CUT.r.value - dt * 3.6);
    this.mesh.visible = TIME.value < this.until;
    return met;
  }
  /** The lens in the cloud: `thick` where it is now. It clears in about half a second. */
  veil(dt: number, thick: number, speed: number) {
    this.lens.x = Math.max(thick * this.near, this.lens.x - dt / 0.6);
    this.lens.y = (this.lens.y + dt * (0.35 + clamp(speed / 45, 0, 1.6) * 0.9)) % 512;
  }
}
