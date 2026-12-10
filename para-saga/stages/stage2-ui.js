(function () {
  'use strict';
  const PS = window.ParaSaga;
  // Page-lifetime composition: retain the shared HUD, shop, Chapter 1 UI and hub navigation.
  function create({ hud: original, save, input, renderer, hubNavigation }) {
    const abort = new AbortController(), node = id => document.getElementById(id);
    const root = node('ghat-controls'), dialog = node('ghat-result');
    let handlers = {}, active = false, learned = false, noticeAge = 0, mode = 'campaign', restored = false;
    const text = (id, value) => { const element = node(id); if (element.textContent !== value) element.textContent = value; };
    const listen = (element, type, fn) => element.addEventListener(type, fn, { signal: abort.signal });
    function closeResult() { if (dialog.open) dialog.close(); }
    function navigate(fn) { closeResult(); input.guard(); fn(); }
    listen(node('ghat-retry'), 'click', () => navigate(() => handlers.restart?.()));
    listen(node('ghat-next'), 'click', () => navigate(() => handlers.go?.(3)));
    listen(node('ghat-return'), 'click', () => navigate(() => handlers.go?.('hub')));
    listen(dialog, 'cancel', event => { event.preventDefault(); navigate(() => handlers.go?.('hub')); });
    function hubText() {
      if (node('app').dataset.scene === 'hub' && hubNavigation.selected === 2 && save.get().unlockedChapters.includes(2) && !save.get().chapterStars[2]) text('hub-status', 'Unlocked · Ferry 3 neighbours across the river');
    }
    for (const id of ['chapters', 'hub-hotspots', 'hub-mode']) listen(node(id), 'click', hubText);
    const unsubscribe = save.subscribe(hubText);
    function hint() { root.dataset.learned = String(learned); node('ghat-tutorial').setAttribute('aria-hidden', String(learned)); }
    const service = {
      enter(context) { active = true; mode = context.mode; learned = learned || save.get().chapterStars[2] > 0; noticeAge = 0; hint(); },
      exit() { active = false; root.hidden = true; node('c').style.transform = ''; closeResult(); },
      learn() { if (!learned) { learned = true; hint(); } },
      update(state, dt, snapshot) {
        noticeAge = Math.max(0, noticeAge - dt);
        text('round-label', mode === 'endless' ? 'Endless · Monsoon ' + state.tier + ' · ' + state.delivered + ' ferried' : 'Ferry ' + state.delivered + '/3 neighbours');
        text('ghat-time', mode === 'endless' ? Math.floor(state.time) + 's' : Math.max(0, Math.ceil(90 - state.time)) + 's');
        text('ghat-hull', 'Hull ' + '◆'.repeat(state.hull) + '◇'.repeat(3 - state.hull));
        node('ghat-hull').setAttribute('aria-label', state.hull + ' of 3 hull marks remaining');
        text('ghat-flow', (state.warning ? 'Gust approaching' : state.gust > .15 ? 'Wind gust →' : 'Current ↙') + (mode === 'endless' ? ' · ' + state.tier : ''));
        const speed = Math.hypot(state.boat.vx, state.boat.vy), dock = PS.Ghat.DOCKS[state.target];
        const cue = state.moored != null ? state.aboard ? 'Aboard · steer towards the opposite flag' : 'Hold still · passenger boarding…'
          : state.docking ? speed > state.dockSpeed ? 'Slow down · centre your drag' : 'Gentle docking · hold still…'
            : (state.aboard ? '1 aboard → ' : 'Board at ') + dock.name;
        text('ghat-destination', cue);
        text('ghat-speed', speed < .15 ? 'Still' : speed <= state.dockSpeed ? 'Docking pace' : 'Cruising · centre drag to slow');
        node('ghat-dock-fill').style.width = Math.min(1, state.dockTime / .55) * 100 + '%';
        node('ghat-notice').style.opacity = noticeAge > 0 ? '1' : '0';
        node('ghat-rudder-dot').style.transform = 'translate(' + Math.round((snapshot.held ? snapshot.nx : 0) * 18) + 'px,' + Math.round((snapshot.held ? snapshot.ny : 0) * 18) + 'px)';
        original.hint(cue + (state.combo > 1 ? ' · ' + state.combo + '× clean combo' : ''));
      },
      notice(event) {
        const messages = { board: 'Passenger aboard · follow the opposite flag', dock: 'Clean landing · tying up', crash: 'Hull hit! ' + event.hull + '/3 left · steer clear', bump: 'A little bump · ease into the landing' };
        const message = event.type === 'deliver' ? '+' + event.points + ' ferry points · ' + event.combo + '× clean combo · Coins at results' : messages[event.type];
        if (message) { text('ghat-notice', message); noticeAge = 2.1; }
      },
      shake(seconds) { node('c').style.transform = seconds > 0 ? 'translateX(' + (Math.floor(seconds * 40) % 2 ? 1 : -1) + 'px)' : ''; },
    };
    service.hud = {
      ...original,
      bind(value) { handlers = value; original.bind({ ...value, ready() { value.ready?.(); if (active) node('interaction').focus({ preventScroll: true }); } }); },
      scene(route, info = {}) {
        original.scene(route, info); root.hidden = route !== 2; closeResult();
        if (route === 2) {
          node('app').dataset.scene = 'ghat'; node('gesture-pad').hidden = true;
          text('scene-title', 'Noon River Ghat Ferry'); text('chapter-label', 'Chapter 2 · ' + (info.mode === 'endless' ? 'Endless' : 'Campaign'));
          text('round-label', info.mode === 'endless' ? 'Endless · Monsoon 1' : 'Ferry 0/3 neighbours');
          text('ready-title', 'Noon River Ghat Ferry');
          node('ready-dialog').querySelector('.eyebrow').textContent = info.mode === 'endless' ? 'Endless · rising monsoon' : 'Chapter 2 · midday crossing';
          text('ready-description', (info.mode === 'endless' ? 'Ferry as many neighbours as you can. Monsoon currents, traffic and storm gusts grow every 20 seconds; docking zones tighten. ' : 'Ferry 3 neighbours in 90 seconds. ') + 'Hold and drag anywhere in the play area to steer and set thrust. Centre your drag to slow, or release to coast. Stop inside a landing ring to board or unload automatically. Three hard hull hits end the round. Keyboard: hold Space/Enter and use arrows or WASD.');
          text('ready-start', 'Cast off');
          node('interaction').setAttribute('aria-label', 'River ferry controls. Hold and drag anywhere in this play area to steer and set thrust. Centre the drag to slow; release to coast. Hold Space or Enter and use arrows or WASD. Stop in a landing ring to board or unload.');
          node('c').setAttribute('aria-label', 'Bright midday Bangladeshi river ghat: opposing wooden piers, waiting neighbours, a striped-shirt ferryman, drifting logs and passing country and cargo boats. The gold flag marks the next landing.');
          text('ghat-time', info.mode === 'endless' ? '0s' : '90s'); text('ghat-hull', 'Hull ◆◆◆'); text('ghat-destination', 'Hold still in the ring to board');
          text('ghat-notice', ''); if (info.start) original.closeDialogs(); renderer.resize();
        } else if (route === 'hub') {
          if (!restored) {
            restored = true; const checkpoint = save.get().checkpoint;
            if (checkpoint?.chapter === 2) {
              hubNavigation.select(2);
              if (checkpoint.mode === 'endless' && hubNavigation.inspect().mode !== 'endless') node('hub-mode').click();
            }
          }
          hubText();
        }
      },
      closeDialogs() { original.closeDialogs(); closeResult(); },
      result(result, reward) {
        if (result.chapter !== 2) { original.result?.(result, reward); return; }
        const stars = result.clear && result.mode === 'campaign' ? result.score >= 90 ? 3 : result.score >= 75 ? 2 : 1 : 0;
        text('ghat-result-title', result.mode === 'endless' ? 'The monsoon run is over' : result.clear ? 'Everyone safely across' : 'Round Failed');
        text('ghat-result-stars', stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : result.mode === 'endless' ? 'Monsoon ' + result.stats.tier : 'Try another crossing');
        text('ghat-result-summary', result.stats.delivered + ' ferried · hull ' + result.stats.hull + '/3 · ' + result.stats.cleanDocks + ' clean crossings · score ' + result.score + '/100');
        original.reward('ghat', reward);
        text('ghat-result-unlock', result.clear && result.mode === 'campaign' ? 'Chapter 3 and River Ghat Endless are unlocked.' : result.reason);
        node('ghat-next').hidden = !(result.clear && result.mode === 'campaign');
        dialog.showModal(); node(result.clear && result.mode === 'campaign' ? 'ghat-next' : 'ghat-retry').focus();
      },
      destroy() { abort.abort(); unsubscribe(); original.destroy(); },
    };
    return service;
  }
  PS.GhatUI = Object.freeze({ create });
})();
