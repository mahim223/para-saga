(function () {
  'use strict';
  const PS = window.ParaSaga;
  const KEY = 'pixel-plays:para-saga:v1';
  const integer = (v, max = 1e9) => Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
  const object = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const clone = v => JSON.parse(JSON.stringify(v));
  const chapterMap = (source, max) => Object.fromEntries(PS.chapters.map(c => [c.id, integer(object(source)[c.id], max)]));

  function normalise(raw) {
    raw = object(raw);
    if (raw.version != null && raw.version !== 1 && raw.version !== 0) raw = {};
    const options = object(raw.settings), upgrades = object(raw.upgrades), scores = object(raw.highScores);
    const medals = chapterMap(raw.chapterStars, 3);
    const unlocked = Array.isArray(raw.unlockedChapters) ? raw.unlockedChapters.filter(n => Number.isInteger(n) && n >= 1 && n <= 5) : [1];
    const completed = raw.campaignCompleted === true;
    const highest = completed ? 5 : Math.max(1, ...unlocked);
    const checkpoint = object(raw.checkpoint);
    const validCheckpoint = ['campaign', 'endless'].includes(checkpoint.mode)
      && Number.isInteger(checkpoint.chapter) && checkpoint.chapter >= 1 && checkpoint.chapter <= highest
      && typeof checkpoint.attemptId === 'string' && checkpoint.attemptId.length > 0 && checkpoint.attemptId.length <= 100;
    return {
      version: 1,
      coins: integer(raw.coins),
      chapterStars: medals,
      stars: Math.max(Object.values(medals).reduce((a, b) => a + b, 0), integer(raw.stars, 15)),
      unlockedChapters: Array.from({ length: highest }, (_, i) => i + 1),
      campaignCompleted: completed,
      highScores: { campaign: chapterMap(scores.campaign, 100), endless: integer(scores.endless), practice: integer(scores.practice) },
      upgrades: { shared: { steadyHands: integer(object(upgrades.shared).steadyHands, 3), purse: integer(object(upgrades.shared).purse, 3) }, stages: chapterMap(upgrades.stages, 3) },
      checkpoint: validCheckpoint ? { mode: checkpoint.mode, chapter: checkpoint.chapter, day: Math.max(1, integer(checkpoint.day, 10000)), seed: integer(checkpoint.seed, 0xffffffff), attemptId: checkpoint.attemptId } : null,
      receipts: Array.isArray(raw.receipts) ? [...new Set(raw.receipts.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 160))].slice(-128) : [],
      settings: { muted: options.muted === true, haptics: options.haptics === true, handedness: options.handedness === 'left' ? 'left' : 'right', quality: ['auto', 'normal', 'high'].includes(options.quality) ? options.quality : 'auto' },
    };
  }

  function create(options = {}) {
    let storage = options.storage, available = true, state;
    const listeners = new Set();
    try {
      if (!('storage' in options)) storage = window.localStorage;
      const text = storage?.getItem(KEY);
      available = !!storage;
      try { state = normalise(text ? JSON.parse(text) : {}); }
      catch { state = normalise({}); } // A corrupt value does not make writable storage unavailable.
    } catch { state = normalise({}); available = false; }

    function get() { return clone(state); }
    function transact(receipt, change) {
      if (receipt && state.receipts.includes(receipt)) return { ok: false, reason: 'duplicate' };
      const draft = get();
      const result = change(draft) || {};
      if (result.ok === false) return result;
      if (receipt) draft.receipts.push(receipt);
      state = normalise(draft);
      try { storage?.setItem(KEY, JSON.stringify(state)); available = !!storage; }
      catch { available = false; }
      const snapshot = get();
      for (const listener of listeners) listener(snapshot);
      return { ...result, ok: true, saved: available };
    }
    function settings(patch) {
      return transact(null, draft => { Object.assign(draft.settings, patch); });
    }
    function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
    return { get, transact, settings, subscribe, get available() { return available; } };
  }
  PS.Save = Object.freeze({ KEY, create, normalise });
})();
