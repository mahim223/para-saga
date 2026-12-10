(function () {
  'use strict';
  const PS = window.ParaSaga;
  function create({ hud: original, save, input, renderer, hubNavigation }) {
    const abort = new AbortController(), node = id => document.getElementById(id), root = node('siege-controls'), dialog = node('siege-result');
    let handlers = {}, active = false, mode = 'campaign', learned = false, noticeAge = 0, floatAge = 0, restored = false;
    const text = (id, value) => { if (node(id).textContent !== value) node(id).textContent = value; };
    const listen = (element, event, fn) => element.addEventListener(event, fn, { signal: abort.signal });
    function closeResult() { if (dialog.open) dialog.close(); }
    function navigate(fn) { closeResult(); input.guard(); fn(); }
    listen(node('siege-retry'), 'click', () => navigate(() => handlers.restart?.()));
    listen(node('siege-return'), 'click', () => navigate(() => handlers.go?.('hub')));
    listen(dialog, 'cancel', e => { e.preventDefault(); navigate(() => handlers.go?.('hub')); });
    function hubText() {
      const state = save.get();
      if (node('app').dataset.scene === 'hub' && hubNavigation.selected === 5 && state.unlockedChapters.includes(5) && !state.chapterStars[5]) text('hub-status', 'Unlocked · Defend five night waves, including the Boss Attacker');
    }
    for (const id of ['chapters', 'hub-hotspots', 'hub-mode']) listen(node(id), 'click', hubText);
    const unsubscribe = save.subscribe(hubText);
    function hint() { root.dataset.learned = String(learned); node('siege-tutorial').setAttribute('aria-hidden', String(learned)); }
    const service = {
      enter(ctx) { active = true; mode = ctx.mode; learned = learned || save.get().chapterStars[5] > 0; noticeAge = floatAge = 0; hint(); },
      exit() { active = false; root.hidden = true; node('c').style.transform = ''; closeResult(); },
      update(s, gear, dt) {
        if (s.learned && !learned) { learned = true; hint(); }
        noticeAge = Math.max(0, noticeAge - dt); floatAge = Math.max(0, floatAge - dt);
        root.dataset.holding = String(!!s.aim);
        root.dataset.danger = String(s.hp <= 28); root.dataset.hit = String(s.gateFlash > 0);
        text('round-label', (mode === 'endless' ? 'Endless · Wave ' : 'Wave ') + s.wave + (mode === 'campaign' ? '/5' : '') + ' · ' + s.defeated + ' repelled');
        text('siege-time', mode === 'endless' ? 'Tier ' + s.rules.tier : Math.max(0, Math.ceil(120 - s.time)) + 's');
        text('siege-gate-label', 'Barricade ' + s.hp + '/100');
        node('siege-gate').setAttribute('aria-valuenow', String(s.hp)); node('siege-gate-fill').style.width = s.hp + '%';
        text('siege-wave', 'Wave ' + s.wave + (mode === 'campaign' ? '/5' : '') + (s.rules.boss ? ' · BOSS' : ''));
        text('siege-cue', s.phase === 'celebrate' ? 'Day complete · the para cheers!' : s.phase === 'between' ? 'Wave clear · reload' : s.cooldown > 0 ? 'Quick refill · ' + s.cooldown.toFixed(1) + 's' : s.aim ? 'Release to fire · dotted arc' : 'Pull ↓ range · drag ↔ aim');
        text('siege-combo', s.phase === 'celebrate' ? 'Five waves repelled · gathering safe' : s.combo > 1 ? s.combo + '× combo · ' + s.points + ' points' : s.rules.boss ? mode === 'campaign' ? 'Boss smash breaks the gate!' : 'Mini-boss smash · 28 HP' : 'Keep gate intact · +5 Coins');
        node('siege-charge-fill').style.width = (s.aim ? s.aim.shot.power * 100 : 0) + '%';
        node('siege-notice').style.opacity = noticeAge > 0 ? '1' : '0'; node('siege-float').style.opacity = floatAge > 0 ? '1' : '0';
        original.hint(mode === 'endless' ? 'Protect the barricade · mini-boss every fifth wave · Space/Enter + arrows or WASD' : 'Clear five waves · pull back, aim and release · Space/Enter + arrows or WASD');
      },
      notice(e) {
        let message;
        if (e.type === 'wave') message = e.boss ? 'Wave ' + e.wave + ' · BOSS ATTACKER incoming!' : 'Wave ' + e.wave + ' · watch the three lanes';
        if (e.type === 'gatehit') message = 'BARRICADE HIT · −' + e.damage + ' HP';
        if (e.type === 'hit') message = (e.kind === 'boss' ? 'Boss' : 'Armour') + ' hit · ' + e.hp + ' hits left';
        if (e.type === 'defeat') { message = e.kind === 'boss' ? 'BOSS REPELLED!' : 'Attacker repelled · ' + e.combo + '× combo'; text('siege-float', '+Coins at results · ' + e.combo + '× combo'); floatAge = 1.1; }
        if (e.type === 'clearwave') message = 'Wave ' + e.wave + ' cleared';
        if (e.type === 'victory') message = 'DAY COMPLETE · PARA CHAMPION!';
        if (message) { text('siege-notice', message); noticeAge = 1.6; }
      },
      shake(seconds) { node('c').style.transform = seconds > 0 ? 'translateX(' + (Math.floor(seconds * 40) % 2 ? 1 : -1) + 'px)' : ''; },
    };
    service.hud = {
      ...original,
      bind(value) { handlers = value; original.bind({ ...value, ready() { value.ready?.(); if (active) node('interaction').focus({ preventScroll: true }); } }); },
      scene(route, info = {}) {
        original.scene(route, info); root.hidden = route !== 5; closeResult();
        if (route === 5) {
          node('app').dataset.scene = 'siege'; node('gesture-pad').hidden = true;
          text('scene-title', 'Night Courtyard Siege'); text('chapter-label', 'Chapter 5 · Night · ' + (info.mode === 'endless' ? 'Endless' : 'Campaign'));
          text('round-label', 'Wave 1' + (info.mode === 'endless' ? '' : '/5') + ' · 0 repelled');
          text('ready-title', 'Night Courtyard Siege'); node('ready-dialog').querySelector('.eyebrow').textContent = info.mode === 'endless' ? 'Endless · recurring mini-bosses' : 'Chapter 5 · the finale';
          text('ready-description', (info.mode === 'endless' ? 'Defend infinite waves, with a mini-boss every fifth wave. ' : 'Defend the wooden barricade through five waves. The seven-hit Boss Attacker leads Wave 5; its smash breaks the entire gate. ') + 'Hold and pull down anywhere for range; drag left to aim right or right to aim left. The dotted arc shows the real stone path. Release to fire; tap for a short shot. Shadow runners dash after a ! warning; armoured breakers need three hits. Refill is automatic. Zero gate HP ends the round. Keyboard: hold Space/Enter, use arrows or WASD to pull and aim, then release. An intact gate earns +5 Coins at results.');
          text('ready-start', 'Defend the courtyard');
          node('interaction').setAttribute('aria-label', 'Slingshot. Hold and pull down anywhere to set range, drag left or right to aim in the opposite direction, then release to fire. Tap for a short shot. Keyboard: hold Space or Enter, pull and aim with arrows or WASD, then release.');
          node('c').setAttribute('aria-label', 'Deep night Bangladeshi courtyard: indigo walls and tin roof, warm lantern light pools, woven charpoy, plants and a reinforced wooden barricade. A child behind the gate aims a slingshot. Three lanes bring shadow runners, armoured breakers and a large boss. Dotted arcs and shadows directly below stones show their three-dimensional paths.');
          text('siege-notice', ''); text('siege-float', ''); node('siege-notice').style.opacity = node('siege-float').style.opacity = '0';
          if (info.start) original.closeDialogs(); renderer.resize();
        } else if (route === 'hub') {
          if (!restored) { restored = true; const cp = save.get().checkpoint; if (cp?.chapter === 5) { hubNavigation.select(5); if (cp.mode === 'endless' && hubNavigation.inspect().mode !== 'endless') node('hub-mode').click(); } }
          hubText();
        }
      },
      closeDialogs() { original.closeDialogs(); closeResult(); },
      result(result, reward) {
        if (result.chapter !== 5) { original.result?.(result, reward); return; }
        const stars = result.clear && result.mode === 'campaign' ? result.score >= 90 ? 3 : result.score >= 75 ? 2 : 1 : 0;
        text('siege-result-title', result.mode === 'endless' ? 'The last lantern at night' : result.clear ? 'Day Complete — Para Champion!' : 'Round Failed');
        text('siege-result-stars', stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : result.mode === 'endless' ? result.stats.waves + ' waves survived' : 'The neighbours will rebuild together');
        text('siege-result-summary', result.stats.waves + ' waves cleared · gate ' + result.stats.hp + '/100 · ' + result.stats.defeated + ' attackers repelled · score ' + result.score + '/100');
        original.reward('siege', reward);
        text('siege-result-unlock', result.clear && result.mode === 'campaign' ? 'All five chapters complete · Night Courtyard Endless is unlocked. The para celebrates your day!' : result.reason);
        dialog.showModal(); node('siege-retry').focus();
      },
      destroy() { abort.abort(); unsubscribe(); original.destroy(); },
    };
    return service;
  }
  PS.SiegeUI = Object.freeze({ create });
})();
