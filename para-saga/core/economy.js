(function () {
  'use strict';
  const PS = window.ParaSaga;
  const shared = [
    { id: 'steadyHands', title: 'Steady Hands', benefit: '5% wider success margin per rank' },
    { id: 'purse', title: "Neighbour’s Purse", benefit: '5% more ordinary clear coins per rank' },
  ];
  function create(save) {
    function catalogue() {
      const state = save.get();
      return [
        ...shared.map(g => ({ ...g, scope: 'shared', level: state.upgrades.shared[g.id] })),
        ...PS.chapters.map(c => ({ id: String(c.id), scope: 'stages', title: c.gear, benefit: c.benefit, chapter: c.title, level: state.upgrades.stages[c.id] })),
      ].map(g => ({ ...g, cost: PS.costs[g.level] ?? null }));
    }
    function purchase(scope, id, expectedLevel, receipt) {
      const gear = catalogue().find(g => g.scope === scope && g.id === id);
      if (!gear) return { ok: false, reason: 'Unknown equipment.' };
      return save.transact(receipt, draft => {
        const rank = draft.upgrades[scope][id];
        if (rank !== expectedLevel) return { ok: false, reason: 'That rank has already changed.' };
        if (rank >= 3) return { ok: false, reason: 'Fully upgraded.' };
        const cost = PS.costs[rank];
        if (draft.coins < cost) return { ok: false, reason: 'Earn a few more coins first.' };
        draft.coins -= cost;
        draft.upgrades[scope][id]++;
        return { title: gear.title, cost, level: rank + 1 };
      });
    }
    function practice(receipt, score) {
      return save.transact(receipt, draft => {
        draft.coins += 2;
        draft.highScores.practice = Math.max(draft.highScores.practice, Math.max(0, Math.floor(score)));
        return { coins: 2 };
      });
    }
    // Real chapters call this through the manager; previews never award medals or unlocks.
    function award(result) {
      const c = PS.chapters.find(chapter => chapter.id === result.chapter);
      if (!c || !Number.isFinite(result.score) || !['campaign', 'endless'].includes(result.mode)) return { ok: false, reason: 'Invalid result.' };
      return save.transact(result.attemptId, draft => {
        const checkpoint = draft.checkpoint;
        if (!checkpoint || checkpoint.attemptId !== result.attemptId || checkpoint.chapter !== result.chapter || checkpoint.mode !== result.mode) return { ok: false, reason: 'Attempt is no longer active.' };
        const score = Math.max(0, Math.min(100, Math.floor(result.score)));
        const first = result.clear && result.mode === 'campaign' && draft.chapterStars[c.id] === 0;
        const ordinary = result.clear ? 15 + Math.floor(score / 5) : 0;
        const breakdown = { ordinary, purse: Math.floor(ordinary * (1 + .05 * draft.upgrades.shared.purse)) - ordinary,
          challenge: result.clear && result.challenge ? 5 : 0, firstClear: first ? 10 : 0, participation: result.clear ? 0 : Math.min(8, Math.floor(score / 10)) };
        const coins = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
        draft.coins += coins;
        if (result.mode === 'campaign') {
          draft.highScores.campaign[c.id] = Math.max(draft.highScores.campaign[c.id], score);
          if (result.clear) {
            draft.chapterStars[c.id] = Math.max(draft.chapterStars[c.id], score >= 90 ? 3 : score >= 75 ? 2 : 1);
            if (c.id < 5) draft.unlockedChapters.push(c.id + 1);
            else draft.campaignCompleted = true;
          }
        } else draft.highScores.endless = Math.max(draft.highScores.endless, Math.max(0, Math.floor(result.runScore || 0)));
        draft.checkpoint = null;
        return { coins, firstClear: first, breakdown };
      });
    }
    return { catalogue, purchase, practice, award };
  }
  PS.Economy = Object.freeze({ create });
})();
