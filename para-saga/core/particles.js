(function () {
  'use strict';
  const TYPES = Object.freeze({
    steam: { colors: [[218, 216, 210], [236, 230, 215], [194, 192, 194]], gravity: .6, drag: 1.4, speed: .7, up: 1.5, life: 1.3 },
    wake: { colors: [[130, 184, 182], [198, 224, 210], [104, 164, 170]], gravity: 0, drag: 2, speed: 1.3, up: 0, life: .7 },
    splash: { colors: [[108, 164, 190], [180, 218, 222], [232, 240, 222]], gravity: -9, drag: .5, speed: 3, up: 4.5, life: .9 },
    dust: { colors: [[188, 158, 126], [210, 188, 146], [226, 210, 180]], gravity: -2, drag: 1.8, speed: 2, up: 1.8, life: .8 },
    sparks: { colors: [[250, 208, 96], [246, 232, 178], [226, 148, 82]], gravity: -7, drag: .7, speed: 3.8, up: 4, life: .7 },
    debris: { colors: [[156, 102, 74], [198, 148, 100], [112, 96, 90]], gravity: -10, drag: .3, speed: 3, up: 4, life: .9 },
    paper: { colors: [[214, 108, 92], [238, 200, 112], [112, 150, 156]], gravity: -1.5, drag: 1, speed: 2.2, up: 2.5, life: 1.5 },
    coins: { colors: [[224, 164, 50]], gravity: 0, drag: 1, speed: 0, up: 1.5, life: 1.1 },
  });
  const packed = c => (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
  function create({ random = Math.random, capacity = 1024, quality = 'normal', reducedMotion = false } = {}) {
    capacity = Math.max(1, Math.min(1024, Math.floor(capacity)));
    const pool = Array.from({ length: capacity }, () => ({})), rates = new Map();
    const palettes = Object.fromEntries(Object.entries(TYPES).map(([key, value]) => [key, value.colors.map(packed)]));
    let count = 0, limit, emitted = 0, dropped = 0, density = 1;
    function setQuality(value, reduced = reducedMotion) {
      quality = value; reducedMotion = reduced;
      limit = Math.min(capacity, reduced ? 128 : Math.max(128, Math.floor((value === 'high' ? 1024 : 512) * density)));
      // Preserve coin feedback when cutting cosmetic density after a slow frame period.
      for (let i = count - 1; i >= 0 && count > limit; i--) if (pool[i].type !== 'coins') {
        const removed = pool[i]; pool[i] = pool[--count]; pool[count] = removed;
      }
      count = Math.min(count, limit);
    }
    setQuality(quality);
    function burst(type, origin, amount = 24, options = {}) {
      const spec = TYPES[type];
      if (!spec) return 0;
      const desired = Math.max(0, Math.min(48, Math.floor(amount * (reducedMotion && type !== 'coins' ? .25 : 1))));
      let added = 0;
      for (let i = 0; i < desired; i++) {
        if (count >= limit) { dropped += desired - i; break; }
        const p = pool[count++], a = random() * Math.PI * 2, speed = spec.speed * (.35 + random() * .65);
        p.type = type; p.x = p.px = origin.x; p.y = p.py = origin.y; p.z = p.pz = origin.z || 0;
        p.vx = Math.cos(a) * speed + (options.vx || 0); p.vy = Math.sin(a) * speed + (options.vy || 0);
        p.vz = spec.up * (.6 + random() * .4); p.age = 0; p.life = spec.life * (.8 + random() * .3);
        p.color = palettes[type][i % palettes[type].length]; p.spin = random() * 6.283; p.value = options.value || 2;
        added++; emitted++;
      }
      return added;
    }
    function emitRate(type, origin, perSecond, dt, emitter = type) {
      if (!(dt > 0) || !Number.isFinite(perSecond)) return 0;
      if (!rates.has(emitter) && rates.size >= 32) return 0;
      const amount = (rates.get(emitter) || 0) + Math.max(0, perSecond) * Math.min(dt, .05);
      const whole = Math.floor(amount + 1e-9);
      rates.set(emitter, amount - whole);
      return burst(type, origin, whole);
    }
    function update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      for (let i = 0; i < count;) {
        const p = pool[i], spec = TYPES[p.type];
        p.age += dt;
        if (p.age >= p.life) { const last = pool[--count]; pool[count] = p; pool[i] = last; continue; }
        p.px = p.x; p.py = p.y; p.pz = p.z;
        const decay = Math.exp(-spec.drag * dt), travel = (1 - decay) / spec.drag;
        p.x += p.vx * travel; p.y += p.vy * travel; p.vx *= decay; p.vy *= decay;
        p.z += p.vz * dt + .5 * spec.gravity * dt * dt; p.vz += spec.gravity * dt;
        if (p.z < .03 && spec.gravity < 0) { p.z = .03; p.vz = Math.abs(p.vz) * .25; }
        i++;
      }
    }
    function draw(renderer, alpha) {
      for (let i = 0; i < count; i++) {
        const p = pool[i], x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha, z = p.pz + (p.z - p.pz) * alpha;
        if (p.type === 'coins') renderer.label('+' + p.value, x, y, z, p.color);
        else renderer.stamp(x + (p.type === 'paper' ? Math.sin(p.age * 9 + p.spin) * .12 : 0), y, z, p.color, p.type === 'paper' || p.type === 'debris' ? 2 : 1);
      }
    }
    function clear() { count = 0; rates.clear(); }
    return { burst, emitRate, update, draw, clear, setQuality,
      setDensity(value) { density = Math.max(.25, Math.min(1, value)); setQuality(quality); },
      inspect: () => ({ count, limit, capacity, density, emitted, dropped, emitters: rates.size, reducedMotion }) };
  }
  window.ParaSaga.Particles = Object.freeze({ create, TYPES });
})();
