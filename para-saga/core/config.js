(function () {
  'use strict';
  const PS = window.ParaSaga = {};
  PS.chapters = Object.freeze([
    { id: 1, title: 'Morning Tea Stall', short: 'Tea', effect: 'steam', gear: 'Balanced Kettle', benefit: '8% less flow overshoot per rank' },
    { id: 2, title: 'Noon River Ghat', short: 'Ghat', effect: 'splash', gear: 'Balanced Oar', benefit: '6% faster heading response per rank' },
    { id: 3, title: 'Afternoon Street Football', short: 'Football', effect: 'dust', gear: 'Worn-in Boots', benefit: '5% faster useful charge per rank' },
    { id: 4, title: 'Sunset Rooftop Kite Duel', short: 'Kites', effect: 'paper', gear: 'Smooth Spool', benefit: '8% faster tension recovery per rank' },
    { id: 5, title: 'Night Courtyard Siege', short: 'Siege', effect: 'sparks', gear: 'Quick Refill', benefit: '6% shorter refill per rank' },
  ].map(Object.freeze));
  PS.costs = Object.freeze([20, 45, 80]);
  let sequence = 0;
  PS.newId = prefix => prefix + ':' + (window.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + (++sequence) + '-' + Math.random().toString(36).slice(2));
  // The real descriptor is installed by the scene manager through PP_REBAKE after all scripts load.
  window.PP_SCENE = { originY: 12, shadowX: 1.1, shadowY: -.25 };
})();
