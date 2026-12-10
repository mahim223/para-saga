(function () {
  'use strict';
  const clampValue = (v, min, max) => Math.max(min, Math.min(max, v));
  function toCanvas(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left) * canvas.width / (rect.width || 1), y: (clientY - rect.top) * canvas.height / (rect.height || 1) };
  }
  function describePath(points) {
    let length = 0, turn = 0;
    for (let i = 1; i < points.length; i++) {
      const dx = points[i].x - points[i - 1].x, dy = points[i].y - points[i - 1].y;
      length += Math.hypot(dx, dy);
      if (i > 1) {
        const ax = points[i - 1].x - points[i - 2].x, ay = points[i - 1].y - points[i - 2].y;
        if (Math.hypot(ax, ay) > .5 && Math.hypot(dx, dy) > .5) turn += Math.atan2(ax * dy - ay * dx, ax * dx + ay * dy);
      }
    }
    const first = points[0], last = points[points.length - 1];
    const distance = first && last ? Math.hypot(last.x - first.x, last.y - first.y) : 0;
    const curved = length > 24 && length > distance * 1.12 && Math.abs(turn) > .55;
    return { length, distance, turn, curve: curved ? turn > 0 ? 'clockwise' : 'counterclockwise' : 'straight' };
  }

  function create({ surface, canvas, isBlocked = () => false, now = () => performance.now(), lowerOnly = true }) {
    const controller = new AbortController(), signal = controller.signal;
    let active = null, enabled = true, guardUntil = 0, lastDeadline = null, handedness = 'right';
    const queue = [], keys = new Set();
    const metrics = { starts: 0, releases: 0, taps: 0, holds: 0, cancellations: 0, ignored: 0 };
    const sample = { held: false, duration: 0, x: 180, y: 140, dx: 0, dy: 0, nx: 0, ny: 0, events: [], pressed: false, released: false, tapped: false, holdStarted: false, holdEnded: false };
    const blocked = () => !enabled || now() < guardUntil || isBlocked();
    const listen = (target, name, fn, options = {}) => target.addEventListener(name, fn, { ...options, signal });
    function stamp(value) { return Number.isFinite(value) && Math.abs(value - now()) < 60000 ? value : now(); }
    function measure(gesture, at) {
      const p = toCanvas(canvas, gesture.x, gesture.y);
      const dx = gesture.x - gesture.startX, dy = gesture.y - gesture.startY, distance = Math.hypot(dx, dy);
      const scale = distance > 96 ? 96 / distance : 1;
      return { at, x: p.x, y: p.y, dx, dy, nx: distance < 8 ? 0 : dx * scale / 96, ny: distance < 8 ? 0 : dy * scale / 96, duration: Math.max(0, (at - gesture.startAt) / 1000), pointerType: gesture.pointerType };
    }
    function enqueue(event) {
      // Release/cancel edges are never dropped behind an unbounded stream of moves.
      if (queue.length >= 64) queue.shift();
      queue.push(event);
    }
    function holdStart(gesture, at) {
      if (!gesture.holdSent && at - gesture.startAt >= 180) {
        gesture.holdSent = true; metrics.holds++;
        enqueue({ type: 'holdstart', ...measure(gesture, gesture.startAt + 180) });
      }
    }
    function begin(id, x, y, pointerType, at, target, button = 0) {
      if (active || blocked() || button !== 0 || target?.closest?.('button, a, input, select, textarea, dialog')) { metrics.ignored++; return false; }
      const rect = surface.getBoundingClientRect();
      if (lowerOnly && pointerType === 'touch' && y < rect.top + rect.height * .45) { metrics.ignored++; return false; }
      active = { id, startX: x, startY: y, x, y, startAt: at, pointerType, holdSent: false, maxDistance: 0, path: [{ x, y, at }] };
      metrics.starts++;
      enqueue({ type: 'press', ...measure(active, at) });
      surface.focus({ preventScroll: true });
      try { if (id >= 0) surface.setPointerCapture?.(id); } catch { /* touch fallback and synthetic pointers have no capture */ }
      return true;
    }
    function move(id, x, y, at) {
      if (!active || active.id !== id) return;
      active.x = x; active.y = y;
      active.maxDistance = Math.max(active.maxDistance, Math.hypot(x - active.startX, y - active.startY));
      const path = active.path, previous = path[path.length - 1];
      if (Math.hypot(x - previous.x, y - previous.y) >= 1 || at - previous.at >= 16) {
        if (path.length >= 64) path.splice(1, 1);
        path.push({ x, y, at });
      }
    }
    function end(id, x, y, at) {
      if (!active || active.id !== id) return;
      move(id, x, y, at);
      const gesture = active, base = measure(gesture, at), path = gesture.path;
      holdStart(gesture, at);
      const shape = describePath(path);
      const latest = path[path.length - 1];
      let prior = latest;
      for (let i = path.length - 2; i >= 0; i--) {
        if (at - path[i].at > 100) break;
        prior = path[i];
      }
      const seconds = Math.max(.001, (at - prior.at) / 1000);
      const vx = (x - prior.x) / seconds, vy = (y - prior.y) / seconds;
      const tap = base.duration < .18 && gesture.maxDistance <= 8;
      const swipe = shape.distance >= 24 && Math.hypot(vx, vy) >= 300;
      const release = { type: 'release', ...base, kind: tap ? 'tap' : swipe ? 'swipe' : gesture.holdSent ? 'hold' : 'drag', vx, vy, speed: Math.hypot(vx, vy), ...shape, path: path.map(p => ({ ...p })) };
      if (tap) { metrics.taps++; enqueue({ ...release, type: 'tap' }); }
      if (gesture.holdSent) enqueue({ ...release, type: 'holdend' });
      enqueue(release); metrics.releases++;
      active = null;
      try { if (id >= 0 && surface.hasPointerCapture?.(id)) surface.releasePointerCapture(id); } catch { /* capture may already have ended */ }
    }
    function cancel(reason = 'cancelled') {
      const gesture = active;
      active = null; keys.clear(); queue.length = 0; sample.events.length = 0;
      sample.held = false; sample.duration = 0; sample.dx = sample.dy = sample.nx = sample.ny = 0;
      if (gesture) {
        metrics.cancellations++;
        try { if (gesture.id >= 0 && surface.hasPointerCapture?.(gesture.id)) surface.releasePointerCapture(gesture.id); } catch { /* browser already released it */ }
      }
      lastDeadline = null;
      return reason;
    }
    function guard(milliseconds = 300) { cancel('transition'); guardUntil = now() + milliseconds; }
    function consume(deadline = now()) {
      sample.events.length = 0;
      sample.pressed = sample.released = sample.tapped = sample.holdStarted = sample.holdEnded = false;
      const dt = lastDeadline == null ? 0 : clampValue((deadline - lastDeadline) / 1000, 0, .05);
      lastDeadline = deadline;
      if (blocked()) { if (active || queue.length) cancel('blocked'); return sample; }
      if (active?.pointerType === 'keyboard') {
        const dx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
        const dy = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
        move(-1, active.x + dx * dt * 160, active.y + dy * dt * 160, deadline);
      }
      if (active) holdStart(active, deadline);
      while (queue.length && queue[0].at <= deadline + .001) {
        const event = queue.shift(); sample.events.push(event);
        if (event.type === 'press') sample.pressed = true;
        if (event.type === 'release') { sample.released = true; Object.assign(sample, event); }
        if (event.type === 'tap') sample.tapped = true;
        if (event.type === 'holdstart') sample.holdStarted = true;
        if (event.type === 'holdend') sample.holdEnded = true;
      }
      sample.held = !!active && active.startAt <= deadline;
      if (sample.held) Object.assign(sample, measure(active, deadline));
      return sample;
    }

    if ('PointerEvent' in window) {
      listen(surface, 'pointerdown', e => { if (begin(e.pointerId, e.clientX, e.clientY, e.pointerType, stamp(e.timeStamp), e.target, e.button)) e.preventDefault(); });
      listen(surface, 'pointermove', e => {
        if (active?.id !== e.pointerId) return;
        const events = e.getCoalescedEvents?.() || [];
        for (const item of events) move(e.pointerId, item.clientX, item.clientY, stamp(item.timeStamp));
        move(e.pointerId, e.clientX, e.clientY, stamp(e.timeStamp));
      });
      listen(window, 'pointerup', e => end(e.pointerId, e.clientX, e.clientY, stamp(e.timeStamp)));
      listen(window, 'pointercancel', e => { if (active?.id === e.pointerId) cancel(); });
      listen(surface, 'lostpointercapture', e => { if (active?.id === e.pointerId) cancel('capture lost'); });
    } else {
      listen(surface, 'touchstart', e => {
        const t = e.changedTouches[0];
        if (t && begin(t.identifier, t.clientX, t.clientY, 'touch', stamp(e.timeStamp), e.target)) e.preventDefault();
      }, { passive: false });
      listen(window, 'touchmove', e => { for (const t of e.changedTouches) move(t.identifier, t.clientX, t.clientY, stamp(e.timeStamp)); if (active) e.preventDefault(); }, { passive: false });
      listen(window, 'touchend', e => { for (const t of e.changedTouches) end(t.identifier, t.clientX, t.clientY, stamp(e.timeStamp)); });
      listen(window, 'touchcancel', () => cancel());
      listen(surface, 'mousedown', e => begin(1, e.clientX, e.clientY, 'mouse', stamp(e.timeStamp), e.target, e.button));
      listen(window, 'mousemove', e => move(1, e.clientX, e.clientY, stamp(e.timeStamp)));
      listen(window, 'mouseup', e => end(1, e.clientX, e.clientY, stamp(e.timeStamp)));
    }
    const directions = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
    listen(window, 'keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('button, a, input, select, textarea, dialog') || blocked()) return;
      if (directions.includes(e.code)) { keys.add(e.code); e.preventDefault(); }
      if (!['Space', 'Enter'].includes(e.code) || e.repeat) return;
      const rect = surface.getBoundingClientRect();
      if (begin(-1, rect.left + rect.width / 2, rect.top + rect.height * .75, 'keyboard', stamp(e.timeStamp), e.target)) e.preventDefault();
    });
    listen(window, 'keyup', e => {
      keys.delete(e.code);
      if (active?.pointerType === 'keyboard' && ['Space', 'Enter'].includes(e.code)) { end(-1, active.x, active.y, stamp(e.timeStamp)); e.preventDefault(); }
    });
    return {
      consume, cancel, guard,
      toCanvas: (x, y) => toCanvas(canvas, x, y),
      setEnabled(value) { enabled = value; if (!value) cancel('disabled'); },
      setHandedness(value) { handedness = value === 'left' ? 'left' : 'right'; cancel('handedness'); },
      inspect: () => ({ ...metrics, active: !!active, pointerId: active?.id ?? null, handedness, guarded: now() < guardUntil }),
      destroy() { cancel('destroy'); controller.abort(); },
    };
  }
  window.ParaSaga.Input = Object.freeze({ create, toCanvas, describePath });
})();
