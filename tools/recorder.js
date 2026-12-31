/* The speed recorder of the preview (tools/preview.mjs puts it in; the live game never has it). It notes how long each frame
   took, how much of that was the game's own code, and what was going on, and turns that into a short report. The report is
   kept in the page's own store where there is one (a published artifact that declares `db`), and can be copied where not.
   "What is slow" on the pause screen holds the game still and times the same picture with one part switched off at a time.
   A frame costs it a few clock readings and sums. Only once a second, and on a hitch, does it count what is on screen.
   Safari can't time the graphics chip. To tell what a long frame with little code time in it waited on, it notes whether
   the page was held by something else, and when the chip was seen to be done with the picture before. */
(build => {
  const SLOW = 25, // ms: under 40 frames a second
    HITCH = 50,
    FREEZE = 150,
    BINS = 120; // of a millisecond each, for the middle and the worst twentieth

  const wait = setInterval(() => {
    if (!window.game) return;
    clearInterval(wait);
    record(window.game);
  }, 200);

  function record(game) {
    const ready = performance.now(),
      started = new Date(),
      places = new Map(),
      seconds = [],
      hitches = [],
      over = [], // frames a second, each half minute
      notes = [],
      info = game.renderer.info;
    let play = 0, // ms of frames counted
      last = 0,
      skip = 0,
      sent = 0,
      sec = fresh(),
      half = { n: 0, ms: 0 },
      prev = null, // what the frame before cost: a long wait now is its doing
      tickMs = 0,
      drawMs = 0,
      tier = null,
      bombs = -1e9;

    function fresh() {
      return { n: 0, ms: 0, code: 0, calls: 0, tris: 0, worst: 0 };
    }
    const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`,
      note = text => {
        if (notes.length < 30) notes.push(`${clock(play)} ${text}`);
      };

    /** Where the player is, by the same things that choose the music. */
    function where() {
      try {
        if (game.passage.on) return 'between worlds';
        if (game.phase === 'TITLE') return 'menu';
        if (game.prelude?.on) return 'opening film';
        const at = game.land ? game.land.id : game.stage,
          tune = game.tune?.[0];
        return tune && tune !== at ? `${at} (${tune})` : at;
      } catch {
        return 'unknown';
      }
    }
    /** What is going on, in words. */
    function seen() {
      const out = [game.ship];
      try {
        const alive = p => {
          let n = 0;
          for (let i = 6; i < p.d.length; i += p.k) if (p.d[i] > 0) n++;
          return n;
        };
        if (game.skiff.boosting) out.push('boost');
        const bought = game.ways?.tracer?.on;
        if (bought) out.push(`${bought.way} ${bought.level}`);
        if (play - bombs < 4000) out.push('bomb');
        if (game.powerT > 0) out.push('boss power used');
        const shots = game.drones.orbs.items.filter(o => o.life > 0).length,
          foes = game.drones.alive,
          sparks = alive(game.fx.sparks),
          puffs = alive(game.fx.puffs),
          shards = alive(game.fx.shards);
        if (foes) out.push(`${foes} drones`);
        if (shots) out.push(`${shots} enemy shots`);
        if (sparks) out.push(`${sparks} sparks`);
        if (puffs) out.push(`${puffs} smoke`);
        if (shards) out.push(`${shards} shards`);
      } catch {
        // a part of the game that has been renamed: say less
      }
      return out.join(', ');
    }

    function add(ms, cost, wait) {
      const name = where();
      let p = places.get(name);
      if (!p)
        places.set(
          name,
          (p = {
            n: 0,
            ms: 0,
            slow: 0,
            hitch: 0,
            freeze: 0,
            code: 0,
            codeMax: 0,
            draw: 0,
            calls: 0,
            tris: 0,
            hist: new Uint32Array(BINS),
          }),
        );
      const code = cost.tick + cost.draw;
      play += ms;
      p.n++;
      p.ms += ms;
      p.code += code;
      p.draw += cost.draw;
      p.codeMax = Math.max(p.codeMax, code);
      p.calls += cost.calls;
      p.tris += cost.tris;
      p.hist[Math.min(BINS - 1, ms | 0)]++;
      if (ms > SLOW) p.slow++;
      if (ms > FREEZE) p.freeze++;
      if (ms > HITCH) {
        p.hitch++;
        if (hitches.length < 8 || ms > hitches[hitches.length - 1].ms) {
          const made = [];
          if (cost.programs) made.push(`${cost.programs} new shaders`);
          if (cost.textures > 0) made.push(`${cost.textures} new textures`);
          if (cost.shapes > 0) made.push(`${cost.shapes} new meshes`);
          hitches.push({
            ms,
            text: `${clock(play)} ${name}: ${Math.round(ms)} ms, code ${Math.round(code)}${wait ? ', ' + wait : ''}${made.length ? ', ' + made.join(', ') : ''}; ${seen()}`,
          });
          hitches.sort((a, b) => b.ms - a.ms);
          hitches.length = Math.min(hitches.length, 8);
        }
      }

      sec.n++;
      sec.ms += ms;
      sec.code += code;
      sec.calls += cost.calls;
      sec.tris += cost.tris;
      sec.worst = Math.max(sec.worst, ms);
      if (sec.ms >= 1000) {
        const avg = sec.ms / sec.n;
        if (avg > 20) {
          const s = {
              avg,
              at: play,
              name,
              text: `${clock(play)} ${name}: ${Math.round(1000 / avg)} fps (longest frame ${Math.round(sec.worst)} ms), code ${(sec.code / sec.n).toFixed(1)} ms, ${Math.round(sec.calls / sec.n)} draws, ${Math.round(sec.tris / sec.n / 1000)}k triangles; ${seen()}`,
            },
            near = seconds.findIndex(o => o.name === name && play - o.at < 12000); // one line for one bad spell
          if (near < 0) seconds.push(s);
          else if (avg > seconds[near].avg) seconds[near] = s;
          seconds.sort((a, b) => b.avg - a.avg);
          seconds.length = Math.min(seconds.length, 10);
        }
        sec = fresh();
      }

      half.n++;
      half.ms += ms;
      if (half.ms >= 30000) {
        over.push(Math.round((1000 * half.n) / half.ms));
        half = { n: 0, ms: 0 };
        send();
      }
    }

    /* While a frame is late: how long the page itself was held, outside the game's code, and whether the chip was done. */
    const gl = game.renderer.getContext();
    let fence = null,
      began = 0,
      beat = 0,
      held = 0,
      before = 0, // the same for the frame before: a hold there can show up in the wait after it
      looked = 0, // ms into the frame when it last asked
      done = false; // whether the chip was done by then
    setInterval(() => {
      const now = performance.now();
      held = Math.max(held, now - beat);
      beat = now;
      if (fence && !done && now - began > HITCH) {
        looked = now - began;
        done = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
      }
    }, 10);
    function waited() {
      const out = [];
      held = Math.max(held, performance.now() - beat);
      const long = Math.max(held, before);
      before = held;
      if (long > 40) out.push(`page held ${Math.round(long)}`);
      if (looked) out.push(`chip ${done ? 'done' : 'still drawing'} at ${Math.round(looked)}`);
      return out.join(', ');
    }

    const tick = game.tick,
      draw = game.draw,
      frame = game.frame;
    game.tick = dt => {
      const a = performance.now();
      tick.call(game, dt);
      tickMs += performance.now() - a;
    };
    game.draw = () => {
      const a = performance.now();
      draw.call(game);
      drawMs += performance.now() - a;
    };
    let programs = info.programs.length,
      textures = info.memory.textures,
      shapes = info.memory.geometries,
      bombT = 0,
      charges = 0;
    game.frame = now => {
      const paused = game.fsm.is('PAUSED');
      tickMs = drawMs = 0;
      const wait = prev ? waited() : ''; // of the frame that has just ended, asked before this one's work
      frame(now); // asks for the next one itself, by way of this function
      if (fence) gl.deleteSync(fence);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      began = now;
      beat = performance.now();
      held = looked = 0;
      done = false;
      if (paused || document.hidden) {
        last = 0;
        prev = null;
        return;
      }
      const ms = last ? now - last : 0;
      last = now;
      if (prev && ms > 0 && ms < 8000 && now > skip) add(ms, prev, wait);
      prev = {
        tick: tickMs,
        draw: drawMs,
        calls: info.render.calls,
        tris: info.render.triangles,
        programs: info.programs.length - programs,
        textures: info.memory.textures - textures,
        shapes: info.memory.geometries - shapes,
      };
      programs = info.programs.length;
      textures = info.memory.textures;
      shapes = info.memory.geometries;
      if (game.bombT > bombT + 0.5 || game.charges < charges) bombs = play;
      bombT = game.bombT;
      charges = game.charges;
      const at = `${game.graphics}${game.graphics === 'auto' ? ` step ${game.tier}` : ''}`;
      if (at !== tier) {
        if (tier !== null) note(`graphics now ${at} (in ${where()})`);
        tier = at;
      }
    };

    /* ---- the report ---- */
    function middle(p, share) {
      let n = 0;
      for (let i = 0; i < BINS; i++) if ((n += p.hist[i]) >= p.n * share) return i;
      return BINS;
    }
    function report() {
      const el = game.renderer.domElement,
        agent = /\(([^)]*)\)/.exec(navigator.userAgent)?.[1] ?? '',
        safari = /(Version|CriOS|FxiOS)\/[\d.]+/.exec(navigator.userAgent)?.[0] ?? '',
        rows = [...places]
          .sort((a, b) => b[1].ms - a[1].ms)
          .map(([name, p]) =>
            [
              name,
              clock(p.ms),
              Math.round((1000 * p.n) / p.ms),
              `${middle(p, 0.5)}/${middle(p, 0.95)}`,
              `${((100 * p.slow) / p.n).toFixed(1)}%`,
              `${p.hitch}/${p.freeze}`,
              `${(p.code / p.n).toFixed(1)}/${Math.round(p.codeMax)} (draw ${(p.draw / p.n).toFixed(1)})`,
              Math.round(p.calls / p.n),
              Math.round(p.tris / p.n / 1000),
            ].join(' | '),
          );
      return [
        `SPEED REPORT, build ${build}, ${started.toISOString().slice(0, 16)}Z`,
        `${agent}; ${safari}`,
        `screen ${innerWidth}x${innerHeight} @${devicePixelRatio}, drawn at ${el.width}x${el.height}, graphics ${tier}`,
        `ready after ${(ready / 1000).toFixed(1)} s, played ${clock(play)}`,
        '',
        `place | time | fps | frame ms mid/95th | over ${SLOW} ms | over ${HITCH}/${FREEZE} ms | code ms avg/worst | draws | k triangles`,
        ...rows,
        '',
        'WORST SPELLS',
        ...(seconds.length ? seconds.map(s => s.text) : ['none under 50 fps']),
        '',
        'WORST HITCHES',
        ...(hitches.length ? hitches.map(h => h.text) : ['none']),
        '',
        `FPS EACH HALF MINUTE: ${over.join(' ') || '-'}`,
        ...(notes.length ? ['', 'NOTES', ...notes] : []),
      ].join('\n');
    }

    /* ---- getting it out ---- */
    let store = null,
      going = null;
    const doc = `speed/s${started.getTime()}`;
    window.claude
      ?.use?.('db')
      .then(db => (store = db))
      .catch(() => {});
    /** Keeps the report as it now stands. Answers whether it got there. */
    function send() {
      if (!store) return Promise.resolve(false);
      if (going) return going;
      if (sent && play - sent < 1000) return Promise.resolve(true); // nothing to add to it
      const at = play;
      going = store
        .doc(doc)
        .set({
          build,
          saved: new Date().toISOString(),
          played: Math.round(at / 1000),
          report: report(),
        })
        .then(
          () => ((sent = at || 1), true),
          () => false,
        )
        .finally(() => (going = null));
      return going;
    }

    /** The report in a box, for copying by hand or with the button. */
    function show() {
      const box = document.createElement('div');
      box.className = 'speedBox';
      box.innerHTML = '<textarea readonly aria-label="Speed report"></textarea><div><button class="btn main">Copy</button><button class="btn">Close</button></div>';
      const text = box.querySelector('textarea'),
        [copy, close] = box.querySelectorAll('button');
      text.value = report();
      copy.addEventListener('click', () => {
        text.focus();
        text.select();
        text.setSelectionRange(0, text.value.length);
        let done = false;
        try {
          done = document.execCommand('copy');
        } catch {}
        const said = ok => (copy.textContent = ok ? 'Copied' : 'Select all, then copy');
        if (done) said(true);
        else
          navigator.clipboard?.writeText(text.value).then(
            () => said(true),
            () => said(false),
          ) ?? said(false);
      });
      close.addEventListener('click', () => box.remove());
      for (const k of ['keydown', 'pointerdown', 'touchstart', 'touchmove', 'wheel']) box.addEventListener(k, e => e.stopPropagation());
      document.body.append(box);
    }

    /* ---- what is slow here ---- */
    const next = () => new Promise(done => requestAnimationFrame(() => setTimeout(done, 0)));
    /** The parts that can be switched off, one at a time. Each answers with what puts it back. */
    function parts() {
      const { renderer, composer, scene, camera, world, shafts, bloom } = game,
        rock = game.land?.strata?.rock,
        desert = game.land?.gorge?.root;
      const hide = (root, want) => () => {
        const off = [];
        root.traverse(o => {
          if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && (!want || want(o))) off.push([o, o.layers.mask]);
        });
        for (const [o] of off) o.layers.set(31); // not seen by the camera, whatever culling says about it
        return () => {
          for (const [o, mask] of off) o.layers.mask = mask;
        };
      };
      const list = [
        ['as it is', () => () => {}],
        [
          'a quarter of the dots',
          () => {
            const k = renderer.getPixelRatio() / 2;
            renderer.setPixelRatio(k);
            renderer.setSize(innerWidth, innerHeight, false);
            composer.setPixelRatio(k);
            return () => game.resize();
          },
        ],
        [
          'no edge smoothing',
          () => {
            const picture = composer.renderTarget2,
              was = picture.samples;
            picture.samples = 0;
            picture.dispose();
            return () => {
              picture.samples = was;
              picture.dispose();
            };
          },
        ],
        [
          'shadows not redrawn',
          () => {
            renderer.shadowMap.autoUpdate = false;
            return () => (renderer.shadowMap.autoUpdate = true);
          },
        ],
        [
          'no glow or sun rays',
          () => {
            const was = bloom.enabled;
            bloom.enabled = false;
            shafts.aim = () => {
              shafts.enabled = false;
              shafts.out.uShafts.value = 0;
            };
            return () => {
              bloom.enabled = was;
              delete shafts.aim;
            };
          },
        ],
      ];
      let Basic = null;
      scene.traverse(o => {
        if (!Basic && o.material?.isMeshBasicMaterial) Basic = o.material.constructor;
      });
      if (Basic) {
        const flat = new Basic({ color: 0x80604a });
        list.push([
          'flat colour, no light',
          () => {
            scene.overrideMaterial = flat;
            return () => (scene.overrideMaterial = null);
          },
        ]);
      }
      if (rock && desert?.visible) list.push(['no rock', hide(desert, o => o.material === rock)], ['no other scenery', hide(desert, o => o.material !== rock)]);
      list.push(['nothing see-through', hide(scene, o => [].concat(o.material)[0]?.transparent)]);
      if (world.dome) list.push(['no sky', hide(world.dome)]);
      list.push(['nothing in the world', hide(scene)]);
      return list;
    }
    /** How long one picture of what is on screen takes, the graphics chip's work included: reading a dot back waits for it. */
    function picture() {
      const gl = game.renderer.getContext(),
        dot = new Uint8Array(4),
        drawn = () => {
          draw.call(game);
          game.renderer.setRenderTarget(null);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
        };
      drawn(); // the first one after a change builds things
      const from = performance.now();
      let n = 0;
      while (n < 2 || (n < 8 && performance.now() - from < 250)) {
        drawn();
        n++;
      }
      return (performance.now() - from) / n;
    }
    const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
    async function check() {
      const box = document.createElement('div');
      box.className = 'speedBox';
      box.innerHTML = '<p role="status"></p><textarea readonly aria-label="What is slow" hidden></textarea><div><button class="btn">Stop</button></div>';
      const say = box.querySelector('p'),
        text = box.querySelector('textarea'),
        close = box.querySelector('button');
      let stopped = false;
      close.addEventListener('click', () => {
        stopped = true;
        box.remove();
      });
      for (const k of ['keydown', 'pointerdown', 'touchstart', 'touchmove', 'wheel']) box.addEventListener(k, e => e.stopPropagation());
      document.body.append(box);
      const list = parts(),
        ms = list.map(() => []),
        saved = list.map(() => []);
      let draws = 0,
        tris = 0;
      const going = () => !stopped && game.fsm.is('PAUSED');
      for (let round = 0; round < 3; round++)
        for (let i = 0; i < list.length; i++) {
          say.textContent = `Checking what is slow here. Hold on: ${Math.round((100 * (round * list.length + i)) / (3 * list.length))}%`;
          await next();
          if (!going()) return box.remove();
          const back = list[i][1]();
          try {
            ms[i].push(picture());
            if (!i) ({ calls: draws, triangles: tris } = game.renderer.info.render);
          } finally {
            back();
          }
          saved[i].push(ms[0][round] - ms[i][round]); // against the same round, as a phone slows while it warms
        }
      game.dirty = true;
      const report = [
        `WHAT IS SLOW, build ${build}, ${new Date().toISOString().slice(0, 16)}Z`,
        `in ${where()}, ${game.ship}, graphics ${tier}, screen ${innerWidth}x${innerHeight} drawn at ${game.renderer.domElement.width}x${game.renderer.domElement.height}`,
        `${draws} draws, ${Math.round(tris / 1000)}k triangles`,
        '',
        'switched off | ms a picture | ms saved',
        ...list.map(([name], i) => `${name} | ${mid(ms[i]).toFixed(1)} | ${i ? mid(saved[i]).toFixed(1) : '-'}`),
      ].join('\n');
      window.slowReport = report;
      let ok = false;
      if (store)
        ok = await store
          .doc(`speed/c${Date.now()}`)
          .set({ build, saved: new Date().toISOString(), report })
          .then(
            () => true,
            () => false,
          );
      say.textContent = ok ? 'Done and sent.' : 'Done. It could not be sent, so copy this text.';
      text.value = report;
      text.hidden = false;
      close.textContent = 'Close';
    }

    for (const list of document.querySelectorAll('.toPlace')) list.addEventListener('change', () => (skip = performance.now() + 1500)); // the jump itself is not part of the game
    {
      // on the pause screen only: the start menu has no room to spare on a phone held sideways
      const b = document.createElement('button');
      b.className = 'btn speedSend';
      b.type = 'button';
      b.textContent = 'Speed report';
      b.addEventListener('click', async () => {
        if (!store) return show();
        b.textContent = 'Sending…';
        const ok = await send();
        b.textContent = ok ? 'Report sent' : 'Speed report';
        if (!ok) show();
        else setTimeout(() => (b.textContent = 'Speed report'), 4000);
      });
      const c = document.createElement('button');
      c.className = 'btn speedCheck';
      c.type = 'button';
      c.textContent = 'What is slow';
      c.addEventListener('click', check);
      document.querySelector('.acts .toPlace')?.after(b, c);
    }
    document.head.insertAdjacentHTML(
      'beforeend',
      `<style>
.speedBox{position:fixed;inset:0;z-index:999;display:flex;flex-direction:column;gap:8px;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:#140d24}
.speedBox textarea{flex:1;min-height:0;width:100%;font:12px/1.4 ui-monospace,monospace;background:#1b1230;color:#fff;border:1px solid #ffffff66;border-radius:8px;padding:8px;white-space:pre;user-select:text;-webkit-user-select:text;touch-action:auto}
.speedBox div{display:flex;gap:8px;justify-content:center}
.speedBox p{margin:auto 0 0;text-align:center;color:#fff;font:16px/1.4 system-ui,sans-serif}
.speedBox textarea:not([hidden])~div{margin:0}
.speedBox div:last-child{margin-bottom:auto}</style>`,
    );

    document.addEventListener('visibilitychange', () => {
      note(document.hidden ? 'left the page' : 'back');
      if (document.hidden) send();
    });
    // pausing is a good moment: nothing is moving
    let was = false;
    setInterval(() => {
      const paused = game.fsm.is('PAUSED');
      if (paused && !was) send();
      was = paused;
    }, 500);
    addEventListener('error', e => note(`error: ${String(e.message).slice(0, 120)}`));
    game.renderer.domElement.addEventListener('webglcontextlost', () => note('the graphics chip was taken away'));
    window.speedReport = report; // for trying it out
  }
})
