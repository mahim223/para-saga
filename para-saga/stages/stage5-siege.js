(function () {
  'use strict';
  const PS = window.ParaSaga, STEP = 1 / 120, EPS = 1e-9, LIMIT = 120, GRAVITY = 14, DRAG = .18, RADIUS = .16, REFILL = .62;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
  // Court coordinates: x runs screen-right; y runs toward the foreground; z is real height.
  const world = (x, y, z = 0) => [(x + y) / Math.SQRT2, (y - x) / Math.SQRT2, z];
  // Keep the defender and firing point inside the courtyard, behind the barricade.
  const ORIGIN = Object.freeze({ x: 0, y: 3.15, z: 2.05 }), LANES = Object.freeze([-4.2, 0, 4.2]), GATE_Y = 4.15;
  function modifiers(upgrades = {}) {
    const rank = v => clamp(Math.floor(finite(v)), 0, 3);
    return { margin: 1 + .05 * rank(upgrades.shared?.steadyHands), refill: (100 - 6 * rank(upgrades.stages?.[5])) / 100, purse: 1 + .05 * rank(upgrades.shared?.purse) };
  }
  function difficulty(wave, mode = 'campaign') {
    wave = Math.max(1, Math.floor(finite(wave, 1)));
    const tier = Math.min(mode === 'endless' ? 8 : 5, wave);
    return { tier, count: mode === 'campaign' ? 2 + tier : Math.min(12, 3 + wave), interval: Math.max(.95, 1.85 - tier * .1), speed: .78 + tier * .11,
      boss: mode === 'campaign' ? wave === 5 : wave % 5 === 0, tell: .55, dashTell: .4, attackTell: .6, population: 8 };
  }
  function integrateStone(stone, dt) {
    const decay = Math.exp(-DRAG * dt), travel = -Math.expm1(-DRAG * dt) / DRAG;
    stone.x += stone.vx * travel; stone.y += stone.vy * travel;
    stone.z += stone.vz * travel - GRAVITY / DRAG * (dt - travel);
    stone.vx *= decay; stone.vy *= decay; stone.vz = stone.vz * decay - GRAVITY * travel;
    return stone;
  }
  function shotForGesture(gesture = {}) {
    const dx = clamp(finite(gesture.dx, finite(gesture.nx) * 96), -84, 84), dy = clamp(finite(gesture.dy, finite(gesture.ny) * 96), 0, 88);
    const charge = clamp(finite(gesture.duration) / .55, 0, 1), distance = (1.6 + dy * .145) * (.9 + .1 * charge);
    const targetX = clamp(-dx / 12, -6.5, 6.5) || 0, flightTime = .54 + distance * .032;
    const travel = -Math.expm1(-DRAG * flightTime) / DRAG;
    return { ...ORIGIN, px: ORIGIN.x, py: ORIGIN.y, pz: ORIGIN.z, vx: targetX / travel, vy: -distance / travel,
      vz: (RADIUS - ORIGIN.z + GRAVITY / DRAG * (flightTime - travel)) / travel,
      targetX, targetY: ORIGIN.y - distance, flightTime, power: dy / 88, charge, age: 0, bounces: 0, hit: false };
  }
  function trajectory(gesture = {}) {
    const shot = shotForGesture(gesture), points = [];
    for (let i = 0; i <= 24; i++) { const p = integrateStone({ ...shot }, shot.flightTime * i / 24); points.push({ x: p.x, y: p.y, z: Math.max(RADIUS, p.z) }); }
    return { shot, points };
  }
  function groundShadow(stone) { return world(stone.x, stone.y, 0); }
  // Minimum separation between the moving stone and the moving figure's vertical capsule.
  // Relative motion removes the enemy's travel; a screen overlap above a helmet is still a miss.
  function sweptHit(a, b, enemy, margin = 1) {
    const start = [a.x - enemy.px, a.y - enemy.py, a.z], end = [b.x - enemy.x, b.y - enemy.y, b.z];
    const u = end.map((v, i) => v - start[i]), low = enemy.radius, high = Math.max(low, enemy.height - enemy.radius);
    const v = [0, 0, high - low], w = [start[0], start[1], start[2] - low];
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const aa = dot(u, u), bb = dot(u, v), cc = dot(v, v), dd = dot(u, w), ee = dot(v, w), denominator = aa * cc - bb * bb;
    let s = denominator > EPS ? clamp((bb * ee - cc * dd) / denominator, 0, 1) : 0;
    let t = cc > EPS ? (bb * s + ee) / cc : 0;
    if (t < 0) { t = 0; s = aa > EPS ? clamp(-dd / aa, 0, 1) : 0; }
    else if (t > 1) { t = 1; s = aa > EPS ? clamp((bb - dd) / aa, 0, 1) : 0; }
    const distance = Math.hypot(w[0] + u[0] * s, w[1] + u[1] * s, w[2] + u[2] * s - v[2] * t);
    return distance <= (enemy.radius + RADIUS) * margin ? s : null;
  }
  function createSimulation(context = {}) {
    const mode = context.mode === 'endless' ? 'endless' : 'campaign', gear = modifiers(context.upgrades);
    let seed = (context.seed >>> 0) || 5137, neutralAge = 0;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const events = [], control = { held: false, dx: 0, dy: 0, start: 0, edgeOwned: false };
    const state = { mode, originY: ORIGIN.y, time: 0, wave: 1, phase: 'siege', hp: 100, maxHp: 100, enemies: [], stones: [], shots: 0, hits: 0, defeated: 0, escaped: 0,
      waves: 0, combo: 0, bestCombo: 0, points: 0, bossDefeated: false, fireworks: 0, cooldown: 0, spawn: .6, spawned: 0, result: null, learned: false, aim: null, gateFlash: 0,
      rules: difficulty(1, mode), intermission: 0, celebration: 0 };
    function emit(type, detail = {}) { events.push({ type, time: state.time, ...detail }); }
    function wave() { state.rules = difficulty(state.wave, mode); state.spawned = 0; state.spawn = .65; state.phase = 'siege'; emit('wave', { wave: state.wave, boss: state.rules.boss }); }
    function score() { return Math.floor(clamp(Math.min(1, state.waves / 5) * 60 + state.hp / 100 * 25 + Math.min(1, state.hits / Math.max(1, state.shots)) * 15, 0, 100) + EPS); }
    function finish(clear, reason) {
      if (state.result) return;
      state.phase = 'result'; state.aim = null; control.held = control.edgeOwned = false;
      state.result = { chapter: 5, mode, attemptId: context.attemptId, clear, reason, score: score(), challenge: clear && state.hp === 100,
        runScore: Math.floor(state.points * (1 + .1 * (state.rules.tier - 1))), stats: { waves: state.waves, hp: state.hp, hits: state.hits, shots: state.shots, defeated: state.defeated, bestCombo: state.bestCombo, boss: state.bossDefeated, seconds: Math.round(state.time) } };
      emit('result');
    }
    function spawn() {
      const boss = state.rules.boss && state.spawned === state.rules.count - 1, roll = random();
      const kind = boss ? 'boss' : state.wave >= 3 && state.spawned % 3 === 1 ? 'heavy' : state.wave >= 2 && roll < .48 ? 'runner' : 'raider';
      const lane = Math.floor(random() * 3), x = LANES[lane], hp = boss ? (mode === 'campaign' ? 7 : 5 + Math.floor(state.rules.tier / 2)) : kind === 'heavy' ? 3 : 1;
      state.enemies.push({ id: state.wave * 100 + state.spawned, lane, kind, x, y: -7.1, px: x, py: -7.1, hp, maxHp: hp,
        height: boss ? 3.1 : kind === 'heavy' ? 2.2 : 1.7, radius: boss ? .85 : kind === 'heavy' ? .58 : .43,
        speed: state.rules.speed * (boss ? .54 : kind === 'heavy' ? .72 : kind === 'runner' ? 1.14 : 1),
        phase: 'arrival', timer: boss ? 1 : state.rules.tell, age: 0, flash: 0, dashAt: 1.5 + random() * 1.1 });
      state.spawned++; emit('arrival', { x, y: -7.1, boss });
    }
    function fire(edge) {
      if (!control.held || state.cooldown > EPS || state.phase !== 'siege' || state.stones.length >= 8) return;
      const shot = shotForGesture({ dx: finite(edge.dx, control.dx), dy: finite(edge.dy, control.dy), duration: finite(edge.duration, state.time - control.start) });
      state.stones.push(shot); state.shots++; state.cooldown = REFILL * gear.refill; state.learned = true;
      emit('shot', { x: shot.x, y: shot.y, z: shot.z, power: shot.power });
    }
    function damage(enemy, stone, position) {
      enemy.hp--; enemy.flash = .12; stone.hit = true; state.hits++; state.combo++; state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.points += 15 + Math.min(10, state.combo) * 3;
      emit('impact', { ...position, material: enemy.kind === 'heavy' || enemy.kind === 'boss' ? 'armour' : 'cloth', kind: enemy.kind });
      if (enemy.hp <= 0) {
        state.enemies.splice(state.enemies.indexOf(enemy), 1); state.defeated++; state.points += enemy.kind === 'boss' ? 100 : 20;
        if (enemy.kind === 'boss') state.bossDefeated = true;
        emit('defeat', { x: enemy.x, y: enemy.y, z: 1, kind: enemy.kind, combo: state.combo, bonus: 0 });
      } else { enemy.y = Math.max(-7.1, enemy.y - .2); emit('hit', { x: enemy.x, y: enemy.y, kind: enemy.kind, hp: enemy.hp }); }
    }
    function moveEnemies(dt) {
      for (let i = state.enemies.length - 1; i >= 0; i--) {
        const enemy = state.enemies[i]; enemy.px = enemy.x; enemy.py = enemy.y; enemy.age += dt; enemy.flash = Math.max(0, enemy.flash - dt);
        if (enemy.phase === 'arrival' || enemy.phase === 'tell' || enemy.phase === 'windup') {
          enemy.timer = Math.max(0, enemy.timer - dt);
          if (enemy.timer > EPS) continue;
          if (enemy.phase === 'windup') {
            const damage = enemy.kind === 'boss' ? mode === 'campaign' ? 100 : 28 : enemy.kind === 'heavy' ? 18 : enemy.kind === 'runner' ? 9 : 12;
            state.hp = Math.max(0, state.hp - damage); state.escaped++; state.combo = 0; state.gateFlash = .18;
            state.enemies.splice(i, 1); emit('gatehit', { x: enemy.x, y: GATE_Y, z: .7, hp: state.hp, damage });
            if (!state.hp) { finish(false, 'The barricade gave way'); return; }
            continue;
          }
          enemy.phase = enemy.phase === 'tell' ? 'dash' : 'advance'; enemy.timer = 1.1;
        }
        if (enemy.kind === 'runner' && enemy.phase === 'advance' && enemy.age >= enemy.dashAt) { enemy.phase = 'tell'; enemy.timer = state.rules.dashTell; continue; }
        if (enemy.phase === 'dash') { enemy.timer -= dt; if (enemy.timer <= EPS) { enemy.phase = 'advance'; enemy.dashAt = enemy.age + 2.1; } }
        enemy.y += enemy.speed * (enemy.phase === 'dash' ? 1.65 : 1) * dt;
        if (enemy.y >= GATE_Y) { enemy.y = GATE_Y; enemy.phase = 'windup'; enemy.timer = state.rules.attackTell + (enemy.kind === 'boss' ? .4 : 0); }
      }
    }
    function moveStones(dt) {
      for (let i = state.stones.length - 1; i >= 0; i--) {
        const stone = state.stones[i]; stone.px = stone.x; stone.py = stone.y; stone.pz = stone.z; stone.age += dt;
        const start = { x: stone.x, y: stone.y, z: stone.z };
        integrateStone(stone, dt);
        let target = null, earliest = Infinity;
        for (const enemy of state.enemies) { const at = sweptHit(start, stone, enemy, gear.margin); if (at != null && at < earliest) { earliest = at; target = enemy; } }
        if (target) {
          damage(target, stone, { x: start.x + (stone.x - start.x) * earliest, y: start.y + (stone.y - start.y) * earliest, z: start.z + (stone.z - start.z) * earliest });
          state.stones.splice(i, 1); continue;
        }
        if (stone.z <= RADIUS && stone.vz < 0) {
          // Solve contact within the substep, reflect at the floor, then integrate its remainder.
          let lo = 0, hi = dt;
          const initial = { ...stone, ...start, vx: stone.vx * Math.exp(DRAG * dt), vy: stone.vy * Math.exp(DRAG * dt), vz: (stone.vz + GRAVITY / DRAG) * Math.exp(DRAG * dt) - GRAVITY / DRAG };
          for (let j = 0; j < 18; j++) { const mid = (lo + hi) / 2; if (integrateStone({ ...initial }, mid).z > RADIUS) lo = mid; else hi = mid; }
          Object.assign(stone, integrateStone(initial, hi)); stone.z = RADIUS;
          emit('impact', { x: stone.x, y: stone.y, z: RADIUS, material: 'ground', bounce: stone.bounces === 0 });
          if (stone.bounces === 0 && Math.abs(stone.vz) > 1) { stone.vz *= -.27; stone.vx *= .53; stone.vy *= .53; stone.bounces++; integrateStone(stone, dt - hi); }
          else { state.stones.splice(i, 1); state.combo = 0; continue; }
        }
        if (stone.age > 3 || Math.abs(stone.x) > 10 || stone.y < -9) { state.stones.splice(i, 1); state.combo = 0; }
      }
    }
    wave();
    function advance(dt) {
      if (state.result || dt <= 0) return;
      state.time += dt; state.cooldown = Math.max(0, state.cooldown - dt); state.gateFlash = Math.max(0, state.gateFlash - dt);
      if (state.phase === 'celebrate') {
        state.celebration += dt;
        if (state.fireworks < 5 && state.celebration + EPS >= state.fireworks * .42) { emit('firework', { x: [-5, 4, -1, 6, -4][state.fireworks], y: -1 - state.fireworks % 2, z: 3.4 + state.fireworks % 3 * .5 }); state.fireworks++; }
        if (state.celebration >= 2.35) finish(true, 'The gathering is safe · Para Champion!');
        return;
      }
      if (mode === 'campaign' && state.time + EPS >= LIMIT) { finish(false, 'Dawn is near · the siege ran too long'); return; }
      if (state.phase === 'between') { moveStones(dt); state.intermission = Math.max(0, state.intermission - dt); if (state.intermission <= EPS) { state.wave++; wave(); } return; }
      state.spawn -= dt;
      if (state.spawned < state.rules.count && state.spawn <= EPS && state.enemies.length < state.rules.population) { spawn(); state.spawn += state.rules.interval; }
      moveEnemies(dt);
      if (state.result) return;
      moveStones(dt);
      if (state.spawned === state.rules.count && !state.enemies.length) {
        state.waves++; state.combo = 0; state.aim = null; emit('clearwave', { wave: state.wave });
        if (mode === 'campaign' && state.wave === 5) { state.phase = 'celebrate'; state.stones.length = 0; emit('victory'); }
        else { state.phase = 'between'; state.intermission = 1.1; }
      }
    }
    return { state, gear, score,
      step(dt, snapshot = {}) {
        if (!Number.isFinite(dt) || dt <= 0 || state.result) return;
        const end = state.time + dt, edges = (snapshot.events || []).slice().sort((a, b) => finite(a.at, state.time) - finite(b.at, state.time));
        const until = at => { for (let left = at - state.time; left > EPS && !state.result; left = at - state.time) { const boundary = (Math.floor((state.time + EPS) / STEP) + 1) * STEP; advance(Math.min(left, boundary - state.time)); } };
        for (const edge of edges) {
          until(clamp(finite(edge.at, state.time), state.time, end));
          if (state.result) break;
          if (edge.type === 'press') { control.held = true; control.start = state.time; control.dx = control.dy = 0; control.edgeOwned = true; neutralAge = 0; emit('stretch'); }
          if (edge.type === 'aim') { control.dx = finite(edge.dx); control.dy = finite(edge.dy); }
          if (edge.type === 'release') { fire(edge); control.held = control.edgeOwned = false; neutralAge = 0; }
          if (edge.type === 'cancel') { control.held = control.edgeOwned = false; control.dx = control.dy = 0; neutralAge = 0; }
        }
        if (snapshot.held) { control.dx = finite(snapshot.dx, finite(snapshot.nx) * 96); control.dy = finite(snapshot.dy, finite(snapshot.ny) * 96); neutralAge = 0; }
        // A queued release may be ahead of several fixed steps after screenshot/slow-frame work.
        // Explicit pointer cancellation is immediate; abandoned queues settle after a short grace.
        if (snapshot.held === false && control.edgeOwned && !edges.length) { neutralAge += dt; if (neutralAge > .1) control.held = control.edgeOwned = false; }
        until(end);
        state.aim = control.held && state.phase === 'siege' ? trajectory({ dx: control.dx, dy: control.dy, duration: state.time - control.start }) : null;
      },
      drain: () => events.splice(0), inspect: () => JSON.parse(JSON.stringify({ ...state, gear, control, score: score() })),
    };
  }

  const C = Object.freeze({ floor: [65, 72, 93], joint: [57, 62, 84], edge: [49, 51, 75], wall: [104, 96, 119], plaster: [126, 119, 141], brick: [112, 80, 85],
    wood: [116, 77, 64], plank: [157, 109, 74], iron: [75, 81, 101], gold: [254, 200, 96], flame: [255, 233, 167], pool: [135, 111, 94], pool2: [108, 96, 94],
    indigo: [94, 100, 151], leaf: [81, 116, 106], leaf2: [111, 139, 111], pot: [137, 83, 81], red: [192, 102, 101], teal: [85, 160, 164], paper: [236, 216, 173], dark: [36, 37, 57], stone: [183, 195, 211] });
  const PEOPLE = Object.freeze({ player: { shirt: C.teal, stripe: C.paper, legs: C.indigo, hair: C.dark, skin: [200, 139, 99] }, raider: { shirt: C.red, stripe: C.red, legs: C.dark, hair: C.dark, skin: [184, 124, 94] },
    runner: { shirt: C.indigo, stripe: C.paper, legs: C.dark, hair: C.dark, skin: [180, 121, 92] }, heavy: { shirt: C.iron, stripe: C.iron, legs: C.indigo, hair: C.dark, skin: [200, 139, 99] }, boss: { shirt: C.red, stripe: C.gold, legs: C.iron, hair: C.dark, skin: [200, 139, 99] } });
  const PLANTS = [[-7.2, -.8, 4], [7.3, -1.5, 7], [-6.2, 6.4, 9], [6.2, 6.6, 2]], LANTERNS = [[-6.6, 2.4], [6.6, 2.4], [-5.7, -5.6], [5.7, -5.6]];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function plantSway(time, seed, reduced = false) { return reduced ? 0 : Math.round(Math.sin(Math.floor(time * 8 + EPS) / 8 * 1.5 + seed) * 1.2); }
  function create({ renderer: r, particles, audio, save, input: inputService, siegeUI: ui, report }) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const colors = Object.fromEntries(Object.entries(C).map(([key, c]) => [key, r.color(...c)]));
    let sim, context, bakes = 0, reported = false, entered = false, shake = 0, cancellations = 0, stretchClock = 0;
    function line(a, b, color) { const p = r.project(...a), q = r.project(...b), n = Math.max(1, Math.ceil(Math.hypot(q.sx - p.sx, q.sy - p.sy) * 1.3)); for (let i = 0; i <= n; i++) { const t = i / n; r.stamp(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, color); } }
    const localLine = (a, b, color) => line(world(...a), world(...b), color);
    const beam = (a, b, radius, c) => r.capsule(world(...a), world(...b), radius, radius, () => c, 'solid');
    const origin = (x, y, z = 0) => { const p = world(x, y, z); return { x: p[0], y: p[1], z: p[2] }; };
    function scenery() {
      // Indigo brick compound and tin-roofed verandah; the foreground fades into white.
      for (const [x0, y0, x1, y1] of [[-9, -9, 9, -8.6], [-9, -8.6, -8.6, 9]]) {
        r.box(x0, y0, -.4, x1, y1, 2.3, C.wall, 4); r.box(x0 - .07, y0 - .07, 2.3, x1 + .07, y1 + .07, 2.48, C.plaster);
      }
      r.box(-8.5, -8.5, 0, -4.7, -5.5, 3.7, C.plaster, 6); r.box(-8.8, -8.8, 3.7, -4.4, -5.2, 3.95, C.iron);
      for (let x = -8.6; x < -4.4; x += .35) line([x, -8.8, 3.96], [x, -5.2, 3.96], colors.indigo);
      r.box(-7.2, -5.46, 0, -5.9, -5.36, 2.5, C.teal); r.box(-8.2, -5.45, 1.6, -7.6, -5.35, 2.5, C.dark);
      r.box(-8.14, -5.33, 1.68, -7.67, -5.27, 2.42, C.pool); line([-7.9, -5.24, 1.68], [-7.9, -5.24, 2.42], colors.iron);
      // Separate lane pavers stop at the attacker's side of the barricade.
      for (const x of LANES) for (let y = -6.6; y < 4; y += 1.2) localLine([x - .45, y, .025], [x + .45, y, .025], colors.plaster);
      for (let x = -6.5; x <= 6.5; x += .46) {
        beam([x, 4.45, .12], [x, 4.45, 1.28 + (Math.round(x * 8) % 2) * .08], .18, C.plank);
        for (const z of [.35, .98]) r.stamp(...world(x, 4.24, z), colors.iron, 1);
      }
      for (const z of [.35, 1.02]) beam([-6.8, 4.5, z], [6.8, 4.5, z], .12, C.wood);
      for (const x of [-6.7, -2.25, 2.25, 6.7]) { beam([x, 4.45, 0], [x, 4.45, 1.65], .18, C.iron); r.sphere(...world(x, 4.45, 1.7), .21, C.gold, 'solid'); }
      for (const x of [-6.2, -1.8, 2.6]) { beam([x, 4.15, .2], [x + 3.6, 4.15, 1.2], .09, C.iron); beam([x + 1.8, 4.65, 0], [x + 1.8, 4.4, 1.1], .13, C.wood); }
      for (const [x, y] of LANTERNS) {
        beam([x, y, 0], [x, y, 2.8], .075, C.wood); beam([x, y, 2.8], [x + .5, y, 2.8], .055, C.iron);
        const p = world(x + .4, y, 2.15); r.box(p[0] - .23, p[1] - .23, p[2], p[0] + .23, p[1] + .23, p[2] + .46, C.gold);
        r.sphere(p[0], p[1], p[2] + .2, .14, C.flame, 'solid');
        for (const z of [2.11, 2.66]) { const q = world(x + .4, y, z); r.box(q[0] - .3, q[1] - .3, z, q[0] + .3, q[1] + .3, z + .08, C.iron); }
        for (let z = .3; z <= 2.8; z += .3) { const q = world(x, y, z); r.shadow(q[0], q[1], z, .16, 1, 0); }
      }
      for (const [x, y] of PLANTS) { const p = world(x, y); r.box(p[0] - .36, p[1] - .36, 0, p[0] + .36, p[1] + .36, .55, C.pot); beam([x, y, .4], [x, y, 1.5], .05, C.wood); }
      // A charpoy, woven mat, tea flask, football and the sunset kite tie the day together.
      for (const [x, y] of [[-4.7, 6], [-4.7, 7.2], [-2.6, 6], [-2.6, 7.2]]) beam([x, y, 0], [x, y, .55], .08, C.wood);
      for (let x = -4.8; x < -2.5; x += .16) beam([x, 5.95, .56], [x, 7.25, .56], .045, C.paper);
      for (let y = 5.95; y < 7.3; y += .2) localLine([-4.8, y, .62], [-2.5, y, .62], colors.wood);
      const flask = world(-5.2, 6.5); r.box(flask[0] - .16, flask[1] - .16, 0, flask[0] + .16, flask[1] + .16, .66, C.teal); r.sphere(flask[0], flask[1], .7, .16, C.paper, 'solid');
      r.sphere(...world(3.8, 6.6, .28), .28, C.paper, 'solid'); localLine([3.6, 6.6, .42], [4, 6.6, .42], colors.dark);
      for (const [a, b] of [[[3, 7.5, .1], [3.5, 7.1, .1]], [[3.5, 7.1, .1], [4, 7.5, .1]], [[4, 7.5, .1], [3.5, 7.9, .1]], [[3.5, 7.9, .1], [3, 7.5, .1]]]) localLine(a, b, colors.gold);
    }
    function burst(type, e, count, options) { particles.burst(type, origin(e.x, e.y, e.z), count, options); }
    function react(e) {
      if (e.type === 'wave') { ui.notice(e); if (e.boss) audio.play('siege-boss'); }
      if (e.type === 'arrival') burst('dust', { ...e, z: .1 }, 5);
      if (e.type === 'stretch') audio.play('siege-stretch', .4);
      if (e.type === 'shot') { audio.play('siege-shot'); burst('dust', e, 5); }
      if (e.type === 'impact') { burst('debris', e, 10); burst('sparks', e, e.material === 'armour' ? 10 : 4); burst('dust', e, 6); audio.play('siege-thud', .65); }
      if (e.type === 'hit' || e.type === 'defeat') {
        ui.notice(e); audio.haptic(e.type === 'defeat' ? 'coin' : 'tap');
        if (e.type === 'defeat') { burst('dust', e, 12); burst('coins', e, 1, { value: e.combo }); audio.play('siege-coin', .35); }
      }
      if (e.type === 'gatehit') {
        burst('debris', e, 22); burst('dust', e, 14); shake = .2; ui.notice(e); audio.play('siege-wood'); audio.haptic('tap');
        const lamp = e.x < 0 ? LANTERNS[0] : LANTERNS[1]; burst('sparks', { x: lamp[0], y: lamp[1], z: 2.3 }, 10);
      }
      if (e.type === 'clearwave') ui.notice(e);
      if (e.type === 'victory') { ui.notice(e); audio.play('siege-victory'); }
      if (e.type === 'firework') { burst('sparks', e, 36); burst('paper', e, 12); audio.play('siege-fireworks', .5); }
    }
    const scene = {
      id: 'stage5-siege', originY: 20, shadowX: .68, shadowY: -.15,
      groundColor(x, y, ix, iy) {
        const edge = Math.max(Math.abs(x), Math.abs(y)) / 9.3;
        if (edge > 1.04 || edge > .95 && r.hash(ix, iy) < (edge - .95) / .09) return 0;
        const cx = (x - y) / Math.SQRT2, cy = (x + y) / Math.SQRT2;
        let intensity = 0;
        for (const [lx, ly] of LANTERNS) intensity = Math.max(intensity, 1 - Math.hypot(cx - lx, cy - ly) / 3.2);
        const dither = BAYER[(iy & 3) * 4 + (ix & 3)] / 16;
        const base = intensity > .6 + dither * .15 ? C.pool : intensity > .15 + dither * .28 ? C.pool2 : C.floor;
        const joint = ((x + 30) % 1.6 < .045 || (y + 30) % 1.6 < .045);
        return r.ramp(joint && intensity < .3 ? C.joint : base)[r.noise(x * .4, y * .4) + dither * .25 > .8 ? 4 : 3];
      },
      bake() { bakes++; r.bake(this, scenery); },
      update(dt, input) {
        const edges = input.events.map(e => ({ ...e, at: e.simulationTime })), count = inputService?.inspect().cancellations || 0;
        if (count !== cancellations) { edges.unshift({ type: 'cancel', at: sim.state.time }); cancellations = count; }
        sim.step(dt, { held: input.held, dx: input.dx, dy: input.dy, events: edges });
        for (const e of sim.drain()) react(e);
        stretchClock += dt;
        if (sim.state.aim && stretchClock >= .24) { stretchClock %= .24; audio.play('siege-stretch', .15 + sim.state.aim.shot.power * .2); }
        shake = Math.max(0, shake - dt); ui.update(sim.state, sim.gear, dt); ui.shake(motion.matches ? 0 : shake);
        if (sim.state.result && !reported) { reported = true; report(sim.state.result); }
      },
      draw(alpha, time = sim.state.time) {
        const s = sim.state;
        for (const [x, y, seed] of PLANTS) {
          const offset = plantSway(time, seed, motion.matches) / 10;
          for (let i = 0; i < 16; i++) { const a = i * 2.4 + seed, p = world(x + Math.cos(a) * (.28 + i % 3 * .14) + offset, y + Math.sin(a) * .48, 1 + i % 4 * .22); r.sphere(...p, .18, i % 2 ? C.leaf : C.leaf2, 'solid'); }
        }
        const p = world(0, 3.35), pulling = !!s.aim;
        r.figure(p[0], p[1], -Math.PI * .75, { scale: .7, stance: .18, armR: pulling ? -1.4 : -.6, armL: -1.25 }, PEOPLE.player);
        beam([0, 3.15, 1.3], [0, 3.15, 2.08], .055, C.wood);
        for (const side of [-1, 1]) { beam([0, 3.15, 1.75], [side * .28, 3.15, 2.18], .045, C.plank); localLine([side * .28, 3.15, 2.18], [0, 3.15 + (pulling ? .55 : .03), 1.98], colors.dark); }
        for (const enemy of s.enemies) {
          const x = enemy.px + (enemy.x - enemy.px) * alpha, y = enemy.py + (enemy.y - enemy.py) * alpha, q = world(x, y);
          const scale = enemy.kind === 'boss' ? 1.1 : enemy.kind === 'heavy' ? .82 : .63;
          r.figure(q[0], q[1], Math.PI / 4, { scale, stance: enemy.phase === 'dash' ? .48 : .2, lean: enemy.phase === 'windup' ? -.2 : .1, armR: enemy.phase === 'windup' ? -2.3 : -.5, armL: -.35 }, PEOPLE[enemy.kind]);
          if (enemy.kind === 'heavy' || enemy.kind === 'boss') { r.sphere(...world(x, y, 2.55 * scale), .32 * scale, C.iron, 'solid'); beam([x - .34, y + .25, .9], [x + .34, y + .25, 1.55 * scale], .16, enemy.kind === 'boss' ? C.gold : C.plank); }
          if (enemy.flash > 0 && !motion.matches) r.ring(...world(x, y, 1.1), enemy.radius + .1, colors.flame);
        }
        for (const stone of s.stones) {
          const b = { x: stone.px + (stone.x - stone.px) * alpha, y: stone.py + (stone.y - stone.py) * alpha, z: stone.pz + (stone.z - stone.pz) * alpha };
          const shadow = groundShadow(b); r.shadow(shadow[0], shadow[1], 0, .19, 2, 0);
          r.sphere(...world(b.x, b.y, b.z), RADIUS, C.stone, 'solid');
        }
        if (s.phase === 'celebrate') for (const [x, y] of [[-2.6, 7.3], [2.5, 7.2]]) { const q = world(x, y); r.figure(q[0], q[1], -Math.PI * .75, { scale: .6, armR: -2.6, armL: -2.6 }, PEOPLE.raider); }
      },
      overlay() {
        const s = sim.state;
        for (const enemy of s.enemies) {
          const z = enemy.height + .4;
          if (enemy.maxHp > 1) { localLine([enemy.x - .65, enemy.y, z], [enemy.x + .65, enemy.y, z], colors.dark); localLine([enemy.x - .65, enemy.y, z + .04], [enemy.x - .65 + 1.3 * enemy.hp / enemy.maxHp, enemy.y, z + .04], colors.gold); }
          if (['arrival', 'tell', 'windup'].includes(enemy.phase)) { localLine([enemy.x, enemy.y, z + .2], [enemy.x, enemy.y, z + .5], colors.flame); r.stamp(...world(enemy.x, enemy.y, z + .08), colors.gold, 2); }
        }
        if (s.aim) {
          for (let i = 1; i < s.aim.points.length; i += 2) { const p = s.aim.points[i]; r.stamp(...world(p.x, p.y, p.z), colors.flame, 1); }
          const shot = s.aim.shot; r.ring(...world(shot.targetX, shot.targetY, .04), .5 * sim.gear.margin, colors.gold);
        }
        if (s.gateFlash > 0 && !motion.matches) localLine([-6.6, 4.4, 1.55], [6.6, 4.4, 1.55], colors.flame);
      },
    };
    return { id: scene.id, preview: false, scene,
      enter(value) { context = value; sim = createSimulation({ ...value, upgrades: save.get().upgrades }); cancellations = inputService?.inspect().cancellations || 0; entered = true; ui.enter(value); },
      exit() { entered = false; particles.clear(); ui.exit(); sim = context = null; },
      inspect: () => ({ id: scene.id, bakes, entered, ...sim?.inspect(), attemptId: context?.attemptId, reducedMotion: motion.matches }),
    };
  }
  PS.Siege = Object.freeze({ create, createSimulation, modifiers, difficulty, integrateStone, shotForGesture, trajectory, sweptHit, groundShadow, world, plantSway, ORIGIN, LANES, GATE_Y, STEP, LIMIT, REFILL, RADIUS, GRAVITY, DRAG });
})();
