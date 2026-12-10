'use strict';

// Generated inventory/version: node tools/package-para-saga.mjs. Every release
// installs a complete snapshot, including the shared scripts outside this scope.
const VERSION = 'v1-cfe0e00f503be448';
const ASSETS = [
  './',
  'DEPLOY.md',
  'DESIGN.md',
  'QA.md',
  'core/audio.js',
  'core/clock.js',
  'core/config.js',
  'core/economy.js',
  'core/hub-navigation.js',
  'core/hud.js',
  'core/input.js',
  'core/particles.js',
  'core/render.js',
  'core/save.js',
  'core/scene-manager.js',
  'football.css',
  'ghat.css',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'index.html',
  'kite.css',
  'main.js',
  'manifest.json',
  'siege.css',
  'stages/hub.js',
  'stages/stage1-tea.js',
  'stages/stage1-ui.js',
  'stages/stage2-ghat.js',
  'stages/stage2-ui.js',
  'stages/stage3-audio.js',
  'stages/stage3-football.js',
  'stages/stage3-ui.js',
  'stages/stage4-audio.js',
  'stages/stage4-kite.js',
  'stages/stage4-ui.js',
  'stages/stage5-audio.js',
  'stages/stage5-siege.js',
  'stages/stage5-ui.js',
  'stages/stub.js',
  'styles.css',
  'sw.js',
  '../engine.js',
  '../shell.js',
];
const ROOT = new URL('./', self.location.href);
const CACHE_PREFIX = 'para-saga:' + ROOT.pathname + ':';
const CACHE_NAME = CACHE_PREFIX + VERSION;
const URLS = new Set(ASSETS.map(path => new URL(path, ROOT).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(ASSETS.map(path => new Request(new URL(path, ROOT), { cache: 'reload' })));
    } catch (error) {
      await caches.delete(CACHE_NAME);
      throw error; // Leave the previous, complete release active if any file fails.
    }
  })());
  // No skipWaiting: replacing scripts under a running chapter risks mixed releases.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME) await caches.delete(name);
    }
    await self.clients.claim(); // The first successful install works offline in this visit.
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== ROOT.origin) return;
  url.search = ''; url.hash = '';
  if (!URLS.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache first for the entire release, including navigation and query aliases.
    // Online reloads cannot mix new HTML with an older set of chapter scripts.
    return await cache.match(url.href) || fetch(event.request);
  })());
});
