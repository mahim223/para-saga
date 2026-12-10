(function () {
  'use strict';
  const PS = window.ParaSaga;
  const STEP = 1 / 120, LIMIT = 90, TARGET = 3, RADIUS = .55, DRAG = 1.35, THRUST = 4.4, EPS = 1e-8;
  const BANK = 6.55, REACH = 8.1;
  const DOCKS = Object.freeze([
    Object.freeze({ x: -5.15, y: .65, name: 'Tea-stall bank' }),
    Object.freeze({ x: 5.15, y: -.65, name: 'Market bank' }),
  ]);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  function modifiers(upgrades = {}) {
    const rank = v => Number.isFinite(v) ? clamp(Math.floor(v), 0, 3) : 0;
    return { margin: 1 + .05 * rank(upgrades.shared?.steadyHands), response: 5 * (1 + .06 * rank(upgrades.stages?.[2])), purse: 1 + .05 * rank(upgrades.shared?.purse) };
  }
  // Screen-relative drag is unprojected once. Its length controls thrust, its direction the rudder.
  function controls(input = {}) {
    if (!input.held) return { power: 0, heading: null, brake: false };
    const nx = Number.isFinite(input.nx) ? input.nx : 0, ny = Number.isFinite(input.ny) ? input.ny : 0;
    const power = clamp(Math.hypot(nx, ny), 0, 1);
    return { power, heading: power > .02 ? Math.atan2(2 * ny - nx, nx + 2 * ny) : null, brake: power < .08 };
  }
  function conditions(time, mode = 'campaign', phase = 0) {
    const tier = mode === 'endless' ? Math.min(8, 1 + Math.floor((time + EPS) / 20)) : 1;
    const period = mode === 'endless' ? 10 : 14, cycle = (time + phase) % period;
    const gust = cycle > period - 3 ? Math.sin((cycle - period + 3) / 3 * Math.PI) : 0;
    return { tier, current: .32 + .055 * (tier - 1), gust: gust * (mode === 'endless' ? .6 + .11 * tier : .38), warning: cycle > period - 4 && cycle <= period - 3,
      tolerance: Math.max(.76, 1 - .035 * (tier - 1)), traffic: Math.max(2.3, 6.6 - .55 * (tier - 1)) };
  }
  function distanceToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const x = ax + dx * t, y = ay + dy * t;
    return { x, y, distance: Math.hypot(px - x, py - y) };
  }

  // Seeded, DOM-free rules. The manager supplies the fixed clock, saved equipment and final receipt identity.
  function createSimulation(context = {}) {
    const mode = context.mode === 'endless' ? 'endless' : 'campaign', gear = modifiers(context.upgrades);
    let seed = (context.seed >>> 0) || 9271, serial = 0, nextTraffic = 5.5, transfer = 0, damagedTrip = false, bumpCooldown = 0;
    const events = [], phase = seed % 21 / 10;
    const boat = { x: -4.95, y: .65, px: -4.95, py: .65, vx: 0, vy: 0, heading: 0, previousHeading: 0, throttle: 0 };
    const state = { mode, time: 0, boat, hull: 3, hits: 0, delivered: 0, aboard: 0, target: 0, origin: null, moored: null, dockTime: 0,
      docking: false, dockSpeed: 1.05, dockRadius: 1.1 * gear.margin, waiting: [3, 3], combo: 0, bestCombo: 0, points: 0, cleanDocks: 0, quality: 0, trips: 0, tier: 1,
      current: .32, gust: 0, warning: false, steered: false, hazards: [], result: null };
    function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    function emit(type, detail = {}) { events.push({ type, time: state.time, x: boat.x, y: boat.y, ...detail }); }
    function spawn(kind, initial = false) {
      const direction = random() > .5 ? 1 : -1, lane = (random() > .5 ? 1 : -1) * (3.4 + random() * 2.3);
      const hazard = kind === 'log'
        ? { kind, x: -3.7 + random() * 7.4, y: initial ? -5.8 : -8.8, vx: .07, vy: .65, heading: .3, length: 1.75, radius: .23 }
        : { kind, x: initial ? 2.3 : -direction * 7.4, y: lane, vx: direction * (kind === 'cargo' ? .65 : .95), vy: -.05, heading: direction > 0 ? 0 : Math.PI, length: kind === 'cargo' ? 2.8 : 2.2, radius: kind === 'cargo' ? .44 : .32 };
      hazard.id = ++serial; hazard.px = hazard.x; hazard.py = hazard.y; state.hazards.push(hazard);
    }
    spawn('log', true); spawn('country', true);
    function score() {
      const progress = Math.min(1, state.delivered / TARGET);
      return Math.floor(clamp(progress * (60 + 25 * state.hull / 3 + 15 * (state.trips ? state.quality / state.trips : 0)), 0, 100) + EPS);
    }
    function finish(clear, reason) {
      if (state.result) return;
      state.result = { chapter: 2, mode, attemptId: context.attemptId, clear, reason, score: score(), challenge: clear && state.hits === 0,
        runScore: Math.floor(state.points * (1 + .1 * (state.tier - 1))),
        stats: { delivered: state.delivered, hull: state.hull, hits: state.hits, cleanDocks: state.cleanDocks, bestCombo: state.bestCombo, seconds: Math.round(state.time), points: state.points, tier: state.tier } };
      emit('result');
    }
    function impact(speed, nx, ny, kind) {
      if (speed <= .05 || bumpCooldown > 0) return;
      bumpCooldown = .25; state.dockTime = 0;
      const hard = speed >= 1.5;
      if (hard && state.hitCooldown <= EPS) {
        state.hull--; state.hits++; state.combo = 0; damagedTrip = true; state.hitCooldown = 1.1;
      } else if (hard) return;
      emit(hard ? 'crash' : 'bump', { speed, kind, hull: state.hull, nx, ny });
      if (state.hull === 0) finish(false, 'Three hard hull hits');
    }
    function collide() {
      for (const [axis, bound] of [['x', BANK], ['y', REACH]]) {
        if (Math.abs(boat[axis]) <= bound) continue;
        const sign = Math.sign(boat[axis]), velocity = axis === 'x' ? 'vx' : 'vy';
        const speed = Math.max(0, boat[velocity] * sign);
        boat[axis] = sign * bound; boat[velocity] = -sign * Math.max(.18, speed * .3);
        impact(speed, axis === 'x' ? -sign : 0, axis === 'y' ? -sign : 0, 'bank');
      }
      for (const h of state.hazards) {
        const hx = Math.cos(h.heading) * h.length / 2, hy = Math.sin(h.heading) * h.length / 2;
        const contact = distanceToSegment(boat.x, boat.y, h.x - hx, h.y - hy, h.x + hx, h.y + hy);
        const reach = RADIUS + h.radius;
        if (contact.distance >= reach) continue;
        const nx = contact.distance > EPS ? (boat.x - contact.x) / contact.distance : -Math.sin(h.heading);
        const ny = contact.distance > EPS ? (boat.y - contact.y) / contact.distance : Math.cos(h.heading);
        const inward = (boat.vx - h.vx) * nx + (boat.vy - h.vy) * ny;
        boat.x += nx * (reach - contact.distance + .01); boat.y += ny * (reach - contact.distance + .01);
        if (inward < 0) { boat.vx -= inward * 1.3 * nx; boat.vy -= inward * 1.3 * ny; }
        impact(Math.max(0, -inward), nx, ny, h.kind);
      }
    }
    state.hitCooldown = 0;
    function dock(dt) {
      const landing = DOCKS[state.target], distance = Math.hypot(boat.x - landing.x, boat.y - landing.y), speed = Math.hypot(boat.vx, boat.vy);
      state.docking = distance <= state.dockRadius;
      if (!state.docking || speed > state.dockSpeed || state.hitCooldown > EPS) { state.dockTime = 0; return; }
      state.dockTime += dt;
      if (state.dockTime + EPS < .55) return;
      state.dockTime = 0; state.moored = state.target; boat.vx = boat.vy = boat.throttle = 0;
      emit('dock', { dock: state.target });
      if (state.aboard && state.origin !== state.target) {
        state.delivered++; state.aboard = 0; state.trips++;
        state.quality += clamp(1 - speed / state.dockSpeed * .08 - distance / state.dockRadius * .07, .8, 1);
        if (!damagedTrip) { state.cleanDocks++; state.combo++; } else state.combo = 0;
        state.bestCombo = Math.max(state.bestCombo, state.combo); state.points += 20 + state.combo * 5;
        emit('deliver', { dock: state.target, points: 20 + state.combo * 5, combo: state.combo });
        if (mode === 'campaign' && state.delivered >= TARGET) { finish(true, 'Three neighbours safely across'); return; }
      }
      transfer = .65;
    }
    function advance(dt, command) {
      if (state.result) return;
      boat.px = boat.x; boat.py = boat.y; boat.previousHeading = boat.heading;
      state.time += dt; state.hitCooldown = Math.max(0, state.hitCooldown - dt); bumpCooldown = Math.max(0, bumpCooldown - dt);
      const weather = conditions(state.time, mode, phase);
      state.tier = weather.tier; state.current = weather.current; state.gust = weather.gust; state.warning = weather.warning;
      state.dockRadius = 1.1 * gear.margin * weather.tolerance;
      if (command.heading != null) {
        boat.heading = angle(boat.heading + angle(command.heading - boat.heading) * (1 - Math.exp(-gear.response * dt)));
        state.steered = true;
      }
      for (let i = state.hazards.length - 1; i >= 0; i--) {
        const h = state.hazards[i]; h.px = h.x; h.py = h.y;
        const gain = 1 + .065 * (state.tier - 1);
        h.x += h.vx * gain * dt; h.y += (h.vy * gain + (h.kind === 'log' ? weather.current * .6 : 0)) * dt;
        if (Math.abs(h.x) > 8.6 || h.y > 9.3) state.hazards.splice(i, 1);
      }
      nextTraffic -= dt;
      if (nextTraffic <= EPS) {
        if (state.hazards.length < 3 + state.tier) spawn(serial % 3 === 0 ? 'cargo' : serial % 2 ? 'log' : 'country');
        nextTraffic += weather.traffic;
      }
      if (state.moored != null) {
        if (transfer > 0) {
          transfer -= dt;
          if (transfer <= EPS) {
            transfer = 0;
            const bank = state.moored;
            if (mode === 'endless' || state.waiting[bank] > 0) {
              state.waiting[bank] = Math.max(0, state.waiting[bank] - 1); state.aboard = 1; state.origin = bank; state.target = 1 - bank; damagedTrip = false;
              emit('board', { dock: bank });
            }
          }
        } else if (command.power > .12 && state.aboard) { state.moored = null; emit('depart'); }
      } else {
        boat.throttle += (command.power - boat.throttle) * (1 - Math.exp(-6 * dt));
        const drag = command.brake ? 3.6 : DRAG, target = DOCKS[state.target];
        // The shallow inlet shelters a careful docking approach, but never removes the river current.
        const shelter = Math.hypot(boat.x - target.x, boat.y - target.y) < 1.6 ? .3 : 1;
        const flowX = .04 * Math.sin(state.time * .45), flowY = weather.current * shelter;
        const tx = flowX + (Math.cos(boat.heading) * THRUST * boat.throttle + weather.gust * .6) / drag;
        const ty = flowY + (Math.sin(boat.heading) * THRUST * boat.throttle + weather.gust * .35) / drag;
        const decay = Math.exp(-drag * dt), travel = (1 - decay) / drag;
        boat.x += tx * dt + (boat.vx - tx) * travel; boat.y += ty * dt + (boat.vy - ty) * travel;
        boat.vx = tx + (boat.vx - tx) * decay; boat.vy = ty + (boat.vy - ty) * decay;
        collide(); if (!state.result) dock(dt);
      }
      if (mode === 'campaign' && state.time + EPS >= LIMIT) finish(false, 'The noon ferry timed out');
    }
    return { state, gear, score,
      step(dt, input = {}) {
        if (!Number.isFinite(dt) || dt <= 0 || state.result) return;
        const command = controls(input);
        // Only a genuine quick-tap release adds the small default stroke; cancel/hold releases add nothing.
        for (const edge of input.events || []) if (edge.type === 'release' && edge.kind === 'tap' && state.moored == null) {
          boat.vx += Math.cos(boat.heading) * .55; boat.vy += Math.sin(boat.heading) * .55; state.steered = true; emit('stroke');
        }
        // Bounded substeps also make the DOM-free simulation safe to call at 60 Hz in tests.
        for (let left = dt; left > EPS && !state.result; left -= STEP) advance(Math.min(STEP, left), command);
      },
      drain: () => events.splice(0),
      inspect: () => JSON.parse(JSON.stringify({ ...state, gear, score: score(), transfer: Math.max(0, transfer) })),
    };
  }

  const C = Object.freeze({ sand: [231, 210, 164], grass: [156, 174, 104], stone: [213, 204, 173], wood: [177, 126, 69], dark: [99, 69, 48], rim: [227, 181, 106],
    water: [119, 179, 181], ripple: [160, 204, 195], rippleDark: [105, 164, 175], red: [188, 84, 55], cream: [248, 234, 191], leaf: [99, 143, 83], clay: [191, 115, 71], blue: [77, 130, 155], ink: [58, 57, 55] });
  const PEOPLE = [
    { shirt: [98, 142, 154], stripe: [237, 226, 185], legs: [68, 81, 96], hair: [51, 40, 33], skin: [187, 134, 94] },
    { shirt: [193, 100, 74], stripe: [193, 100, 74], legs: [90, 77, 96], hair: [50, 38, 32], skin: [166, 112, 78] },
    { shirt: [224, 190, 100], stripe: [224, 190, 100], legs: [72, 95, 83], hair: [58, 43, 35], skin: [202, 147, 104] },
  ];
  function create({ renderer: r, particles, audio, save, ghatUI: ui, report }) {
    let sim, context, bakes = 0, entered = false, reported = false, soundIn = 0, shake = 0;
    const motion = matchMedia('(prefers-reduced-motion: reduce)'), rings = [];
    const ink = r.color(...C.ink), pale = r.color(...C.cream), gold = r.color(228, 171, 61), green = r.color(77, 126, 92), red = r.color(...C.red);
    const ripple = r.color(...C.ripple), rippleDark = r.color(...C.rippleDark);
    const waterMarks = [];
    function line(a, b, color, dash = false) {
      const pa = r.project(...a), pb = r.project(...b), n = Math.max(1, Math.ceil(Math.hypot(pa.sx - pb.sx, pa.sy - pb.sy) * 1.4));
      for (let k = 0; k <= n; k++) { if (dash && Math.floor(k / 3) % 2) continue; const t = k / n; r.stamp(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, color); }
    }
    function bank(sign) {
      const lo = sign < 0 ? -10.7 : 7.25, hi = sign < 0 ? -7.25 : 10.7;
      r.box(lo, -7.9, 0, hi, 7.9, .35, C.sand, 1);
      // Stone steps and a wooden ghat on each opposing shore.
      const dock = DOCKS[sign < 0 ? 0 : 1], y = dock.y;
      for (let k = 0; k < 3; k++) {
        const x = sign * (7.4 + k * .45);
        r.box(x - .28, y - 1.35, .12, x + .28, y + 1.35, .3 + k * .18, C.stone, k);
      }
      const x0 = sign < 0 ? -7.6 : 6.35, x1 = sign < 0 ? -6.35 : 7.6;
      for (let yy = y - 1.5; yy < y + 1.5; yy += .38) r.box(x0, yy, .24, x1, yy + .32, .44, C.wood, Math.round(yy * 7));
      for (const x of [x0 + .1, x1 - .1]) for (const yy of [y - 1.45, y + 1.45]) {
        r.capsule([x, yy, 0], [x, yy, 1.05], .1, .085, () => C.dark, 'solid'); r.sphere(x, yy, 1.08, .13, C.rim, 'solid'); r.shadow(x, yy, .8, .17, 1, 0);
      }
      line([sign * 7.4, y - 1.4, .85], [sign * 6.5, y - 1.4, .85], pale);
      const flagX = sign * 7.85;
      r.capsule([flagX, y + 1.8, .35], [flagX, y + 1.8, 2.9], .055, .055, () => C.dark, 'solid');
      r.box(flagX, y + 1.8, 2.1, flagX + .8, y + 1.84, 2.85, sign < 0 ? C.red : C.blue, 4);
      for (let z = .5; z < 3; z += .45) r.shadow(flagX, y + 1.8, z, .18, 1, 0);
      r.tree(sign * 9, -5.7, .85, 110, sign < 0 ? 79 : 913);
      r.tree(sign * 9.5, 6.1, .45, 45, sign < 0 ? 317 : 80);
      // Jute sacks, clay water pot and the morning helper's tea flask.
      for (let k = 0; k < 3; k++) r.sphere(sign * (8.1 + k % 2 * .6), -3.2 + Math.floor(k / 2) * .5, .65, .4, C.rim, 'rough');
      r.capsule([sign * 8.8, 3.7, .4], [sign * 8.8, 3.7, .9], .3, .2, () => C.clay, 'solid');
      r.box(sign * 8.6 - .12, 2.8, .35, sign * 8.6 + .12, 3.05, 1.05, C.blue, 2);
      r.box(sign * 8.6 - .15, 2.78, 1.05, sign * 8.6 + .15, 3.07, 1.16, C.cream, 3);
      for (let yy = -7; yy <= 7; yy += .5) r.shadow(sign * 7.8, yy, .35, .55);
    }
    function boatArt(x, y, yaw, kind, time) {
      const cargo = kind === 'cargo', player = kind === 'player', length = cargo ? 3.2 : player ? 2.5 : 2.6, width = cargo ? .59 : .46;
      const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v, z) => [x + c * u - s * v, y + s * u + c * v, z];
      for (let u = -length / 2; u <= length / 2; u += .12) {
        const w = Math.max(.06, width * (1 - (u / (length / 2)) ** 2));
        r.capsule(at(u, -w, .22), at(u, w, .22), .12, .12, () => C.dark, 'solid');
        line(at(u, -w * .78, .37), at(u, w * .78, .37), Math.floor(u * 7) % 2 ? pale : r.ramp(C.wood)[3]);
        for (const side of [-1, 1]) r.sphere(...at(u, w * side, .42), .09, player ? C.rim : C.wood, 'solid');
      }
      for (const u of [-.55, .5]) line(at(u, -width, .48), at(u, width, .48), pale);
      if (cargo) for (let k = 0; k < 4; k++) r.sphere(...at((k % 2 - .5) * .65, (Math.floor(k / 2) - .5) * .5, .68), .3, C.sand, 'rough');
      else {
        const p = at(-.6, 0, .42), rowing = player && sim.state.moored == null && sim.state.boat.throttle > .08;
        r.figure(p[0], p[1], yaw, { z: .4, scale: .53, crouch: .55, stance: .06, armR: rowing ? .7 + Math.sin(time * 8) * .4 : .4, armL: .5 }, PEOPLE[0]);
        const sweep = rowing ? Math.sin(time * 8) * .35 : .2;
        line(at(-.45 + sweep, .15, 1), at(-.65 - sweep, 1.35, .08), r.ramp(C.wood)[2]);
        line(at(-.75 - sweep, 1.12, .08), at(-.58 - sweep, 1.6, .08), pale);
        if (player && sim.state.aboard) { const q = at(.55, 0, .4); r.figure(q[0], q[1], yaw + Math.PI, { z: .39, scale: .5, crouch: .65, stance: .06 }, PEOPLE[1 + sim.state.delivered % 2]); }
      }
      r.shadow(x, y, .5, width * 1.3, 1, 0);
    }
    function ringBurst(x, y) {
      if (rings.length === 8) rings.shift(); rings.push({ x, y, age: 0 });
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        particles.burst('wake', { x: x + Math.cos(a) * .5, y: y + Math.sin(a) * .5, z: .05 }, 1, { vx: Math.cos(a), vy: Math.sin(a) });
      }
    }
    function react(event) {
      const origin = { x: event.x, y: event.y, z: .1 };
      if (['dock', 'bump', 'crash', 'stroke'].includes(event.type)) { particles.burst('splash', origin, event.type === 'crash' ? 26 : 9); ringBurst(event.x, event.y); }
      if (event.type === 'dock') { audio.play('sparks', .45); audio.play('splash', .25); }
      if (event.type === 'board') { audio.play('tap', .65); audio.play('coin', .2); audio.haptic(); }
      if (event.type === 'deliver') { particles.burst('coins', { ...origin, z: 2.3 }, 1, { value: event.points }); audio.play('coin', .65); audio.haptic('coin'); }
      if (event.type === 'crash') { audio.play('debris', .9); audio.play('hold', .4); audio.haptic(); shake = .22; }
      if (event.type === 'bump') audio.play('splash', .35);
      ui.notice(event);
    }
    const scene = {
      id: 'stage2-ghat', originY: 12, shadowX: 1.05, shadowY: -.28,
      groundColor(x, y, ix, iy, i) {
        const edge = Math.max(Math.abs(x) / 11.2, Math.abs(y) / 9.3) + (r.noise(x, y) - .5) * .06;
        if (edge > 1.02 || edge > .89 && r.hash(ix, iy) < (edge - .89) / .13) return 0;
        if (Math.abs(x) < 7.25) {
          const wave = Math.sin(y * 2.8 + x * .7) + r.hash(ix, iy) * .35;
          return r.color(119 + (wave > .7 ? 9 : 0), 179 + (wave > .7 ? 7 : 0), 181 + (wave > .7 ? 4 : 0));
        }
        if (Math.abs(y) > 5 || Math.abs(x) > 9.8) { if (r.hash(ix, iy) > .6) r.markGrass(i); return r.ramp(C.grass)[r.hash(ix, iy) > .5 ? 3 : 4]; }
        return r.ramp(C.sand)[r.noise(x, y) > .6 ? 4 : 3];
      },
      bake() {
        bakes++; waterMarks.length = 0;
        r.bake(this, () => { bank(-1); bank(1); });
        for (let x = -6.8; x < 7; x += .3) for (let y = -8.4; y < 8.5; y += .48) waterMarks.push({ x, y, phase: x * .7 + y * 2.8 });
      },
      update(dt, input) {
        sim.step(dt, input); for (const event of sim.drain()) react(event);
        if (sim.state.steered) ui.learn();
        const b = sim.state.boat, speed = Math.hypot(b.vx, b.vy);
        if (sim.state.moored == null && speed > .2) particles.emitRate('wake', { x: b.x - Math.cos(b.heading) * 1.1, y: b.y - Math.sin(b.heading) * 1.1, z: .04 }, Math.min(28, speed * 10), dt, 'ferry-wake');
        soundIn -= dt;
        if (soundIn <= 0 && sim.state.moored == null && b.throttle > .08) { audio.play('hold', .1 + b.throttle * .08); audio.play('splash', .12); soundIn = .28; }
        for (let i = rings.length - 1; i >= 0; i--) { rings[i].age += dt; if (rings[i].age > .85) rings.splice(i, 1); }
        shake = Math.max(0, shake - dt); ui.update(sim.state, dt, input); ui.shake(motion.matches ? 0 : shake);
        if (sim.state.result && !reported) { reported = true; report(sim.state.result); }
      },
      draw(alpha, time) {
        const state = sim.state, waterTime = Math.floor(time * 8) / 8;
        for (const p of waterMarks) {
          const wave = Math.sin(p.phase - waterTime * (1 + state.current));
          if (wave > .88 || wave < -.97) r.stamp(p.x, p.y, .02, wave > .88 ? ripple : rippleDark, wave > .97 ? 2 : 1);
        }
        for (let bankId = 0; bankId < 2; bankId++) {
          const p = DOCKS[bankId], count = state.mode === 'endless' ? 3 : state.waiting[bankId];
          for (let k = 0; k < count; k++) r.figure(bankId ? 8.1 + k % 2 * .8 : -8.3 - k % 2 * .8, p.y - 1.4 + k * .95, bankId ? Math.PI : 0, { z: .38, scale: .7, stance: .07 }, PEOPLE[1 + k % 2]);
        }
        for (const h of state.hazards) {
          const x = h.px + (h.x - h.px) * alpha, y = h.py + (h.y - h.py) * alpha;
          if (h.kind === 'log') {
            const dx = Math.cos(h.heading) * h.length / 2, dy = Math.sin(h.heading) * h.length / 2;
            r.capsule([x - dx, y - dy, .13], [x + dx, y + dy, .13], h.radius, h.radius, () => C.dark, 'rough');
            line([x - dx, y - dy, .31], [x + dx, y + dy, .31], r.ramp(C.wood)[3]);
          } else boatArt(x, y, h.heading, h.kind, time);
        }
        const b = state.boat;
        boatArt(b.px + (b.x - b.px) * alpha, b.py + (b.y - b.py) * alpha, b.previousHeading + angle(b.heading - b.previousHeading) * alpha, 'player', time);
        for (const q of rings) if (!motion.matches) r.ring(q.x, q.y, .035, .5 + q.age * 1.8, ripple);
      },
      overlay() {
        const state = sim.state, dock = DOCKS[state.target], b = state.boat;
        r.ring(dock.x, dock.y, .07, state.dockRadius, state.docking && Math.hypot(b.vx, b.vy) <= state.dockSpeed ? green : gold);
        // A dotted approach channel and raised destination pennant stay clear of the thumb.
        line([dock.x - .6, dock.y - 1.5, .06], [dock.x + .6, dock.y - 1.5, .06], pale, true);
        const color = state.dockTime > 0 ? green : gold;
        line([dock.x, dock.y, 1.3], [dock.x, dock.y, 2.8], ink);
        line([dock.x, dock.y, 2.8], [dock.x + .65, dock.y, 2.5], color);
        line([dock.x + .65, dock.y, 2.5], [dock.x, dock.y, 2.2], color);
        if (state.hitCooldown > 0) r.ring(b.x, b.y, .1, .85, red);
        if (b.throttle > .05) line([b.x, b.y, .6], [b.x + Math.cos(b.heading) * 2, b.y + Math.sin(b.heading) * 2, .3], pale, true);
        // Downstream arrows are physical current cues, including the recovery channel at either end.
        for (const x of [-2.5, 2.5]) {
          line([x, 6.1, .06], [x, 7.2, .06], pale); line([x, 7.2, .06], [x - .25, 6.8, .06], pale); line([x, 7.2, .06], [x + .25, 6.8, .06], pale);
        }
      },
    };
    return { id: scene.id, scene, preview: false,
      enter(value) { context = value; sim = createSimulation({ ...value, upgrades: save.get().upgrades }); entered = true; ui.enter(value); },
      exit() { entered = false; particles.clear(); rings.length = waterMarks.length = 0; ui.exit(); sim = context = null; },
      inspect: () => ({ id: scene.id, bakes, entered, ...sim?.inspect(), attemptId: context?.attemptId }),
    };
  }
  PS.Ghat = Object.freeze({ create, createSimulation, modifiers, controls, conditions, DOCKS, TARGET, LIMIT });
})();
