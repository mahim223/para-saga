(function () {
  'use strict';
  function create({ audio: original, save }) {
    const voices = new Set(); let context = null, output = null, noise = null, muted = save.get().settings.muted, paused = false;
    function stopEffects() { for (const source of voices) { try { source.stop(); } catch { /* already ended */ } source.onended?.(); } }
    function sync() { if (muted || paused) stopEffects(); if (output) { output.gain.cancelScheduledValues(context.currentTime); output.gain.setValueAtTime(muted || paused ? 0 : .22, context.currentTime); } }
    function prepare() {
      const shared = PixelPlays.getAudioContext();
      if (!shared || shared.state !== 'running' || muted || paused || voices.size >= 16) return false;
      if (!context) { context = shared; output = context.createGain(); output.connect(context.destination); noise = context.createBuffer(1, Math.floor(context.sampleRate * .7), context.sampleRate); const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; sync(); }
      return true;
    }
    function voice(type, from, to, length, gainLevel, delay = 0) {
      if (voices.size >= 16) return;
      const at = context.currentTime + delay, source = type === 'noise' ? context.createBufferSource() : context.createOscillator(), gain = context.createGain(); let filter;
      if (type === 'noise') { source.buffer = noise; filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.setValueAtTime(from, at); filter.frequency.exponentialRampToValueAtTime(to, at + length); source.connect(filter).connect(gain); }
      else { source.type = type; source.frequency.setValueAtTime(from, at); source.frequency.exponentialRampToValueAtTime(to, at + length); source.connect(gain); }
      gain.gain.setValueAtTime(.0001, at); gain.gain.linearRampToValueAtTime(gainLevel, at + .006); gain.gain.exponentialRampToValueAtTime(.0001, at + length); gain.connect(output);
      voices.add(source); source.onended = () => { if (!voices.delete(source)) return; source.onended = null; source.disconnect(); gain.disconnect(); filter?.disconnect(); }; source.start(at); source.stop(at + length + .02);
    }
    const unsubscribe = save.subscribe(s => { muted = s.settings.muted; sync(); });
    return { ...original,
      play(kind, strength = 1) {
        if (!kind?.startsWith('siege-')) return original.play(kind, strength);
        if (!prepare()) return false;
        const v = Math.max(.01, Math.min(1, strength));
        if (kind === 'siege-stretch') { voice('triangle', 220, 620, .16, .18 * v); voice('noise', 900, 360, .12, .1 * v, .04); }
        if (kind === 'siege-shot') { voice('noise', 1500, 240, .19, .42 * v); voice('triangle', 540, 180, .16, .28 * v); }
        if (kind === 'siege-thud') { voice('noise', 260, 90, .2, .44 * v); voice('sine', 180, 70, .18, .27 * v); }
        if (kind === 'siege-wood') voice('noise', 880, 190, .12, .3 * v);
        if (kind === 'siege-boss') { voice('sine', 170, 120, .45, .22); voice('triangle', 440, 220, .4, .18, .12); }
        if (kind === 'siege-victory') { [660, 880, 1100].forEach((n, i) => voice('triangle', n, n * 1.25, .32, .19, i * .12)); }
        if (kind === 'siege-fireworks') { voice('noise', 1900, 320, .35, .3 * v); voice('sine', 990, 1485, .25, .2 * v); }
        if (kind === 'siege-coin') { voice('triangle', 780, 1040, .13, .36 * v); voice('sine', 1170, 1560, .18, .24 * v, .09); }
        return true;
      },
      stopEffects() { stopEffects(); original.stopEffects?.(); },
      setPaused(value) { paused = value; sync(); original.setPaused(value); },
      inspect: () => ({ ...original.inspect(), siegeVoices: voices.size, siegeGain: output?.gain.value || 0, siegeSharedContext: !!context && context === PixelPlays.getAudioContext() }),
      destroy() { paused = true; sync(); unsubscribe(); output?.disconnect(); output = noise = context = null; original.destroy(); },
    };
  }
  window.ParaSaga.SiegeAudio = Object.freeze({ create });
})();
