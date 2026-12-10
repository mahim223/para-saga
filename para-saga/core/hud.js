(function () {
  'use strict';
  const PS = window.ParaSaga;
  function create({ save, economy }) {
    const controller = new AbortController(), signal = controller.signal;
    const node = id => document.getElementById(id);
    const nodes = Object.fromEntries(['coins', 'stars', 'hint', 'scene-title', 'chapter-label', 'chapters', 'hub', 'pause', 'restart', 'shop', 'charge-fill', 'shop-coins', 'shop-items', 'shop-status', 'storage-note', 'handedness', 'haptics', 'quality'].map(id => [id, node(id)]));
    const ready = node('ready-dialog'), pause = node('pause-dialog'), shop = node('shop-dialog');
    let handlers = {}, shopSession = '', currentRoute = 'hub', purchaseUntil = 0;
    const listen = (target, event, fn) => target.addEventListener(event, fn, { signal });
    for (const c of PS.chapters) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'chapter'; button.dataset.route = c.id;
      button.setAttribute('aria-label', 'Preview chapter ' + c.id + ': ' + c.title);
      const number = document.createElement('span'); number.textContent = '0' + c.id;
      const title = document.createElement('b'); title.textContent = c.short;
      const tag = document.createElement('span'); tag.textContent = 'preview';
      button.append(number, title, tag); nodes.chapters.append(button);
      listen(button, 'click', () => handlers.go?.(c.id));
    }
    function showDialog(dialog) { if (!dialog.open) dialog.showModal(); }
    function closeDialogs() { for (const dialog of [ready, pause, shop]) if (dialog.open) dialog.close(); }
    function showShop() { shopSession = PS.newId('shop'); nodes['shop-status'].textContent = ''; renderShop(); showDialog(shop); }
    function renderShop() {
      const state = save.get(); nodes['shop-coins'].textContent = state.coins;
      nodes['shop-items'].replaceChildren();
      for (const gear of economy.catalogue()) {
        const row = document.createElement('article'); row.className = 'shop-item';
        const detail = document.createElement('div'), title = document.createElement('h3'), benefit = document.createElement('p'), chapter = document.createElement('p'), next = document.createElement('p');
        title.textContent = gear.title + ' · ' + gear.level + '/3'; benefit.textContent = gear.benefit; chapter.textContent = gear.chapter || 'Every chapter';
        next.textContent = gear.cost == null ? 'Maximum rank reached' : 'Next: rank ' + (gear.level + 1) + ' · ' + gear.cost + ' coins' + (state.coins < gear.cost ? ' · Need ' + (gear.cost - state.coins) + ' more' : '');
        detail.append(title, benefit, chapter, next);
        const buy = document.createElement('button'); buy.type = 'button'; buy.dataset.upgrade = gear.scope + ':' + gear.id;
        buy.textContent = gear.cost == null ? 'Max rank' : gear.cost + ' coins'; buy.disabled = gear.cost == null || state.coins < gear.cost;
        buy.setAttribute('aria-label', 'Upgrade ' + gear.title + (gear.cost == null ? ', maximum rank' : ', ' + gear.cost + ' coins'));
        if (buy.disabled && gear.cost != null) buy.title = 'Earn ' + (gear.cost - state.coins) + ' more coins';
        buy.dataset.level = gear.level;
        row.append(detail, buy); nodes['shop-items'].append(row);
      }
    }
    function updateSave(state = save.get()) {
      nodes.coins.textContent = state.coins; nodes.stars.textContent = state.stars + ' / 15';
      nodes['storage-note'].hidden = save.available;
      nodes.handedness.textContent = state.settings.handedness === 'left' ? 'Left thumb' : 'Right thumb';
      nodes.haptics.textContent = state.settings.haptics ? 'Haptics on' : 'Haptics off'; nodes.haptics.setAttribute('aria-pressed', String(state.settings.haptics));
      nodes.quality.value = state.settings.quality;
      document.body.dataset.handedness = state.settings.handedness;
    }
    listen(nodes.pause, 'click', () => showDialog(pause));
    listen(node('resume'), 'click', () => pause.close());
    listen(nodes.restart, 'click', () => { closeDialogs(); handlers.restart?.(); });
    listen(nodes.hub, 'click', () => { closeDialogs(); handlers.go?.('hub'); });
    listen(nodes.shop, 'click', showShop);
    for (const button of document.querySelectorAll('[data-action="shop"]')) listen(button, 'click', showShop);
    listen(nodes['shop-items'], 'click', event => {
      const button = event.target.closest('button[data-upgrade]');
      if (!button || button.disabled || performance.now() < purchaseUntil) return;
      const [scope, id] = button.dataset.upgrade.split(':'), level = Number(button.dataset.level);
      const result = economy.purchase(scope, id, level, shopSession + ':' + scope + ':' + id + ':' + level);
      nodes['shop-status'].textContent = result.ok ? result.title + ' is now rank ' + result.level + '.' : result.reason;
      if (result.ok) { purchaseUntil = performance.now() + 300; handlers.purchase?.(); }
      renderShop();
      const next = nodes['shop-items'].querySelector('[data-upgrade="' + scope + ':' + id + '"]');
      if (next && !next.disabled) next.focus(); else node('shop-close').focus();
    });
    listen(node('shop-close'), 'click', () => shop.close());
    listen(node('ready-start'), 'click', () => ready.close());
    for (const button of document.querySelectorAll('[data-action="hub"]')) listen(button, 'click', () => { closeDialogs(); handlers.go?.('hub'); });
    listen(ready, 'close', () => handlers.ready?.());
    listen(nodes.handedness, 'click', () => save.settings({ handedness: save.get().settings.handedness === 'left' ? 'right' : 'left' }));
    listen(nodes.haptics, 'click', () => save.settings({ haptics: !save.get().settings.haptics }));
    listen(nodes.quality, 'change', () => save.settings({ quality: nodes.quality.value }));
    const unsubscribe = save.subscribe(updateSave); updateSave();
    return {
      bind(value) { handlers = value; },
      scene(route) {
        currentRoute = route; const c = PS.chapters.find(chapter => chapter.id === route);
        nodes['scene-title'].textContent = c ? c.title : 'The practice yard';
        nodes['chapter-label'].textContent = c ? 'Chapter ' + c.id + ' · control preview' : 'One day in the para';
        nodes.chapters.hidden = !!c; nodes.hub.disabled = !c;
        if (c) { node('ready-title').textContent = c.title; showDialog(ready); }
        this.hint(c ? 'Try its controls here. Chapter gameplay is coming next.' : 'Tap for sparks and 2 practice coins. Hold and drag to shape a trail.');
      },
      hint(text) { if (nodes.hint.textContent !== text) nodes.hint.textContent = text; },
      charge(value) { nodes['charge-fill'].style.width = Math.round(Math.min(1, Math.max(0, value)) * 100) + '%'; },
      reward(prefix, reward) {
        node(prefix + '-result-coins').textContent = '+' + reward.coins + ' Coins';
        const labels = { ordinary: 'clear', purse: 'purse', challenge: 'challenge', firstClear: 'first clear', participation: 'participation' };
        node(prefix + '-result-breakdown').textContent = Object.entries(reward.breakdown).filter(([, value]) => value > 0).map(([key, value]) => value + ' ' + labels[key]).join(' · ') || 'Keep practising for Coins';
      },
      showShop, closeDialogs,
      error(message) { this.hint('The yard could not start: ' + message); },
      inspect: () => ({ route: currentRoute, dialog: document.querySelector('dialog[open]')?.id || null }),
      destroy() { controller.abort(); unsubscribe(); },
    };
  }
  PS.HUD = Object.freeze({ create });
})();
