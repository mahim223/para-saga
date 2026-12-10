(function () {
  'use strict';
  const PS = window.ParaSaga;
  const RECIPES = Object.freeze({
    black: Object.freeze({ name: 'Black Tea', heat: 1.65, window: 1.35, mark: 'B' }),
    milk: Object.freeze({ name: 'Milk Tea', heat: 2.15, window: 1.4, mark: 'M' }),
    singara: Object.freeze({ name: 'Hot Singara', heat: 1.1, window: 1.8, mark: 'S' }),
  });
  const ITEMS = Object.keys(RECIPES), TARGET = 10, LIMIT = 75, EPS = 1e-8;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function modifiers(upgrades = {}) {
    const rank = v => clamp(Math.floor(Number(v) || 0), 0, 3);
    // These are the existing shop IDs and advertised benefits. Patience and brew speed are not sold.
    return { margin: 1 + .05 * rank(upgrades.shared?.steadyHands), overshoot: .14 * (1 - .08 * rank(upgrades.stages?.[1])), purse: 1 + .05 * rank(upgrades.shared?.purse) };
  }

  // Pure, seeded rules: no DOM, renderer, storage, audio, or wall-clock reads.
  function createSimulation(context = {}) {
    const mode = context.mode === 'endless' ? 'endless' : 'campaign', gear = modifiers(context.upgrades);
    let seed = (context.seed >>> 0) || 721, serial = 0, nextArrival = 4.8;
    const events = [], stations = Object.fromEntries(ITEMS.map(id => [id, { phase: 'idle', elapsed: 0, accuracy: 0 }]));
    const state = { mode, time: 0, served: 0, missed: 0, overboils: 0, combo: 0, bestCombo: 0, points: 0, accuracy: 0, collected: 0, selected: null, customers: [], stations, result: null, tier: 1 };
    function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    function emit(type, data = {}) { events.push({ type, time: state.time, ...data }); }
    function spawn() {
      serial++;
      const item = serial <= 3 ? ITEMS[serial - 1] : ITEMS[Math.floor(random() * ITEMS.length)];
      const vip = mode === 'endless' && serial % 5 === 0;
      const order = [item];
      if (mode === 'endless' && serial % 3 === 0) order.push(ITEMS[(ITEMS.indexOf(item) + 1) % 3]);
      if (mode === 'endless' && state.tier >= 4 && vip) order.push(item);
      const patience = mode === 'campaign' ? serial === 1 ? 30 : 23 : Math.max(8, (vip ? 14 : 22) / (1 + .08 * (state.tier - 1)) + (order.length - 1) * 3);
      const customer = { id: serial, order, original: order.slice(), patience, remaining: patience, arriveIn: .7, vip, look: serial % 4 };
      state.customers.push(customer); emit('arrival', { customer: serial });
    }
    spawn();
    function score() {
      const progress = Math.min(1, state.served / TARGET), quality = state.collected ? state.accuracy / state.collected : 0;
      return Math.floor(clamp(progress * 60 + quality * 25 * progress + Math.min(1, state.bestCombo / TARGET) * 15, 0, 100) + EPS);
    }
    function finish(clear, reason) {
      if (state.result) return;
      state.result = { chapter: 1, mode, attemptId: context.attemptId, clear, score: score(), challenge: clear && state.missed === 0 && state.overboils === 0, runScore: Math.floor(state.points * (1 + .1 * Math.min(7, state.tier - 1))), reason,
        stats: { served: state.served, missed: state.missed, overboils: state.overboils, bestCombo: state.bestCombo, seconds: Math.round(state.time), points: state.points } };
      emit('result');
    }
    function advance(dt) {
      if (state.result || dt <= 0) return;
      state.time += dt;
      state.tier = mode === 'endless' ? Math.min(8, 1 + Math.floor((state.time + EPS) / 22)) : 1;
      for (const id of ITEMS) {
        const station = stations[id], recipe = RECIPES[id];
        if (station.phase === 'heating' || station.phase === 'ready') {
          station.elapsed += dt;
          if (station.phase === 'heating' && station.elapsed + EPS >= recipe.heat) { station.phase = 'ready'; emit('ready', { item: id }); }
          if (station.elapsed + EPS >= recipe.heat + recipe.window * gear.margin - gear.overshoot) {
            station.phase = 'cooling'; station.elapsed = 0; state.overboils++; state.combo = 0;
            emit('overboil', { item: id });
          }
        } else if (station.phase === 'cooling') {
          station.elapsed += dt;
          if (station.elapsed + EPS >= 1.35) { station.phase = 'idle'; station.elapsed = 0; }
        }
      }
      for (let i = state.customers.length - 1; i >= 0; i--) {
        const c = state.customers[i], walking = Math.min(dt, c.arriveIn);
        c.arriveIn = Math.max(0, c.arriveIn - dt); c.remaining -= dt - walking;
        if (c.remaining <= EPS) {
          state.customers.splice(i, 1); state.missed++; state.combo = 0; emit('miss', { customer: c.id });
          if (state.missed >= 3) { finish(false, 'Three neighbours left unhappy'); return; }
        }
      }
      nextArrival -= dt;
      if (nextArrival <= EPS && state.customers.length < 3 && (mode === 'endless' || state.served + state.customers.length < TARGET)) {
        spawn(); nextArrival = mode === 'endless' ? Math.max(2.3, 4.5 / (1 + .12 * (state.tier - 1))) : 4.8;
      }
      if (mode === 'campaign' && state.time + EPS >= LIMIT) finish(false, 'Morning rush timed out');
    }
    function act(action) {
      if (state.result) return false;
      const id = action.item, station = stations[id];
      if (action.type === 'station' && station) {
        if (station.phase === 'idle') {
          station.phase = 'heating'; station.elapsed = 0; emit('brew', { item: id }); return true;
        }
        if (station.phase === 'ready') {
          const recipe = RECIPES[id], span = recipe.window * gear.margin;
          station.accuracy = clamp(1 - Math.abs((station.elapsed + gear.overshoot - recipe.heat) / span - .4) * .6, .65, 1);
          station.phase = 'stock'; state.selected = id; state.collected++; state.accuracy += station.accuracy;
          emit('collect', { item: id }); return true;
        }
        if (station.phase === 'stock') { state.selected = id; return true; }
        emit('early', { item: id, cooling: station.phase === 'cooling' });
      }
      if (action.type === 'serve') {
        const item = action.item || state.selected, source = stations[item];
        const customer = state.customers.find(c => c.id === action.customer);
        if (!customer || customer.arriveIn > EPS || !source || source.phase !== 'stock') return false;
        const index = customer.order.indexOf(item);
        if (index < 0) { emit('wrong', { item, customer: customer.id }); return false; }
        customer.order.splice(index, 1); source.phase = 'idle'; source.elapsed = 0; state.selected = null;
        const complete = customer.order.length === 0;
        if (complete) {
          state.served++; state.combo++; state.bestCombo = Math.max(state.bestCombo, state.combo);
          state.customers.splice(state.customers.indexOf(customer), 1);
        }
        const points = 10 + Math.min(5, Math.floor(state.combo / 3)) + (customer.vip ? 5 : 0);
        state.points += points; emit('serve', { item, customer: customer.id, points, combo: state.combo, complete });
        if (mode === 'campaign' && state.served >= TARGET) finish(true, 'Ten happy neighbours');
        return true;
      }
      return false;
    }
    return {
      state, gear, act, score,
      step(dt, actions = []) {
        if (!Number.isFinite(dt) || dt < 0 || state.result) return;
        const end = state.time + dt;
        // Grade each edge at its simulation timestamp, including edges between display frames.
        for (const action of actions.slice().sort((a, b) => (a.at || 0) - (b.at || 0))) {
          const at = clamp(Number.isFinite(action.at) ? action.at : state.time, state.time, end);
          advance(at - state.time); act(action);
        }
        advance(end - state.time);
      },
      drain() { return events.splice(0); },
      inspect: () => JSON.parse(JSON.stringify({ ...state, gear, score: score() })),
    };
  }

  const C = Object.freeze({ earth: [221, 199, 155], lane: [200, 184, 154], grass: [144, 155, 99], wall: [239, 213, 166], red: [183, 79, 55], cream: [251, 231, 183], wood: [164, 112, 66], darkWood: [102, 68, 45], metal: [172, 185, 177], ink: [59, 53, 51], clay: [186, 105, 65], tea: [112, 57, 32], milk: [218, 165, 92], pastry: [226, 160, 65], glass: [172, 200, 177] });
  const PEOPLE = [
    { shirt: [96, 139, 149], stripe: [238, 224, 183], legs: [66, 76, 87], hair: [52, 41, 34], skin: [185, 132, 93] },
    { shirt: [178, 88, 72], stripe: [178, 88, 72], legs: [83, 72, 91], hair: [49, 39, 34], skin: [163, 110, 77] },
    { shirt: [211, 177, 95], stripe: [211, 177, 95], legs: [76, 91, 82], hair: [67, 50, 39], skin: [202, 146, 104] },
    { shirt: [138, 119, 162], stripe: [230, 212, 183], legs: [75, 79, 98], hair: [48, 39, 34], skin: [175, 121, 84] },
  ];
  const SOURCES = Object.freeze({ black: { x: -3.9, y: -.8, z: 2.1 }, milk: { x: -.8, y: -.8, z: 1.7 }, singara: { x: 2, y: -.8, z: 1.5 } });
  const CUSTOMER_SPOTS = Object.freeze([{ x: -2.8, y: 4.7 }, { x: 2.1, y: 3.2 }, { x: 6.9, y: 1.7 }]);
  function create({ renderer: r, particles, audio, save, hud, teaUI: ui, report }) {
    let sim, context, bakes = 0, entered = false, reported = false, drag = null, shake = 0, simmer = 0;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const ink = r.color(...C.ink), gold = r.color(226, 167, 57), white = r.color(255, 249, 229), green = r.color(86, 125, 79), danger = r.color(183, 79, 55);
    function line(a, b, color) {
      const pa = r.project(...a), pb = r.project(...b), n = Math.max(1, Math.ceil(Math.hypot(pa.sx - pb.sx, pa.sy - pb.sy) * 1.4));
      for (let k = 0; k <= n; k++) { const t = k / n; r.stamp(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, color); }
    }
    function cup(x, y, z, item = 'black') {
      r.capsule([x, y, z], [x, y, z + .36], .18, .23, () => C.cream, 'solid');
      r.sphere(x, y, z + .37, .16, item === 'milk' ? C.milk : C.tea, 'solid');
      r.capsule([x + .2, y, z + .12], [x + .27, y, z + .27], .075, .075, () => C.cream, 'solid');
    }
    function kettle() {
      r.sphere(-3.9, -.8, 2.04, .57, C.metal, 'solid');
      r.capsule([-3.9, -.8, 2.4], [-3.9, -.8, 2.55], .32, .24, () => C.metal, 'solid');
      r.sphere(-3.9, -.8, 2.64, .12, C.ink, 'solid');
      r.capsule([-3.45, -.8, 2.02], [-2.92, -.8, 2.48], .15, .09, () => C.metal, 'solid');
      for (let a = 0; a <= Math.PI; a += .08) r.stamp(-3.9 + Math.cos(a) * .5, -.83, 2.39 + Math.sin(a) * .5, ink, 2);
    }
    function stall() {
      r.box(-8.7, -6.4, 0, 3.8, -5.9, 3.25, C.wall, 1);
      r.box(-8.9, -6.6, 3.25, 4, -5.7, 3.45, C.clay, 2);
      r.box(-7.4, -5.87, .5, -5.5, -5.65, 2.7, C.darkWood, 3);
      for (let x = -7.3; x <= -5.5; x += .3) line([x, -5.6, .6], [x, -5.6, 2.6], r.ramp(C.wood)[2]);
      r.box(-5.4, -1.8, 0, 3.3, -.1, 1.15, C.wood, 4);
      r.box(-5.55, -1.95, 1.15, 3.5, .05, 1.32, C.darkWood, 5);
      for (let x = -5.2; x < 3.5; x += .82) r.box(x, -1.9, 1.32, x + .77, .08, 1.4, C.wood, 7);
      for (const x of [-5.4, 3.3]) {
        r.box(x, -2.3, 0, x + .14, -2.15, 4.2, C.darkWood, 8);
        for (let z = .4; z <= 4; z += .5) r.shadow(x, -2.2, z, .2, 1, 0);
      }
      // The narrow striped canopy leaves the worktop and kettle fully visible.
      for (let k = 0; k < 12; k++) {
        const x = -5.7 + k * .8;
        r.box(x, -5.8, 4.12, x + .76, -2.2, 4.24, k % 2 ? C.cream : C.red, 10);
        r.box(x, -2.3, 3.86, x + .76, -2.17, 4.2, k % 2 ? C.cream : C.red, 11);
        r.shadow(x, -3.5, 4.2, .7);
      }
      // Clay chula: a dark opening and a tight core of hot coals, without bloom.
      r.capsule([-3.9, -.8, 1.4], [-3.9, -.8, 1.67], .65, .57, () => C.clay, 'rough');
      r.box(-4.25, -.17, 1.39, -3.55, -.12, 1.65, C.ink, 12);
      for (let k = 0; k < 7; k++) r.stamp(-4.18 + k * .1, -.1, 1.45 + k % 2 * .07, r.color(239, 128 + k * 7, 48), 2);
      kettle();
      // Milk pan and triangular singara on a metal tray.
      r.capsule([-.8, -.8, 1.42], [-.8, -.8, 1.63], .43, .48, () => C.metal, 'solid');
      r.sphere(-.8, -.8, 1.69, .36, C.milk, 'solid');
      r.box(1, -1.3, 1.42, 2.9, -.2, 1.49, C.metal, 13);
      for (const [x, y] of [[1.4, -.8], [2.1, -.8], [2.5, -.65]]) pastry(x, y, 1.5);
      // Cup rack and glass jars with biscuits and bright glass rims.
      r.box(-4.8, -5.4, 1.4, -1.3, -4.9, 1.55, C.darkWood, 14);
      r.box(-4.8, -5.4, 2.15, -1.3, -4.9, 2.3, C.wood, 15);
      for (let x = -4.55; x < -1.4; x += .6) { cup(x, -5.1, 1.56); cup(x, -5.1, 2.31); }
      for (const x of [.2, 1.4, 2.6]) {
        r.box(x - .38, -4.4, 1.35, x + .38, -3.65, 2.25, C.glass, 16);
        for (let z = 1.45; z < 2.1; z += .19) r.capsule([x - .2, -3.6, z], [x + .19, -3.6, z], .09, .09, () => C.pastry, 'solid');
        line([x - .3, -3.57, 1.5], [x - .3, -3.57, 2.12], white);
        r.box(x - .43, -4.45, 2.25, x + .43, -3.62, 2.36, C.red, 17);
      }
      r.box(-8.1, .1, .7, -6.9, 5.1, .85, C.wood, 18);
      r.box(-8.2, .1, .95, -8.02, 5.1, 1.65, C.darkWood, 19);
      for (const y of [.4, 4.6]) for (const x of [-7.9, -7.1]) r.box(x, y, 0, x + .15, y + .15, .7, C.darkWood, 20);
      for (let y = .3; y < 5.2; y += .5) r.shadow(-7.5, y, 1.1, .6);
      r.tree(-9, -1.4, 1.15, 210, 57);
      r.box(7.4, -5.4, 0, 8.3, -4.5, .65, C.clay, 21); r.tree(7.85, -4.95, .36, 34, 721);
      for (let x = -8.5; x < 4; x += .6) for (let z = .5; z < 3.4; z += .6) r.shadow(x, -6, z, .6);
      for (let x = -5; x < 3.5; x += .5) r.shadow(x, -.6, 1.2, .6);
    }
    function pastry(x, y, z) {
      for (let h = 0; h <= .48; h += .06) r.capsule([x - (.3 - h * .55), y, z + h], [x + (.3 - h * .55), y, z + h], .08, .08, () => C.pastry, 'solid');
    }
    // Camera-facing order icons use the adapter, with a fixed overlay depth after world edges.
    function pixel(x, y, color, depth) {
      const lift = r.project(0, 0, depth).sy - r.project(0, 0, 0).sy, p = r.unproject(x, y - lift);
      r.stamp(p.x, p.y, depth, color);
    }
    function rect(x, y, w, h, color, depth = 22) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixel(x + i, y + j, color, depth); }
    function icon(item, x, y) {
      if (item === 'singara') {
        for (let h = 0; h < 8; h++) rect(x + 4 - Math.floor(h / 2), y + h, 1 + 2 * Math.floor(h / 2), 1, h === 7 ? ink : gold);
      } else {
        rect(x, y + 1, 8, 7, ink, 23); rect(x + 1, y + 2, 6, 5, white, 24);
        rect(x + 1, y + 2, 6, 3, r.color(...(item === 'milk' ? C.milk : C.tea)), 25); rect(x + 8, y + 2, 2, 4, ink, 23);
      }
    }
    function worldHit(event) {
      const canvas = document.getElementById('c').getBoundingClientRect(), scale = canvas.width / 360;
      let nearest = null, distance = Infinity;
      for (const [id, p] of Object.entries(SOURCES)) {
        const s = r.project(p.x, p.y, p.z);
        const d = Math.hypot(s.sx - event.x, s.sy - event.y) * scale;
        if (d <= 24 && d < distance) { distance = d; nearest = { type: 'station', item: id }; }
      }
      if (nearest) return nearest;
      for (let i = 0; i < sim.state.customers.length; i++) {
        const p = CUSTOMER_SPOTS[i], s = r.project(p.x, p.y, 1.5);
        if (Math.abs(s.sx - event.x) * scale <= 24 && Math.abs(s.sy - event.y) * scale <= 26) return { type: 'serve', customer: sim.state.customers[i].id };
      }
      return null;
    }
    function hit(event) { return ui.hit(event) || worldHit(event); }
    function keyboard(event) {
      const focused = ui.keyboardTarget();
      if (focused) return focused;
      const customers = sim.state.customers;
      const index = clamp(Math.round((event.dx || 0) / 42) + 1, 0, 2);
      const customer = customers[(event.dy || 0) > 20 ? Math.min(index, customers.length - 1) : 0];
      if ((event.dy || 0) < -20 || Math.abs(event.dx || 0) > 20 && (event.dy || 0) <= 20) return { type: 'station', item: ITEMS[index] };
      const needed = customer?.order[0] || 'black', selected = sim.state.selected;
      return selected && customer?.order.includes(selected) ? { type: 'serve', item: selected, customer: customer.id } : { type: 'station', item: needed };
    }
    function react(event) {
      const origin = SOURCES[event.item] || { x: 0, y: 3, z: .1 };
      if (event.type === 'brew') { audio.play('hold', .35); simmer = .25; ui.learn(); }
      if (event.type === 'ready') { audio.play('sparks', .55); particles.burst('steam', origin, 8); }
      if (event.type === 'collect') { audio.play('tap', .5); particles.burst('steam', { ...origin, z: 2.2 }, 12); }
      if (event.type === 'arrival') particles.burst('dust', { x: 7, y: 3, z: .08 }, 5);
      if (event.type === 'serve') {
        particles.burst('steam', { x: 0, y: 3, z: 1.8 }, 6);
        particles.burst('coins', { x: 0, y: 3, z: 3 }, 1, { value: event.points });
        audio.play('tap', .8); audio.play('coin', .4); audio.haptic(event.combo % 3 === 0 ? 'coin' : 'tap');
      }
      if (event.type === 'overboil') {
        particles.burst('steam', origin, 25); particles.burst('splash', origin, 12); audio.play('steam', 1); shake = .22;
      }
      if (['miss', 'wrong'].includes(event.type)) audio.play('dust', .4);
      ui.notice(event);
    }
    const scene = {
      id: 'stage1-tea', originY: 16, shadowX: 1.25, shadowY: -.25,
      groundColor(x, y, ix, iy, i) {
        const edge = Math.max(Math.abs(x) / 11, Math.abs(y) / 8.7) + (r.noise(x, y) - .5) * .08;
        if (edge > 1.02 || edge > .88 && r.hash(ix, iy) < (edge - .88) / .14) return 0;
        if (edge > .85 || x < -8.5 && y > -2) { if (r.hash(ix, iy) > .3) r.markGrass(i); return r.ramp(C.grass)[r.hash(ix, iy) > .55 ? 3 : 2]; }
        const joint = (x + 30) % 1.65 < .045 || (y + 30) % 1.65 < .045;
        return r.ramp(y > 1 ? C.lane : C.earth)[joint ? 2 : r.noise(x * .7, y * .7) > .68 ? 4 : 3];
      },
      bake() { bakes++; r.bake(this, stall); },
      update(dt, input) {
        const actions = [];
        for (const event of input.events) {
          if (event.type === 'press') drag = event.pointerType === 'keyboard' ? null : hit(event);
          if (event.type !== 'release') continue;
          const target = event.pointerType === 'keyboard' ? keyboard(event) : hit(event);
          const at = event.simulationTime;
          if (drag?.type === 'station' && target?.type === 'serve') {
            actions.push({ type: 'station', item: drag.item, at }, { ...target, item: drag.item, at });
          } else if (target && (event.kind === 'tap' || event.pointerType === 'keyboard' || target.type === drag?.type && target.item === drag?.item)) actions.push({ ...target, at });
          drag = null;
        }
        // A queued press may be consumed one step before its release even after the browser's
        // active pointer has ended. Retain the source until that edge; a fresh press replaces it.
        sim.step(dt, actions);
        for (const event of sim.drain()) react(event);
        let heating = false;
        for (const id of ITEMS) {
          const s = sim.state.stations[id];
          if (s.phase === 'heating' || s.phase === 'ready') { heating = true; particles.emitRate('steam', SOURCES[id], s.phase === 'ready' ? 10 : 4, dt, 'tea-' + id); }
        }
        simmer -= dt;
        if (heating && simmer <= 0) { audio.play('steam', .12); simmer = .35; }
        shake = Math.max(0, shake - dt);
        ui.update(sim.state, sim.gear, dt, input.held && drag?.type === 'station' ? { item: drag.item, x: input.x, y: input.y } : null);
        ui.shake(motion.matches ? 0 : shake);
        if (sim.state.result && !reported) { reported = true; report(sim.state.result); }
      },
      draw(alpha, time) {
        const state = sim.state;
        r.figure(-1.2, -3.4, 1.4, { stance: .1, armR: state.selected ? 1 : .3 }, PEOPLE[2]);
        for (let i = 0; i < state.customers.length; i++) {
          const c = state.customers[i], p = CUSTOMER_SPOTS[i], walk = c.arriveIn / .7;
          r.figure(p.x + walk * 5, p.y - walk, -1.7, { scale: .88, stance: walk > 0 ? .12 + Math.abs(Math.sin(time * 12)) * .15 : .1, armR: c.vip ? .5 : .1 }, PEOPLE[c.look]);
        }
        for (const id of ITEMS) if (state.stations[id].phase === 'stock') {
          const p = SOURCES[id]; if (id === 'singara') pastry(p.x, p.y + .8, 1.5); else cup(p.x, p.y + .85, 1.4, id);
        }
        const step = motion.matches ? 0 : Math.floor(time * 8);
        if (!motion.matches && heatingNow()) for (let k = 0; k < 5; k++) r.stamp(-4.15 + k * .12, -.09, 1.47 + (step + k) % 2 * .07, r.color(244, 160 + k * 9, 66));
      },
      overlay() {
        const state = sim.state;
        for (let i = 0; i < state.customers.length; i++) {
          const c = state.customers[i], p = CUSTOMER_SPOTS[i], s = r.project(p.x + c.arriveIn / .7 * 5, p.y - c.arriveIn / .7, 2.85);
          const x = Math.round(s.sx) - 17, y = Math.round(s.sy) - 22;
          rect(x, y, 36, 19, c.vip ? gold : ink, 20); rect(x + 1, y + 1, 34, 16, white, 21);
          for (let n = 0; n < c.order.length; n++) icon(c.order[n], x + 3 + n * 10, y + 3);
          rect(x + 2, y + 14, 32, 2, r.color(217, 208, 186));
          rect(x + 2, y + 14, Math.ceil(c.remaining / c.patience * 32), 2, c.remaining / c.patience < .3 ? danger : green, 23);
        }
        for (const id of ITEMS) {
          const s = state.stations[id], p = SOURCES[id];
          if (s.phase === 'ready' || state.selected === id) r.ring(p.x, p.y, 1.45, .75, s.phase === 'ready' ? green : gold);
        }
      },
    };
    function heatingNow() { return ITEMS.some(id => ['heating', 'ready'].includes(sim.state.stations[id].phase)); }
    return { id: scene.id, scene, preview: false,
      enter(value) { context = value; sim = createSimulation({ ...context, upgrades: save.get().upgrades }); entered = true; ui.enter(context); },
      exit() { entered = false; drag = null; particles.clear(); ui.exit(); sim = null; context = null; },
      inspect: () => ({ id: scene.id, bakes, entered, ...sim?.inspect(), attemptId: context?.attemptId }),
    };
  }
  PS.Tea = Object.freeze({ create, createSimulation, modifiers, RECIPES, ITEMS, TARGET, LIMIT });
})();
