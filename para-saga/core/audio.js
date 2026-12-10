(function () {
  'use strict';
  function song() {
    return {
      bpm: 88, meter: 4, bars: 4, volume: .36, echo: .24,
      parts: [
        { instrument: 'twang', gain: .13, notes: PixelPlays.melody(['D4:2 A4:2', 'G4:2 E4:2', 'F4:2 A4 D5', 'A4:2 D4:2']) },
        { instrument: 'bass', gain: .11, notes: [[0, 2, 38], [4, 2, 43], [8, 2, 41], [12, 2, 38]] },
      ],
    };
  }
  function create({ save, button, reducedMotion = false }) {
    const controller = new AbortController(), signal = controller.signal;
    let settings = save.get().settings, paused = false, context = null, output = null, noise = null;
    const voices = new Set();
    function stopEffects() {
      for (const source of voices) { try { source.stop(); } catch { /* already ended */ } source.onended?.(); }
    }
    function apply() {
      if (settings.muted || paused) stopEffects();
      button.textContent = settings.muted ? 'Sound off' : 'Sound on';
      button.setAttribute('aria-pressed', String(settings.muted));
      button.setAttribute('aria-label', settings.muted ? 'Turn sound on' : 'Mute sound');
      PixelPlays.setMusicMuted(settings.muted);
      PixelPlays.setMusicLevel(paused ? 0 : 1, .08);
      PixelPlays.setMusicPaused(paused);
      if (output) {
        output.gain.cancelScheduledValues(context.currentTime);
        output.gain.setValueAtTime(settings.muted || paused ? 0 : .35, context.currentTime);
      }
    }
    function unlock() {
      if (paused || document.hidden) return;
      const shared = PixelPlays.getAudioContext();
      if (!shared) return;
      if (!context) {
        context = shared;
        output = context.createGain(); output.connect(context.destination);
        noise = context.createBuffer(1, Math.floor(context.sampleRate * .4), context.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      apply();
    }
    // Shell listeners were installed first and unlock the same context before these handlers run.
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(type, unlock, { signal });
    button.addEventListener('click', () => { settings = { ...settings, muted: !settings.muted }; save.settings({ muted: settings.muted }); apply(); }, { signal });
    function play(kind = 'tap', strength = 1) {
      if (!context || context.state !== 'running' || settings.muted || paused || voices.size >= 16) return false;
      const config = {
        tap: [520, 760, .1, 'sine'], coin: [740, 1120, .14, 'triangle'], hold: [180, 340, .12, 'sine'],
        splash: [900, 180, .18, 'noise'], dust: [500, 100, .12, 'noise'], steam: [1200, 600, .16, 'noise'],
        paper: [1800, 700, .1, 'noise'], sparks: [850, 1300, .12, 'triangle'], debris: [280, 90, .14, 'noise'],
      }[kind] || [460, 680, .1, 'sine'];
      const [from, to, length, type] = config, at = context.currentTime, gain = context.createGain();
      const source = type === 'noise' ? context.createBufferSource() : context.createOscillator();
      let filter = null;
      if (type === 'noise') { source.buffer = noise; filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = from; source.connect(filter).connect(gain); }
      else { source.type = type; source.frequency.setValueAtTime(from, at); source.frequency.exponentialRampToValueAtTime(to, at + length); source.connect(gain); }
      gain.gain.setValueAtTime(Math.max(.001, Math.min(1, strength)) * .24, at);
      gain.gain.exponentialRampToValueAtTime(.0001, at + length); gain.connect(output);
      voices.add(source);
      source.onended = () => { if (!voices.delete(source)) return; source.onended = null; source.disconnect(); gain.disconnect(); filter?.disconnect(); };
      source.start(at); source.stop(at + length + .02);
      return true;
    }
    function haptic(kind = 'tap') {
      if (paused || settings.muted || !settings.haptics || reducedMotion || typeof navigator.vibrate !== 'function') return false;
      try { return navigator.vibrate(kind === 'coin' ? [12, 20, 12] : 10); } catch { return false; }
    }
    const unsubscribe = save.subscribe(state => { settings = state.settings; apply(); });
    apply();
    return {
      play, haptic, unlock, stopEffects,
      setPaused(value) { if (paused !== value) { paused = value; apply(); } },
      setReducedMotion(value) { reducedMotion = value; },
      inspect: () => ({ muted: settings.muted, paused, unlocked: !!context, contextState: context?.state || 'locked', voices: voices.size, gain: output?.gain.value || 0, sharedContext: !!context && context === PixelPlays.getAudioContext() }),
      destroy() { paused = true; apply(); controller.abort(); unsubscribe(); output?.disconnect(); output = noise = context = null; PixelPlays.stopMusic(); },
    };
  }
  window.ParaSaga.Audio = Object.freeze({ song, create });
})();
