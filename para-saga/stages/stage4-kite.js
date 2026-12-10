(function () {
  'use strict';
  const PS = window.ParaSaga;
  const STEP = 1 / 120, EPS = 1e-9, LIMIT = 90, TARGET = 3, SNAP = 1;
  const LIGHT = Object.freeze({ x: .48, y: -.12 });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
  // Duel coordinates: x is screen-right, y is roof depth, z is height above the roof.
  const world = (x, y, z = 0) => [(x + y) / Math.SQRT2, (y - x) / Math.SQRT2, z];
  function modifiers(upgrades = {}) {
    const rank = v => clamp(Math.floor(finite(v)), 0, 3);
    return { margin: 1 + .05 * rank(upgrades.shared?.steadyHands), recovery: 1 + .08 * rank(upgrades.stages?.[4]), purse: 1 + .05 * rank(upgrades.shared?.purse) };
  }
  function difficulty(wave, mode = 'campaign') {
    const tier = clamp(Math.floor(finite(wave, 1)), 1, mode === 'endless' ? 8 : 3);
    return { tier, count: mode === 'endless' ? Math.min(3, 1 + Math.floor((tier - 1) / 2)) : 1,
      speed: 2.1 + tier * .22, gust: .48 + tier * .16, tell: .42, cycle: Math.max(3.8, 6 - tier * .2), boss: mode === 'campaign' && tier === 3 };
  }
  function windAt(time, seed = 41, rules = difficulty(1)) {
    const phase = (seed >>> 0) % 997 / 137, cycle = 7.6, t = (time + phase) % cycle;
    const gust = t > 3.2 && t < 5.9 ? Math.sin((t - 3.2) / 2.7 * Math.PI) : 0;
    const direction = Math.sin(Math.floor((time + phase) / cycle) * 2.17 + phase) < 0 ? -1 : 1;
    return { x: Math.sin(time * .49 + phase) * .22 + direction * gust * rules.gust,
      y: Math.cos(time * .37 + phase) * .16, lift: .18 + gust * rules.gust * .55,
      gust, warning: t > 2.55 && t <= 3.2, direction };
  }
  function tensionAfter(tension, pulling, wind, dt, gear = modifiers()) {
    return clamp(tension + (pulling ? .34 + Math.abs(wind.x) * .075 : -.66 * gear.recovery) * dt, .12, SNAP);
  }
  function integrateAxis(kite, key, acceleration, drag, dt) {
    const velocity = 'v' + key, decay = Math.exp(-drag * dt), terminal = acceleration / drag;
    kite[key] += terminal * dt + (kite[velocity] - terminal) * (1 - decay) / drag;
    kite[velocity] = terminal + (kite[velocity] - terminal) * decay;
  }
  function moveKite(kite, command, wind, dt) {
    kite.px = kite.x; kite.py = kite.y; kite.pz = kite.z;
    const pull = command.pull, steer = clamp(finite(command.steer), -1, 1);
    const targetZ = finite(command.baseHeight, 6.3) + (pull ? finite(command.climb, 2.5) : 0) + wind.lift * .6;
    integrateAxis(kite, 'x', steer * 8.8 + wind.x * 2.3 - kite.x * .13, pull ? 2.1 : 1.65, dt);
    integrateAxis(kite, 'y', (-2.35 + steer * .25 + wind.y - kite.y) * 2.8, 2.5, dt);
    integrateAxis(kite, 'z', (targetZ - kite.z) * 4.5 + wind.lift, 3.2, dt);
    for (const [key, lo, hi] of [['x', -5.6, 5.6], ['y', -3.2, -1.4], ['z', 5.6, 10.2]]) {
      const next = clamp(kite[key], lo, hi); if (next !== kite[key]) kite['v' + key] *= -.18; kite[key] = next;
    }
    kite.roll = clamp(-kite.vx * .065, -.32, .32);
  }
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  // Closest points on finite 3D strings. A screen-space overlap at different depths cannot cut.
  function stringContact(a, b, c, d) {
    const u = sub(b, a), v = sub(d, c), w = sub(a, c), aa = dot(u, u), bb = dot(u, v), cc = dot(v, v), dd = dot(u, w), ee = dot(v, w);
    if (aa < EPS || cc < EPS) return null;
    const denominator = aa * cc - bb * bb;
    let s = denominator > EPS ? clamp((bb * ee - cc * dd) / denominator, 0, 1) : 0;
    let t = (bb * s + ee) / cc;
    if (t < 0) { t = 0; s = clamp(-dd / aa, 0, 1); }
    else if (t > 1) { t = 1; s = clamp((bb - dd) / aa, 0, 1); }
    const p = { x: a.x + u.x * s, y: a.y + u.y * s, z: a.z + u.z * s }, q = { x: c.x + v.x * t, y: c.y + v.y * t, z: c.z + v.z * t };
    return { distance: Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), angle: Math.sqrt(Math.max(0, 1 - bb * bb / (aa * cc))), s, t,
      x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 };
  }
  function stringPoint(kite, t) {
    const a = kite.anchor, sag = kite.pulling ? .025 : .35 + (1 - kite.tension) * .25;
    return { x: a.x + (kite.x - a.x) * t, y: a.y + (kite.y - a.y) * t,
      z: a.z + (kite.z - a.z) * t - Math.sin(t * Math.PI) * sag };
  }
  function crossing(player, rival) {
    // Both simulation and presentation use these same eight piecewise straight sections.
    // The broad phase rejects strings that cannot meet, before the bounded narrow phase.
    const broad = stringContact(player.anchor, player, rival.anchor, rival);
    if (!broad || broad.distance > 1.3) return broad;
    let best = null, a = player.anchor;
    for (let i = 1; i <= 8; i++) {
      const b = stringPoint(player, i / 8); let c = rival.anchor;
      for (let j = 1; j <= 8; j++) {
        const d = stringPoint(rival, j / 8), hit = stringContact(a, b, c, d);
        if (hit && (!best || hit.distance < best.distance)) best = { ...hit, s: (i - 1 + hit.s) / 8, t: (j - 1 + hit.t) / 8 };
        c = d;
      }
      a = b;
    }
    return best;
  }
  function cutAdvantage(player, rival, contact, gear = modifiers()) {
    if (!contact || contact.distance > .28 || contact.s < .18 || contact.t < .18 || contact.s > .99 || contact.t > .99) return null;
    const speed = Math.hypot(player.vx - rival.vx, player.vy - rival.vy, player.vz - rival.vz);
    if (speed < .35 || contact.angle < .2 / gear.margin) return null;
    if (player.pulling && player.tension >= .56 / gear.margin && player.tension < .94 && player.tension > rival.tension + .075 / gear.margin) return 'player';
    // A paid-out line below the marked cutting band slides free instead of taking a pull-cut.
    if (rival.pulling && player.tension >= .35 && rival.tension >= .69 && rival.tension > player.tension + .16) return 'rival';
    return null;
  }
  function kitePoint(kite, horizontal, vertical) {
    const angle = finite(kite.roll), size = kite.boss ? 1.18 : 1;
    const u = (horizontal * .75 * Math.cos(angle) - vertical * Math.sin(angle)) * size;
    const z = (vertical * Math.cos(angle) + horizontal * .75 * Math.sin(angle)) * size;
    return world(kite.x + u, kite.y + vertical * .12, kite.z + z);
  }
  function groundShadow(point, light = LIGHT) { return [point[0] + point[2] * light.x, point[1] + point[2] * light.y, .025]; }
  function createSimulation(context = {}) {
    const mode = context.mode === 'endless' ? 'endless' : 'campaign', gear = modifiers(context.upgrades), seed = (context.seed >>> 0) || 41;
    const events = [], control = { held: false, steer: 0, edgeOwned: false }, anchor = { x: -4.4, y: 4, z: 1.35 };
    let neutralSamples = 0;
    const player = { x: -2.4, y: -2.35, z: 7.5, px: -2.4, py: -2.35, pz: 7.5, vx: 0, vy: 0, vz: 0, tension: .25, pulling: false, roll: 0, anchor };
    const state = { mode, time: 0, wave: 1, waveAge: 0, phase: 'duel', cuts: 0, lost: 0, lives: 3, combo: 0, bestCombo: 0, accuracy: 0, points: 0,
      player, rivals: [], falling: [], rules: difficulty(1, mode), wind: windAt(0, seed), crossing: null, hitStop: 0, recovery: 0, intermission: 0, result: null, learned: false };
    function emit(type, detail = {}) { events.push({ type, time: state.time, x: player.x, y: player.y, z: player.z, ...detail }); }
    function wave() {
      state.rules = difficulty(state.wave, mode); state.waveAge = 0; state.phase = 'duel';
      state.rivals = Array.from({ length: state.rules.count }, (_, i) => ({ id: state.wave * 10 + i, x: 3.2 - i * 2.2, y: -2.35, z: 7.2 + i * .2,
        px: 3.2 - i * 2.2, py: -2.35, pz: 7.2 + i * .2, vx: 0, vy: 0, vz: 0, tension: .32, pulling: false,
        anchor: { x: 4.4 - i * .75, y: 4, z: 1.35 }, boss: state.rules.boss, roll: 0, intent: 'weave', cooldown: 0, index: i }));
      emit('wave', { wave: state.wave, boss: state.rules.boss });
    }
    wave();
    function score() {
      const progress = Math.min(1, state.cuts / TARGET), accuracy = state.cuts ? state.accuracy / state.cuts : 0;
      return Math.floor(clamp(progress * 60 + progress * (state.lives / 3) * 25 + progress * accuracy * 15, 0, 100) + EPS);
    }
    function finish(clear, reason) {
      if (state.result) return;
      state.phase = 'result'; state.result = { chapter: 4, mode, attemptId: context.attemptId, clear, reason, score: score(), challenge: clear && state.lost === 0,
        runScore: Math.floor(state.points * (1 + .1 * (state.rules.tier - 1))), stats: { cuts: state.cuts, lost: state.lost, lives: state.lives, wave: state.wave, bestCombo: state.bestCombo, seconds: Math.round(state.time), boss: mode === 'campaign' && clear } };
      emit('result');
    }
    function detach(kite, own) {
      if (state.falling.length >= 6) state.falling.shift();
      state.falling.push({ ...kite, anchor: null, vx: kite.vx + (own ? -1 : 1), vz: -.4, age: 0, own });
    }
    function lose(reason, contact) {
      if (state.recovery > 0 || state.result) return;
      detach(player, true); state.lost++; state.lives--; state.combo = 0; state.hitStop = .05; state.recovery = 1.2;
      player.tension = .18; player.pulling = false;
      emit('lost', { reason, ...(contact || {}) });
      if (!state.lives) finish(mode === 'endless' && state.cuts >= TARGET, 'All three kites have flown away');
    }
    function cut(rival, contact) {
      detach(rival, false); state.rivals.splice(state.rivals.indexOf(rival), 1);
      state.cuts++; state.combo++; state.bestCombo = Math.max(state.bestCombo, state.combo);
      const quality = clamp(contact.angle * 1.6, .4, 1); state.accuracy += quality; state.points += 20 + state.combo * 5 + (rival.boss ? 25 : 0);
      state.hitStop = .05; player.tension = Math.max(.2, player.tension - .16);
      emit('cut', { ...contact, kite: { x: rival.x, y: rival.y, z: rival.z }, combo: state.combo, boss: rival.boss, bonus: state.cuts === TARGET && !state.lost ? 5 : 0 });
      if (!state.rivals.length) { state.phase = 'between'; state.intermission = 1.15; }
    }
    function advance(dt) {
      if (state.result || dt <= 0) return;
      state.time += dt; state.wind = windAt(state.time, seed, state.rules);
      for (let i = state.falling.length - 1; i >= 0; i--) {
        const kite = state.falling[i]; kite.px = kite.x; kite.py = kite.y; kite.pz = kite.z; kite.age += dt;
        integrateAxis(kite, 'x', state.wind.x * 2, 1.4, dt); integrateAxis(kite, 'z', -2.8, .8, dt);
        kite.x = clamp(kite.x, -6, 6); kite.roll = Math.sin(kite.age * 7) * .7;
        if (kite.z < .12 || kite.age > 4) state.falling.splice(i, 1);
      }
      if (state.hitStop > 0) { state.hitStop = Math.max(0, state.hitStop - dt); return; }
      state.recovery = Math.max(0, state.recovery - dt);
      if (state.phase === 'between') {
        state.intermission = Math.max(0, state.intermission - dt);
        player.tension = tensionAfter(player.tension, false, state.wind, dt, gear);
        if (state.intermission <= EPS) {
          if (mode === 'campaign' && state.wave === 3) { finish(true, 'The Red/Gold boss is cut · sunset champions!'); return; }
          state.wave++; wave();
        }
      }
      state.waveAge += dt;
      player.pulling = control.held && Math.abs(control.steer) < .22 && !state.recovery && state.phase === 'duel';
      player.tension = tensionAfter(player.tension, player.pulling, state.wind, dt, gear);
      if (player.tension >= SNAP - EPS) lose('Too much Taan · release in the warning band');
      moveKite(player, { pull: player.pulling, steer: control.steer }, state.wind, dt);
      if (player.pulling || Math.abs(control.steer) > .15) state.learned = true;
      state.crossing = null;
      for (let i = state.rivals.length - 1; i >= 0; i--) {
        const rival = state.rivals[i], rules = state.rules;
        const cycle = (state.waveAge + rival.index * 1.1) % rules.cycle;
        const attack = cycle >= 3 + rules.tell && cycle < 4.5 + rules.tell;
        rival.intent = cycle >= 3 && cycle < 3 + rules.tell ? 'tell' : attack ? 'pull' : cycle > 4.5 + rules.tell ? 'recover' : 'bait';
        rival.pulling = attack;
        // Bait opens a real crossing; the marked tell gives 420 ms before a pull-cut.
        const phase = seed % 97 / 67 + rival.index * 1.7;
        const target = Math.sin(state.waveAge * (rival.boss ? 1.05 : .67) + phase) * 4.7;
        const steer = clamp((target - rival.x) * .55 - rival.vx * .16, -1, 1) * rules.speed / 2.5;
        rival.tension = clamp(rival.tension + (attack ? .6 : -.38) * dt, .3, .87);
        moveKite(rival, { pull: attack, steer, baseHeight: 8.15, climb: .7 }, { ...state.wind, lift: state.wind.lift + .15 }, dt);
        rival.cooldown = Math.max(0, rival.cooldown - dt);
        const contact = crossing(player, rival);
        if (contact && contact.s > .18 && contact.t > .18 && contact.distance < .75 && (!state.crossing || contact.distance < state.crossing.distance)) state.crossing = { ...contact, rivalId: rival.id, intent: rival.intent };
        if (state.recovery || state.waveAge < .9 || rival.cooldown > 0 || state.phase !== 'duel') continue;
        const winner = cutAdvantage(player, rival, contact, gear);
        if (winner === 'player') cut(rival, contact);
        else if (winner === 'rival') { rival.cooldown = 1.5; lose('Rival pull-cut · pay out before the marked attack', contact); }
      }
      if (mode === 'campaign' && state.time + EPS >= LIMIT) finish(false, 'The sun has set · time is up');
    }
    return { state, gear, score,
      step(dt, snapshot = {}) {
        if (!Number.isFinite(dt) || dt < 0 || state.result) return;
        const end = state.time + dt, edges = (snapshot.events || []).slice().sort((a, b) => finite(a.at) - finite(b.at));
        function until(at) { for (let left = at - state.time; left > EPS && !state.result; left = at - state.time) advance(Math.min(STEP, left)); }
        for (const edge of edges) {
          until(clamp(finite(edge.at, state.time), state.time, end));
          if (edge.type === 'press') { control.held = true; control.steer = 0; control.edgeOwned = true; neutralSamples = 0; }
          if (edge.type === 'release' || edge.type === 'cancel') { control.held = false; control.steer = 0; control.edgeOwned = false; neutralSamples = 0; }
          if (edge.type === 'steer') control.steer = clamp(finite(edge.nx), -1, 1);
        }
        // A false held snapshot can precede a queued timestamped release. Keep its edge authoritative.
        if ('held' in snapshot && !edges.length && !control.edgeOwned) { control.held = snapshot.held; if (!snapshot.held) control.steer = 0; }
        // Guarding can discard a queued release after pointerup. One step retains a pending
        // release; a second neutral sample safely clears an abandoned gesture after a dialog.
        if ('held' in snapshot && !snapshot.held && control.edgeOwned && !edges.length) {
          if (++neutralSamples > 1) { control.held = false; control.steer = 0; control.edgeOwned = false; }
        } else if (snapshot.held) neutralSamples = 0;
        if (snapshot.held) control.steer = clamp(finite(snapshot.nx), -1, 1);
        until(end);
      },
      drain: () => events.splice(0),
      inspect: () => JSON.parse(JSON.stringify({ ...state, gear, control, score: score() })),
    };
  }

  const C = Object.freeze({ roof: [230, 171, 119], tile: [212, 141, 100], plaster: [231, 158, 113], coping: [249, 197, 127], violet: [115, 96, 143], dark: [62, 53, 77], tank: [88, 83, 110], rib: [141, 126, 153], gold: [248, 188, 69], red: [201, 70, 67], teal: [76, 153, 158], paper: [255, 224, 158], pot: [179, 96, 74], wood: [133, 84, 73], leaf: [121, 148, 88], leafDark: [78, 111, 79] });
  const PLANTS = [[-7.5, 6.8, 8], [7.6, -5.8, 67], [7.4, 6, 9]];
  function plantSway(time, seed, reduced = false) { return reduced ? 0 : Math.round(Math.sin(Math.floor(time * 8) / 8 * 1.5 + seed) * 1.2); }
  const PEOPLE = [
    { shirt: [82, 135, 155], stripe: [250, 207, 145], legs: [75, 65, 96], hair: [51, 36, 40], skin: [195, 132, 91] },
    { shirt: [207, 101, 83], stripe: [207, 101, 83], legs: [89, 67, 99], hair: [52, 37, 39], skin: [177, 115, 79] },
    { shirt: [233, 172, 78], stripe: [252, 222, 162], legs: [77, 68, 102], hair: [53, 35, 39], skin: [193, 129, 88] },
  ];
  function create({ renderer: r, particles, audio, save, input: inputService, kiteUI: ui, report }) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let sim, context, entered = false, reported = false, bakes = 0, shake = 0, cheer = 0, spoolClock = 0, windClock = 0, cancellations = 0;
    const colors = Object.fromEntries(Object.entries(C).map(([key, c]) => [key, r.color(...c)]));
    function line(a, b, color, dashed = false) {
      const p = r.project(...a), q = r.project(...b), n = Math.max(1, Math.ceil(Math.hypot(q.sx - p.sx, q.sy - p.sy) * 1.5));
      for (let i = 0; i <= n; i++) { if (dashed && (Math.floor(i / 3) % 2)) continue; const t = i / n; r.stamp(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, color); }
    }
    const localLine = (a, b, color) => line(world(...a), world(...b), color);
    function scenery() {
      // The rooftop is the z=0 receiver, with its exposed peach/violet building sides below it.
      r.box(-9.4, -9.4, -1.7, 9.4, 9.4, -.06, C.violet, 1);
      r.box(-9.4, 9.41, -1.5, 9.4, 9.55, -.08, C.plaster, 2);
      for (let x = -9; x < 9; x += 2.2) line([x, -9.2, .018], [x, 9.2, .018], colors.tile);
      for (let y = -8.5; y < 9; y += 2.2) line([-9.2, y, .018], [9.2, y, .018], colors.tile);
      for (const [x0, y0, x1, y1] of [[-9.4, -9.4, 9.4, -9.05], [-9.4, -9.05, -9.05, 9.4], [9.06, -9.05, 9.4, 7], [-9.05, 9.06, 3, 9.4]]) {
        r.box(x0, y0, 0, x1, y1, .8, C.plaster, 4); r.box(x0 - .06, y0 - .06, .8, x1 + .06, y1 + .06, .95, C.coping, 3);
        for (let x = x0; x <= x1; x += .45) for (let y = y0; y <= y1; y += .45) r.shadow(x, y, .85, .3, 1, 0);
      }
      // Ribbed rooftop water tank, lid, support and tap.
      r.box(-7.8, 1.2, 0, -5.4, 3.7, .55, C.wood, 1);
      r.capsule([-6.6, 2.45, .6], [-6.6, 2.45, 2.5], 1.02, 1.02, () => C.tank, 'solid');
      for (let z = .7; z <= 2.6; z += .37) r.ring(-6.6, 2.45, z, 1.02, colors.rib);
      r.sphere(-6.6, 2.45, 2.64, .8, C.tank, 'solid');
      r.capsule([-6.6, 2.45, 3.05], [-6.6, 2.45, 3.18], .32, .32, () => C.rib, 'solid');
      line([-5.6, 2.7, .8], [-4.8, 2.7, .8], colors.rib); line([-4.8, 2.7, .8], [-4.8, 2.7, .2], colors.rib);
      for (let z = .3; z < 3; z += .25) r.shadow(-6.6, 2.45, z, 1, 1, 0);
      // Clothesline and block-colour shirts/lungi, away from the flight corridor.
      for (const x of [2.5, 8]) r.capsule([x, -7.7, 0], [x, -7.7, 2.6], .055, .055, () => C.wood, 'solid');
      line([2.5, -7.7, 2.5], [8, -7.7, 2.5], colors.dark);
      for (let i = 0; i < 4; i++) {
        const x = 3 + i * 1.15, c = i % 2 ? C.violet : C.teal;
        r.box(x, -7.72, 1.2, x + .75, -7.65, 2.43, c, i);
        if (i % 2 === 0) { r.box(x - .2, -7.72, 2.05, x, -7.65, 2.4, c); r.box(x + .75, -7.72, 2.05, x + .95, -7.65, 2.4, c); }
        for (let y = -7.7; y < -6.8; y += .2) r.shadow(x + .4, y, 1.9, .5, 1, 0);
      }
      for (const [x, y, seed] of PLANTS) {
        r.box(x - .4, y - .4, 0, x + .4, y + .4, .55, C.pot, seed);
        r.capsule([x, y, .5], [x, y, 1.2], .055, .035, () => C.wood, 'solid');
        r.shadow(x, y, 1, .5, 1, 0);
      }
      // A folded football shirt, old ball and the recurring tea flask beside the stair head.
      r.box(3.5, 6.8, 0, 6.6, 8.6, 1.1, C.violet, 7); r.box(3.4, 6.7, 1.1, 6.7, 8.7, 1.24, C.coping);
      r.box(3.9, 7, 1.25, 4.7, 7.8, 1.35, C.teal); r.sphere(5.4, 7.5, 1.5, .25, C.paper, 'solid');
      r.box(-7.9, 4.7, 0, -7.5, 5.1, .65, C.teal); r.sphere(-7.7, 4.9, .7, .2, C.paper, 'solid');
    }
    function kiteShape(kite, shadow = false) {
      // Identical diamond geometry is projected onto the roof along the scene's light vector.
      // No fuzzy ellipse, altitude-dependent offset guess, or screen-space sprite shadow.
      for (let v = -1; v <= 1.001; v += .065) {
        const width = Math.max(0, 1 - Math.abs(v));
        for (let h = -width; h <= width + .02; h += .07) {
          const p = kitePoint(kite, h, v);
          r.stamp(...(shadow ? groundShadow(p) : p), shadow ? colors.violet : kite.boss ? (h * v > 0 ? colors.gold : colors.red) : kite.own ? (h > 0 ? colors.gold : colors.teal) : (h > 0 ? colors.red : colors.paper));
        }
      }
      if (!shadow) {
        const vertices = [[0, 1], [1, 0], [0, -1], [-1, 0]];
        for (let i = 0; i < 4; i++) line(kitePoint(kite, ...vertices[i]), kitePoint(kite, ...vertices[(i + 1) % 4]), colors.dark);
        line(kitePoint(kite, 0, -1), kitePoint(kite, 0, 1), colors.paper); line(kitePoint(kite, -1, 0), kitePoint(kite, 1, 0), colors.dark);
        // A short physical tail reinforces the diamond's orientation.
        const tail = kitePoint(kite, 0, -1); line(tail, [tail[0] + .15, tail[1] + .15, tail[2] - .55], colors.gold);
      }
    }
    function string(kite) {
      if (!kite.anchor) return;
      let previous = world(kite.anchor.x, kite.anchor.y, kite.anchor.z);
      for (let i = 1; i <= 8; i++) {
        const point = stringPoint(kite, i / 8), p = world(point.x, point.y, point.z);
        line(previous, p, kite.pulling ? colors.dark : colors.rib); previous = p;
      }
    }
    function react(event) {
      if (event.type === 'wave') { ui.notice(event); if (event.boss) audio.play('kite-cheer', .45); }
      if (event.type === 'cut' || event.type === 'lost') {
        const p = world(event.x, event.y, event.z), origin = { x: p[0], y: p[1], z: p[2] };
        particles.burst('sparks', origin, event.type === 'cut' ? 14 : 8);
        const body = event.kite ? world(event.kite.x, event.kite.y, event.kite.z) : p;
        particles.burst('paper', { x: body[0], y: body[1], z: body[2] }, 24, { vx: sim.state.wind.x });
        audio.play('kite-snap'); audio.haptic(event.type === 'cut' ? 'coin' : 'tap'); shake = .16;
        if (event.type === 'cut') { cheer = 1.1; audio.play('kite-cheer', .65); audio.play('kite-coin'); if (event.bonus) particles.burst('coins', origin, 1, { value: event.bonus }); }
        ui.notice(event);
      }
    }
    const scene = {
      id: 'stage4-kite', originY: 36, shadowX: LIGHT.x, shadowY: LIGHT.y,
      groundColor(x, y, ix, iy) {
        const edge = Math.max(Math.abs(x), Math.abs(y)) / 9.6;
        if (edge > 1.04 || edge > .97 && r.hash(ix, iy) < (edge - .97) / .07) return 0;
        return r.ramp(r.noise(x * .4, y * .4) > .6 ? C.plaster : C.roof)[r.hash(ix, iy) > .94 ? 4 : 3];
      },
      bake() { bakes++; r.bake(this, scenery); },
      update(dt, input) {
        const edges = input.events.map(edge => ({ ...edge, at: edge.simulationTime })), count = inputService?.inspect().cancellations || 0;
        if (count !== cancellations) { edges.unshift({ type: 'cancel', at: sim.state.time }); cancellations = count; }
        sim.step(dt, { held: input.held, nx: input.nx, events: edges });
        for (const event of sim.drain()) react(event);
        const s = sim.state;
        if (s.learned) ui.learn();
        spoolClock += dt; windClock += dt;
        if (s.player.pulling && spoolClock >= .13) { spoolClock %= .13; audio.play('kite-spool', .3); }
        if (s.wind.gust > .2 && windClock >= .65) { windClock %= .65; audio.play('kite-wind', Math.min(.6, s.wind.gust)); }
        if (!motion.matches && Math.abs(s.wind.x) > .35) {
          const p = world(s.player.x - Math.sign(s.wind.x) * 1.3, s.player.y, s.player.z);
          particles.emitRate('wake', { x: p[0], y: p[1], z: p[2] }, 12, dt, 'kite-gust');
        }
        shake = Math.max(0, shake - dt); cheer = Math.max(0, cheer - dt);
        ui.update(s, sim.gear, dt); ui.shake(motion.matches ? 0 : shake);
        if (s.result && !reported) { reported = true; report(s.result); }
      },
      draw(alpha, time = sim.state.time) {
        const s = sim.state;
        const interpolate = k => ({ ...k, x: k.px + (k.x - k.px) * alpha, y: k.py + (k.y - k.py) * alpha, z: k.pz + (k.z - k.pz) * alpha });
        const kites = [interpolate({ ...s.player, own: true }), ...s.rivals.map(interpolate), ...s.falling.map(interpolate)];
        for (const kite of kites) if (!(kite.own && s.recovery > 0 && kite.anchor)) kiteShape(kite, true);
        for (const [x, y, seed] of PLANTS) {
          // One logical pixel of motion, held for each 1/8 s stamp; tiny plants must still sway.
          const sway = plantSway(time, seed, motion.matches) / 10 / Math.SQRT2;
          for (let i = 0; i < 13; i++) {
            const angle = i * 2.4 + seed, radius = .25 + i % 3 * .12;
            r.sphere(x + Math.cos(angle) * radius + sway, y + Math.sin(angle) * radius - sway,
              .9 + i % 4 * .18, .15, i % 2 ? C.leaf : C.leafDark, 'solid');
          }
        }
        // Quiet roof spectators; raised arms react only to an actual cut.
        for (const [i, x] of [[1, 4.4], [2, 3.6]]) {
          const p = world(x, 4); r.figure(p[0], p[1], -2, { scale: .56, stance: .14, armR: cheer ? -2.4 : -.4, armL: -.2 }, PEOPLE[i]);
        }
        const p = world(-4.4, 4);
        r.figure(p[0], p[1], -1.5, { scale: .65, stance: .18, armR: s.player.pulling ? -.9 : -.4, armL: -.9 }, PEOPLE[0]);
        const spool = world(-4.4, 4, 1.35);
        r.capsule([spool[0] - .35, spool[1], spool[2]], [spool[0] + .35, spool[1], spool[2]], .15, .15, () => C.wood, 'solid');
        for (const x of [-.23, .23]) r.sphere(spool[0] + x, spool[1], spool[2], .23, C.gold, 'solid');
        for (const kite of kites) { if (!(kite.own && s.recovery > 0 && kite.anchor)) { string(kite); kiteShape(kite); } }
      },
      overlay() {
        const s = sim.state, c = s.crossing;
        if (c && s.phase === 'duel') {
          const p = world(c.x, c.y, c.z); r.ring(...p, .2, s.player.pulling ? colors.gold : colors.paper);
        }
        for (const rival of s.rivals) if (rival.intent === 'tell') {
          const p = world(rival.x, rival.y, rival.z + 1.5); line([p[0], p[1], p[2] - .3], [p[0], p[1], p[2]], colors.red); r.stamp(p[0], p[1], p[2] - .47, colors.red, 2);
        }
        // Reactive, short wind streaks use the shared particle pool; this arrow stays readable at rest.
        const x = s.wind.x < 0 ? -1 : 1;
        localLine([-1.2, 6.7, .1], [-1.2 + x * (.5 + Math.abs(s.wind.x)), 6.7, .1], colors.gold);
      },
    };
    return { id: scene.id, preview: false, scene,
      enter(value) { context = value; sim = createSimulation({ ...value, upgrades: save.get().upgrades }); cancellations = inputService?.inspect().cancellations || 0; entered = true; ui.enter(value); },
      exit() { entered = false; particles.clear(); ui.exit(); sim = context = null; },
      inspect: () => ({ id: scene.id, entered, bakes, ...sim?.inspect(), attemptId: context?.attemptId, reducedMotion: motion.matches }),
    };
  }
  PS.Kite = Object.freeze({ create, createSimulation, modifiers, difficulty, windAt, tensionAfter, moveKite, stringContact, stringPoint, crossing, cutAdvantage, world, kitePoint, groundShadow, plantSway, LIGHT, SNAP, TARGET, LIMIT });
})();
