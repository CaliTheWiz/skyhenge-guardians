/* SKYHENGE GUARDIANS / caught.ts
   What a bomb that is locked on is going to hit, were it let go now. Every one of them gets a mark, so this follows the same rules
   as the blasts themselves in main.ts: change one and the other has to follow. */
import * as THREE from 'three';
import { CFG, LOCK, wider } from './config';
import { drawn, light, marks, reach } from './swoop';
import { WIND } from './winds';
import type { GameManager } from './main';
import type { Target } from './types';

const _to = new THREE.Vector3(),
  _p = new THREE.Vector3(),
  _q = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _up = new THREE.Vector3();

/** How far everything within a bomb's burst can be, at size `n`. */
export const blastOf = (kind: string, n: number) => wider(n) * CFG.bombBlast * (kind === 'siege' ? 1.5 : kind === 'well' ? 1.1 : kind === 'storm' ? 0.8 : 1);
/** How many enemies the Spark's lightning jumps to. */
export const leaps = (n: number) => 7 + n * 2;
export const LEAP = 52;
/** How many enemies the Arrow's seekers are shared out between, when `all` of them leave. */
export const shared = (n: number, all: number) => Math.min(5 + n * 2, 1 + Math.floor(all / 2));

/** How the Shard's cut lies: `d` along it and `up` across it. */
export function cutPlane(aim: THREE.Vector3, slant: number, d: THREE.Vector3, up: THREE.Vector3) {
  d.set(aim.z, 0, -aim.x);
  if (d.lengthSq() < 1e-6) d.set(1, 0, 0);
  d.normalize().applyAxisAngle(aim, slant);
  up.crossVectors(aim, d).normalize();
}
/** Whether something `r` across is in the cut. */
export function inCut(p: THREE.Vector3, r: number, from: THREE.Vector3, aim: THREE.Vector3, up: THREE.Vector3, thick: number) {
  _to.subVectors(p, from);
  const D = _to.length();
  return D <= CFG.splitFar && _to.dot(aim) >= D * CFG.splitWide && Math.abs(_to.dot(up)) - r <= thick + D * 0.1;
}

/** Fills `out` with everything that a bomb of size `n` thrown at `t` hits, `t` itself first. */
export function caught(g: GameManager, t: Target, n: number, out: Target[]) {
  out.length = 0;
  out.push(t);
  const kind = g.skiff.st.bomb,
    from = g.skiff.pos,
    aim = _d.subVectors(t.pos, from).normalize(),
    far = t.pos.distanceTo(from),
    rad = (c: Target) => (c.kind === 'core' ? c.rad : 0),
    // it goes off as it touches the near side of what it was thrown at
    at = _p.copy(t.pos).addScaledVector(aim, -Math.min(far * 0.5, Math.sqrt(g.reachOf(t)) + 1)),
    /** Every other one there is that passes, nearest to the target first. */
    add = (hit: (c: Target) => boolean, most: number = LOCK.marks) => {
      const more = g.targets.filter(c => c !== t && c.alive && !(c.kind === 'seal' && !g.tunnel.fair(c)) && hit(c));
      more.sort((a, b) => a.pos.distanceToSquared(t.pos) - b.pos.distanceToSquared(t.pos));
      out.push(...more.slice(0, most - 1));
    },
    within = (R: number) => (c: Target) => c.pos.distanceTo(at) - rad(c) <= R;
  const talon = g.ways.swoop.on;
  if (kind === 'swarm' && talon?.way === 'strike') {
    // it goes for the one, and everything this close to that is hit with it
    const R = reach(talon.level, n),
      pull = drawn(talon.level, n);
    add(c => {
      const D = c.pos.distanceTo(t.pos);
      return D - rad(c) <= R || (D < pull && light(c) && g.world.sight(t.pos, c.pos));
    });
  } else if (kind === 'swarm')
    add(c => _to.subVectors(c.pos, from).length() < 120 && _to.normalize().dot(aim) > 0.7 && g.world.sight(from, c.pos), talon ? marks(talon, n) : shared(n, CFG.missiles + CFG.missilesMore * n));
  else if (kind === 'siege') add(within(blastOf(kind, n)));
  else if (kind === 'whirl') add(within(WIND.far * g.ways.tempest.wide(n)));
  else if (kind === 'well') {
    const near = within(blastOf(kind, n)),
      { haunt } = g.ways,
      drawn = within(CFG.wellFar * wider(n) * haunt.pull),
      darts = haunt.darts(at, n);
    add(c => near(c) || (drawn(c) && (c.kind === 'drone' || c.kind === 'flanker' || c.kind === 'brute' || (c.kind === 'turret' && haunt.on?.way === 'own'))) || darts.includes(c));
  } else if (kind === 'storm') {
    const on = new Set<Target>(),
      p = _q.copy(at);
    // from where it lands to the nearest enemy, then to the nearest to that
    for (let i = 0; i < leaps(n); i++) {
      let next: Target | null = null,
        nd = LEAP * LEAP;
      for (const c of g.targets) {
        const d = c.alive && !on.has(c) ? c.pos.distanceToSquared(p) : 1e9;
        if (d < nd) ((nd = d), (next = c));
      }
      if (!next) break;
      on.add(next);
      p.copy(next.pos);
    }
    const near = within(blastOf(kind, n));
    add(c => on.has(c) || near(c));
  } else if (kind === 'seam') {
    const long = (g.up('seam') + CFG.seamMore * n) * CFG.seamGap,
      R = CFG.seamBlast * wider(n),
      side = Math.sqrt(R * R - (CFG.seamGap / 2) ** 2); // half way between two stitches it reaches least far
    add(c => {
      const along = _to.subVectors(c.pos, from).dot(aim);
      if (along < 5 || along > long + R) return false;
      _q.copy(from).addScaledVector(aim, Math.min(along, long));
      return _q.distanceTo(c.pos) - rad(c) <= side && g.world.sight(from, _q);
    });
  } else {
    cutPlane(aim, g.slant, _q, _up);
    const thick = g.up('gap') * wider(n);
    add(c => inCut(c.pos, c.kind === 'core' ? c.rad : Math.sqrt(g.reachOf(c)), from, aim, _up, thick));
  }
}
