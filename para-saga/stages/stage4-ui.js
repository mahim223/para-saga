(function () {
  'use strict';
  const PS = window.ParaSaga;
  function create({ hud: original, save, input, renderer, hubNavigation }) {
    const abort = new AbortController(), node = id => document.getElementById(id);
    const root = node('kite-controls'), dialog = node('kite-result');
    let handlers = {}, active = false, learned = false, noticeAge = 0, mode = 'campaign', restored = false;
    const text = (id, value) => { const element = node(id); if (element.textContent !== value) element.textContent = value; };
    const listen = (element, type, fn) => element.addEventListener(type, fn, { signal: abort.signal });
    function closeResult() { if (dialog.open) dialog.close(); }
    function navigate(fn) { closeResult(); input.guard(); fn(); }
    listen(node('kite-retry'), 'click', () => navigate(() => handlers.restart?.()));
    listen(node('kite-next'), 'click', () => navigate(() => handlers.go?.(5)));
    listen(node('kite-return'), 'click', () => navigate(() => handlers.go?.('hub')));
    listen(dialog, 'cancel', event => { event.preventDefault(); navigate(() => handlers.go?.('hub')); });
    function hubText() {
      const state = save.get();
      if (node('app').dataset.scene === 'hub' && hubNavigation.selected === 4 && state.unlockedChapters.includes(4) && !state.chapterStars[4]) text('hub-status', 'Unlocked · Cut 3 rivals, including the Red/Gold boss');
    }
    for (const id of ['chapters', 'hub-hotspots', 'hub-mode']) listen(node(id), 'click', hubText);
    const unsubscribe = save.subscribe(hubText);
    function hint() { root.dataset.learned = String(learned); node('kite-tutorial').setAttribute('aria-hidden', String(learned)); }
    const service = {
      enter(context) { active = true; mode = context.mode; learned = learned || save.get().chapterStars[4] > 0; noticeAge = 0; hint(); },
      exit() { active = false; root.hidden = true; node('c').style.transform = ''; closeResult(); },
      learn() { if (!learned) { learned = true; hint(); } },
      update(state, gear, dt) {
        noticeAge = Math.max(0, noticeAge - dt);
        const p = state.player, wind = state.wind, danger = p.tension >= .8;
        text('round-label', (mode === 'endless' ? 'Endless · Wave ' : 'Wave ') + state.wave + (mode === 'campaign' ? '/3' : '') + ' · Cuts ' + state.cuts + (mode === 'campaign' ? '/3' : ''));
        text('kite-time', mode === 'endless' ? 'Tier ' + state.rules.tier : Math.max(0, Math.ceil(90 - state.time)) + 's');
        text('kite-lives', 'Kites ' + '◆'.repeat(state.lives) + '◇'.repeat(state.lost));
        text('kite-wind', wind.warning ? 'Gust soon ' + (wind.direction < 0 ? '←' : '→') : 'Wind ' + (wind.x < 0 ? '←' : '→') + ' ' + Math.abs(wind.x).toFixed(1));
        const cue = state.recovery ? 'New kite · breathe, then pull' : state.phase === 'between' ? state.wave === 3 && mode === 'campaign' ? 'Boss cut · the roof cheers!' : 'Wave clear · pay out' : danger ? '!! LINE STRAIN · release now' : state.crossing?.intent === 'tell' ? '! Rival winds up · release to defend' : state.crossing ? p.pulling ? 'CROSS · keep the cutting angle' : 'CROSS · centre & hold for Taan' : p.pulling ? 'Taan · pulling ↑' : 'Dhil · drag sideways to cross';
        text('kite-cue', cue);
        text('kite-combo', state.combo > 1 ? state.combo + '× combo · ' + state.points + ' points' : state.rules.boss ? 'Red/Gold Boss · fast weave' : 'No lost kite · +5 Coin challenge');
        text('kite-tension-label', 'Tension ' + Math.round(p.tension * 100) + '% · ' + (danger ? '!! release' : p.pulling ? 'TAAN' : 'DHIL'));
        node('kite-tension').setAttribute('aria-valuenow', String(Math.round(p.tension * 100)));
        node('kite-tension-fill').style.width = p.tension * 100 + '%'; root.dataset.danger = String(danger); root.dataset.pulling = String(p.pulling);
        node('kite-notice').style.opacity = noticeAge > 0 ? '1' : '0';
        node('kite-float').style.opacity = noticeAge > .45 && state.combo > 0 ? '1' : '0';
        original.hint(mode === 'endless' ? 'Cut the weave · release before strain · three lost kites end the run' : 'Cut 3 rivals · hold to pull, drag to steer · release before the line snaps');
      },
      notice(event) {
        let message;
        if (event.type === 'wave') message = event.boss ? 'Wave 3 · RED/GOLD BOSS · watch its fast weave' : 'Wave ' + event.wave + ' · cross the strings, then pull';
        if (event.type === 'lost') message = 'STRING SNAP · ' + event.reason;
        if (event.type === 'cut') { message = (event.boss ? 'BOSS CUT!' : 'KITE CUT!') + ' · ' + event.combo + '× combo'; text('kite-float', (event.bonus ? '+5 Coins at results · ' : '') + event.combo + '× combo'); }
        if (message) { text('kite-notice', message); noticeAge = 2; }
      },
      shake(seconds) { node('c').style.transform = seconds > 0 ? 'translateX(' + (Math.floor(seconds * 40) % 2 ? 1 : -1) + 'px)' : ''; },
    };
    service.hud = {
      ...original,
      bind(value) { handlers = value; original.bind({ ...value, ready() { value.ready?.(); if (active) node('interaction').focus({ preventScroll: true }); } }); },
      scene(route, info = {}) {
        original.scene(route, info); root.hidden = route !== 4; closeResult();
        if (route === 4) {
          node('app').dataset.scene = 'kite'; node('gesture-pad').hidden = true;
          text('scene-title', 'Rooftop Kite Duel'); text('chapter-label', 'Chapter 4 · Sunset · ' + (info.mode === 'endless' ? 'Endless' : 'Campaign'));
          text('round-label', 'Wave 1' + (info.mode === 'endless' ? '' : '/3') + ' · Cuts 0');
          text('ready-title', 'Sunset Rooftop Kite Duel');
          node('ready-dialog').querySelector('.eyebrow').textContent = info.mode === 'endless' ? 'Endless · rising rooftop rivalry' : 'Chapter 4 · sunset duel';
          text('ready-description', (info.mode === 'endless' ? 'Survive escalating multi-kite waves and stronger gusts. ' : 'Cut three rival kites in 90 seconds, ending with the fast Red/Gold boss. ') + 'Hold still for Taan: pull, climb and cut. Drag sideways for Dhil: pay out and steer into a crossing. Centre the drag to pull again; release to recover. Pull when the strings cross, but release at the !! strain band. A marked rival attack gives time to defend. Three lost kites end the round. Keyboard: hold Space/Enter to pull, arrows or WASD to steer, release to pay out. No lost kite earns +5 Coins at results.');
          text('ready-start', 'Fly the kite');
          node('interaction').setAttribute('aria-label', 'Kite duel. Hold for Taan, pull and climb. Drag left or right for Dhil, slack and steer. Centre the drag to pull again. Release before the strain band. Keyboard: hold Space or Enter and steer with arrows or WASD.');
          node('c').setAttribute('aria-label', 'Golden orange and violet Dhaka rooftop at sunset, parapets, ribbed water tank, drying clothes, potted plants and a child holding a latai. Teal and gold player kite and patterned rival kites fly in three dimensions; hard diamond shadows land on the roof.');
          text('kite-time', info.mode === 'endless' ? 'Tier 1' : '90s'); text('kite-lives', 'Kites ◆◆◆'); text('kite-notice', '');
          if (info.start) original.closeDialogs(); renderer.resize();
        } else if (route === 'hub') {
          if (!restored) {
            restored = true; const checkpoint = save.get().checkpoint;
            if (checkpoint?.chapter === 4) { hubNavigation.select(4); if (checkpoint.mode === 'endless' && hubNavigation.inspect().mode !== 'endless') node('hub-mode').click(); }
          }
          hubText();
        }
      },
      closeDialogs() { original.closeDialogs(); closeResult(); },
      result(result, reward) {
        if (result.chapter !== 4) { original.result?.(result, reward); return; }
        const stars = result.clear && result.mode === 'campaign' ? result.score >= 90 ? 3 : result.score >= 75 ? 2 : 1 : 0;
        text('kite-result-title', result.mode === 'endless' ? 'The last kite at sunset' : result.clear ? 'Sunset rooftop champions!' : 'Round Failed');
        text('kite-result-stars', stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : result.mode === 'endless' ? result.stats.cuts + ' rival cuts' : 'A new kite, another chance');
        text('kite-result-summary', result.stats.cuts + ' rivals cut · ' + result.stats.lost + ' kites lost · best combo ' + result.stats.bestCombo + ' · score ' + result.score + '/100');
        original.reward('kite', reward);
        text('kite-result-unlock', result.clear && result.mode === 'campaign' ? 'Chapter 5 and Rooftop Kite Endless are unlocked.' : result.reason);
        node('kite-next').hidden = !(result.clear && result.mode === 'campaign');
        dialog.showModal(); node(result.clear && result.mode === 'campaign' ? 'kite-next' : 'kite-retry').focus();
      },
      destroy() { abort.abort(); unsubscribe(); original.destroy(); },
    };
    return service;
  }
  PS.KiteUI = Object.freeze({ create });
})();
