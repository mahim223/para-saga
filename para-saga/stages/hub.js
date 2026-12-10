(function () {
  'use strict';
  const PS = window.ParaSaga;
  const ZONES = Object.freeze([
    { id: 1, x: -8, y: 3, z: 1.1, width: 54, height: 48, bounds: [-11.2, .4, -5, 6.2], floor: 0 },
    { id: 2, x: .1, y: 9.4, z: .45, width: 54, height: 48, bounds: [-3.4, 6.7, 3.4, 12], floor: .22 },
    { id: 3, x: 8, y: 2.3, z: .45, width: 58, height: 48, bounds: [4.1, -.5, 11.5, 5.8], floor: .02 },
    { id: 4, x: -6.8, y: -7, z: 3.15, width: 56, height: 50, bounds: [-10.4, -10.4, -3.5, -4.5], floor: 2.55 },
    { id: 5, x: 8, y: -7, z: 1.2, width: 54, height: 50, bounds: [3.6, -10.5, 11.2, -4], floor: .04 },
  ].map(Object.freeze));
  const C = Object.freeze({
    sand: [204, 188, 155], road: [179, 169, 147], stone: [212, 201, 174], plaster: [226, 197, 159],
    roof: [206, 169, 147], wood: [145, 105, 72], woodDark: [99, 76, 59], red: [174, 83, 64], cream: [240, 222, 181],
    metal: [150, 160, 155], dark: [60, 66, 70], green: [111, 137, 86], blue: [116, 166, 177],
    gate: [146, 151, 169], amber: [251, 207, 123], leaves: [92, 128, 80], clay: [177, 106, 78],
  });
  const VENDOR = { shirt: [209, 186, 122], stripe: [209, 186, 122], legs: [84, 91, 93], hair: [60, 47, 39], skin: [174, 123, 87] };
  const PLAYER = { shirt: [97, 137, 149], stripe: [229, 218, 187], legs: [66, 78, 94], hair: [53, 42, 35], skin: [186, 133, 94] };
  const DIGITS = ['010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111'];

  function create({ renderer: r, hubNavigation: navigation }) {
    let bakes = 0, time = 0, entered = false;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const chalk = r.color(239, 233, 205), ink = r.color(64, 66, 66), gold = r.color(237, 183, 73), pale = r.color(255, 248, 221), muted = r.color(130, 131, 129);
    function line(a, b, color, dash = false) {
      const from = r.project(...a), to = r.project(...b), count = Math.ceil(Math.hypot(to.sx - from.sx, to.sy - from.sy) * 1.5);
      for (let i = 0; i <= count; i++) {
        if (dash && Math.floor(i / 3) % 2) continue;
        const t = count ? i / count : 0;
        r.stamp(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, color);
      }
    }
    function outline(zone, color, dash = false) {
      const [x0, y0, x1, y1] = zone.bounds, z = zone.floor + .045;
      line([x0, y0, z], [x1, y0, z], color, dash); line([x1, y0, z], [x1, y1, z], color, dash);
      line([x1, y1, z], [x0, y1, z], color, dash); line([x0, y1, z], [x0, y0, z], color, dash);
    }
    function pole(x, y, height, color = C.wood) {
      r.box(x - .07, y - .07, 0, x + .07, y + .07, height, color, 1);
      for (let z = .3; z < height; z += .45) r.shadow(x, y, z, .12, 1, 0);
    }
    function bench(x, y) {
      r.box(x, y, .55, x + 2.7, y + .65, .72, C.wood, 3);
      r.box(x, y, .8, x + 2.7, y + .12, 1.25, C.wood, 4);
      for (const dx of [.2, 2.3]) for (const dy of [.1, .5]) r.box(x + dx, y + dy, 0, x + dx + .12, y + dy + .12, .55, C.woodDark, 5);
      for (let dx = .2; dx < 2.8; dx += .6) r.shadow(x + dx, y + .3, .8, .45);
    }
    function teaStall() {
      r.box(-11, .7, 0, -8.4, 3.5, 2.1, C.plaster, 9);
      r.box(-8.8, .8, 0, -5.8, 1.75, 1.05, C.wood, 10);
      r.box(-8.95, .7, 1.05, -5.65, 1.9, 1.18, C.woodDark, 11);
      for (const x of [-8.8, -5.8]) pole(x, 2.5, 2.55);
      for (let k = 0; k < 8; k++) r.box(-11.1 + k * .68, .5, 2.5, -10.45 + k * .68, 2.65, 2.62, k % 2 ? C.cream : C.red, k);
      for (let x = -10.8; x < -5.5; x += .5) r.shadow(x, 1.8, 2.6, .7);
      r.sphere(-7.9, 1.35, 1.52, .32, C.metal, 'solid');
      r.capsule([-7.9, 1.35, 1.72], [-7.9, 1.35, 1.87], .17, .1, () => C.dark, 'solid');
      r.capsule([-7.6, 1.35, 1.55], [-7.25, 1.4, 1.82], .08, .045, () => C.metal, 'solid');
      for (const x of [-6.9, -6.45]) r.box(x, 1.2, 1.18, x + .2, 1.45, 1.44, C.cream, 1);
      bench(-10.6, 4.7);
      r.figure(-7, .35, .5, { scale: .65, stance: .1 }, VENDOR);
    }
    function riverPier() {
      for (let y = 7; y < 11.9; y += .55) r.box(-2.2, y, .15, 1.6, y + .48, .3, C.wood, Math.floor(y * 5));
      for (const x of [-2.1, 1.5]) for (const y of [7.2, 10.8]) {
        pole(x, y, .9); r.sphere(x, y, .92, .12, C.cream, 'solid');
      }
      line([-2.1, 7.2, .7], [-2.1, 10.8, .7], r.color(...C.woodDark));
      r.box(1.7, 6.5, 0, 3.15, 7.6, .45, C.plaster, 8);
      r.box(2, 7.6, 0, 3.15, 8.2, .22, C.stone, 9);
      r.capsule([3.8, 9.6, .15], [3.8, 11.8, .15], .42, .3, () => C.woodDark, 'solid');
      r.box(3.4, 10.2, .3, 4.2, 10.8, .45, C.wood, 3);
      line([1.5, 10.8, .6], [3.8, 10.2, .4], r.color(...C.cream));
      for (let y = 7.2; y < 11; y += .7) r.shadow(-.4, y, .28, 1.4);
    }
    function football() {
      const z = .045;
      for (const [a, b] of [
        [[4.7, .15, z], [10.7, .15, z]], [[10.7, .15, z], [10.7, 5.1, z]],
        [[10.7, 5.1, z], [4.7, 5.1, z]], [[4.7, 5.1, z], [4.7, .15, z]], [[4.7, 2.6, z], [10.7, 2.6, z]],
      ]) line(a, b, chalk);
      r.ring(7.7, 2.6, z, .8, chalk);
      for (const x of [6.4, 9]) {
        r.capsule([x, .3, 0], [x, .3, 1.6], .075, .075, () => C.cream, 'solid');
        r.shadow(x, .3, 1.4, .15);
      }
      r.capsule([6.4, .3, 1.6], [9, .3, 1.6], .075, .075, () => C.cream, 'solid');
      for (let x = 6.4; x <= 9; x += .4) line([x, .25, 1.5], [x, -.3, .05], r.color(158, 164, 146));
      for (const z of [.5, 1]) line([6.4, .1, z], [9, .1, z], r.color(158, 164, 146));
      r.sphere(8.5, 3.8, .26, .26, C.cream, 'solid'); r.shadow(8.5, 3.8, .1, .22, 2, 0);
    }
    function rooftop() {
      r.box(-10.4, -10.4, 0, -3.5, -4.5, 2.4, C.plaster, 20);
      r.box(-10.6, -10.6, 2.4, -3.3, -4.3, 2.55, C.roof, 21);
      for (const [x0, y0, x1, y1] of [[-10.6, -10.6, -10.3, -4.3], [-10.6, -10.6, -3.3, -10.3], [-3.6, -10.6, -3.3, -4.3], [-10.6, -4.6, -3.3, -4.3]]) r.box(x0, y0, 2.55, x1, y1, 2.94, C.cream, 22);
      for (const x of [-8.9, -5.7]) {
        r.box(x, -4.45, .75, x + 1.1, -4.28, 1.8, C.dark, 23);
        r.box(x - .15, -4.3, .75, x + .1, -4.15, 1.8, C.leaves, 24);
        r.box(x + 1, -4.3, .75, x + 1.25, -4.15, 1.8, C.leaves, 25);
      }
      r.box(-10, -10, 2.55, -8.3, -8.7, 3.45, C.roof, 26);
      r.capsule([-9.15, -9.3, 3.5], [-9.15, -9.3, 4.1], .45, .45, () => C.dark, 'solid');
      for (const x of [-9.7, -4.3]) {
        r.capsule([x, -6.8, 2.55], [x, -6.8, 4.15], .06, .06, () => C.wood, 'solid');
        r.shadow(x, -6.8, 3.6, .16);
      }
      for (let x = -10; x < -3; x += .65) for (let z = .6; z < 3; z += .6) r.shadow(x, -5.2, z, .6);
    }
    function courtyard() {
      r.box(3.8, -10.5, 0, 11, -10.1, 1.45, C.gate, 30);
      for (const x of [4.1, 8.3]) r.box(x, -8.8, 0, x + .4, -8.25, 2.05, C.plaster, 31);
      for (let x = 4.55; x < 8.3; x += .5) r.box(x, -8.65, 0, x + .38, -8.35, 1.45, C.wood, 32);
      r.capsule([4.55, -8.24, .25], [8.15, -8.24, 1.25], .07, .07, () => C.woodDark, 'solid');
      pole(10, -5.3, 3, C.woodDark);
      r.box(9.75, -5.55, 2.45, 10.25, -5.05, 2.9, C.amber, 33);
      r.box(9.68, -5.62, 2.9, 10.32, -4.98, 3.05, C.woodDark, 34);
      for (const dx of [-.24, .22]) r.capsule([10 + dx, -5.04, 2.45], [10 + dx, -5.04, 2.9], .035, .035, () => C.dark, 'solid');
      for (let x = 4.5; x < 8.5; x += .6) r.shadow(x, -8.4, 1.4, .45);
      // A small, baked pool of warm light on the courtyard stones, not a screen glow.
      for (let x = 9.1; x < 10.9; x += .12) for (let y = -5; y < -3.9; y += .12) if (r.hash(x * 13, y * 7) > .45) r.stamp(x, y, .015, r.color(217, 190, 137));
    }
    function foliage() {
      r.tree(-11, -1.1, .65, 100, 12); r.tree(.3, -9.5, .75, 130, 470); r.tree(10.9, 7.4, .55, 80, 800);
      for (const [x, y] of [[-4.3, 5.7], [3.5, -3.1]]) {
        r.box(x - .3, y - .3, 0, x + .3, y + .3, .55, C.clay, 1);
        r.tree(x, y, .23, 24, Math.round(x * 100));
      }
    }
    function clothes(time) {
      const wind = motion.matches ? 0 : Math.floor(time * 8) / 8;
      const sway = Math.round(Math.sin(wind * 1.4) * 1.2) / 10;
      for (let x = -9.7; x <= -4.3; x += .06) {
        const t = (x + 9.7) / 5.4;
        r.stamp(x, -6.8 + sway * Math.sin(t * Math.PI), 4.15 - Math.sin(t * Math.PI) * .2, chalk);
      }
      for (const [x, color] of [[-8.8, C.blue], [-7.3, C.cream], [-5.8, C.red]]) {
        for (let a = 0; a < .7; a += .1) for (let z = 0; z < .85; z += .1) r.stamp(x + a, -6.75 + sway * z, 3.95 - z, r.ramp(color)[Math.floor(a * 5) % 2 ? 3 : 4]);
      }
      line([-4.8, -7, 2.8], [-4.9, -8.1, 4.5], r.color(...C.woodDark));
      for (let x = -.5; x <= .5; x += .08) for (let z = -.6; z <= .6; z += .08) if (Math.abs(x) * 2 + Math.abs(z) / .6 <= 1) r.stamp(-4.9 + x, -8.1, 4.5 + z, r.ramp(C.red)[x > 0 ? 3 : 4]);
    }
    // Pixel badges face the camera. Unprojecting at a raised depth retains correct world occlusion.
    function pixel(sx, sy, color, depth = 16) {
      const lift = r.project(0, 0, depth).sy - r.project(0, 0, 0).sy;
      const p = r.unproject(sx, sy - lift); r.stamp(p.x, p.y, depth, color);
    }
    function badge(zone, locked, selected, stars) {
      const p = r.project(zone.x, zone.y, zone.z), sx = Math.round(p.sx), sy = Math.round(p.sy);
      const edge = selected ? gold : locked ? muted : ink;
      for (let y = -8; y <= 8; y++) for (let x = -10; x <= 10; x++) {
        const border = Math.abs(x) === 10 || Math.abs(y) === 8;
        if (border || Math.abs(x) < 10 && Math.abs(y) < 8) pixel(sx + x, sy + y, border ? edge : pale);
      }
      const digit = DIGITS[zone.id - 1];
      for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (digit[y * 3 + x] === '1') pixel(sx - 6 + x, sy - 3 + y, ink, 17);
      if (locked) {
        for (const [x, y] of [[3, -3], [4, -4], [5, -4], [6, -3], [3, -2], [6, -2], [2, -1], [3, -1], [4, -1], [5, -1], [6, -1], [7, -1], [2, 0], [7, 0], [2, 1], [4, 1], [5, 1], [7, 1], [2, 2], [7, 2], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3]]) pixel(sx + x, sy + y, edge, 17);
      } else {
        for (const [x, y] of [[2, 0], [3, 1], [4, 2], [5, 1], [6, 0], [7, -1], [8, -2]]) pixel(sx + x, sy + y, edge, 17);
        for (let i = 0; i < stars; i++) pixel(sx - 3 + i * 3, sy + 5, gold, 17);
      }
    }
    const scene = {
      id: 'hub', originY: 22, shadowX: 1.15, shadowY: -.25,
      groundColor(x, y, ix, iy, i) {
        const edge = Math.max(Math.abs(x) / 12.3, Math.abs(y) / 12.4) + (r.noise(x, y) - .5) * .08;
        if (edge > 1 || edge > .9 && r.hash(ix, iy) < (edge - .9) * 10) return 0;
        if (y > 6.5 && x > -4.5 && x < 5.5) {
          const ripple = Math.sin(y * 3 + x * .8) + r.noise(x, y) * .5;
          return r.color(...(ripple > 1 ? [157, 191, 186] : ripple > .2 ? [121, 164, 173] : [112, 155, 168]));
        }
        if (x > 4.1 && x < 11.5 && y > -.5 && y < 5.8) return r.ramp(C.green)[r.noise(x * 1.5, y) > .5 ? 3 : 4];
        if (x > 3.6 && y < -4 && y > -10.6) return r.ramp(C.gate)[r.hash(Math.floor(x), Math.floor(y)) > .7 ? 4 : 3];
        const path = Math.abs(x) < 1.4 || Math.abs(y) < 1.4;
        if (edge > .84 || !path && r.noise(x * .7, y * .7) > .66) {
          if (r.hash(ix, iy) > .25) r.markGrass(i);
          return r.ramp(C.green)[r.hash(ix, iy) > .5 ? 3 : 2];
        }
        const stone = (x + 20) % 1.2 < .06 || (y + 20) % 1.2 < .06;
        return r.ramp(path ? C.road : C.sand)[stone ? 2 : 3 + (r.hash(Math.floor(x), Math.floor(y)) > .7 ? 1 : 0)];
      },
      bake() { bakes++; r.bake(this, () => { teaStall(); riverPier(); football(); rooftop(); courtyard(); foliage(); }); },
      update(dt) { time += dt; },
      draw(alpha, time) { clothes(time); r.figure(1.3, 1.7, -.5, { scale: .8, stance: .12 }, PLAYER); },
      overlay() {
        for (const zone of ZONES) {
          const progress = navigation.status(zone.id), selected = navigation.selected === zone.id;
          if (selected) outline(zone, gold); else if (!progress.unlocked) outline(zone, muted, true);
          badge(zone, !progress.unlocked, selected, progress.stars);
        }
      },
    };
    return {
      id: 'hub', scene, preview: true,
      enter() { entered = true; navigation.mount(ZONES); },
      exit() { entered = false; },
      inspect: () => ({ id: 'hub', time, bakes, entered, selected: navigation.selected }),
    };
  }
  PS.Hub = Object.freeze({ create, ZONES });
})();
