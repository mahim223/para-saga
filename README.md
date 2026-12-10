# Pixel Plays

Small browser games shown as isometric pixel dioramas. Each game uses plain HTML, CSS and JavaScript with a software rasteriser and procedural game art: no build step, runtime dependencies or sprites.

**Play: https://pixelplays.games/**

**Para Saga handoff:** open `/para-saga/` after `node serve.mjs`. All five chapters now install as an offline PWA. See [the deployment guide](para-saga/DEPLOY.md) for phone testing, GitHub, Vercel, GitHub Pages and an optional Android APK. `dist/para-saga-release.zip` is the standalone release; it contains Para Saga and its shared scripts. The other games, developer tools and tests described below are available in the full repository.

Concept by [abhi](https://x.com/awwbhi2). Game by [AmirMushich](https://x.com/AmirMushich). Visual reference for the style: shawn.'s [Small plays](https://x.com/zzzzshawn/status/2111546123546661289); no assets or subjects were copied.

## Games
| Game | What you do | Input |
|------|-------------|-------|
| [Balote](balote/) | Bocce against a bot, first to 5 | Drag back and release; arrows + space |
| [Stari Most](stari-most/) | Five dives off the old bridge, flip and enter the water vertically | Hold and release |
| [Rooftop Laundry](laundry/) | Get the washing into the basket before the storm | Drag; space |
| [Tie-Break](tie-break/) | Clay-court tie-break against a bot, the moment you hit decides where the ball lands | Tap; space |
| [Mini Ramp](mini-ramp/) | 60 seconds on a skateboard ramp, pump for height and grab in the air | Hold and release; space |
| [Frescobol](frescobol/) | Keep a beach-paddle rally alive with your partner, in the wind, for a high score | Tap; hold and release to smash; double-tap to lob; space |
| [Cricket](cricket/) | Street cricket: chase a target in 5 overs with 3 wickets, hit into the gaps | Arrows or mouse to aim, space or click to hit; tap |

## Run
Requires [Node.js](https://nodejs.org/); nothing to install.

```bash
node serve.mjs
```

Then open http://127.0.0.1:5300/para-saga/ (or `/` for the full checkout's catalogue). The server listens on all interfaces for same-Wi-Fi phone testing; `HOST=127.0.0.1 node serve.mjs` restricts it to this computer. Set `PORT` to change the default 5300. Any static file server works, and the site deploys as plain static files.

## Add a game
Create `<id>/index.html`, load `../shell.js`, call `PixelPlays.mount({ id, rules })`, set `window.PP_SCENE`, load `../engine.js`, then add the game to `GAMES` in `shell.js`. The page needs a `#mute` button. Put its background track at `<id>/<id>.mp3`, or pass `music: false`. If a game has no track, it can pass a synth song instead; see [Synth music](#synth-music). A game can pass its own `credits` list, and a `GAMES` entry can take an `href`.

To list it on the site, add an entry to `site/games.json` (title, one line, authors) and run `node site/build.mjs`: it rebuilds the home page, the sitemap and `llms.txt`, and writes the search and share tags into your game's `<head>`. A 1000×750 card image goes in `img/<id>.png` and a 1200×630 share image in `img/<id>-og.png`.

- `shell.js` provides the game menu, the Rules popup, the credits and the background music.
- `engine.js` provides the camera, depth buffer, colour ramps, shadows, edges, figures, trees and wind as globals.
- A game supplies its own `groundColor`, `bake`, `update` and `draw`.

### Switching scenes within a game

The engine reads `originY`, `shadowX` and `shadowY` from `window.PP_SCENE` at load time. Existing games define and call their own `bake()`, `update(dt)` and `draw()` functions; neither the engine nor `PixelPlays.mount()` dispatches these callbacks or starts a frame loop.

For a game with multiple scenes, call the opt-in hook after the engine has loaded, between frames:

```js
window.PP_REBAKE(nextScene); // nextScene includes a synchronous bake() method
window.PP_REBAKE();          // rebuild the current window.PP_SCENE using its bake()
```

`PP_REBAKE(scene, bakeCallback)` also accepts an explicit callback, so an existing game can use `window.PP_REBAKE(window.PP_SCENE, bake)`. The hook updates the camera origin and shadow direction (omitted values use the original engine defaults), clears the pixel/depth caches, ground/material masks, static/dynamic shadows, grass, leaves and capture state, and calls the bake callback once with `this === scene`. It returns the scene and publishes it as `window.PP_SCENE`. Replacing `window.PP_SCENE` alone does not rebuild anything.

The bake callback still owns ground sampling through `groundColor`, setting `groundZ` and `kinds`, creating static geometry, growing grass/trees, occlusion, applying/caching static shadows, and committing `bakedPix.set(pix)` / `bakedZ.set(zb)`, in the same order as the existing games. The hook preserves any subsequent edits to those caches, such as Frescobol's water colours. Game-owned bake lists and auxiliary buffers must also be reset by the caller/callback (for example, Frescobol's `dyn` list and sea animation stamp). The hook does not call `groundColor`, `update` or `draw` itself, paint the canvas, reset gameplay, or manage input, audio or animation frames. Keep one game-owned loop that dispatches to the current scene, clean up outgoing stage resources, and reset its timing accumulator on a switch. Mount the shell once per page. A new game ID must be registered in `PixelPlays.GAMES` before mounting it.

Run the engine lifecycle regression checks with `node --test tests/engine-rebake.test.mjs`; no packages are required.

### Para Saga neighbourhood hub

With `node serve.mjs` running, open http://127.0.0.1:5300/para-saga/. Select the tea stall and press Play Campaign to play **Morning Tea Stall Rush**. Tap a Black Tea, Milk Tea or Singara station, catch its READY window, then tap a customer or drag the item onto their order. Serve 10 neighbours in 75 seconds; three missed customers end the round. A clear banks coins, earns 1–3 stars and unlocks Chapter 2 plus Tea Stall Endless, with faster rushes, VIPs and multi-item orders. Keyboard: Space/Enter uses the next needed item; hold and steer with arrows/WASD, or Tab to a station/order and press Space/Enter.

Clearing Chapter 1 opens **Noon River Ghat Ferry**. Hold and drag anywhere in the play area to steer and set thrust; centre your drag to slow, or release to coast. Stop inside a landing ring to board a neighbour, cross through the current and stop at the opposite ghat to unload. Ferry 3 neighbours in 90 seconds while avoiding logs, passing boats and hard bank crashes; three hull hits end the round. A clear unlocks Chapter 3 and River Ghat Endless, with rising monsoon currents, heavier traffic, tighter docking and storm gusts. Keyboard: hold Space/Enter and steer with arrows/WASD.

Clearing Chapter 2 opens **Afternoon Street Football**. Swipe up or diagonally anywhere in the kick area to aim and shoot; hook the swipe to add curve. Swipe speed and a brief hold supply power and loft. A 3D ball responds to gravity, air drag, wind and Magnus spin, with a hard shadow directly below it. Score 5 goals from up to 10 shots through three rounds of stronger wind, moving defenders and a diving keeper. Gold top-corner rings complete a +5 Coin challenge. A clear unlocks Chapter 4 and Football Endless, a sudden-death goal streak. Keyboard: hold Space/Enter, aim with arrows/WASD, then release. A short tap makes a low kick.

Clearing Chapter 3 opens **Sunset Rooftop Kite Duel**. Hold for Taan to pull, climb and increase line tension; drag left/right for Dhil to slack and steer into real 3D string crossings. Centre the drag to pull at a crossing, and release before the visible snap band or a marked rival attack. Every kite casts a hard projected shadow on the rooftop; sunset gusts affect lift and drift. Cut three waves, including the fast Red/Gold boss, to earn stars and Coins, unlock Chapter 5 and Rooftop Kite Endless. Smooth Spool improves slack recovery; Steady Hands widens the cutting margin; Neighbour’s Purse applies through shared clear rewards. Keyboard: hold Space/Enter to pull, steer with arrows/WASD, then release.

Clearing Chapter 4 opens the playable finale, **Night Courtyard Siege**. From behind a reinforced wooden gate, hold and pull down anywhere to set slingshot range; drag left to aim right or right to aim left, then release to fire a stone. The dotted arc matches the stone's 3D gravity and air drag, and a hard ground shadow shows its position. Repel three lanes of attackers through five escalating waves: shadow runners telegraph a dash, armoured breakers need three hits, and the large Boss Attacker leads Wave 5. Protect the barricade's 100 HP; zero HP fails the round. Clear Wave 5 to earn 1–3 stars and Coins, celebrate with fireworks and **Day Complete — Para Champion!**, complete the Campaign and unlock Chapter 5 Endless. Endless adds waves indefinitely and a mini-boss every fifth wave. Keyboard: hold Space/Enter, pull and aim with arrows/WASD, then release. A tap makes a short shot. Quick Refill shortens automatic refill by exactly 6% per rank.

The hub shows locks, stars and the Campaign/Endless toggle for all five playable chapters. Upgrades, mute and thumb preference persist locally; active chapter checkpoints retain mode, seed and attempt identity across reloads. Steady Hands widens the READY/docking/shot-timing/kite-crossing/stone-contact margin, Balanced Kettle reduces overshoot, Balanced Oar improves heading response, Worn-in Boots speeds useful charge, Smooth Spool improves slack tension recovery, and Neighbour’s Purse increases ordinary clear rewards. Chapter results bank coins once through a saved receipt. The finale's receipt also sets `campaignCompleted`; no practice coins are issued by playable chapters. See [the design and module contracts](para-saga/DESIGN.md) and [project rules](AGENTS.md).

The page loads ordinary JavaScript using ordered classic script tags. Run the dependency-free logic and engine tests with:

```bash
node --test tests/engine-rebake.test.mjs tests/para-saga-core.test.mjs tests/para-saga-campaign.test.mjs tests/para-saga-audio.test.mjs tests/para-saga-tea.test.mjs tests/para-saga-ghat.test.mjs tests/para-saga-football.test.mjs tests/para-saga-kite.test.mjs tests/para-saga-siege.test.mjs tests/para-saga-siege-audio.test.mjs
```

Browser smoke tests use an external Playwright installation, with no package dependency added to the game. If Playwright is already resolvable, run `node --test --test-concurrency=1 tests/para-saga-browser.test.mjs tests/para-saga-campaign-browser.test.mjs tests/para-saga-pwa-browser.test.mjs`. Otherwise point at a separately installed package and Chromium executable:

```bash
PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright \
CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/chrome \
node --test --test-concurrency=1 tests/para-saga-browser.test.mjs tests/para-saga-campaign-browser.test.mjs tests/para-saga-pwa-browser.test.mjs
```

The suite starts `node serve.mjs` if needed, or reuses a running server for this checkout. Set `PP_BASE_URL` to test another running server. It checks desktop, 390px and 360px portrait, 844×390 and 740×360 landscape, hub locks/stars, mirrored thumb layouts, pointer brewing/serving, relative ferry steering/docking, swipe-to-curve football, 3D kite pull/steer, slingshot pull/fire, cancellation, keyboard, pause/restart, shop persistence, reduced motion, corrupt/unavailable storage and repeated transitions. Full Campaigns for all five chapters use native touchscreen input and a controlled frame clock to verify result rewards, unlocks and navigation. Read-only snapshots guide ferry/kite steering and siege aiming; they never change live physics state. Siege coverage completes all five waves and the boss, checks fireworks and `campaignCompleted`, verifies one-tap result restart and Return to Hub, then reloads and resumes Endless with the saved attempt and seed. Every profile checks console/network errors. Set `PP_SCREENSHOT_DIR` to an existing directory to capture football, kite and siege layouts, aiming, boss and results. Emulation does not establish physical-phone performance or iOS audio behaviour.

With the same external browser setup, `node --test tests/pixel-plays-browser.test.mjs` runs the eight existing games on desktop and touch profiles, checking drawing, input, menu, Rules, mute, deterministic legacy rebakes and console/network errors.

The Campaign economy suite plays all five real simulations with no equipment and with purchases funded by earlier results, plus conservative score scenarios and every Purse rank. The continuous browser test starts with an empty save and uses native touch input through Hub → Chapters 1–5 → Day Complete → Hub → purchase → Endless → Hub. It checks result shop access, first-action hints, reward receipts, reload persistence and mute across all audio outputs, then measures listeners, DOM and heap after 60 further scene switches. Teardown during an active pointer hold must leave zero scheduled frames, synth intervals or SFX voices and close the single AudioContext. The hint audit also checks cancellation and invalid gestures in 360px portrait and short landscape with either thumb. See [the final QA report](para-saga/QA.md) for the economy ledger, measurements and scope.

### Offline release packaging

From the full repository, run `node tools/package-para-saga.mjs` to regenerate the complete service-worker inventory and its content-derived cache version, then write `dist/para-saga-release.zip`. `dist/` is ignored by Git. `node tools/package-para-saga.mjs --check` verifies that the offline snapshot is current. The optional `node tools/generate-para-saga-icons.mjs` regenerates the original SVG and PNG pixel art using Node built-ins. None of these tools is needed to play or host the archive.

The PWA browser suite checks metadata, decoded icon dimensions, every precached file, all five chapters and save/settings after offline reloads, nested hosting paths, safe waiting/failed updates, cache isolation and unavailable registration. Service workers require HTTPS or localhost; ordinary HTTP over Wi-Fi supports gameplay. New releases wait until every Para Saga tab/window closes, then replace the complete snapshot on the next visit. No update reloads an active chapter. See [DEPLOY.md](para-saga/DEPLOY.md) for cache recovery and release steps.

## Synth music
A game can carry its own music as code. Pass a `song` to `PixelPlays.mount`. The shell then plays the song. It does not load an mp3.

```js
PixelPlays.mount({
  id: 'my-game',
  rules: ['...'],
  song: {
    bpm: 96, meter: 4, bars: 2,
    parts: [
      { instrument: 'whistle', gain: .2, notes: PixelPlays.melody(['r:2 D5 E5', 'F5:3 r']) },
      { instrument: 'bass', gain: .18, notes: [[0, 2, 38], [2, 2, 45], [4, 2, 38], [6, 2, 45]] },
    ],
  },
});
```

- Each note is `[beat, beats, midi, velocity]`. Beats count from the start of the song. Velocity is optional.
- `PixelPlays.melody()` turns one string per bar into notes. Write a note such as `A4` or `C#5`, or `r` for a rest. Add `:beats` for a length other than one beat. The function throws an error if a bar has the wrong length.
- The instruments are `whistle`, `twang`, `bass` and `block`. The whistle and the twang also feed a short echo.
- `volume` and `echo` are optional. `echo` is the delay in seconds.
- The song starts on the first tap or key press. It loops until the player leaves the page. The sound button mutes it. It pauses when the tab is hidden.
- `PixelPlays.setMusicLevel(level, seconds)` fades the song. Use it to silence the music under a sound cue.
- Games may opt into `PixelPlays.setMusicMuted(boolean)` and `PixelPlays.setMusicPaused(boolean)` to synchronise persisted sound/pause state. `PixelPlays.getAudioContext()` exposes the synth context after its first gesture so effects can share it. Existing mount and mute behaviour remains the default.
- A controller that disposes the entire game may call `PixelPlays.stopMusic()` to stop the synth scheduler, remove its gesture listeners and close its context. Chapter transitions keep the shared music service alive.

## Visual rules
- One small place floating on pure white, with no UI chrome around it.
- Low-resolution canvas (360x280), nearest-neighbour upscale, integer device-pixel scale.
- Fixed 30-degree orthographic camera; a ragged dithered edge dissolving into white.
- Real-time rasteriser with a depth buffer, four shade levels and Bayer dither.
- Long, hard cast shadows falling screen-right. One readable physical action per game.
- Hue-shifted colour ramps: shadows drift to violet, lights to warm yellow.
- Depth-buffer edges: darker where an object sits in front, a warm rim on upper-left edges.
- Large flat surfaces use closely spaced tones; wide steps make the dither read as a checkerboard.
- Characters stay sharp: flat bands with no dither, a dark silhouette on their own pixels, patterns at least 3px wide.
- Ambient motion only in plants: grass and leaves sway in whole pixels at 8 fps, and stop under `prefers-reduced-motion`.

## License
The code is under the MIT License, reproduced below so standalone distributions retain the copyright and permission notice. The full repository's recorded music has separate terms in `MUSIC.md`; the Para Saga release uses procedural Web Audio and includes no recorded tracks.

```text
MIT License

Copyright (c) 2026 Amir Mushich

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
