(function () {
  'use strict';
  const PS = window.ParaSaga;
  // Page-lifetime HUD composition. The stage owns no listeners and the shared shop stays untouched.
  function create({ hud: original, save, input, audio, renderer, hubNavigation }) {
    const abort = new AbortController(), node = id => document.getElementById(id);
    const root = node('tea-controls'), resultDialog = node('tea-result');
    const stationNodes = [...root.querySelectorAll('[data-tea-item]')], customerNodes = [...root.querySelectorAll('[data-tea-customer]')];
    let handlers = {}, state = null, mode = 'campaign', active = false, learned = false, noticeTime = 0, resumed = false, keyboardSelection = null;
    const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: abort.signal });
    const text = (element, value) => { if (element.textContent !== value) element.textContent = value; };
    function closeResult() { if (resultDialog.open) resultDialog.close(); }
    function hubText() {
      if (node('app').dataset.scene !== 'hub' || hubNavigation.selected !== 1 || save.get().chapterStars[1]) return;
      text(node('hub-status'), 'Unlocked · Serve the morning rush');
    }
    function guardAction(fn) { closeResult(); input.guard(); fn(); }
    listen(node('tea-retry'), 'click', () => guardAction(() => handlers.restart?.()));
    listen(node('tea-next'), 'click', () => guardAction(() => handlers.go?.(2)));
    listen(node('tea-return'), 'click', () => guardAction(() => handlers.go?.('hub')));
    listen(resultDialog, 'cancel', event => { event.preventDefault(); guardAction(() => handlers.go?.('hub')); });
    // Hub status is written synchronously by its own navigation listeners first.
    listen(node('chapters'), 'click', hubText); listen(node('hub-hotspots'), 'click', hubText);
    const unsubscribe = save.subscribe(hubText);
    function target(element) {
      if (element?.dataset.teaItem) return { type: 'station', item: element.dataset.teaItem };
      if (element?.dataset.teaCustomer && element.dataset.id) return { type: 'serve', customer: Number(element.dataset.id) };
      return null;
    }
    listen(node('interaction'), 'keydown', event => {
      if (['Space', 'Enter'].includes(event.code) && !event.repeat) keyboardSelection = target(event.target.closest('[data-tea-item], [data-tea-customer]'));
    });
    function hint() {
      root.dataset.hintDone = String(learned);
      node('tea-tutorial').setAttribute('aria-hidden', String(learned));
    }
    function update(value, gear, dt, dragging) {
      state = value; noticeTime = Math.max(0, noticeTime - dt);
      text(node('round-label'), (mode === 'endless' ? 'Endless · Rush ' + state.tier : 'Serve ' + state.served + '/10') + ' · ' + state.missed + '/3 missed');
      text(node('tea-time'), mode === 'endless' ? Math.floor(state.time) + 's · ' + state.served + ' served' : Math.max(0, Math.ceil(75 - state.time)) + 's');
      const focus = state.selected ? PS.Tea.RECIPES[state.selected].name + ' ready to serve' : 'Catch the READY window';
      original.hint(focus + (state.combo > 1 ? ' · ' + state.combo + '× combo' : ''));
      for (const element of stationNodes) {
        const id = element.dataset.teaItem, station = state.stations[id], recipe = PS.Tea.RECIPES[id];
        element.dataset.phase = station.phase; element.setAttribute('aria-pressed', String(state.selected === id));
        const status = station.phase === 'heating' ? 'Heating…' : station.phase === 'ready' ? 'READY · tap!' : station.phase === 'stock' ? 'Prepared · serve' : station.phase === 'cooling' ? 'Cooling…' : 'Tap to prep';
        text(element.querySelector('.tea-station-status'), status);
        element.setAttribute('aria-label', recipe.name + ': ' + status);
        const total = recipe.heat + recipe.window * gear.margin - gear.overshoot;
        element.querySelector('.tea-meter i').style.width = (['heating', 'ready'].includes(station.phase) ? Math.min(1, station.elapsed / total) * 100 : station.phase === 'stock' ? 100 : 0) + '%';
        element.querySelector('.tea-window').style.left = recipe.heat / total * 100 + '%';
      }
      for (let i = 0; i < customerNodes.length; i++) {
        const element = customerNodes[i], customer = state.customers[i];
        element.dataset.id = customer ? customer.id : ''; element.dataset.vip = String(!!customer?.vip);
        element.setAttribute('aria-disabled', String(!customer || customer.arriveIn > .01));
        element.dataset.waiting = String(!!customer);
        const signature = customer ? customer.id + ':' + customer.order.join(',') : '';
        if (element.dataset.order !== signature) {
          element.dataset.order = signature;
          const content = element.querySelector('.tea-order'); content.replaceChildren();
          if (customer) for (const id of customer.order) { const span = document.createElement('span'); span.className = 'tea-icon tea-icon-' + id; span.textContent = PS.Tea.RECIPES[id].mark; content.append(span); }
          text(element.querySelector('.tea-customer-name'), customer ? (customer.vip ? 'VIP ' : 'Neighbour ') + customer.id : 'Next arrival');
          element.setAttribute('aria-label', customer ? (customer.vip ? 'VIP ' : 'Neighbour ') + customer.id + ': ' + customer.order.map(id => PS.Tea.RECIPES[id].name).join(' and ') : 'Waiting for a customer');
        }
        element.querySelector('.tea-patience i').style.width = customer ? Math.max(0, customer.remaining / customer.patience * 100) + '%' : '0%';
        element.dataset.urgent = String(!!customer && customer.remaining / customer.patience < .3);
      }
      node('tea-notice').style.opacity = noticeTime > 0 ? '1' : '0';
      const carry = node('tea-carry'); carry.hidden = !dragging;
      if (dragging) {
        const rect = node('c').getBoundingClientRect();
        text(carry, PS.Tea.RECIPES[dragging.item].mark);
        carry.style.left = rect.left + dragging.x / 360 * rect.width + 'px';
        carry.style.top = rect.top + dragging.y / 280 * rect.height - 52 + 'px';
      }
    }
    const service = {
      enter(context) { active = true; mode = context.mode; state = null; learned = learned || save.get().chapterStars[1] > 0; noticeTime = 0; hint(); },
      exit() { active = false; state = null; keyboardSelection = null; root.hidden = true; node('tea-carry').hidden = true; node('c').style.transform = ''; closeResult(); },
      hit(event) {
        if (!active) return null;
        const rect = node('c').getBoundingClientRect(), x = rect.left + event.x / 360 * rect.width, y = rect.top + event.y / 280 * rect.height;
        for (const element of [...stationNodes, ...customerNodes]) {
          const b = element.getBoundingClientRect(); if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return target(element);
        }
        return null;
      },
      keyboardTarget() { const selected = keyboardSelection; keyboardSelection = null; return selected; },
      update,
      learn() { learned = true; hint(); },
      notice(event) {
        const messages = { overboil: 'Boiled over! Cool down, then try again.', early: event.cooling ? 'Cooling down…' : 'Still heating · wait for READY', wrong: 'That neighbour ordered something else', miss: 'A neighbour left · ' + (state?.missed || '') + '/3 missed', collect: 'Ready to serve · tap or drag to a neighbour' };
        const message = event.type === 'serve' ? '+' + event.points + ' points' + (event.combo > 1 ? ' · ' + event.combo + '× combo!' : ' · Thank you!') : messages[event.type];
        if (message) { text(node('tea-notice'), message); noticeTime = 1.8; }
      },
      shake(seconds) { node('c').style.transform = seconds > 0 ? 'translateX(' + (Math.floor(seconds * 40) % 2 ? 1 : -1) + 'px)' : ''; },
    };
    service.hud = {
      ...original,
      bind(value) { handlers = value; original.bind({ ...value, ready() { value.ready?.(); if (active) node('interaction').focus({ preventScroll: true }); } }); },
      scene(route, info = {}) {
        original.scene(route); root.hidden = route !== 1; closeResult();
        if (route === 1) {
          node('app').dataset.scene = 'tea'; node('gesture-pad').hidden = true;
          text(node('scene-title'), 'Morning Tea Stall Rush');
          text(node('chapter-label'), 'Chapter 1 · ' + (info.mode === 'endless' ? 'Endless' : 'Campaign'));
          text(node('round-label'), info.mode === 'endless' ? 'Endless · Rush 1 · 0/3 missed' : 'Serve 0/10 · 0/3 missed');
          text(node('ready-title'), 'Morning Tea Stall Rush'); text(node('ready-dialog').querySelector('.eyebrow'), info.mode === 'endless' ? 'Endless · morning rush' : 'Chapter 1 · morning rush');
          text(node('ready-description'), info.mode === 'endless' ? 'Keep the stall running! Rushes grow faster, VIPs lose patience, and neighbours order more than one item. Three missed customers end your run.' : 'Serve 10 neighbours in 75 seconds. Tap a tea or singara station to prep; tap again at READY. Tap a prepared item, then its customer, or drag it onto their order. Three missed customers end the round.');
          text(node('ready-start'), 'Open the stall');
          node('interaction').setAttribute('aria-label', 'Tea stall. Tap a station to heat, tap at READY, then tap or drag to a customer. Keyboard: Space or Enter uses the next needed item; hold and use arrows or WASD to choose. Tab focuses a station or customer.');
          node('c').setAttribute('aria-label', 'Golden morning at a Bangladeshi street tea stall with a clay stove, kettle, biscuit jars, bench and waiting neighbours.');
          if (info.start) original.closeDialogs();
          renderer.resize();
        } else {
          text(node('ready-start'), 'Try controls'); text(node('ready-dialog').querySelector('.eyebrow'), 'Chapter control preview');
          if (route === 'hub') {
            if (!resumed) {
              resumed = true;
              const checkpoint = save.get().checkpoint;
              if (checkpoint?.chapter === 1 && checkpoint.mode === 'endless' && hubNavigation.inspect().mode !== 'endless') node('hub-mode').click();
            }
            hubText();
          }
        }
      },
      closeDialogs() { original.closeDialogs(); closeResult(); },
      result(result, reward) {
        const stars = result.clear && result.mode === 'campaign' ? result.score >= 90 ? 3 : result.score >= 75 ? 2 : 1 : 0;
        text(node('tea-result-title'), result.mode === 'endless' ? 'The rush is over' : result.clear ? 'A good morning in the para' : 'Round Failed');
        text(node('tea-result-stars'), stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : result.mode === 'endless' ? 'Rush ' + (state?.tier || 1) : 'Try another morning');
        text(node('tea-result-summary'), result.stats.served + ' served · ' + result.stats.missed + ' missed · best combo ' + result.stats.bestCombo + ' · score ' + result.score + '/100');
        original.reward('tea', reward);
        text(node('tea-result-unlock'), result.clear && result.mode === 'campaign' ? 'Chapter 2 and Tea Stall Endless are unlocked.' : result.reason);
        node('tea-next').hidden = !(result.clear && result.mode === 'campaign');
        node('tea-retry').textContent = 'Restart';
        node('tea-carry').hidden = true; resultDialog.showModal(); node(result.clear && result.mode === 'campaign' ? 'tea-next' : 'tea-retry').focus();
      },
      destroy() { abort.abort(); unsubscribe(); original.destroy(); },
    };
    return service;
  }
  PS.TeaUI = Object.freeze({ create });
})();
