/* SKYHENGE GUARDIANS / foxwood.ts
   The fox's wood, as a world: the way in, what the chase says and gives, and the end of it. The place itself is in wood.ts and the fox in ninetail.ts. */
import { CFG, FACE } from './config';
import { getEl } from './dom';
import { EDGE, WOOD } from './layout';
import { Ninetail } from './ninetail';
import { STATE } from './state';
import { PAY } from './upgrades';
import { Wood } from './wood';
import { _v3 } from './world';
import type { Account, Entry, Land } from './lands';
import type { GameManager } from './main';
import type { FoxMove } from './ninetail';
import type { Ribbons } from './salvo';
import type { FoxMark, PlasmaOrb, Target } from './types';

export class Foxwood implements Land {
  readonly id = 'foxwood';
  readonly timed = true;
  readonly far = false;
  readonly wood: Wood;
  readonly fox: Ninetail;

  constructor(private readonly game: GameManager) {
    this.wood = game.world.wood = new Wood(game.world);
    this.fox = new Ninetail(game.scene, this.wood, game.fx, game.audio, game.drones);
    game.ahead(game.scene);
    this.fox.onMove = (m, first) => this.moves(m, first);
    this.fox.onOpen = why => this.opens(why);
    this.fox.onTouch = (dmg, nx, ny, nz) => this.touches(dmg, nx, ny, nz);
  }
  get marks() {
    return this.fox.targets;
  }
  get clock() {
    return this.game.elapsed;
  }
  get fallen() {
    return this.fox.pos;
  }
  get bar() {
    return [this.fox.health, this.fox.left, this.fox.open] as const;
  }
  get tune(): Land['tune'] {
    return this.fox.mode !== 'sit' ? ['fox', 0.74] : ['wood'];
  }

