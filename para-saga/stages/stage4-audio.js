(function () {
  'use strict';
  function create({ audio: original, save }) {
    const voices = new Set();
    let context = null, output = null, noise = null, muted = save.get().settings.muted, paused = false;
    function stopEffects() { for (const source of voices) { try { source.stop(); } catch { /* already ended */ } source.onended?.(); } }
    function sync() { if (muted || paused) stopEffects(); if (output) { output.gain.cancelScheduledValues(context.currentTime); output.gain.setValueAtTime(muted || paused ? 0 : .22, context.currentTime); } }
    function prepare() {
      const shared = PixelPlays.getAudioContext();
      if (!shared || shared.state !== 'running' || muted || paused || voices.size >= 12) return false;
      if (!context) {
        context = shared; output = context.createGain(); output.connect(context.destination);
        noise = context.createBuffer(1, Math.floor(context.sampleRate * .8), context.sampleRate);
        const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        sync();
      }
      return true;
    }
    function voice(type, from, to, length, volume, delay = 0) {
      if (voices.size >= 12) return;
      const at = context.currentTime + delay, source = type === 'noise' ? context.createBufferSource() : context.createOscillator(), gain = context.createGain();
      let filter;
      if (type === 'noise') { source.buffer = noise; filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = .7; filter.frequency.setValueAtTime(from, at); filter.frequency.exponentialRampToValueAtTime(to, at + length); source.connect(filter).connect(gain); }
      else { source.type = type; source.frequency.setValueAtTime(from, at); source.frequency.exponentialRampToValueAtTime(to, at + length); source.connect(gain); }
      gain.gain.setValueAtTime(.0001, at); gain.gain.linearRampToValueAtTime(volume, at + .006); gain.gain.exponentialRampToValueAtTime(.0001, at + length); gain.connect(output);
      voices.add(source); source.onended = () => { if (!voices.delete(source)) return; source.onended = null; source.disconnect(); gain.disconnect(); filter?.disconnect(); };
      source.start(at); source.stop(at + length + .02);
    }
    const unsubscribe = save.subscribe(state => { muted = state.settings.muted; sync(); });
    return {
      ...original,
      play(kind, strength = 1) {
        if (!['kite-wind', 'kite-spool', 'kite-snap', 'kite-cheer', 'kite-coin'].includes(kind)) return original.play(kind, strength);
        if (!prepare()) return false;
        const v = Math.max(.01, Math.min(1, strength));
        if (kind === 'kite-wind') voice('noise', 380, 1100, .55, .3 * v);
        if (kind === 'kite-spool') { voice('triangle', 720, 210, .035, .28 * v); voice('noise', 1700, 500, .025, .12 * v); }
        if (kind === 'kite-snap') { voice('triangle', 790, 145, .23, .75 * v); voice('noise', 2900, 800, .07, .4 * v); }
        if (kind === 'kite-cheer') { voice('noise', 500, 1000, .7, .5 * v); voice('sine', 340, 510, .45, .23 * v, .03); voice('triangle', 440, 660, .5, .16 * v, .1); }
        if (kind === 'kite-coin') { voice('triangle', 780, 1040, .13, .45 * v); voice('sine', 1170, 1560, .18, .3 * v, .09); }
        return true;
      },
      stopEffects() { stopEffects(); original.stopEffects?.(); },
      setPaused(value) { paused = value; sync(); original.setPaused(value); },
      inspect: () => ({ ...original.inspect(), kiteVoices: voices.size, kiteGain: output?.gain.value || 0, kiteSharedContext: !!context && context === PixelPlays.getAudioContext() }),
      destroy() { paused = true; sync(); unsubscribe(); output?.disconnect(); output = noise = context = null; original.destroy(); },
    };
  }
  window.ParaSaga.KiteAudio = Object.freeze({ create });
})();
