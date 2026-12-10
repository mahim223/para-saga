(function () {
  'use strict';
  const PS = window.ParaSaga;
  const THEMES = [
    { ground: [205, 194, 160], wall: [218, 204, 169], accent: [86, 122, 104], originY: 10, shadowX: 1.1, shadowY: -.25 },
    { ground: [213, 190, 151], wall: [232, 210, 172], accent: [152, 108, 75], originY: 14, shadowX: 1.2, shadowY: -.2 },
    { ground: [172, 188, 181], wall: [206, 213, 190], accent: [91, 141, 158], originY: 4, shadowX: .85, shadowY: -.4 },
    { ground: [190, 167, 142], wall: [218, 188, 153], accent: [138, 110, 86], originY: 18, shadowX: 1.25, shadowY: -.15 },
    { ground: [204, 170, 154], wall: [231, 190, 165], accent: [152, 108, 133], originY: -6, shadowX: 1.35, shadowY: -.2 },
    { ground: [132, 141, 160], wall: [161, 164, 177], accent: [228, 183, 107], originY: 8, shadowX: .95, shadowY: -.35 },
  ];
  const PALETTE = { shirt: [91, 128, 140], stripe: [225, 216, 183], legs: [68, 76, 90], hair: [52, 42, 34], skin: [180, 128, 91] };
  const WOOD = [144, 104, 72], POT = [168, 101, 75], ROOF = [156, 134, 104];
  function create(services, chapter = 0) {
    const { renderer: r, particles, audio, economy, hud } = services;
    const theme = THEMES[chapter], effect = chapter ? PS.chapters[chapter - 1].effect : 'sparks';
    let session = '', actions = 0, time = 0, lastGesture = null, bakes = 0, exits = 0, isEntered = false;
    let aim = { x: 1.3, y: .7 }, cue = 0;
    const scene = {
      id: chapter ? 'preview-' + chapter : 'hub', ...theme,
      groundColor(x, y, ix, iy, i) {
        const edge = Math.max(Math.abs(x) / 11, Math.abs(y) / 7.5) + (r.noise(x * .8, y * .8) - .5) * .1;
        if (edge > 1.03 || edge > .91 && r.hash(ix, iy) < (edge - .91) / .12) return 0;
        if (edge > .85 || x < -8 && y > 2) {
          if (r.hash(ix, iy) > .4) r.markGrass(i);
          return r.ramp(theme.ground)[2 + (r.hash(ix, iy) > .6 ? 1 : 0)];
        }
        const joint = (x + 30) % 1.8 < .055 || (y + 30 + (Math.floor((x + 30) / 1.8) % 2) * .9) % 1.8 < .055;
        const ramp = r.ramp(theme.ground);
        return ramp[joint ? 2 : r.hash(Math.floor(x / 1.8), Math.floor(y / 1.8)) > .72 ? 4 : 3];
      },
      bake() {
        bakes++;
        r.bake(this, () => {
          // One neutral test courtyard for every route, with a palette and projection change.
          r.box(-10.5, -6.8, 0, 7.5, -6.3, 2.7, theme.wall, 3);
          r.box(-10.5, -6.95, 2.7, 7.65, -6.2, 2.92, ROOF, 5);
          r.box(-10.5, -6.3, 0, -10, 4, 1.1, theme.wall, 6);
          for (let x = -9; x < 7; x += .7) for (let z = .5; z < 2.8; z += .6) r.shadow(x, -6.4, z, .5);
          r.box(3.7, -6.25, 0, 5.5, -6.05, 2.2, theme.accent, 7);
          r.box(3.4, -6.1, 0, 5.8, -4.9, .2, theme.wall, 8);
          r.box(-5.2, -4.8, .65, -.5, -3.65, .86, WOOD, 9);
          for (const x of [-4.8, -1]) for (const y of [-4.55, -3.9]) r.box(x, y, 0, x + .15, y + .15, .7, WOOD, 10);
          r.box(-5.2, -4.85, .9, -.5, -4.65, 1.65, WOOD, 11);
          for (let x = -5; x < -.5; x += .5) r.shadow(x, -4.2, 1.1, .6);
          r.tree(-7, -2.5, .85, 150, 29);
          for (const [x, y] of [[7, -4.7], [8.2, -4.3]]) {
            r.box(x - .35, y - .35, 0, x + .35, y + .35, .65, POT, 12);
            for (let n = 0; n < 8; n++) r.sphere(x + Math.cos(n) * .24, y + Math.sin(n) * .24, .9, .22, theme.accent, 'rough');
            r.shadow(x, y, .7, .55);
          }
          // A few chalk marks provide a clear focus for gesture feedback.
          r.ring(1.3, .7, .015, 1.7, r.color(232, 227, 207));
        });
      },
      update(dt, input) {
        time += dt; cue = Math.max(0, cue - dt);
        if (input.held) {
          aim.x = 1.3 + (input.nx + input.ny * .65) * 3;
          aim.y = .7 + (input.ny * .65 - input.nx) * 3;
          particles.emitRate(chapter === 2 ? 'wake' : effect, { ...aim, z: .5 }, 26, dt, 'gesture');
        }
        for (const event of input.events) {
          if (event.type === 'holdstart') audio.play('hold', .4);
          if (event.type !== 'release') continue;
          actions++; lastGesture = { kind: event.kind, curve: event.curve, speed: event.speed, duration: event.duration, dx: event.dx, dy: event.dy };
          cue = .45;
          const origin = { ...aim, z: .4 };
          particles.burst(effect, origin, Math.min(48, 16 + Math.floor(event.duration * 24)), { vx: event.vx * .001, vy: event.vy * .001 });
          if (event.curve !== 'straight') particles.burst('paper', origin, 16);
          if (chapter === 2) particles.burst('wake', origin, 12);
          if (chapter === 5) particles.burst('debris', origin, 8);
          const reward = economy.practice(session + ':' + actions, actions);
          if (reward.ok) particles.burst('coins', { ...origin, z: 2.2 }, 1, { value: reward.coins });
          audio.play(event.kind === 'tap' ? 'coin' : effect); audio.haptic(event.kind === 'tap' ? 'coin' : 'tap');
          hud.hint((event.kind === 'tap' ? 'A good tap' : event.curve === 'straight' ? event.kind === 'swipe' ? 'Quick swipe' : 'Steady release' : event.curve === 'clockwise' ? 'Clockwise curve' : 'Counterclockwise curve') + ' · +2 practice coins' + (chapter ? ' · chapter preview' : ''));
        }
      },
      draw() {
        r.figure(3.5, 2.7, -2.1, { stance: .14, armR: .3 + cue, armL: .2 }, PALETTE);
      },
      overlay() { if (cue > 0) r.ring(aim.x, aim.y, .08, .8 + cue, r.color(237, 192, 76)); },
    };
    return {
      id: scene.id, scene, preview: true,
      enter(context) { session = context.attemptId; actions = 0; time = 0; lastGesture = null; aim = { x: 1.3, y: .7 }; isEntered = true; },
      exit() { exits++; isEntered = false; lastGesture = null; },
      inspect: () => ({ id: scene.id, chapter, actions, time, lastGesture, bakes, exits, isEntered, session }),
    };
  }
  PS.Stub = Object.freeze({ create });
})();
