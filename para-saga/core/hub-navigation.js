(function () {
  'use strict';
  const PS = window.ParaSaga;
  function chapterStatus(state, id) {
    const unlocked = state.unlockedChapters.includes(id), stars = state.chapterStars[id] || 0;
    return { id, unlocked, stars, cleared: unlocked && stars > 0, requirement: unlocked ? '' : 'Clear Chapter ' + (id - 1) + ' first' };
  }

  // Composes the existing HUD. The shop, settings and preview dialogs keep their original handlers.
  function create({ save, renderer, hud: original, audio }) {
    const controller = new AbortController(), signal = controller.signal;
    const node = id => document.getElementById(id);
    const layer = node('hub-hotspots'), cards = node('chapters'), panel = node('hub-panel');
    const play = node('play-chapter'), modeButton = node('hub-mode'), shop = node('shop');
    const canvas = node('c'), frame = node('playfield');
    let state = save.get(), selected = 1, mode = 'campaign', route = 'hub', handlers = {}, zones = [];
    const buttons = new Map();
    const listen = (target, type, fn) => target.addEventListener(type, fn, { signal });
    const blocked = () => !!document.querySelector('dialog[open]') || node('pp-list')?.hidden === false;
    const status = id => chapterStatus(state, id);

    function layout() {
      if (route !== 'hub' || !zones.length) return;
      const rect = canvas.getBoundingClientRect(), parent = frame.getBoundingClientRect();
      for (const zone of zones) {
        const p = renderer.project(zone.x, zone.y, zone.z), button = buttons.get(zone.id);
        if (!button) continue;
        button.style.left = rect.left - parent.left + p.sx / canvas.width * rect.width + 'px';
        button.style.top = rect.top - parent.top + p.sy / canvas.height * rect.height + 'px';
        button.style.width = Math.max(48, zone.width * rect.width / canvas.width) + 'px';
        button.style.height = Math.max(48, zone.height * rect.height / canvas.height) + 'px';
      }
    }
    function refresh() {
      const current = status(selected), chapter = PS.chapters[selected - 1];
      if (!current.cleared) mode = 'campaign';
      for (const c of PS.chapters) {
        const value = status(c.id), card = cards.querySelector('[data-route="' + c.id + '"]'), hit = buttons.get(c.id);
        const label = 'Chapter ' + c.id + ': ' + c.title + '. ' + (value.unlocked ? value.cleared ? value.stars + ' of 3 stars earned.' : 'Unlocked.' : 'Locked. ' + value.requirement + '.');
        for (const button of [card, hit]) if (button) {
          button.dataset.state = value.unlocked ? value.cleared ? 'cleared' : 'unlocked' : 'locked';
          button.setAttribute('aria-label', 'Select ' + label);
          button.setAttribute('aria-pressed', String(c.id === selected));
        }
        if (card) card.lastElementChild.textContent = value.unlocked ? value.cleared ? '★'.repeat(value.stars) + '☆'.repeat(3 - value.stars) : 'Ready' : 'Locked';
      }
      panel.dataset.selected = selected;
      node('selected-chapter').textContent = chapter.title;
      node('hub-status').textContent = current.unlocked ? current.cleared ? '★'.repeat(current.stars) + '☆'.repeat(3 - current.stars) + ' · Cleared · Choose a mode' : 'Unlocked · Campaign control preview' : 'Locked · ' + current.requirement;
      modeButton.hidden = !current.cleared;
      modeButton.textContent = mode === 'endless' ? 'Endless' : 'Campaign';
      modeButton.setAttribute('aria-pressed', String(mode === 'endless'));
      modeButton.setAttribute('aria-label', 'Endless mode');
      play.disabled = !current.unlocked;
      play.textContent = current.unlocked ? mode === 'endless' ? 'Play Endless' : 'Play Campaign' : 'Locked';
      play.setAttribute('aria-describedby', 'hub-status');
      if (route === 'hub') layout();
    }
    function select(id, sound = false) {
      id = Number(id);
      if (route !== 'hub' || !PS.chapters.some(c => c.id === id) || blocked()) return false;
      const changed = selected !== id;
      selected = id;
      if (changed) mode = 'campaign';
      refresh();
      if (sound && changed) audio.play('tap', .4);
      return true;
    }
    function mount(value) {
      zones = value;
      if (!buttons.size) for (const zone of zones) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'hub-zone'; button.dataset.zone = zone.id;
        const label = document.createElement('span'); label.className = 'sr-only'; label.textContent = PS.chapters[zone.id - 1].title;
        button.append(label); layer.append(button); buttons.set(zone.id, button);
      }
      refresh();
    }
    function setRoute(next) {
      route = next;
      const isHub = route === 'hub';
      node('app').dataset.scene = isHub ? 'hub' : 'preview';
      panel.hidden = layer.hidden = !isHub;
      node('gesture-pad').hidden = isHub;
      node('hint').hidden = isHub;
      node('interaction').setAttribute('aria-label', isHub ? 'Neighbourhood map. Select one of the five numbered places, or use the chapter cards below.' : 'Game controls. Tap, hold, or drag in the lower area. Hold Space and use the arrows, then release.');
      canvas.setAttribute('aria-label', isHub ? 'Five places connected by a neighbourhood crossroad: tea stall, river pier, football pitch, rooftop and courtyard gate.' : 'Isometric chapter control preview.');
      node('round-label').textContent = isHub ? 'Explore' : 'Practice';
      if (isHub) {
        node('scene-title').textContent = 'Your neighbourhood';
        node('chapter-label').textContent = 'Tap a place · choose a chapter';
        node('hub-actions').prepend(shop);
        refresh();
      } else {
        node('game-toolbar').insertBefore(shop, node('mute'));
        const requestedMode = Number(route) === selected ? mode : 'campaign';
        node('ready-description').textContent = (requestedMode === 'endless' ? 'Endless' : 'Campaign') + ' control preview. The chapter game is coming next. Try its gesture and effects here.';
      }
      // CSS changes the available canvas space without a window resize.
      renderer.resize(); layout();
    }
    listen(layer, 'click', event => { const target = event.target.closest('[data-zone]'); if (target) select(target.dataset.zone, true); });
    for (const target of [layer, cards]) {
      listen(target, 'focusin', event => { const button = event.target.closest('[data-zone], [data-route]'); if (button) select(button.dataset.zone || button.dataset.route); });
      listen(target, 'keydown', event => {
        if (route !== 'hub' || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const id = event.key === 'Home' ? 1 : event.key === 'End' ? 5 : (selected - 1 + (event.key === 'ArrowRight' ? 1 : 4)) % 5 + 1;
        select(id); (target === layer ? buttons.get(id) : cards.querySelector('[data-route="' + id + '"]'))?.focus({ preventScroll: true });
      });
    }
    listen(modeButton, 'click', () => { if (status(selected).cleared && !blocked()) { mode = mode === 'campaign' ? 'endless' : 'campaign'; refresh(); } });
    listen(play, 'click', () => {
      if (route !== 'hub' || blocked() || !status(selected).unlocked) return;
      handlers.go?.(selected);
    });
    const observer = new ResizeObserver(layout);
    observer.observe(frame); observer.observe(canvas);
    const unsubscribe = save.subscribe(value => { state = value; refresh(); });
    const facade = {
      ...original,
      bind(value) {
        handlers = value;
        original.bind({ ...value, go(next) { return route === 'hub' && next !== 'hub' ? select(next, true) : value.go(next); } });
      },
      scene(next) { original.scene(next); setRoute(next); },
      destroy() { observer.disconnect(); controller.abort(); unsubscribe(); original.destroy(); },
    };
    return { hud: facade, mount, select, status, get selected() { return selected; },
      inspect: () => ({ selected, mode, route, status: status(selected), zones: zones.map(zone => ({ ...zone, screen: renderer.project(zone.x, zone.y, zone.z) })) }),
    };
  }
  PS.HubNavigation = Object.freeze({ create, chapterStatus });
})();