  /** Through the hole in the sky at home, or on from an act the fox was brought to before. */
  enter({ act = 0 }: Entry) {
    const { game } = this,
      { skiff } = game;
    game.time = 0; // here the clock counts up
    game.bay.pickups.clear(() => true);
    game.eclipse = game.eclipseTo = 1;
    this.wood.begin();
    this.fox.begin(act);
    game.carried = act > 0;
    skiff.reset(WOOD.x + EDGE.x, WOOD.z + EDGE.z, EDGE.yaw);
    skiff.pos.y = skiff.mark.y = WOOD.y + EDGE.y;
    game.haze = 1; // out of the white of the break
    return -0.08;
  }
  end() {
    this.wood.end();
    this.fox.end();
  }
  update(_dt: number, them: number, playing: boolean) {
    this.fox.update(them, this.game.skiff, playing);
  }
  restart() {
    return {};
  }
  sign() {
    return this.fox.line;
  }
  warning() {
    return 'If you leave, the fox will be waiting when you come back.';
  }
  account(won: boolean): Account {
    const { act, left } = this.fox;
    return {
      head: won ? 'You caught the fox' : 'Skiff lost',
      say: `It had ${left * 3} of its nine tails left. Slip past its leap, close, and hit it while it is down.`,
      rows: [['Shots returned', this.game.drones.deflects]],
      legs: {},
      carry: act ? { how: { act }, say: `with ${left * 3} tails left` } : null,
    };
  }
  met(o: PlasmaOrb) {
    if (o.look === 'kit') this.fox.fire.bite(this.game.skiff.pos, o.v, 3.6, [1.7, 0.6, 0.12]);
  }
  trails(r: Ribbons) {
    this.fox.trails(r);
  }
  struck(c: Target, dmg: number, by: 'shot' | 'bomb' | 'return') {
    if (c.kind !== 'fox') return false;
    if (by === 'return') {
      this.game.earn(300);
      this.fox.returned();
    }
    this.hit(c, by === 'bomb' ? dmg * 24 : dmg, by === 'bomb');
    return !c.alive;
  }
  /** The fox is hit, or one of its echoes. */
  private hit(c: FoxMark, dmg: number, blast = false) {
    const { fox, game } = this,
      was = fox.mode,
      got = fox.hurt(c, dmg, blast);
    game.hud.mark(got === 'glance' ? 'soft' : got === 'hit' ? '' : 'kill');
    game.score += got === 'glance' ? 5 : 25;
    if (got !== 'glance' || Math.random() < 0.3) game.audio.tick();
    if (was === 'sit') return;
    if (got === 'act') {
      game.audio.howl();
      game.audio.stagger();
      game.hitstop = CFG.hitstop * 2;
      game.rig.shake(0.7);
      game.wave(c.pos, 1);
      game.earn(800);
      game.pay(PAY.part, c.pos);
      game.fuel();
      const s = game.skiff;
      s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.25);
      game.addFlow(1, `${fox.left * 3} TAILS LEFT`);
    } else if (got === 'dead') this.caught();
  }
  /** What the fox does, as you hear it, and a word about each new thing the first time. */
  private moves(m: FoxMove, first: boolean) {
    const { game } = this,
      { x, z } = this.fox.pos;
    if (m === 'bow') {
      game.audio.yip(x, z);
      getEl('bossName').textContent = 'The Ninetail';
      getEl('boss').classList.add('on', 'three');
    } else if (m === 'crouch' || m === 'lap') game.audio.yip(x, z);
    else if (m === 'pounce') game.audio.leap(x, z);
    else if (m === 'storm') game.audio.swirl();
    else if (m === 'three') game.audio.riven(x, z, 1.2);
    if (!first) return;
    const say: Partial<Record<FoxMove, string>> = {
      crouch: 'It is about to leap. *Slip past it, close*, and it falls',
      fan: `Here come its tails. *${game.skiff.st.trickName}* sends them back`,
      storm: '*Get clear* of the storm. It falls when the storm is over',
      three: 'Only one is real. *Shoot the one that leaves light behind it*',
      lap: 'It runs. *After it*',
    };
    if (say[m]) game.hud.toast(say[m]);
  }
  private opens(why: 'leap' | 'storm' | 'back' | 'found' | 'lap') {
    const { game } = this;
    game.audio.stagger();
    game.hitstop = CFG.hitstop;
    game.rig.shake(0.3);
    game.wave(this.fox.pos, 0.6);
    game.addFlow(1, { leap: 'CLOSE CALL', storm: 'IT IS SPENT', back: 'SENT BACK', found: 'FOUND IT', lap: 'CAUGHT IT' }[why]);
    game.earn(200);
    const s = game.skiff;
    s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.1); // there are no rings here to patch it up
    // bring it into view, if it has gone by
    game.face.at = this.fox.pos;
    game.face.last = this.fox.pos;
    game.face.t = FACE.time;
  }
  /** It runs into you, or you into it. */
  private touches(dmg: number, nx: number, ny: number, nz: number) {
    const { game } = this,
      s = game.skiff;
    if (s.phased) return false;
    if (!dmg) {
      game.shove(nx, ny, nz, 0.4, 0.3);
      return false;
    }
    if (s.safe > 0 || game.plated(_v3.set(nx, ny, nz)) || !s.damage(dmg, nx, nz)) return false;
    s.vel.addScaledVector(_v3.set(nx, ny, nz), 26);
    game.audio.zap();
    game.rig.shake(0.5);
    return true;
  }
  /** It gives in: it comes over, sits down, and bows. */
  private caught() {
    const { fox, game } = this;
    game.fsm.to(STATE.FINALE);
    game.winT = 0;
    game.rig.endT = 0;
    game.scale = 0.3;
    game.lock = null;
    game.audio.stagger();
    game.audio.howl();
    game.audio.fanfare();
    game.audio.slow(true);
    game.rig.shake(0.8);
    game.wave(fox.pos, 1.4);
    getEl('boss').classList.remove('on');
    game.earn(2000);
    game.pay(PAY.titan, fox.pos);
    game.score += Math.round(game.skiff.hull * 10);
    game.beaten('foxwood', game.elapsed);
    getEl('coda').textContent = 'The fox follows you home.';
  }
}
