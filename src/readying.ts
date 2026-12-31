/* SKYHENGE GUARDIANS / readying.ts
   Hands things that have just been built to the graphics chip a few at a time, while the game goes on moving.
     Readying   finds what has never been drawn, has its shaders built in the background, and then draws it where nobody sees it
   Left to itself, all of that happens in the first picture something is in, and that picture then takes seconds. */
import * as THREE from 'three';
import { PropBatch } from './world';
import type { Making } from './making';

/** What is being drawn unseen is on this layer. */
const LAYER = 2,
  /** Seconds to wait for shaders before going on without them. A chip may never say that it is done. */
  PATIENCE = 6,
  /** Corners in one go. */
  LOAD = 30000,
  /** How many things are drawn unseen in one picture: at first, at least and at most. However slow it goes, all of them are through
      in `PICTURES` of them, so that no passage drags on. */
  FEW = 8,
  LEAST = 4,
  MOST = 48,
  PICTURES = 90,
  /** Corners in one picture for each of those. */
  EACH = 8000,
  /** Milliseconds from one picture to the next that say there is room for more, or for less. */
  QUICK = 25,
  SLOW = 45;
type Drawn = THREE.Mesh | THREE.Points | THREE.Sprite;
const drawn = (o: THREE.Object3D): o is Drawn => o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite;

export class Readying {
  private readonly known = new WeakSet<THREE.Object3D>();
  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly lens: THREE.PerspectiveCamera,
  ) {}
  /** Everything there is now has been drawn. */
  learn() {
    this.scene.traverse(o => void this.known.add(o));
  }
  /** Gets all that is new ready. `like` is what the game's picture is drawn into: a chip readies a shader for one kind of picture only. */
  *fresh(like: THREE.WebGLRenderTarget): Making<true> {
    const { renderer: r, scene, lens, known } = this,
      list: Drawn[] = [];
    scene.traverse(o => {
      if (known.has(o)) return;
      if (drawn(o)) list.push(o);
      else known.add(o);
    });
    if (!list.length) return true;
    scene.updateMatrixWorld();
    const crowd = new THREE.Group(),
      into = new THREE.WebGLRenderTarget(16, 16, { type: like.texture.type, samples: like.samples, resolveDepthBuffer: false });
    try {
      for (let i = 0; i < list.length; i += 3) {
        crowd.children = list.slice(i, i + 3); // only listed: they stay where they are in the scene
        const was = r.getRenderTarget();
        r.setRenderTarget(into);
        r.compile(crowd, lens, scene);
        r.setRenderTarget(was);
        yield;
      }
      crowd.children = [];
      const until = performance.now() + PATIENCE * 1000,
        all = (r.info.programs ?? []) as unknown as { isReady?: () => boolean; getUniforms?: () => unknown }[];
      while (performance.now() < until && !all.every(p => p.isReady?.() ?? true)) yield 'wait';
      // a chip that can't build them in the background builds each one as it is first asked about, so they are asked about one by one
      for (const p of [...all]) {
        const t = performance.now();
        p.getUniforms?.();
        if (performance.now() - t > 1) yield;
      }
      // A new shape costs a phone several milliseconds of the graphics chip's time, which no clock here shows. So only so many go in one
      // picture, and how long the picture then took says whether the next may have more
      const least = Math.max(LEAST, Math.ceil(list.length / PICTURES));
      for (let i = 0, share = Math.max(FEW, least); i < list.length; ) {
        for (let n = 0, corners = 0; i < list.length && n < share && corners < share * EACH; ) {
          const some: Drawn[] = [];
          for (let load = 0; i < list.length && n < share && load < LOAD && some.length < 12; i++, n++) {
            some.push(list[i]);
            const count = list[i].geometry.attributes.position?.count ?? 0;
            load += count;
            corners += count;
          }
          this.draw(some, into);
          for (const o of some) known.add(o);
        }
        const from = performance.now();
        yield 'wait';
        const took = performance.now() - from;
        share = took < QUICK ? Math.max(least, Math.min(MOST, share * 2)) : took > SLOW ? Math.max(least, share >> 1) : share;
      }
    } finally {
      into.dispose();
    }
    return true;
  }
  private draw(some: readonly Drawn[], into: THREE.WebGLRenderTarget) {
    const { renderer: r, scene, lens } = this,
      was = r.getRenderTarget(),
      layers = lens.layers.mask,
      hidden: THREE.Object3D[] = [],
      back: (() => void)[] = [];
    for (const o of some) {
      const { frustumCulled } = o,
        only = o instanceof THREE.InstancedMesh && !o.count ? o : null;
      o.frustumCulled = false;
      o.layers.enable(LAYER);
      if (only) only.count = 1;
      back.push(() => {
        o.frustumCulled = frustumCulled;
        o.layers.disable(LAYER);
        if (only) only.count = 0;
      });
      for (let up: THREE.Object3D | null = o; up; up = up.parent)
        if (!up.visible) {
          hidden.push(up);
          up.visible = true;
        }
    }
    for (const b of PropBatch.all) if (some.includes(b.mesh)) b.prime();
    scene.traverse(o => o instanceof THREE.Light && o.layers.enable(LAYER));
    lens.layers.set(LAYER);
    r.setRenderTarget(into);
    r.render(scene, lens);
    r.setRenderTarget(was);
    lens.layers.mask = layers;
    for (const o of hidden) o.visible = false;
    for (const f of back) f();
  }
}
