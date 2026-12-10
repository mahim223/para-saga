# Final Campaign QA

Verified on branch `para-saga-game`, starting from a clean `ae5e91d`, on 2026-12-10. Automated browser checks use external Playwright and headless Chromium; the delivered game retains its static, dependency-free setup.

## Economy and difficulty

The shared economy is the only source of chapter wallet rewards. Ordinary clear coins are `15 + floor(score / 5)`, with the score clamped to 0–100. Purse adds 5% per rank to that ordinary amount, floored before the optional +5 challenge and one-time +10 Campaign first-clear bonus. Failed attempts earn at most 8 participation coins. Stars record Campaign medals; combo points affect scoring and Endless records. Neither creates a separate wallet payout.

The 20/45/80 rank costs are retained. Five score-60 clears with no challenge or Purse earn 185 coins; five score-75 clears earn 200. That conservative first day can fund five rank-1 purchases and a rank-2 purchase for 145 coins, with at least 40 left. Unlocks and retries have no coin cost.

The full progression unit test runs all five real chapter simulations using seeds 1, 51 and 913, with zero equipment and with equipment bought only from earlier results:

| Equipment path | Earned | Spent | Remaining |
| --- | ---: | ---: | ---: |
| No purchases | 246–248 | 0 | 246–248 |
| Steady Hands, Balanced Oar, Worn-in Boots, Smooth Spool, Quick Refill, Purse, Steady Hands rank 2 | 249–251 | 165 | 84–86 |

All six days clear every chapter, including the two bosses. Existing chapter tests also verify zero and full ranks, capped Endless difficulty, readable enemy tells and equal 60/120 Hz outcomes. These scripted runs establish feasibility and purchasing pace, rather than a measured human success rate.

Results now show a reward breakdown and open the Upgrade Shop while keeping the result paused underneath. Closing the shop preserves Next Chapter. Touch users can read the next rank, its cost and any missing coins. A 300 ms purchase guard prevents a double click/tap from buying two successive ranks.

## Gesture clarity

Every hint is outside the canvas, cannot intercept input and retains its layout space after dismissal. The first valid action removes it from view and the accessibility tree. Retries retain the learned state for the page session, and saved clears suppress the first-use hint on reload.

| Chapter | First valid action | Ongoing cue |
| --- | --- | --- |
| Tea | Start preparing an item | Station phase, READY window and customer order |
| Ferry | Steer or make a useful tap stroke | Destination, speed and landing progress |
| Football | Kick from a valid swipe, tap or keyboard release | Aim/charge, wind, wall and keeper tell |
| Kite | Pull or steer | Tension, crossing and rival warning |
| Siege | Fire a stone | Dotted trajectory, refill and lane tells |

Automatic ferry docking/boarding no longer dismisses its hint. Cancelled contacts and invalid football swipes do not count as learned actions. All five chapters are exercised at 360×740 portrait and 740×360 landscape with both thumb preferences, including viewport bounds and separation from the heading, scene and toolbar.

## Continuous Campaign and lifecycle

A fresh, empty save completes this native-touch route without editing live physics or awarding fabricated progress:

`Hub → Tea → Next → Ferry → Next → Football → Next → Kite → Next → Siege → Day Complete → Hub → purchase → Endless → Hub`

The controlled frame clock drives the shipped 120 Hz simulation; read-only snapshots guide ferry/kite steering and slingshot aim. The recorded day earns 240 coins:

| Chapter | Score | Reward | Wallet |
| --- | ---: | ---: | ---: |
| Tea | 97 | 49 | 49 |
| Ferry | 90–91 | 43 | 92 |
| Football | 94 | 48 | 140 |
| Kite | 100 | 50 | 190 |
| Siege | 100 | 50 | 240 |

The finale verifies all five fireworks bursts, the defeated Boss Attacker, `campaignCompleted`, chapter medals and one receipt per result. Returning to the Hub, buying Steady Hands, entering Siege Endless and returning preserves a 220-coin wallet. Reload preserves completion, purchase, receipts and mute.

After 60 additional scene switches, the DOM listener count remains 123 and the post-GC heap grows by about 128 KB across the two 30-switch batches, within the 512 KB regression budget. Hub foliage counts return to their initial values. There is one pending animation frame, one synth scheduler and one AudioContext throughout; no chapter adds its own loop, timer or listeners. No accumulating scene resources were observed in this test.

Mute is checked against the real automation targets of the synth master and every stage facade. Muting, pausing or leaving a scene stops and disconnects active/delayed SFX voices. Idempotent app teardown during a live pointer hold releases the input, renderer descriptor and particles, leaves zero scheduled frames, synth intervals or SFX voices, and closes the AudioContext. Further routing is rejected.

Corrupt saves recover to validated defaults and can be overwritten normally. Unavailable storage keeps the game playable in memory. Empty attempt IDs are rejected. Receipt and purchase tests cover duplicate events, reloads, rank caps and insufficient balance.

## Verification commands

```sh
node --test tests/engine-rebake.test.mjs tests/para-saga-core.test.mjs tests/para-saga-campaign.test.mjs tests/para-saga-audio.test.mjs tests/para-saga-tea.test.mjs tests/para-saga-ghat.test.mjs tests/para-saga-football.test.mjs tests/para-saga-kite.test.mjs tests/para-saga-siege.test.mjs tests/para-saga-siege-audio.test.mjs
node --test tests/para-saga-browser.test.mjs
node --test tests/para-saga-campaign-browser.test.mjs
node --test tests/pixel-plays-browser.test.mjs
git diff --check
```

All commands pass: 71 unit/engine tests, 39 existing Para Saga browser checks, 6 new Campaign/hint checks, and 17 checks in the legacy suite (its parent plus all eight games on desktop and touch). Every browser profile reports zero console/network errors. Browser commands use the external `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE_PATH` documented in the README. Syntax checks cover the shared engine/shell, server, site builder, Para Saga scripts and test helpers; `git diff --check` is clean.

Physical iOS/Android performance, thermal behaviour and iOS audio unlocking still require real-device testing; Chromium emulation does not establish those properties.
