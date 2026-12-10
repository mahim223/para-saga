(function () {
  'use strict';
  const PS = window.ParaSaga;
  // The page owns this composition; the stage only supplies state and action feedback.
  function create({ hud: original, save, input, renderer, hubNavigation }) {
    const abort = new AbortController(), node = id => document.getElementById(id);
    const root = node('football-controls'), dialog = node('football-result');
    let handlers = {}, active = false, learned = false, noticeAge = 0, mode = 'campaign', restored = false;
    const text = (id, value) => { const element = node(id); if (element.textContent !== value) element.textContent = value; };
    const listen = (element, type, fn) => element.addEventListener(type, fn, { signal: abort.signal });
    function closeResult() { if (dialog.open) dialog.close(); }
    function navigate(fn) { closeResult(); input.guard(); fn(); }
    listen(node('football-retry'), 'click', () => navigate(() => handlers.restart?.()));
    listen(node('football-next'), 'click', () => navigate(() => handlers.go?.(4)));
    listen(node('football-return'), 'click', () => navigate(() => handlers.go?.('hub')));
    listen(dialog, 'cancel', event => { event.preventDefault(); navigate(() => handlers.go?.('hub')); });
    function hubText() {
      const state = save.get();
      if (node('app').dataset.scene === 'hub' && hubNavigation.selected === 3 && state.unlockedChapters.includes(3) && !state.chapterStars[3]) text('hub-status', 'Unlocked · Score 5 goals in the neighbourhood cup');
    }
    for (const id of ['chapters', 'hub-hotspots', 'hub-mode']) listen(node(id), 'click', hubText);
    const unsubscribe = save.subscribe(hubText);
    function hint() { root.dataset.learned = String(learned); node('football-tutorial').setAttribute('aria-hidden', String(learned)); }
    const service = {
      enter(context) { active = true; mode = context.mode; learned = learned || save.get().chapterStars[3] > 0; noticeAge = 0; hint(); },
      exit() { active = false; root.hidden = true; node('c').style.transform = ''; closeResult(); },
      learn() { if (!learned) { learned = true; hint(); } },
      update(state, gear, dt, preview) {
        noticeAge = Math.max(0, noticeAge - dt);
        const round = state.round;
        text('round-label', mode === 'endless' ? 'Endless · ' + state.goals + ' goal streak' : 'Cup ' + round + '/3 · Goals ' + state.goals + '/5');
        text('football-time', mode === 'endless' ? 'Tier ' + round : Math.max(0, Math.ceil(90 - state.time)) + 's');
        text('football-shots', mode === 'endless' ? 'Sudden death' : 'Shot ' + Math.min(10, state.shots + (state.phase === 'aim' ? 1 : 0)) + '/10');
        text('football-wind', 'Wind ' + (Math.abs(state.wind) < .12 ? '· calm' : state.wind < 0 ? '←' : '→') + ' ' + Math.abs(state.wind).toFixed(1));
        const cue = state.phase === 'aim' ? preview ? preview.overcharge > .05 ? 'Too much lift · release sooner' : 'Release to kick' : 'Swipe up · diagonal to aim'
          : state.phase === 'flight' ? state.keeper.phase === 'tell' ? 'Keeper commits ' + (state.keeper.direction < 0 ? '←' : '→') : 'Bend it past the keeper' : state.last?.kind === 'goal' ? state.last.corner ? 'Top corner!' : 'GOAL!' : state.last?.kind === 'post' ? 'Off the woodwork!' : state.last?.kind === 'save' ? 'Saved · try the other corner' : state.last?.kind === 'wall' ? 'Blocked · bend around the wall' : 'Wide · reset your aim';
        text('football-cue', cue);
        text('football-combo', state.combo > 1 ? state.combo + '× combo · ' + state.points + ' points' : 'Top-corner rings · +5 coin challenge');
        node('football-power-fill').style.width = (preview ? preview.power * 100 : 0) + '%';
        root.dataset.overcharge = String(!!preview && preview.overcharge > .05);
        node('football-notice').style.opacity = noticeAge > 0 ? '1' : '0';
        const floating = node('football-float'); floating.style.opacity = noticeAge > .4 && state.phase === 'reaction' && state.last?.kind === 'goal' ? '1' : '0';
        floating.style.transform = 'translateY(' + Math.round((Math.max(0, 2 - noticeAge)) * -12) + 'px)';
        original.hint(mode === 'endless' ? 'One miss ends the streak · ' + state.goals + ' goals' : '5 goals from 10 shots · 3 rounds · top-corner challenge +5 Coins');
      },
      notice(event) {
        const messages = { gesture: 'Swipe upward to kick · draw a hook to add curve', post: 'CLANG · the post!', save: 'Saved!', wall: 'The wall blocks it', wide: 'Just wide', whistle: 'Round ' + event.round + (event.round > 1 ? ' · watch the wind and wall' : ' · find a corner') };
        const message = event.type === 'goal' ? (event.corner ? 'TOP CORNER · ' : 'GOAL · ') + event.combo + '× combo · +' + event.points + ' points' + (event.bonus ? ' · +5 Coins at results' : '') : messages[event.type];
        if (message) { text('football-notice', message); noticeAge = event.type === 'whistle' ? 1.2 : 2; }
        if (event.type === 'goal') text('football-float', (event.bonus ? '+5 Coins · ' : '') + event.combo + '× combo');
      },
      shake(seconds) { node('c').style.transform = seconds > 0 ? 'translateX(' + (Math.floor(seconds * 40) % 2 ? 1 : -1) + 'px)' : ''; },
    };
    service.hud = {
      ...original,
      bind(value) { handlers = value; original.bind({ ...value, ready() { value.ready?.(); if (active) node('interaction').focus({ preventScroll: true }); } }); },
      scene(route, info = {}) {
        original.scene(route, info); root.hidden = route !== 3; closeResult();
        if (route === 3) {
          node('app').dataset.scene = 'football'; node('gesture-pad').hidden = true;
          text('scene-title', 'Street Football'); text('chapter-label', 'Chapter 3 · Afternoon · ' + (info.mode === 'endless' ? 'Endless' : 'Campaign'));
          text('round-label', info.mode === 'endless' ? 'Endless · 0 goal streak' : 'Cup 1/3 · Goals 0/5');
          text('ready-title', 'Afternoon Street Football');
          node('ready-dialog').querySelector('.eyebrow').textContent = info.mode === 'endless' ? 'Endless · sudden-death streak' : 'Chapter 3 · neighbourhood cup';
          text('ready-description', (info.mode === 'endless' ? 'Score a streak. One save, block or miss ends the run. Wind, moving walls and keeper reactions toughen every two shots. ' : 'Score 5 goals from up to 10 shots in 90 seconds. Three rounds bring stronger wind, moving walls and a quicker keeper. ') + 'Swipe upward anywhere in the kick area; diagonal aims left or right. Draw a curved swipe to bend the ball. A fast swipe adds power; a brief hold adds loft. Gold top-corner rings earn a +5 Coin challenge at results. Tap for a low kick. Keyboard: hold Space/Enter, aim with arrows or WASD, then release.');
          text('ready-start', 'Kick off');
          node('interaction').setAttribute('aria-label', 'Street football kick zone. Swipe upward or diagonally anywhere here to shoot. Curve the swipe for spin. Tap for a low kick. Keyboard: hold Space or Enter, aim with arrows or WASD and release.');
          node('c').setAttribute('aria-label', 'Golden afternoon neighbourhood football pitch: chalk lines on dirt and grass, a netted goal, brick wall, cheering neighbours, moving defenders and a diving keeper. A hard shadow directly below the ball shows its height. Gold rings mark the top corners.');
          text('football-time', info.mode === 'endless' ? 'Tier 1' : '90s'); text('football-shots', info.mode === 'endless' ? 'Sudden death' : 'Shot 1/10'); text('football-cue', 'Swipe up · diagonal to aim'); text('football-notice', '');
          if (info.start) original.closeDialogs(); renderer.resize();
        } else if (route === 'hub') {
          if (!restored) {
            restored = true; const checkpoint = save.get().checkpoint;
            if (checkpoint?.chapter === 3) {
              hubNavigation.select(3);
              if (checkpoint.mode === 'endless' && hubNavigation.inspect().mode !== 'endless') node('hub-mode').click();
            }
          }
          hubText();
        }
      },
      closeDialogs() { original.closeDialogs(); closeResult(); },
      result(result, reward) {
        if (result.chapter !== 3) { original.result?.(result, reward); return; }
        const stars = result.clear && result.mode === 'campaign' ? result.score >= 90 ? 3 : result.score >= 75 ? 2 : 1 : 0;
        text('football-result-title', result.mode === 'endless' ? 'The final whistle' : result.clear ? 'Neighbourhood cup champions!' : 'Round Failed');
        text('football-result-stars', stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : result.mode === 'endless' ? result.stats.goals + ' goal streak' : 'Another kick, another chance');
        text('football-result-summary', result.stats.goals + ' goals / ' + result.stats.shots + ' shots · ' + result.stats.corners + ' top corners · best combo ' + result.stats.bestCombo + ' · score ' + result.score + '/100');
        original.reward('football', reward);
        text('football-result-unlock', result.clear && result.mode === 'campaign' ? 'Chapter 4 and Street Football Endless are unlocked.' : result.reason);
        node('football-next').hidden = !(result.clear && result.mode === 'campaign');
        dialog.showModal(); node(result.clear && result.mode === 'campaign' ? 'football-next' : 'football-retry').focus();
      },
      destroy() { abort.abort(); unsubscribe(); original.destroy(); },
    };
    return service;
  }
  PS.FootballUI = Object.freeze({ create });
})();
