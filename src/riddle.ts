/* SKYHENGE GUARDIANS / riddle.ts
   What the menu shows where a ship or skin still to be won would be: a question mark cut in stone, with gold let into it. It is the
   same one for all of them, so nothing about it says which ship it stands for. */
import * as THREE from 'three';
import { seeded } from './config';
import { carveGeometry } from './bake';
import { GILDED, patinaMaterial } from './patina';
import { GeoBatch, M } from './world';

const STONE = 0xe4d8ca,
  R = 1.2, // of the hook, to the middle of the stroke
  UP = 1.35, // the middle of the hook
  /** How far the mark reaches from its middle, for the lens. */
  REACH = 2.6,
  SIZE = 0.8;

/** The line it is written along, from the tip of the hook to the foot of the stem. */
function stroke() {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= 15; i++) {
    const a = THREE.MathUtils.degToRad(192 - i * 15.5);
    p.push(new THREE.Vector2(Math.cos(a) * R, UP + Math.sin(a) * R));
  }
  p.push(new THREE.Vector2(0.2, -0.02), new THREE.Vector2(0.03, -0.38), new THREE.Vector2(0, -1.05));
  return p;
}
/** A band `wide` across along that line, and `deep` through, with its edges cut back. `by` leaves that much off either end. */
function band(line: readonly THREE.Vector2[], wide: number, deep: number, cut: number, by = 0) {
  const n = line.length,
    a: THREE.Vector2[] = [],
    b: THREE.Vector2[] = [];
  line.forEach((p, i) => {
    const t = line[Math.min(n - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize(),
      q = p.clone().addScaledVector(t, i ? (i === n - 1 ? -by : 0) : by),
      half = wide / 2 - cut;
    a.push(new THREE.Vector2(q.x - t.y * half, q.y + t.x * half));
    b.push(new THREE.Vector2(q.x + t.y * half, q.y - t.x * half));
  });
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([...a, ...b.reverse()]), { depth: deep - cut * 2, bevelThickness: cut, bevelSize: cut, bevelSegments: 1 });
  return g.translate(0, 0, cut - deep / 2);
}
export class Riddle {
  static readonly reach = REACH;
  readonly mesh: THREE.Mesh;
  constructor() {
    const b = new GeoBatch(seeded(1601)),
      line = stroke(),
      gold = { gold: 1, jitter: 0 };
    b.patina = true;
    b.add(band(line, 0.92, 0.8, 0.12), null, STONE, { jitter: 0.03 }).add(band(line, 0.26, 0.9, 0.04, 0.3), null, 0xffffff, gold);
    // the point is a cut stone in a gold setting
    b.add(new THREE.OctahedronGeometry(0.72), M(0, -2.05), STONE, { jitter: 0.03 }).add(new THREE.CylinderGeometry(0.8, 0.8, 0.16, 4), M(0, -2.05), 0xffffff, gold);
    this.mesh = new THREE.Mesh(carveGeometry(b.build(), 0.1), patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 1.1 }, GILDED, null, 'mesh'));
    this.mesh.scale.setScalar(SIZE); // on an upright phone it has to stay under the title of the page
    this.mesh.position.y = 0.2;
  }
}
