(function () {
  'use strict';
  const GLYPHS = {
    '+': ['000', '010', '111', '010', '000'],
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
  };
  function create(element, frame) {
    let activeScene = null, bakes = 0, reduced = STILL;
    function resize() {
      const rect = frame.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const scale = Math.max(1, Math.floor(Math.min(rect.width / W, rect.height / H) * dpr)) / dpr;
      element.style.width = W * scale + 'px'; element.style.height = H * scale + 'px';
      ctx.imageSmoothingEnabled = false;
    }
    function bake(scene, paintStatic) {
      pendingShadows.length = 0;
      for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
        const i = iy * W + ix, p = unproject(ix + .5, iy + .5);
        const color = scene.groundColor(p.x, p.y, ix, iy, i);
        if (!color) continue;
        pix[i] = color; ground[i] = 1;
        if (!kinds[i]) kinds[i] = 1;
        zb[i] = (p.x + p.y) / R2 * COS;
      }
      groundZ.set(zb); growGrass();
      paintStatic(); flushShadows(); bakeOcclusion();
      staticShadow.set(shadowMask); applyShadows(groundZ);
      bakedPix.set(pix); bakedZ.set(zb);
      pendingShadows.length = 0; bakes++;
    }
    function switchScene(scene) {
      if (typeof scene.groundColor !== 'function' || typeof scene.bake !== 'function') throw new TypeError('A scene needs groundColor and bake callbacks');
      window.PP_REBAKE(scene); activeScene = scene;
    }
    function begin() { pix.set(bakedPix); zb.set(bakedZ); pendingShadows.length = 0; }
    function finishWorld(time) {
      const wind = reduced ? 0 : Math.floor(time * WIND_FPS) / WIND_FPS;
      drawLeaves(wind); drawTufts(wind); flushShadows(); applyShadows(bakedZ); shadeEdges();
    }
    function stamp(x, y, z, color, size = 1) {
      const p = project(x, y, z), sx = Math.round(p.sx), sy = Math.round(p.sy);
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
        const ix = sx + dx, iy = sy + dy;
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
        const i = iy * W + ix;
        if (p.d > zb[i]) { pix[i] = color; zb[i] = p.d; }
      }
    }
    function label(text, x, y, z, color) {
      const p = project(x, y, z), left = Math.round(p.sx - text.length * 2), top = Math.round(p.sy);
      for (let k = 0; k < text.length; k++) {
        const glyph = GLYPHS[text[k]];
        if (!glyph) continue;
        for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 3; gx++) {
          if (glyph[gy][gx] !== '1') continue;
          const ix = left + k * 4 + gx, iy = top + gy;
          if (ix < 1 || iy < 1 || ix >= W - 1 || iy >= H - 1) continue;
          const i = iy * W + ix;
          if (p.d <= zb[i]) continue;
          for (const offset of [-W, -1, 1, W]) if (zb[i + offset] < p.d) pix[i + offset] = PAPER;
          pix[i] = color; zb[i] = p.d;
        }
      }
    }
    function ring(x, y, z, radius, color) {
      for (let i = 0; i < 48; i++) { const a = i * Math.PI / 24; stamp(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z, color); }
    }
    return {
      resize, bake, switchScene, begin, finishWorld, stamp, label, ring,
      color: rgb, noise, hash, ramp: rampOf, project, unproject, box, sphere, capsule, tree: growTree,
      shadow: castShadow, figure: (x, y, yaw, pose, palette) => figure(x, y, yaw, pose, palette, dynamicAdd),
      markGrass(i) { kinds[i] = KIND_GRASS; },
      present() { ctx.putImageData(image, 0, 0); },
      setReducedMotion(value) { reduced = value; },
      destroy() {
        // Drop the final descriptor from both the adapter and the shared engine's scene reference.
        window.PP_REBAKE({ bake() {} }); activeScene = null;
      },
      inspect: () => ({ bakes, originY: OY - H / 2, shadowX: SHADOW_X, shadowY: SHADOW_Y, grass: tufts.length, leaves: leaves.length, sceneId: activeScene?.id, width: W, height: H }),
    };
  }
  window.ParaSaga.Render = Object.freeze({ create });
})();
