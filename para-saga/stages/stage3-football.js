(function () {
  'use strict';
  const PS = window.ParaSaga;
  const STEP = 1 / 120, EPS = 1e-8, TARGET = 5, SHOTS = 10, LIMIT = 90;
  const FIELD = Object.freeze({ goalY: -5.8, halfGoal: 3.8, height: 2.8, post: .1, ball: .23, startY: 6.2, wallY: -.5, keeperY: -5.15 });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
  function modifiers(upgrades = {}) {
    const rank = v => clamp(Math.floor(finite(v)), 0, 3);
    return { margin: 1 + .05 * rank(upgrades.shared?.steadyHands), charge: 1 + .05 * rank(upgrades.stages?.[3]), purse: 1 + .05 * rank(upgrades.shared?.purse) };
  }
  function difficulty(shots, mode = 'campaign') {
    const round = mode === 'endless' ? Math.min(8, 1 + Math.floor(shots / 2)) : Math.min(3, 1 + Math.floor(shots / 3));
    return { round, wallCount: round < 2 ? 0 : round < 3 ? 2 : 3, wind: .28 + (round - 1) * .38,
      reaction: Math.max(.24, .48 - (round - 1) * .035), telegraph: .2, keeperSpeed: Math.min(6.8, 3.5 + round * .42), positioning: Math.min(.75, .18 + round * .07) };
  }
  // Input's release edge is its onSwipe payload: CSS path points and CSS-pixels/second velocity.
  // Initial travel sets aim; the signed bend of the whole path adds spin independently of that aim.
  function swipeShot(edge = {}, gear = modifiers()) {
    const pathPoints = edge.pathPoints || edge.path || [], first = pathPoints[0], last = pathPoints[pathPoints.length - 1];
    const dx = finite(edge.dx, first && last ? last.x - first.x : 0), dy = finite(edge.dy, first && last ? last.y - first.y : 0);
    if (edge.pointerType !== 'keyboard' && edge.kind !== 'tap' && (dy > -16 || Math.hypot(dx, dy) < 24)) return null;
    let turn = 0, length = 0;
    for (let i = 1; i < pathPoints.length; i++) {
      const x = pathPoints[i].x - pathPoints[i - 1].x, y = pathPoints[i].y - pathPoints[i - 1].y;
      length += Math.hypot(x, y);
      if (i > 1) {
        const ax = pathPoints[i - 1].x - pathPoints[i - 2].x, ay = pathPoints[i - 1].y - pathPoints[i - 2].y;
        if (Math.hypot(ax, ay) > 1 && Math.hypot(x, y) > 1) turn += Math.atan2(ax * y - ay * x, ax * x + ay * y);
      }
    }
    const duration = Math.max(0, finite(edge.duration)), useful = duration * gear.charge;
    const speed = Math.hypot(finite(edge.vx), finite(edge.vy));
    const tap = edge.kind === 'tap', power = tap ? .26 : clamp(.3 + useful * .72 + speed / 2400, .3, 1);
    const overcharge = clamp((useful - .9) / .6, 0, 1);
    const timing = clamp(1 - Math.max(0, Math.abs(useful - .48) - .22 * gear.margin) / .65, .2, 1);
    const targetX = clamp(dx / Math.max(48, -dy) * 4.6, -5.2, 5.2);
    const spin = length > 24 && length > Math.hypot(dx, dy) * 1.025 ? clamp(turn * 3.5, -7, 7) : 0;
    return { targetX, power, timing, spin, speed: 13 + power * 5, loft: 2.4 + power * 3.9 + overcharge * 3, overcharge };
  }
  function moveBall(ball, wind, dt) {
    const decay = Math.exp(-.16 * dt), travel = (1 - decay) / .16;
    const ax = finite(wind) - ball.spin * ball.vy * .065, ay = ball.spin * ball.vx * .065;
    const tx = ax / .16, ty = ay / .16;
    ball.x += tx * dt + (ball.vx - tx) * travel; ball.y += ty * dt + (ball.vy - ty) * travel;
    ball.vx = tx + (ball.vx - tx) * decay; ball.vy = ty + (ball.vy - ty) * decay;
    const dz = Math.exp(-.07 * dt), tz = -9.81 / .07;
    ball.z += tz * dt + (ball.vz - tz) * (1 - dz) / .07; ball.vz = tz + (ball.vz - tz) * dz;
    ball.spin *= Math.exp(-.3 * dt);
  }
  function sweepBox(a, b, lo, hi) {
    let near = 0, far = 1;
    for (const key of ['x', 'y', 'z']) {
      const delta = b[key] - a[key];
      if (Math.abs(delta) < EPS) { if (a[key] < lo[key] || a[key] > hi[key]) return null; continue; }
      let t0 = (lo[key] - a[key]) / delta, t1 = (hi[key] - a[key]) / delta;
      if (t0 > t1) [t0, t1] = [t1, t0];
      near = Math.max(near, t0); far = Math.min(far, t1); if (near > far) return null;
    }
    return near;
  }
  // A swept sphere against a capped upright/horizontal tube. End caps are spherical.
  function sweepTube(a, b, centre, axis, low, high, radius) {
    const keys = ['x', 'y', 'z'].filter(k => k !== axis), candidates = [];
    function roots(axes, position) {
      let aa = 0, bb = 0, cc = -radius * radius;
      for (const k of axes) { const d = b[k] - a[k], o = a[k] - position[k]; aa += d * d; bb += 2 * o * d; cc += o * o; }
      if (cc <= 0) return [0];
      const disc = bb * bb - 4 * aa * cc;
      return aa > EPS && disc >= 0 ? [(-bb - Math.sqrt(disc)) / (2 * aa)] : [];
    }
    for (const t of roots(keys, centre)) if (t >= 0 && t <= 1) {
      const along = a[axis] + (b[axis] - a[axis]) * t; if (along >= low && along <= high) candidates.push(t);
    }
    for (const end of [low, high]) for (const t of roots(['x', 'y', 'z'], { ...centre, [axis]: end })) if (t >= 0 && t <= 1) candidates.push(t);
    return candidates.length ? Math.min(...candidates) : null;
  }
  function collision(a, b, wall = [], keeper = null) {
    const f = FIELD, radius = f.ball, hits = [];
    const add = (t, kind) => { if (t != null && t >= 0 && t <= 1) hits.push({ t, kind }); };
    for (const x of [-f.halfGoal, f.halfGoal]) add(sweepTube(a, b, { x, y: f.goalY, z: 0 }, 'z', 0, f.height, radius + f.post), 'post');
    add(sweepTube(a, b, { x: 0, y: f.goalY, z: f.height }, 'x', -f.halfGoal, f.halfGoal, radius + f.post), 'post');
    for (const w of wall) {
      const from = { x: a.x - w.px, y: a.y, z: a.z }, to = { x: b.x - w.x, y: b.y, z: b.z };
      add(sweepBox(from, to, { x: -.37 - radius, y: f.wallY - .2 - radius, z: -radius }, { x: .37 + radius, y: f.wallY + .2 + radius, z: w.height + radius }), 'wall');
    }
    if (keeper) {
      const from = { x: a.x - keeper.px, y: a.y, z: a.z }, to = { x: b.x - keeper.x, y: b.y, z: b.z };
      add(sweepBox(from, to, { x: -keeper.reach - radius, y: f.keeperY - .2 - radius, z: -radius }, { x: keeper.reach + radius, y: f.keeperY + .2 + radius, z: keeper.height + radius }), 'save');
    }
    const plane = f.goalY - radius;
    if (a.y > plane && b.y <= plane) {
      const t = (plane - a.y) / (b.y - a.y), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      add(t, Math.abs(x) < f.halfGoal - radius && z >= radius - EPS && z < f.height - radius ? 'goal' : 'wide');
    }
    hits.sort((a, b) => a.t - b.t); return hits[0] || null;
  }

  function createSimulation(context = {}) {
    const mode = context.mode === 'endless' ? 'endless' : 'campaign', gear = modifiers(context.upgrades), seed = (context.seed >>> 0) || 3321;
    const events = [], phase = seed % 607 / 97;
    let cooldown = 0, flight = 0, pendingFinish = null;
    const ball = { x: 0, y: FIELD.startY, z: FIELD.ball, px: 0, py: FIELD.startY, pz: FIELD.ball, vx: 0, vy: 0, vz: 0, spin: 0 };
    const keeper = { x: 0, px: 0, target: 0, direction: 0, phase: 'watch', clock: 0, reach: .42, height: 1.65, dive: 0 };
    const state = { mode, time: 0, phase: 'aim', shots: 0, goals: 0, combo: 0, bestCombo: 0, corners: 0, points: 0, accuracy: 0, round: 1, wind: 0,
      wall: [], keeper, ball, shot: null, last: null, result: null, kicked: false, roundAge: 0, rules: difficulty(0, mode) };
    function emit(type, detail = {}) { events.push({ type, time: state.time, x: ball.x, y: ball.y, z: ball.z, ...detail }); }
    function setup() {
      const rules = state.rules = difficulty(state.shots, mode), old = state.round;
      state.round = rules.round; state.roundAge = old === state.round ? state.roundAge : 0;
      state.wind = Math.sin(phase + state.shots * 1.7) * rules.wind;
      state.wall = Array.from({ length: rules.wallCount }, (_, i) => ({ x: (i - (rules.wallCount - 1) / 2) * .88, px: 0, height: 1.62, index: i }));
      Object.assign(keeper, { x: Math.sin(phase + state.shots * 2) * rules.positioning, target: 0, direction: 0, phase: 'watch', clock: 0, reach: .42, height: 1.65, dive: 0 }); keeper.px = keeper.x;
      Object.assign(ball, { x: 0, y: FIELD.startY, z: FIELD.ball, vx: 0, vy: 0, vz: 0, spin: 0 }); ball.px = ball.x; ball.py = ball.y; ball.pz = ball.z;
      for (const w of state.wall) w.px = w.x;
      state.phase = 'aim'; flight = 0; emit('whistle', { round: state.round });
    }
    setup();
    function score() {
      const progress = Math.min(1, state.goals / TARGET), accuracy = state.shots ? state.accuracy / state.shots : 0;
      return Math.floor(clamp(progress * 60 + progress * accuracy * 25 + Math.min(1, state.bestCombo / TARGET) * 15, 0, 100) + EPS);
    }
    function finish(clear, reason) {
      if (state.result) return;
      state.phase = 'result'; state.result = { chapter: 3, mode, attemptId: context.attemptId, clear, reason, score: score(), challenge: clear && state.corners > 0,
        runScore: Math.floor(state.points * (1 + .1 * (state.round - 1))), stats: { goals: state.goals, shots: state.shots, bestCombo: state.bestCombo, corners: state.corners, points: state.points, round: state.round, seconds: Math.round(state.time) } };
      emit('result');
    }
    function resolve(kind) {
      if (state.phase !== 'flight') return;
      const goal = kind === 'goal', corner = goal && ((Math.abs(ball.x) - 2.92) / .55) ** 2 + ((ball.z - 2.13) / .48) ** 2 <= 1;
      state.last = { kind, corner, x: ball.x, y: ball.y, z: ball.z };
      if (goal) {
        state.goals++; state.combo++; state.bestCombo = Math.max(state.bestCombo, state.combo);
        if (corner) state.corners++;
        const points = 10 + Math.min(8, state.combo) * 3 + (corner ? 15 : 0); state.points += points;
        emit('goal', { corner, combo: state.combo, points, bonus: corner && state.corners === 1 ? 5 : 0 });
        ball.vx *= .12; ball.vy *= -.12; ball.vz *= .2;
      } else {
        state.combo = 0; emit(kind);
        ball.vy = Math.abs(ball.vy) * .22; ball.vx *= .3; ball.vz = Math.max(.7, ball.vz * .25);
      }
      state.phase = 'reaction'; cooldown = goal ? 1.2 : .95;
      if (mode === 'endless' && !goal) pendingFinish = { clear: state.goals >= TARGET, reason: 'Sudden death · streak ended' };
      else if (mode === 'campaign' && state.shots >= 7 && state.goals >= TARGET) pendingFinish = { clear: true, reason: 'The neighbourhood cup is yours' };
      else if (mode === 'campaign' && state.shots >= SHOTS) pendingFinish = { clear: false, reason: 'Five goals needed from ten shots' };
    }
    function kick(edge) {
      if (state.phase !== 'aim' || state.result) return false;
      const shot = swipeShot(edge, gear); if (!shot) { emit('gesture'); return false; }
      state.shot = shot; state.phase = 'flight'; state.kicked = true; state.shots++; state.accuracy += shot.timing; flight = 0;
      ball.vy = -shot.speed; ball.vx = (shot.targetX - ball.x) / ((FIELD.startY - FIELD.goalY) / shot.speed); ball.vz = shot.loft; ball.spin = shot.spin;
      keeper.phase = 'read'; keeper.clock = 0; keeper.dive = 0;
      emit('kick', { spin: shot.spin }); return true;
    }
    function groundContact(dt) {
      if (ball.z >= FIELD.ball) return;
      ball.z = FIELD.ball; ball.vz = Math.abs(ball.vz) > 1 ? Math.abs(ball.vz) * .35 : 0;
      ball.vx *= Math.exp(-2.2 * dt); ball.vy *= Math.exp(-2.2 * dt);
    }
    function advance(dt) {
      if (state.result || dt <= 0) return;
      state.time += dt; state.roundAge += dt;
      ball.px = ball.x; ball.py = ball.y; ball.pz = ball.z; keeper.px = keeper.x;
      const rules = state.rules;
      for (const w of state.wall) {
        w.px = w.x;
        w.x = (w.index - (state.wall.length - 1) / 2) * .88 + Math.sin(state.time * (.65 + rules.round * .08) + phase) * Math.min(1.25, .5 + rules.round * .12);
        w.height = 1.62 + (state.phase === 'flight' && flight > .18 && flight < .48 ? Math.sin((flight - .18) / .3 * Math.PI) * .25 : 0);
      }
      if (state.phase === 'flight') {
        flight += dt; keeper.clock += dt;
        if (keeper.phase === 'read' && keeper.clock + EPS >= rules.reaction) {
          const remaining = Math.max(.05, (FIELD.keeperY - ball.y) / ball.vy);
          keeper.target = clamp(ball.x + ball.vx * remaining + state.wind * remaining * remaining / 2, -3.35, 3.35);
          keeper.direction = Math.sign(keeper.target - keeper.x) || 1; keeper.phase = 'tell'; keeper.clock = 0; emit('keeperTell', { direction: keeper.direction });
        } else if (keeper.phase === 'tell' && keeper.clock + EPS >= rules.telegraph) { keeper.phase = 'dive'; keeper.clock = 0; emit('dive'); }
        if (keeper.phase === 'dive') {
          const delta = keeper.target - keeper.x;
          keeper.x += clamp(delta, -rules.keeperSpeed * dt, rules.keeperSpeed * dt); keeper.dive = Math.min(1, keeper.clock / .24);
          keeper.reach = .42 + keeper.dive * .45; keeper.height = 1.65 + keeper.dive * .35;
        }
        moveBall(ball, state.wind, dt); groundContact(dt);
        const hit = collision({ x: ball.px, y: ball.py, z: ball.pz }, ball, state.wall, keeper);
        if (hit) {
          ball.x = ball.px + (ball.x - ball.px) * hit.t; ball.y = ball.py + (ball.y - ball.py) * hit.t; ball.z = ball.pz + (ball.z - ball.pz) * hit.t;
          resolve(hit.kind);
        } else if (flight > 2.4 || Math.abs(ball.x) > 7 || ball.y < -8.5) resolve('wide');
      } else if (state.phase === 'reaction') {
        moveBall(ball, state.wind * .2, dt); groundContact(dt); cooldown = Math.max(0, cooldown - dt);
        if (cooldown <= EPS) { if (pendingFinish) finish(pendingFinish.clear, pendingFinish.reason); else setup(); }
      }
      if (mode === 'campaign' && state.time + EPS >= LIMIT && !state.result) finish(false, 'The afternoon whistle · time is up');
    }
    return { state, gear, kick, score,
      step(dt, actions = []) {
        if (!Number.isFinite(dt) || dt < 0 || state.result) return;
        const end = state.time + dt;
        function until(at) { for (let left = at - state.time; left > EPS && !state.result; left = at - state.time) advance(Math.min(STEP, left)); }
        // Release timestamps split a step, so display refresh never changes charge or the collision path.
        for (const edge of actions.slice().sort((a, b) => finite(a.at) - finite(b.at))) {
          until(clamp(finite(edge.at, state.time), state.time, end)); kick(edge);
        }
        until(end);
      },
      drain: () => events.splice(0),
      inspect: () => JSON.parse(JSON.stringify({ ...state, gear, score: score(), flight, cooldown })),
    };
  }

  const C = Object.freeze({ earth: [219, 185, 126], grass: [160, 168, 91], worn: [227, 199, 147], chalk: [249, 232, 185], brick: [177, 98, 66], mortar: [211, 170, 122], cap: [214, 144, 83], wood: [128, 88, 53], net: [173, 161, 125], ink: [60, 56, 49], gold: [237, 176, 59], red: [193, 85, 54], blue: [76, 128, 149] });
  const PEOPLE = [
    { shirt: [92, 138, 150], stripe: [242, 224, 174], legs: [61, 74, 87], hair: [48, 37, 30], skin: [188, 130, 89] },
    { shirt: [206, 151, 60], stripe: [206, 151, 60], legs: [77, 75, 77], hair: [45, 35, 29], skin: [172, 116, 78] },
    { shirt: [176, 78, 60], stripe: [176, 78, 60], legs: [72, 80, 86], hair: [54, 39, 30], skin: [197, 139, 96] },
    { shirt: [138, 116, 155], stripe: [235, 213, 175], legs: [76, 78, 96], hair: [48, 36, 29], skin: [164, 108, 75] },
  ];
  // The pitch is rotated within the fixed orthographic world; physics remains in metres in its own frame.
  const world = (x, y, z = 0) => [x * .9238795 + y * .3826834, -x * .3826834 + y * .9238795, z];
  const local = (x, y) => ({ x: x * .9238795 - y * .3826834, y: x * .3826834 + y * .9238795 });
  function create({ renderer: r, particles, audio, save, footballUI: ui, report }) {
    let sim, context, entered = false, reported = false, bakes = 0, shake = 0, cheer = 0, shotPreview = null;
    const motion = matchMedia('(prefers-reduced-motion: reduce)'), netRattle = { age: 2 }, trail = [];
    const ink = r.color(...C.ink), chalk = r.color(...C.chalk), gold = r.color(...C.gold), net = r.color(...C.net), red = r.color(...C.red);
    function line(a, b, color, dashed = false) {
      const p = r.project(...a), q = r.project(...b), n = Math.max(1, Math.ceil(Math.hypot(p.sx - q.sx, p.sy - q.sy) * 1.4));
      for (let i = 0; i <= n; i++) { if (dashed && Math.floor(i / 3) % 2) continue; const t = i / n; r.stamp(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, color); }
    }
    const pitchLine = (a, b, color = chalk, dashed = false) => line(world(...a), world(...b), color, dashed);
    const tube = (a, b, radius, color) => r.capsule(world(...a), world(...b), radius, radius, () => color, 'solid');
    function goalNet(wobble = 0) {
      const f = FIELD;
      for (let x = -f.halfGoal; x <= f.halfGoal + .01; x += .48) {
        pitchLine([x, f.goalY - 1.15, .06], [x, f.goalY - 1.15 - wobble, f.height], net);
        pitchLine([x, f.goalY, f.height], [x, f.goalY - 1.15 - wobble, f.height], net);
      }
      for (let z = .1; z <= f.height; z += .4) {
        pitchLine([-f.halfGoal, f.goalY - 1.15 - wobble, z], [f.halfGoal, f.goalY - 1.15 - wobble, z], net);
        for (const x of [-f.halfGoal, f.halfGoal]) pitchLine([x, f.goalY, z], [x, f.goalY - 1.15 - wobble, z], net);
      }
    }
    function scenery() {
      // Worn chalk, goalmouth and spot remain part of the static bake.
      for (const x of [-5.6, 5.6]) pitchLine([x, -6.2, .025], [x, 8.1, .025]);
      for (const y of [-6.2, 8.1]) pitchLine([-5.6, y, .025], [5.6, y, .025]);
      for (const x of [-4.6, 4.6]) pitchLine([x, -6.2, .03], [x, -.9, .03]);
      pitchLine([-4.6, -.9, .03], [4.6, -.9, .03]);
      const spot = world(0, FIELD.startY, .04); r.ring(...spot, .36, chalk);
      goalNet();
      for (const x of [-FIELD.halfGoal, FIELD.halfGoal]) {
        tube([x, FIELD.goalY, .05], [x, FIELD.goalY, FIELD.height], FIELD.post, C.chalk);
        tube([x, FIELD.goalY - 1.15, .05], [x, FIELD.goalY - 1.15, FIELD.height], .06, C.wood);
        tube([x, FIELD.goalY, FIELD.height], [x, FIELD.goalY - 1.15, FIELD.height], .065, C.chalk);
        for (let z = .2; z < FIELD.height; z += .25) r.shadow(...world(x, FIELD.goalY, z), .14, 1, 0);
      }
      tube([-FIELD.halfGoal, FIELD.goalY, FIELD.height], [FIELD.halfGoal, FIELD.goalY, FIELD.height], FIELD.post, C.chalk);
      for (let x = -3.8; x <= 3.8; x += .3) r.shadow(...world(x, FIELD.goalY, FIELD.height), .16, 1, 0);
      // A neighbourhood wall with exposed brick courses, coping and a blue side door.
      r.box(-10, -9.5, 0, 7.1, -8.9, 2, C.mortar, 8);
      for (let row = 0; row < 5; row++) for (let x = -9.9 + row % 2 * .4; x < 7; x += .84) r.box(x, -8.89, row * .37 + .06, Math.min(7, x + .74), -8.81, row * .37 + .34, C.brick, row);
      r.box(-10.1, -9.6, 2, 7.2, -8.7, 2.18, C.cap, 7);
      r.box(-10.1, -9.5, 0, -9.5, 1.6, 1.6, C.brick, 9);
      r.box(-9.48, -5.9, 0, -9.4, -4, 2.5, C.blue, 3);
      r.tree(-8.9, 2.4, .85, 125, 619); r.tree(7.2, -8.4, .72, 95, 131);
      r.box(-8.5, -.7, 0, -7.8, 0, .55, C.cap, 4); r.tree(-8.1, -.3, .33, 25, 12);
      for (let x = -9; x < 7; x += .5) for (let z = .4; z < 2.2; z += .45) r.shadow(x, -9, z, .45, 1, 0);
      const flag = world(5.65, -5.9, 0);
      r.capsule(flag, [flag[0], flag[1], 2.2], .05, .05, () => C.wood, 'solid');
      for (let z = .2; z < 2.2; z += .3) r.shadow(flag[0], flag[1], z, .12, 1, 0);
      // A tea flask and school bags beside a small touchline bench.
      r.box(6, 1.1, .65, 7.2, 4.7, .82, C.wood, 11);
      for (const y of [1.3, 4.3]) r.box(6.2, y, 0, 6.45, y + .2, .7, C.wood, 3);
      r.box(6.45, 3.8, .83, 6.7, 4.06, 1.46, C.blue, 2); r.sphere(6.58, 3.94, 1.5, .16, C.chalk, 'solid');
      for (let k = 0; k < 2; k++) r.box(6.2 + k * .65, 5.3, 0, 6.65 + k * .65, 5.9, .58, k ? C.red : C.blue, k);
    }
    function sound(kind) {
      if (kind === 'whistle') audio.play('football-whistle');
      if (kind === 'kick') audio.play('football-kick');
      if (kind === 'goal') { audio.play('football-net'); audio.play('football-crowd'); audio.play('coin', .65); }
      if (kind === 'post') audio.play('football-clang');
      if (kind === 'wall' || kind === 'save') { audio.play('dust', .7); audio.play('hold', .35); }
    }
    function react(event) {
      const p = world(event.x, event.y, event.z), origin = { x: p[0], y: p[1], z: p[2] };
      sound(event.type);
      if (event.type === 'kick') { particles.burst('dust', { ...origin, z: .08 }, 20); ui.learn(); audio.haptic(); trail.length = 0; }
      if (event.type === 'goal') {
        netRattle.age = 0; cheer = 1.2;
        particles.burst('paper', origin, event.corner ? 32 : 18); particles.burst('sparks', origin, event.corner ? 14 : 5);
        if (event.bonus) particles.burst('coins', { ...origin, z: 3 }, 1, { value: event.bonus });
        if (event.corner) shake = .2; audio.haptic('coin');
      }
      if (event.type === 'post') { particles.burst('sparks', origin, 12); shake = .2; audio.haptic(); }
      if (event.type === 'wall' || event.type === 'save') particles.burst('dust', origin, 9);
      ui.notice(event);
    }
    function onSwipe(edge) { return { ...edge, pathPoints: edge.path, at: edge.simulationTime }; }
    const scene = {
      id: 'stage3-football', originY: 14, shadowX: 1.35, shadowY: -.22,
      groundColor(x, y, ix, iy, i) {
        const edge = Math.max(Math.abs(x) / 11.3, Math.abs(y) / 10) + (r.noise(x, y) - .5) * .07;
        if (edge > 1.02 || edge > .88 && r.hash(ix, iy) < (edge - .88) / .14) return 0;
        const p = local(x, y), wear = Math.exp(-p.x * p.x / 10) * .25 + (p.y < -4 ? .2 : 0);
        const grass = r.noise(x * .65, y * .65) > .43 + wear && Math.abs(p.x) > 1.2 || edge > .87;
        if (grass && r.hash(ix, iy) > .6) r.markGrass(i);
        return r.ramp(grass ? C.grass : Math.abs(p.x) < 1.2 ? C.worn : C.earth)[r.hash(ix, iy) > .9 ? 4 : 3];
      },
      bake() { bakes++; r.bake(this, scenery); },
      update(dt, input) {
        const actions = [];
        for (const edge of input.events) if (edge.type === 'release') actions.push(onSwipe(edge));
        sim.step(dt, actions); for (const event of sim.drain()) react(event);
        shotPreview = input.held && sim.state.phase === 'aim' ? swipeShot({ ...input, pointerType: 'keyboard', kind: 'hold' }, sim.gear) : null;
        const b = sim.state.ball;
        if (sim.state.phase === 'flight' && !motion.matches) {
          const p = world(b.x, b.y, b.z);
          if (Math.abs(b.spin) > .6) particles.emitRate('sparks', { x: p[0], y: p[1], z: p[2] }, 14, dt, 'football-spin');
          if (trail.length >= 14) trail.shift(); trail.push({ x: b.x, y: b.y, z: b.z, age: 0 });
        }
        for (let i = trail.length - 1; i >= 0; i--) { trail[i].age += dt; if (trail[i].age > .16) trail.splice(i, 1); }
        shake = Math.max(0, shake - dt); cheer = Math.max(0, cheer - dt); netRattle.age += dt;
        ui.update(sim.state, sim.gear, dt, shotPreview); ui.shake(motion.matches ? 0 : shake);
        if (sim.state.result && !reported) { reported = true; report(sim.state.result); }
      },
      draw(alpha) {
        const s = sim.state, b = s.ball, k = s.keeper;
        const x = b.px + (b.x - b.px) * alpha, y = b.py + (b.y - b.py) * alpha, z = b.pz + (b.z - b.pz) * alpha;
        if (netRattle.age < .65 && !motion.matches) goalNet(Math.sin(netRattle.age * 27) * .15 * (1 - netRattle.age / .65));
        for (let i = 0; i < 5; i++) {
          const p = world(i < 3 ? -6.7 : 6.4, i < 3 ? 1.6 + i * 1.65 : -2.8 + (i - 3) * 1.6);
          r.figure(p[0], p[1], i < 3 ? -.3 : -2, { scale: .58 + i % 2 * .08, stance: .08, armR: cheer > 0 ? -2.7 : .1, armL: cheer > 0 ? -2.6 : .2 }, PEOPLE[i % 4]);
        }
        for (const w of s.wall) {
          const p = world(w.px + (w.x - w.px) * alpha, FIELD.wallY);
          r.figure(p[0], p[1], 1.2, { scale: .65, z: Math.max(0, w.height - 1.62), stance: .15, armR: .5, armL: .5 }, PEOPLE[2]);
          pitchLine([w.x - .5, FIELD.wallY, .04], [w.x + .5, FIELD.wallY, .04], red);
        }
        const keeperX = k.px + (k.x - k.px) * alpha, p = world(keeperX, FIELD.keeperY);
        if (k.phase === 'dive') {
          const sign = k.direction, torso = world(keeperX - sign * .25, FIELD.keeperY, 1.05 + k.dive * .25), head = world(keeperX + sign * .2, FIELD.keeperY, 1.72);
          r.capsule(torso, head, .23, .17, () => PEOPLE[1].shirt, 'solid'); r.sphere(...head, .19, PEOPLE[1].skin, 'solid');
          for (const side of [-1, 1]) {
            tube([keeperX - sign * .25, FIELD.keeperY + side * .13, 1.1], [keeperX - sign * .75, FIELD.keeperY + side * .23, .5], .12, PEOPLE[1].legs);
            tube([keeperX, FIELD.keeperY + side * .18, 1.45], [keeperX + sign * .75, FIELD.keeperY + side * .18, 1.7 + side * .22], .095, PEOPLE[1].shirt);
            r.sphere(...world(keeperX + sign * .75, FIELD.keeperY + side * .18, 1.7 + side * .22), .14, C.chalk, 'solid');
          }
          r.shadow(p[0], p[1], .9, .7, 1, 0);
        } else r.figure(p[0], p[1], 1.2, { scale: .67, crouch: k.phase === 'tell' ? .8 : .2, stance: .3, lean: k.phase === 'tell' ? k.direction * .25 : 0, armR: -.5, armL: -.5 }, PEOPLE[1]);
        const player = world(-.65, FIELD.startY + .6);
        r.figure(player[0], player[1], -1.95, { scale: .76, stance: s.phase === 'flight' && b.y > 4 ? .55 : .12, armR: .5, armL: -.2 }, PEOPLE[0]);
        // This contact shadow uses the SAME interpolated x/y as the ball and zero projection height.
        // Passing altitude here would shift it with the sun and hide the ball's true ground position.
        r.shadow(...world(x, y, 0), FIELD.ball * .95, 2, 0);
        if (!motion.matches) for (const t of trail) r.stamp(...world(t.x, t.y, t.z), t.age < .06 ? gold : chalk);
        r.sphere(...world(x, y, z), FIELD.ball, C.chalk, 'solid');
        const patch = world(x + .06, y + .07, z + .11); r.stamp(...patch, ink, 2);
        // Corner pennant doubles as an honest wind instrument, with a static shape in still air.
        const wind = s.wind, fx = 5.65, fy = -5.9, sign = wind < 0 ? -1 : 1;
        for (let h = 0; h < .55; h += .07) pitchLine([fx, fy, 2.15 - h], [fx + sign * (.65 - h * .65), fy + Math.abs(wind) * .2, 2.15 - h], gold);
      },
      overlay() {
        const s = sim.state;
        for (const x of [-2.92, 2.92]) {
          for (let a = 0; a < Math.PI * 2; a += .12) {
            const z = 2.13 + Math.sin(a) * .36;
            r.stamp(...world(x + Math.cos(a) * .4, FIELD.goalY + .04, z), gold);
          }
        }
        if (s.keeper.phase === 'tell') {
          const k = s.keeper, x = k.x + k.direction * .9;
          pitchLine([k.x, FIELD.keeperY + .2, 2.25], [x, FIELD.keeperY + .2, 2.25], red);
          pitchLine([x, FIELD.keeperY + .2, 2.25], [x - k.direction * .25, FIELD.keeperY + .2, 2.5], red);
        }
        if (s.phase === 'aim') {
          const shot = shotPreview || swipeShot({ kind: 'tap' }, sim.gear), preview = { x: 0, y: FIELD.startY, z: FIELD.ball, vx: shot.targetX / (12 / shot.speed), vy: -shot.speed, vz: shot.loft, spin: shot.spin };
          for (let i = 0; i < 28; i++) { moveBall(preview, s.wind, .025); preview.z = Math.max(FIELD.ball, preview.z); if (i % 2 === 0) r.stamp(...world(preview.x, preview.y, preview.z), shot.overcharge > .1 ? red : gold); }
          // Two closing ticks make charge legible above the contact and away from the thumb.
          const gap = shotPreview ? Math.max(.05, (1 - shot.timing) * .8) : .55;
          for (const sign of [-1, 1]) pitchLine([sign * gap, 3.8, .5], [sign * gap, 3.8, 1.2], gold);
        }
      },
    };
    return { id: scene.id, scene, preview: false,
      enter(value) { context = value; sim = createSimulation({ ...value, upgrades: save.get().upgrades }); entered = true; ui.enter(value); },
      exit() { entered = false; particles.clear(); trail.length = 0; ui.exit(); sim = context = shotPreview = null; },
      inspect: () => ({ id: scene.id, entered, bakes, ...sim?.inspect(), attemptId: context?.attemptId }),
    };
  }
  PS.Football = Object.freeze({ create, createSimulation, modifiers, difficulty, swipeShot, moveBall, collision, world, FIELD, TARGET, SHOTS, LIMIT });
})();
