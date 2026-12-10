(function () {
  'use strict';
  const STEP = 1 / 120;
  function create({ beforeFrame = () => {}, update, draw, onError = error => { throw error; }, request = fn => requestAnimationFrame(fn), cancel = id => cancelAnimationFrame(id) }) {
    let running = false, paused = false, last = null, accumulator = 0, time = 0, handle = null;
    const metrics = { frames: 0, steps: 0, starts: 0, lastDelta: 0, lastSteps: 0, cost: 0 };
    function reset(now = null, resetTime = false) { last = now; accumulator = 0; if (resetTime) time = 0; }
    function setPaused(value) { if (paused !== value) { paused = value; reset(); } }
    function frame(now) {
      if (!running) return;
      handle = null;
      const began = performance.now();
      try {
        beforeFrame(now);
        const dt = last == null ? 0 : Math.max(0, Math.min(.05, (now - last) / 1000));
        last = now;
        metrics.lastDelta = dt;
        let steps = 0;
        if (!paused) {
          accumulator += dt;
          while (accumulator + 1e-10 >= STEP && steps < 6) {
            accumulator = Math.max(0, accumulator - STEP);
            time += STEP;
            update(STEP, time, now - accumulator * 1000);
            steps++; metrics.steps++;
            if (paused) { accumulator = 0; break; }
          }
        }
        draw(accumulator / STEP, time);
        metrics.lastSteps = steps;
        metrics.frames++;
        metrics.cost = performance.now() - began;
      } catch (error) { running = false; onError(error); }
      if (running) handle = request(frame);
    }
    function start() { if (running) return; running = true; metrics.starts++; reset(); handle = request(frame); }
    function stop() { running = false; if (handle != null) cancel(handle); handle = null; reset(); }
    return { start, stop, reset, setPaused, inspect: () => ({ ...metrics, running, paused, time, accumulator }), get time() { return time; }, get paused() { return paused; }, get cost() { return metrics.cost; }, get delta() { return metrics.lastDelta; } };
  }
  window.ParaSaga.Clock = Object.freeze({ STEP, create });
})();
