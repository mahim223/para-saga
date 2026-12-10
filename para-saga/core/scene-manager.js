(function () {
  'use strict';
  const PS = window.ParaSaga;
  function create(services) {
    const { renderer, particles, input, hud, audio, save, economy } = services;
    const factories = new Map(), reasons = new Set(), controller = new AbortController();
    const signal = controller.signal, motion = matchMedia('(prefers-reduced-motion: reduce)');
    let active = null, route = 'hub', pending = null, ready = false, handedness = null, runContext = null, pendingResult = null, destroyed = false;
    let quality = save.get().settings.quality, frameSamples = 0, meanCost = 0, meanDelta = 1 / 60;
    const metrics = { switches: 0, exits: 0, failedSwitches: 0, lastError: null };
    const blocked = () => !!document.querySelector('dialog[open]') || document.getElementById('pp-list')?.hidden === false;
    function syncPause() {
      const paused = reasons.size > 0 || blocked();
      if (clock.paused !== paused) { input.guard(); clock.setPaused(paused); }
      audio.setPaused(paused);
      return paused;
    }
    function pause(reason, on) { if (on) reasons.add(reason); else reasons.delete(reason); syncPause(); }
    function requestRoute(next, options = {}) {
      next = next === 'hub' ? next : Number(next);
      if (destroyed || !factories.has(next)) return false;
      input.guard(); pending = { route: next, ...options }; return true;
    }
    function performSwitch(now) {
      if (pending == null) return;
      const request = pending, next = request.route; pending = null; ready = false; pendingResult = null; input.cancel('scene switch');
      reasons.delete('result');
      if (active) { active.exit(); metrics.exits++; }
      particles.clear(); audio.stopEffects(); hud.closeDialogs();
      try {
        const factory = factories.get(next);
        active = factory({ ...services, report: complete });
        for (const key of ['groundColor', 'bake', 'update', 'draw']) if (typeof active.scene?.[key] !== 'function') throw new TypeError('Scene is missing ' + key);
        if (active.preview) runContext = { mode: 'preview', chapter: next === 'hub' ? 0 : next, attemptId: PS.newId('practice'), seed: Date.now() >>> 0 };
        else {
          const state = save.get(), checkpoint = state.checkpoint, selected = services.hubNavigation?.inspect();
          const requestedMode = request.mode || (route === 'hub' && selected?.selected === next ? selected.mode : checkpoint?.chapter === next ? checkpoint.mode : 'campaign');
          const mode = requestedMode === 'endless' && state.chapterStars[next] > 0 ? 'endless' : 'campaign';
          const resume = !request.fresh && checkpoint?.chapter === next && checkpoint.mode === mode && !state.receipts.includes(checkpoint.attemptId);
          runContext = resume ? checkpoint : { mode, chapter: next, day: 1, attemptId: PS.newId('tea'), seed: Date.now() >>> 0 };
          save.transact(null, draft => { draft.checkpoint = runContext; });
        }
        active.enter(runContext);
        renderer.switchScene(active.scene);
        route = next; metrics.switches++; clock.reset(now, true);
        hud.scene(route, { ...runContext, start: request.start }); input.guard(); ready = true;
      } catch (error) { metrics.failedSwitches++; metrics.lastError = error.message; pause('error', true); hud.error(error.message); throw error; }
    }
    function complete(result) {
      if (!active || active.preview || !ready) return { ok: false, reason: 'Preview scenes do not award chapter results.' };
      if (result.attemptId !== runContext.attemptId || result.chapter !== runContext.chapter || result.mode !== runContext.mode) return { ok: false, reason: 'Attempt is no longer active.' };
      ready = false;
      pendingResult = result;
      return { ok: true, pending: true };
    }
    function settleResult() {
      if (!pendingResult) return;
      const result = pendingResult; pendingResult = null;
      const reward = economy.award(result);
      if (reward.ok) {
        pause('result', true); input.guard();
        particles.burst('coins', { x: 0, y: 3, z: 3 }, 1, { value: reward.coins });
        audio.play('coin'); hud.hint('Round complete · +' + reward.coins + ' coins'); hud.result?.(result, reward);
      }
      else ready = true;
    }
    const clock = PS.Clock.create({
      beforeFrame(now) {
        settleResult(); performSwitch(now); syncPause();
        if (!clock.paused) {
          meanCost += (clock.cost - meanCost) * .05;
          meanDelta += (clock.delta - meanDelta) * .05;
          if (++frameSamples % 120 === 0) {
            const budget = meanDelta < .012 ? 5 : 10;
            particles.setDensity(quality === 'auto' && meanCost > budget ? .5 : 1);
          }
        }
      },
      update(dt, time, deadline) {
        if (!active || !ready) return;
        const snapshot = input.consume(deadline);
        // Event times retain their position inside this fixed simulation step.
        for (const event of snapshot.events) event.simulationTime = Math.max(0, time - Math.max(0, deadline - event.at) / 1000);
        active.scene.update(dt, snapshot); particles.update(dt);
        hud.charge(snapshot.held ? snapshot.duration / .9 : 0);
      },
      draw(alpha, time) {
        if (!active) return;
        renderer.begin(); active.scene.draw(alpha, time); renderer.finishWorld(time);
        particles.draw(renderer, alpha); active.scene.overlay?.(alpha, time); renderer.present();
      },
      onError(error) { metrics.lastError = error.message; input.setEnabled(false); audio.setPaused(true); hud.error(error.message); console.error(error); },
    });
    // The shell writes list.hidden even when it is already hidden on every outside press.
    // Only an actual pause-state change should cancel gameplay input.
    const observe = new MutationObserver(() => syncPause());
    for (const dialog of document.querySelectorAll('dialog')) observe.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    const menu = document.getElementById('pp-list');
    if (menu) observe.observe(menu, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', () => pause('hidden', document.hidden), { signal });
    window.addEventListener('blur', () => pause('blur', true), { signal });
    window.addEventListener('focus', () => pause('blur', false), { signal });
    function resize() { input.guard(); renderer.resize(); clock.reset(); }
    window.addEventListener('resize', resize, { signal });
    window.visualViewport?.addEventListener('resize', resize, { signal });
    function settings(state) {
      if (handedness !== state.settings.handedness) { handedness = state.settings.handedness; input.setHandedness(handedness); }
      quality = state.settings.quality;
      renderer.setReducedMotion(motion.matches); audio.setReducedMotion(motion.matches);
      if (quality !== 'auto') particles.setDensity(1);
      particles.setQuality(state.settings.quality === 'high' ? 'high' : 'normal', motion.matches);
    }
    const unsubscribe = save.subscribe(settings);
    motion.addEventListener('change', () => settings(save.get()), { signal }); settings(save.get());
    const manager = {
      registerStage(id, factory) { if (id !== 'hub' && !PS.chapters.some(c => c.id === id)) throw new RangeError('Chapter must be 1–5'); if (typeof factory !== 'function') throw new TypeError('Stage factory required'); factories.set(id, factory); },
      go: requestRoute,
      restart() { return requestRoute(route, { fresh: true, start: !active?.preview, mode: runContext?.mode }); },
      pause,
      isPaused: () => clock.paused,
      start() { if (destroyed) return; if (!active && pending == null) requestRoute('hub'); renderer.resize(); clock.start(); },
      inspect: () => ({ ...metrics, route, pending: pending?.route ?? null, paused: clock.inspect().paused, reasons: [...reasons], clock: clock.inspect(), stage: active?.inspect?.() || null }),
      destroy() {
        if (destroyed) return;
        destroyed = true; ready = false; clock.stop(); observe.disconnect(); controller.abort(); unsubscribe();
        active?.exit(); active = pending = pendingResult = runContext = null; factories.clear();
        input.destroy(); audio.destroy(); hud.destroy(); particles.clear(); renderer.destroy();
      },
    };
    hud.bind({ go: manager.go, restart: manager.restart, ready: () => { input.guard(); syncPause(); }, purchase: () => { audio.play('coin'); audio.haptic('coin'); } });
    return manager;
  }
  PS.SceneManager = Object.freeze({ create });
})();
