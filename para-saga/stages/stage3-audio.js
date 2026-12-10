(function () {
  'use strict';
  // Adds football voices to the page-lifetime audio facade without changing the core service.
  // The shell's AudioContext, persisted mute and manager pause remain the only audio owners.
  function create({ audio: original, save }) {
    const voices = new Set();
    let context = null, output = null, noise = null, muted = save.get().settings.muted, paused = false;
    function stopEffects() {
      for (const source of voices) { try { source.stop(); } catch { /* already ended */ } source.onended?.(); }
    }
    function sync() {
      if (muted || paused) stopEffects();
      if (output) { output.gain.cancelScheduledValues(context.currentTime); output.gain.setValueAtTime(muted || paused ? 0 : .23, context.currentTime); }
    }
    function prepare() {
      const shared = PixelPlays.getAudioContext();
      if (!shared || shared.state !== 'running' || muted || paused || voices.size >= 12) return false;
      if (!context) {
        context = shared; output = context.createGain(); output.connect(context.destination);
        noise = context.createBuffer(1, Math.floor(context.sampleRate * .85), context.sampleRate);
        const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        sync();
      }
      return true;
    }
    function voice(type, from, to, length, volume, delay = 0, resonance = 1) {
      if (voices.size >= 12) return;
      const at = context.currentTime + delay, source = type === 'noise' ? context.createBufferSource() : context.createOscillator(), gain = context.createGain();
      let filter;
      if (type === 'noise') {
        source.buffer = noise; filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = resonance;
        filter.frequency.setValueAtTime(from, at); filter.frequency.exponentialRampToValueAtTime(to, at + length); source.connect(filter).connect(gain);
      } else { source.type = type; source.frequency.setValueAtTime(from, at); source.frequency.exponentialRampToValueAtTime(to, at + length); source.connect(gain); }
      gain.gain.setValueAtTime(.0001, at); gain.gain.linearRampToValueAtTime(volume, at + .008); gain.gain.exponentialRampToValueAtTime(.0001, at + length);
      gain.connect(output); voices.add(source);
      source.onended = () => { if (!voices.delete(source)) return; source.onended = null; source.disconnect(); gain.disconnect(); filter?.disconnect(); };
      source.start(at); source.stop(at + length + .02);
    }
    const unsubscribe = save.subscribe(state => { muted = state.settings.muted; sync(); });
    return {
      ...original,
      play(kind, strength = 1) {
        if (!['football-whistle', 'football-kick', 'football-net', 'football-clang', 'football-crowd'].includes(kind)) return original.play(kind, strength);
        if (!prepare()) return false;
        const v = Math.max(.01, Math.min(1, strength));
        if (kind === 'football-whistle') { voice('sine', 2150, 2350, .19, .25 * v); voice('sine', 2410, 2150, .16, .15 * v, .21); }
        if (kind === 'football-kick') { voice('sine', 145, 48, .16, .85 * v); voice('noise', 510, 100, .09, .35 * v); }
        if (kind === 'football-net') voice('noise', 2400, 580, .28, .45 * v);
        if (kind === 'football-clang') for (const [hz, amplitude] of [[570, .5], [917, .23], [1471, .13]]) voice('triangle', hz, hz * .98, .35, amplitude * v);
        if (kind === 'football-crowd') { voice('noise', 650, 1050, .75, .65 * v, 0, .5); voice('triangle', 305, 430, .48, .14 * v, .06); voice('sine', 440, 570, .62, .13 * v, .1); }
        return true;
      },
      stopEffects() { stopEffects(); original.stopEffects?.(); },
      setPaused(value) { paused = value; sync(); original.setPaused(value); },
      inspect: () => ({ ...original.inspect(), footballVoices: voices.size, footballGain: output?.gain.value || 0, footballSharedContext: !!context && context === PixelPlays.getAudioContext() }),
      destroy() { paused = true; sync(); unsubscribe(); output?.disconnect(); output = noise = context = null; original.destroy(); },
    };
  }
  window.ParaSaga.FootballAudio = Object.freeze({ create });
})();
