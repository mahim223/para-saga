(function () {
  'use strict';
  const PS = window.ParaSaga;
  const save = PS.Save.create(), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  PixelPlays.mount({
    id: 'para-saga', song: PS.Audio.song(), standalone: true,
    credits: [['Engine by', 'AmirMushich', 'https://github.com/amirmushichge/pixel-plays']],
    rules: [
      'Welcome to your neighbourhood. Tap a numbered place or a chapter card to select it, then press Play Campaign.',
      'Chapter 1 starts unlocked. Clear each chapter to unlock the next. Cleared chapters show earned stars and let you choose Campaign or Endless.',
      'Morning Tea Stall: serve 10 neighbours in 75 seconds. Tap Black Tea, Milk Tea or Singara to prep, tap again at READY, then tap its customer or drag the prepared item onto their order. Three missed customers end the round.',
      'Noon River Ghat: ferry 3 neighbours in 90 seconds. Hold and drag to steer and set thrust; centre the drag to slow, release to coast. Stop inside a landing ring to board or unload. Avoid logs, boats and hard bank crashes; three hull hits end the round.',
      'Afternoon Street Football: score 5 goals from 10 shots through three tournament rounds. Swipe up or diagonally to shoot; hook your swipe for curve. Gold top-corner rings earn a +5 Coin challenge. Tap for a low kick. Keyboard: hold Space/Enter and aim with arrows or WASD, then release.',
      'Sunset Rooftop Kite Duel: cut three rival kites including the Red/Gold boss. Hold still for Taan, pull and climb. Drag sideways for Dhil, slack and steer. Centre the drag to pull at a string crossing; release at the strain warning. Three lost kites end the round.',
      'Night Courtyard Siege: protect the barricade through five waves, ending with the Boss Attacker. Hold and pull down for range; drag left to aim right, or right to aim left. Release to fire a stone. Refill is automatic. Zero barricade HP ends the round.',
      'Endless brings faster tea rushes, rising monsoons, sudden-death football, multi-kite rooftop waves or infinite night sieges with a mini-boss every fifth wave. Clear a chapter to unlock its Endless mode.',
      'Open Upgrades to spend shared coins. Pause, Rules and the shop freeze the yard. Sound and optional haptics can be changed at any time.',
      'Mouse: press, drag and release. Keyboard: hold Space or Enter, steer with the arrows or WASD, then release.',
    ],
  });
  const renderer = PS.Render.create(document.getElementById('c'), document.getElementById('playfield'));
  const particles = PS.Particles.create({ reducedMotion, quality: save.get().settings.quality });
  const economy = PS.Economy.create(save), coreHud = PS.HUD.create({ save, economy });
  const coreAudio = PS.Audio.create({ save, button: document.getElementById('mute'), reducedMotion });
  const footballAudio = PS.FootballAudio.create({ audio: coreAudio, save });
  const kiteAudio = PS.KiteAudio.create({ audio: footballAudio, save });
  const audio = PS.SiegeAudio.create({ audio: kiteAudio, save });
  const hubNavigation = PS.HubNavigation.create({ save, renderer, hud: coreHud, audio });
  let manager;
  const input = PS.Input.create({
    surface: document.getElementById('interaction'), canvas: document.getElementById('c'),
    lowerOnly: false, // Tea's enlarged world/station/order targets share the same single-pointer service.
    isBlocked: () => !!document.querySelector('dialog[open]') || document.getElementById('pp-list').hidden === false || !!manager?.isPaused(),
  });
  const teaUI = PS.TeaUI.create({ hud: hubNavigation.hud, save, input, audio, renderer, hubNavigation });
  const ghatUI = PS.GhatUI.create({ hud: teaUI.hud, save, input, renderer, hubNavigation });
  const footballUI = PS.FootballUI.create({ hud: ghatUI.hud, save, input, renderer, hubNavigation });
  const kiteUI = PS.KiteUI.create({ hud: footballUI.hud, save, input, renderer, hubNavigation });
  const siegeUI = PS.SiegeUI.create({ hud: kiteUI.hud, save, input, renderer, hubNavigation });
  const hud = siegeUI.hud;
  const services = { save, renderer, particles, input, hud, audio, economy, hubNavigation, teaUI, ghatUI, footballUI, kiteUI, siegeUI };
  manager = PS.SceneManager.create(services);
  manager.registerStage('hub', context => PS.Hub.create(context));
  manager.registerStage(1, context => PS.Tea.create(context));
  manager.registerStage(2, context => PS.Ghat.create(context));
  manager.registerStage(3, context => PS.Football.create(context));
  manager.registerStage(4, context => PS.Kite.create(context));
  manager.registerStage(5, context => PS.Siege.create(context));
  // Small, read-only diagnostics plus public routing make future stage integration and smoke tests observable.
  PS.app = Object.freeze({
    go: manager.go, restart: manager.restart,
    inspect: () => ({ manager: manager.inspect(), renderer: renderer.inspect(), input: input.inspect(), particles: particles.inspect(), audio: audio.inspect(), save: save.get(), hub: hubNavigation.inspect() }),
    destroy: manager.destroy,
  });
  manager.start();
  document.getElementById('app').dataset.ready = 'true';
  // Offline installation is optional and never reloads an active game. A new
  // worker waits until all existing game tabs/windows have closed before updating.
  if (window.isSecureContext && navigator.serviceWorker?.register) {
    window.addEventListener('load', () => {
      if (!navigator.onLine) return; // The installed worker already serves offline reloads.
      try {
        navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
      } catch { /* Browser policy or an embedded WebView may disable service workers. */ }
    }, { once: true });
  }
})();
