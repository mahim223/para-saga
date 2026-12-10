# Para Saga — One Day in the Para

Status: the core architecture, selectable neighbourhood hub and all five chapters are playable. Morning Tea Stall Rush, Noon River Ghat Ferry, Afternoon Street Football, Sunset Rooftop Kite Duel and Night Courtyard Siege use isolated simulations and scene/UI compositions. The finale completes the Campaign and unlocks its own Endless mode. The whole-day Endless cycle remains future work; each chapter currently has an independent Endless challenge.

## The game

Spend one day in a Bengali neighbourhood, or para, helping the same neighbours from the first cup of tea to the last courtyard game. Earn coins through five connected physical activities, improve familiar equipment between chapters and return for an increasingly demanding Endless day. The same protagonist, recurring neighbours, wallet, equipment and results screen make this one game.

The neighbourhood is preparing a small evening gathering. Morning customers introduce people who later appear at the ghat, on the football pitch, on neighbouring rooftops and in the courtyard. A tea flask, striped shirt, football and kite reappear as props across chapters. Keep dialogue to short optional lines; teach through a visible action and an immediate response.

Design pillars:

1. One readable physical action at a time, playable with one thumb.
2. Skill comes from timing, direction and restraint; upgrades offer forgiving margins.
3. Reactive pixel effects make each action feel lively without obscuring its tell.
4. Five times of day share Pixel Plays' white space, fixed isometric camera and restrained UI.
5. A complete Campaign takes about 8–11 minutes including brief tutorials, results and shopping; individual rounds support short mobile sessions.

## The five chapters

The times, targets and prices below are initial tuning values, not measured balance claims. A normalised chapter score runs from 0–100; the controller uses that common scale for medals and rewards.

| Order / chapter | Physical action | Campaign target | Round limit | Signature reaction |
| --- | --- | --- | --- | --- |
| 1. Morning Tea Stall | Prep, catch READY and serve by taps or dragging | Serve 10 neighbours before 3 missed orders | 75 seconds | Kettle/cup steam, overboil splash and coin/combo feedback |
| 2. Noon River Ghat | Hold and drag a relative rudder/throttle through the current | Ferry 3 neighbours between opposing banks with the boat afloat | 90 seconds | Water wakes, bow splashes and rings at a landing |
| 3. Afternoon Street Football | Swipe up/diagonally; curve the path to bend a free kick | Score 5 goals from up to 10 shots across 3 rounds | 90 seconds | Kick dust, spin sparks, top-corner rings and net rattle |
| 4. Sunset Rooftop Kite Duel | Steer a crossing and manage line tension | Cut 3 rival kites before losing 3 of your own | 90 seconds | Thread snaps, paper scraps and a short victory ribbon |
| 5. Night Courtyard Siege | Pull back, aim and release a slingshot stone | Protect the barricade through 5 waves including the Boss Attacker | 120 seconds | Stone/wood debris, lantern sparks, combos and victory fireworks |

### Chapter 1 — Morning Tea Stall

A tin kettle on a glowing clay chula, milk pan, singara tray, cup rack, glass biscuit jars and wooden bench sit on a worn corner of the lane. Warm pale plaster, a striped canopy and tea-brown wood establish morning with hard screen-right shadows. A roadside tree uses the shared 8 fps wind; the stove shimmer only runs while preparing an item and stops under reduced motion.

Customers walk into a three-place queue requesting Black Tea, Milk Tea or Hot Singara. Tap a station to heat/prep, then tap again during its visibly marked READY window to collect it. Tap a prepared item and then its customer, or drag directly from a READY/prepared station to the matching customer. DOM station/order targets extend the scene into the thumb region; all gameplay still uses the shared single-pointer input service and timestamped release edges. Cancellation cannot collect or serve.

Each order has a distinct icon/letter and a patience bar. Early taps leave the preparation heating. Waiting beyond READY overboils the item, resets the combo and costs 1.35 seconds of cooling, with a steam/splash burst and optional one-pixel shake. Overboiling itself does not count as a lost customer. Wrong items remain prepared; only an expired customer's order adds a miss. The first customer is extra patient. The first-use gesture hint disappears after the first successful prep; station labels and the immediate action cue continue to teach READY and serving.

Score weights: 60% served customers, 25% preparation timing accuracy and 15% best combo. Serve feedback shows points and combo; actual coins are banked only once at results through the shared economy. Steady Hands widens READY by 5% per rank; Balanced Kettle reduces 140 ms of residual overshoot by 8% per rank; Neighbour's Purse increases ordinary clear rewards. These use the existing save IDs (`shared.steadyHands`, `stages[1]`, `shared.purse`) and three-rank caps. There are no separate brew-speed, customer-patience or combo upgrade IDs, and their values are not invented or migrated.

Campaign clear: 10 served customers within 75 seconds. Failure: 3 missed customers or timeout. A clear earns 1–3 stars, unlocks Chapter 2 and Tea Stall Endless. Results offer Restart, Next Chapter and Return to Hub; Restart begins a fresh attempt with one tap. Endless runs until three misses, raises rush tiers every 22 seconds (capped at 8), shortens arrivals/patience within bounds, adds impatient VIPs and two/three-item orders, and records a separate score. Every prep window stays longer than the minimum reaction floor. Keyboard Space/Enter defaults to the next needed prep/serve action; hold with arrows/WASD to select a station/customer, or Tab to a target and use Space/Enter.

### Chapter 2 — Noon River Ghat

Two opposing wooden ghats and stone steps meet a compact sunlit river. Waiting neighbours, jute sacks, clay pots and the morning tea flask connect the banks to Chapter 1. A striped-shirt ferryman rows the player boat. Drifting logs and crossing country/cargo boats are physical hazards. The turquoise river has stepped dithered ripples, a ragged boundary, riverside foliage and hard screen-right shadows; the page stays white. Static geometry bakes once per entry through `PP_REBAKE`.

Hold and drag anywhere within the gameplay surface, relative to the initial contact, to set heading and thrust. A larger drag supplies more power; centring the drag increases water braking, and release removes thrust while preserving inertia and downstream drift. A quick tap adds a modest forward stroke. Drag coordinates are CSS pixels, unprojected to the fixed isometric world; the boat never follows the contact position. Hold Space/Enter and use arrows/WASD for the same steering gesture. The separate lower thumb area and its mirrored rudder cue keep the boat visible.

Remain inside a marked landing ring at or below docking pace for 550 ms to tie up. A neighbour boards automatically after 650 ms; steer to leave, cross the current and stop at the opposite bank to unload. A second neighbour then boards for the return trip. The boat stays tied up until the next steering action. Boarding and unloading happen once per arrival, and the originating bank cannot unload its own passenger. Start in the first inlet for a forgiving first boarding. A brief gesture hint disappears after the first steering action or useful tap stroke; automatic docking and boarding never dismiss it.

Heading response, throttle, thrust, inertia, exponential water drag, downstream current and telegraphed midday gusts use the shared 120 Hz clock. The DOM-free rules also bound external steps to 1/120 second. Bank and capsule-hazard contacts resolve locally with rebound; impacts at 1.5 world units/second or above remove a hull mark. Soft bumps splash without damage, and a 1.1 second recovery prevents a single contact draining the hull. Surface arrows and open central water provide room to recover a missed approach.

Score weights: 60% passengers delivered, 25% hull remaining and 15% gentle docking quality. Clean crossings build a combo and ferry points; only the controller's settled result pays Coins. No practice coins are issued. The existing ranks are `shared.steadyHands` (+5% docking radius per rank), `stages[2]` (Balanced Oar, +6% heading response per rank), and `shared.purse` (ordinary clear rewards through the shared economy). None adds hull marks or removes current. Shared particle pools supply wakes, splash bursts, expanding wake rings and floating points/coin feedback; procedural paddle/hum, dock bell, board and coin chimes, hull thuds and optional haptics use the shared audio service.

Campaign clear: all 3 passengers ferried within 90 seconds. Failure: no hull marks or timeout. The result receipt banks 1–3 stars and Coins once, unlocks Chapter 3 and Ghat Endless, and offers one-tap Restart, Next Chapter or Return to Hub. Endless runs until three hull hits, increases monsoon current, gusts and traffic every 20 seconds (eight bounded tiers), and tightens the docking radius down to 76% of baseline. It retains the same docking-speed limit and records an Endless score. Mode, equipment and handedness survive restarts and checkpoint reloads.

### Chapter 3 — Afternoon Street Football

A dirt-and-grass pitch sits inside the neighbourhood's warm brick boundary wall. Chalk lines, a netted goal, corner flag/wind indicator, small spectators, a school bench, tea flask and afternoon foliage establish the place. The player takes every shot from a marked spot; there is no separate running control. The golden palette keeps the white page, fixed isometric projection, ragged footprint and crisp screen-right shadows. Static geometry bakes once per entry through `PP_REBAKE`; decorative foliage stops under reduced motion.

Swipe upward or diagonally anywhere in the kick surface to shoot. Horizontal displacement relative to upward travel aims across the goal; swipe velocity and a brief hold set useful power/loft. The signed turn along the recorded swipe path supplies Magnus spin, so a hook bends the ball without hidden random scatter. A short tap produces a low default shot. Keyboard: hold Space/Enter, adjust with arrows/WASD and release, using the shared input service. The lower gesture guide mirrors with the saved thumb preference, and fades after the first kick. A dotted projected arc and closing timing ticks show charge above the thumb. Overcharging explicitly previews excess loft.

The DOM-free simulation integrates x/y/z, gravity, exponential air drag, crosswind and decaying spin with bounded 1/120-second steps. Timestamped release edges split a step before launch. Swept sphere/tube collisions resolve both goalposts and crossbar; relative swept volumes resolve moving defenders and keeper before a full-ball crossing of the goal line. A hard, undithered contact shadow uses the ball's interpolated ground position at projection height zero, keeping altitude/depth readable. The ball resets automatically after each reaction.

Three tournament rounds begin at shots 1, 4 and 7. Later rounds introduce two, then three moving wall players, stronger wind and a quicker, better-positioned goalkeeper. The keeper reads the live ball, displays a directional commitment for 200 ms, then dives; the hardest Endless reaction delay stays at least 240 ms. Gold target rings sit inside the top corners. The first top-corner goal completes a +5 Coin challenge, while every ring hit adds combo points. Score weights are 60% goal progress, 25% shot timing and 15% best consecutive goals. `shared.steadyHands` widens timing by 5% per rank; `stages[3]` (Worn-in Boots) accelerates useful charge by 5% per rank without increasing maximum power or shortening tells. `shared.purse` remains exclusively the economy's ordinary-clear bonus.

Campaign clears with at least 5 goals after reaching round 3, using no more than 10 shots within 90 seconds. Failure is fewer than 5 after 10 shots, or timeout. The settled receipt awards Coins and 1–3 stars once, unlocks Chapter 4 and Football Endless, and offers one-tap Restart, Next Chapter and Return to Hub. Endless is a sudden-death goal streak: one save, block, post or wide shot ends it. Every two shots increase bounded wind/wall/keeper difficulty up to tier 8; the mode has a separate run score and retains the saved checkpoint's mode, seed and attempt. Both modes are clearable/playable with no upgrades.

The shared particle pool supplies kick dust, curved-flight sparks, net celebration paper, top-corner coins and floating combo feedback. Optional shake reacts to woodwork and top corners, and reduced motion removes shake/trails while reducing particles. A page-lifetime football audio facade uses the existing shared AudioContext and mute/pause gate for referee whistle, kick thud, net swish, metal clang, crowd cheer and coin chime; it creates no context or loop.

### Chapter 4 — Sunset Rooftop Kite Duel

The lane's roofs become a shallow isometric Dhaka-style rooftop court: peach parapets, ribbed water tank, clotheslines, latai and potted plants. Golden-orange and violet shade ramps convey sunset while preserving hard screen-right shadows and white surroundings. The same children seen at football now fly the rival kites. Plants sway by whole pixels at 8 fps and stop under reduced motion.

Use one relative gesture anywhere in the gameplay area. A steady hold pulls Taan: the kite climbs, the latai reels in and tension rises. A horizontal drag pays out Dhil and steers across the sunset wind; centring the drag pulls again. Release recovers tension, including after cancellation. The left/right thumb preference mirrors the cue in portrait and the control column in landscape. Keyboard: hold Space/Enter to pull, steer with arrows or WASD, then release. A first-use cue fades after the first pull or steer.

A cut requires finite 3D string segments to meet, a useful crossing angle and relative speed, and a player tension advantage. Slack strings sag along the same eight-segment curve used by the collision test; different-depth screen overlaps are not hits. A marked rival pull telegraphs before it can cut. The tension meter has a fixed, visible snap band; release before it fills. Dynamic gusts show a direction and advance warning, changing lift and lateral drift. A defensive payout can avoid a rival pull-cut; a snapped line costs one of three kites.

Player and rival kites fly in x/y/z above the roof. Each hard diamond shadow is the exact kite geometry projected to the roof plane along the scene light vector, showing altitude and position. Taut and sagging lines are crisp and distinct. Score weights: 60% rivals cut, 25% line safety and 15% crossing accuracy. Shared particles mark breaks, gusts, rewards and combos; a brief reduced-motion-aware hit-stop/shake and page-lifetime audio cues reinforce cuts. Do not fill the sky with decorative flying kites.

Campaign: clear three escalating rival waves within 90 seconds, including the fast Red/Gold boss kite in the final wave. Failure: 3 own kites lost or timeout. A clear earns 1–3 Campaign stars, banks Coins through the shared receipt economy, unlocks Chapter 5 and Chapter 4 Endless, and offers one-tap Restart, Next Chapter and Return to Hub. No lost kites completes the +5 Coin challenge. Endless adds more simultaneous rivals and stronger gusts through eight bounded tiers; three lost kites ends the run. Existing upgrade IDs only: `shared.steadyHands` widens the usable cutting margin, `stages[4]` (Smooth Spool) improves slack recovery without changing the fixed snap limit, and `shared.purse` applies to ordinary clear rewards only.

### Chapter 5 — Night Courtyard Siege

Deep indigo walls, a ribbed tin-roofed verandah, woven charpoy, tea flask, football and folded kite form a Bangladeshi courtyard compound. Warm lanterns cast local dithered light pools; the page stays white and the outer footprint dissolves into a ragged edge. The wooden barricade has upright planks, cross braces, iron straps and posts. A striped-shirt player stands behind it holding a Y-shaped slingshot. Potted night foliage moves by whole pixels at 8 fps, and freezes under reduced motion. Static scenery bakes once per entry through `PP_REBAKE`.

Use one relative gesture anywhere on the shared gameplay surface. Hold and pull down for range; horizontal drag aims in the opposite direction. Release fires a stone, while a short tap is a useful near-gate shot. Hold time reaches useful charge in 550 ms; holding longer never silently overcharges. The dotted 3D trajectory and landing ring sit in the yard above the separate thumb area. Both use the exact analytic gravity/exponential-drag integrator used by the fired projectile, so the preview includes air drag. Keyboard: hold Space/Enter, pull and aim with arrows or WASD, then release. Cancellation never fires; releases retain their simulation timestamp across catch-up steps. A brief gesture hint fades after the first fired shot. The saved thumb preference mirrors the portrait guide and the entire landscape control column.

Stones carry x/y/z position and velocity, gravity, exponential air drag and one floor bounce with energy loss before shattering. Swept relative 3D capsule contacts account for moving attackers; crossing a different lane or passing above a helmet misses. A hard undithered shadow renders at the interpolated stone's x/y and height zero, directly underneath it. Refill is automatic and no second action button is needed. The base refill is 620 ms. Shared particles supply stone and wood fragments, hit sparks, dust puffs, lantern sparks, floating point/combo marks and coin feedback. Floating “+Coins at results” is feedback only; the stage never mints coins.

Three marked courtyard lanes bring raiders, fast shadow runners and armoured heavy breakers. Arrival and attack tells use explicit ! markers. Runners pause for 400 ms before a dash; breakers need three stone hits. Wave 5 ends with a large, seven-hit Boss Attacker, heralded by a warning cue and a longer arrival tell. An attacker at the gate winds up for at least 600 ms, strikes once, then leaves. The Campaign Boss's gate strike is lethal: the player must repel it to clear. Barricade health is 100 HP; hit flash and short shake reinforce damage. Zero HP or the 120-second Campaign limit fails the round. Waves automatically interleave with a 1.1-second breather; another ready tap is unnecessary.

Score weights: 60% wave progress, 25% barricade HP and 15% shot accuracy. Clearing all five waves earns 1–3 stars and Coins through the shared receipt economy; an undamaged gate completes the +5 Coin challenge. The same atomic save sets `campaignCompleted`, stores Chapter 5 stars (unlocking its Endless toggle) and clears the checkpoint. A 2.35-second celebration fires five palette-bound fireworks bursts using the shared particle pool before reporting the result, allowing them to animate before the manager pauses. The result reads “Day Complete — Para Champion!” and offers one-tap Restart and Return to Hub.

Endless has no time limit and keeps escalating wave numbers indefinitely, with mini-bosses every fifth wave. Speed and arrival pressure cap at tier 8; at most eight attackers and eight stones are live. Failure preserves the separate Endless record without changing Campaign medals. Saved mode, seed and attempt identity survive checkpoint reload. `shared.steadyHands` widens the stone contact margin by 5% per rank; `stages[5]` retains its existing **Quick Refill** label and exactly 6% shorter automatic refill per rank (18% at rank 3). It grants no HP or damage. `shared.purse` applies solely to ordinary clear rewards through the economy. Unupgraded and fully upgraded Campaigns are covered by seeded simulation tests.

The page-lifetime `stage5-audio.js` facade composes the existing audio service and shell AudioContext for rubber stretch, stone snap/whoosh, impact thud, wood hit, boss warning, coin chime and victory/firework chimes. It follows shared mute, pause and optional haptics. Reduced motion removes optional hit flashes/shake and reduces particle density while retaining flight paths, damage and tells. No chapter creates an AudioContext, interval, listener or frame loop of its own.

## Unified flow and modes

Use one state controller: title → mode selection → chapter briefing/ready → play → result → optional shop → next ready. Pause and shop are blocking overlays; chapter transitions occur outside simulation steps. A result stays visible until confirmed, and its confirming tap cannot start the next chapter.

### Campaign

- First visit starts at Morning Tea Stall; clearing each chapter unlocks the next in the specified order. A ready screen gives one short interactive instruction before the first attempt.
- A clear banks its reward, records its medal and advances the checkpoint. The player may enter the shop or continue. Skipping the shop never blocks progress.
- Failure banks a small participation reward once and offers Retry, Shop or Return to Title. A retry restarts only that chapter; earlier clears, coins and purchases remain.
- Save between rounds. Resume returns to the current chapter's ready screen, with its starting state. Reloading must not repeat an already-banked result or carry a half-finished gesture into play.
- Completing Night Courtyard Siege unlocks Endless and chapter replay. A new Campaign begins a new day with purchased upgrades retained. First-clear bonuses and unlocks remain permanent.
- Medals: bronze for a clear, silver for a clear with score at least 75, gold for a clear with score at least 90. A failed chapter earns no medal regardless of score.

### Endless

- Cycle all five chapters in the same morning-to-night order, then begin a harder new day. Use the same equipment and controls, shared wallet and between-chapter shop.
- Each chapter visit is a self-contained challenge using its Campaign target with harder parameters. A failed chapter ends the Endless run; earned coins and upgrades remain.
- Increase challenge once per completed day: roughly 8% more demand through arrival rates, current/obstacle patterns, defender decisions, gust frequency and wave mixes. Cap difficulty after day 8; vary patterns after the cap instead of accelerating forever.
- Maintain at least 180 ms of actionable timing/reaction cue at the hardest tier, with longer windows for travel and steering. This is a tuning floor to validate on touch hardware, not a promise that every mechanic uses a 180 ms window.
- Endless score sums normalised chapter scores times a day multiplier: `1 + 0.1 × min(day - 1, 7)`. End-of-run comparisons prioritise chapters cleared, then score. Store a separate local personal best; do not mix it with Campaign medals.
- No coin-paid continues or mid-wave purchases. Returning to title or reloading can resume the last ready checkpoint once, not duplicate a result or reroll a chapter's already-saved seed.

## Shared coins and the upgrade shop

One integer coin wallet persists across both modes. The controller calculates and banks chapter rewards only after receiving a final result. No chapter directly changes the wallet.

Initial reward formula:

- Clear: `15 + floor(score / 5)` coins, with score clamped to 0–100 (15–35 coins).
- Optional chapter challenge: +5 coins, earned only on a clear. Each chapter shows one challenge, such as no spills, clean hull, a goal streak, no snapped line or an undamaged barricade.
- First Campaign clear of a chapter: +10 once per save. An early successful round therefore makes a first upgrade affordable.
- Failure: `min(8, floor(score / 10))` participation coins. Reopening the result earns nothing extra; playing a genuinely new attempt can earn another reward.
- Endless uses the same coin formula without its score multiplier or first-clear bonus. Separate score growth from the shop's purchasing pace.

Shop access is available at title/ready screens and between chapter results. Opening it pauses play; purchasing never occurs while a shot, pour or collision is resolving. Each upgrade has three ranks costing 20, 45 and 80 coins respectively. Show cost, current rank, exact benefit and the next rank before confirming. Disable unaffordable or capped purchases with readable reasons.

| Upgrade | Applies to | Benefit per rank | Hard cap / fairness rule |
| --- | --- | --- | --- |
| Steady Hands | All five chapters | 5% wider primary success margin: fill band, docking tolerance, shot timing, safe kite crossing or stone contact margin | Maximum +15%; cannot turn a collision/miss into an automatic success |
| Neighbour's Purse | All completed chapters in both modes | +5% ordinary clear coin reward, floored after applying the bonus | Maximum +15%; excludes first-clear/challenge bonuses and failure rewards |
| Balanced Kettle | Tea Stall | 8% less flow overshoot after stopping | Maximum 24%; order patience is unchanged |
| Balanced Oar | River Ghat | 6% faster heading response to a stroke | Maximum 18%; does not remove current or add hull marks |
| Worn-in Boots | Street Football | 5% faster charge-to-useful-power | Maximum 15%; maximum power and defender tells stay unchanged |
| Smooth Spool | Rooftop Kite Duel | 8% faster tension recovery while paying out | Maximum 24%; the snap threshold stays visible and fixed |
| Quick Refill | Courtyard Siege | 6% shorter automatic stone refill | Maximum 18%; no extra barricade HP or invulnerable frames |

Apply the purse bonus only to the ordinary clear amount, then add challenge/first-clear bonuses. For example, a score-80 clear is 31 ordinary coins; purse rank 1 gives `floor(31 × 1.05) = 32`, then any bonuses are added. Upgrade balance must be tested with zero ranks as well as full ranks. Coins buy equipment, never chapter unlocks or compulsory retry fees.

Each result includes a run/attempt identity and a credited flag/receipt. Update wallet, progress and that receipt in one saved object. Purchases atomically check balance/rank, debit once and increment one rank. A repeated event, refresh or double tap must not award or charge twice.

The final Campaign economy check retains the 20/45/80 prices and the reward formula above. Five score-60 clears without optional challenges earn 185 coins; score-75 clears earn 200, and five perfect challenge clears earn 250 before Purse. Stars are medals, with no separate star payout. Combos improve the normalised score and Endless points; their floating point values never mint additional wallet coins. First clears add 10 once, and each optional challenge adds 5 once per cleared attempt.

`tests/para-saga-campaign.test.mjs` checks conservative scores, Purse ranks and replay/failure payouts, then plays all five real simulations with seeds 1, 51 and 913. Zero-equipment clears earn 246–248 coins. Buying Steady Hands, Balanced Oar, Worn-in Boots, Smooth Spool, Quick Refill, Purse and Steady Hands rank 2 from preceding results spends 165 coins and leaves 84–86 after the finale. Every chapter remains clearable without purchases. These seeded runs verify feasibility and purchasing pace, rather than establish a human clear rate.

Each result shows its clear/Purse/challenge/first-clear or participation breakdown and offers Upgrades. Closing that shop returns to the same paused result and preserves Next Chapter. Unaffordable shop ranks show their missing coins in text, including on touch screens.

## Mobile touch specification

Primary target: recent mid-to-high-end iOS and Android phones with 60 Hz or 120 Hz screens. Portrait is the default; landscape remains fully playable. Test at minimum a `360 × 740` CSS-pixel viewport, a typical `390 × 844` phone, and a wide landscape viewport at DPR 1–3.

| Input property | Specification |
| --- | --- |
| Pointer ownership | Track one primary pointer; capture drags; ignore additional fingers until release/cancel |
| Reach region | Relative gestures begin in the lower 55% of the usable play surface, above the bottom safe area; mirror the cue anchor for left-handed use |
| Gesture family | Press to engage, drag to direct/adjust, release to commit or pay out; no second simultaneous control |
| Default gesture thresholds | 8 CSS-pixel dead zone, 96 CSS-pixel maximum relative drag, tap under 180 ms and within the dead zone; tune per mechanic without changing coordinate units |
| Charge | Useful baseline charge in roughly 0.25–0.65 seconds, saturating by 0.9 seconds; a short tap remains a meaningful safe action |
| Feedback | Update aim/charge on the next display frame; position the landing/selection cue at least 48 CSS pixels above the contact where layout allows |
| UI targets | At least `48 × 48` CSS pixels, 8-pixel spacing; enlarged CSS-space hit regions for world selections |
| Pointer conversion | Current canvas rectangle → `360 × 280` logical pixels → optional world unprojection; never apply DPR twice |
| Cancel/lost capture | Neutralise input without serving/shooting/throwing; clear pending gesture edges |
| Overlay guard | Block gameplay during dialogs and for about 300 ms after an overlay transition; a fresh press is required |
| Layout | Respect safe-area insets and dynamic viewport height; reserve separate space for shell menu, Rules, credits and bottom thumb interaction |
| Browser behaviour | `touch-action: none` on the input surface only; no zoom/scroll suppression on shop or rules content |

Objects occupy the upper/middle scene; the thumb region may use an unobtrusive DOM surface extending below the canvas. A thin temporary gesture guide may appear while touching. The input region must not cover or intercept any shell/UI button. Do not require the thumb to follow a tiny moving ball, cup, kite or rival directly.

Mouse uses the same relative drag/release behaviour. Keyboard provides directional adjustment with arrows/WASD and hold/release with Space/Enter, plus ordinary focus navigation for menus. A chapter's input mapping is configured through the shared input service, not new listeners.

Include visible focus, labelled controls, a canvas description and a polite result status. Use shape/pattern plus colour for goals, danger and timing. Mute controls all game audio. Optional short haptics may reinforce a perfect action but never convey required information. Reduced motion removes optional flashes, shake and trails, reduces particles and stops idle foliage; essential action and timing remain visible.

Every chapter places its first-use gesture hint in the separate control region. It stays visible until a valid prep, steering action, kick, pull/steer or fired stone, and remains dismissed on subsequent attempts in the page session or after a saved clear. Cancellation and invalid football swipes do not learn the action. Hidden hints retain their layout space, cannot intercept input, and leave the accessibility tree. Portrait at 360×740 and landscape at 740×360 are checked with both thumb preferences.

## Simulation, art and effects

Use one `requestAnimationFrame` loop and a fixed `1 / 120`-second simulation step. A 60 Hz presentation normally runs two steps; a 120 Hz presentation normally runs one. Clamp wall-clock delta to 50 ms, cap at six steps, and reset the accumulator on pause, resume and chapter switches. Consume release/press edges once. Projectiles use swept checks or bounded substeps; friction uses exponential decay. Spawn continuous particles through rates per second, not particles per rendered frame.

The world uses the shared renderer's `360 × 280` software raster, depth buffer, fixed 30-degree projection, hue-shifted ramps, dithered surface tones and hard screen-right shadows. Retain the floating footprint and pure-white page at every time of day. Light direction stays visually consistent; time is expressed through surface palettes, local lantern colouring and scene props.

Figures use solid shading and three-pixel-or-wider patterns. Final pixel coordinates and foliage movement remain whole numbers; foliage is stepped at 8 fps and becomes still under reduced motion. Physical gameplay and particles use time-scaled simulation. Effects respond to actions: steam to a pour, water to a stroke, dust to a kick, paper to a cut and splashes to a hit.

Use shared particle pools with normal/high/reduced caps of 512/1,024/128, and at most 48 particles in one reaction burst. Most effects occupy one or two logical pixels with a short lifetime. Project/cull cheaply, depth-test world effects and protect timing/landing cues from overdraw. Decrease cosmetic density before reducing essential trajectory/collision quality. Avoid full-canvas post-processing, blur and bloom.

Budget total frame time at 16.7 ms for 60 Hz and 8.3 ms for 120 Hz, with JavaScript/raster targets around 10 ms and 5 ms respectively. These need real-phone measurement. If a device cannot sustain 120 Hz presentation, use 60 Hz rendering with the same 120 Hz physics. Do not change player speed, timing windows, score or enemy decisions with refresh rate or quality.

## Module layout and scene contract

Scripts are plain vanilla JavaScript loaded by ordered classic `<script>` tags, per the core implementation request. Each file registers an isolated factory on `window.ParaSaga`; `main.js` wires and starts them once. There are no native module imports, build tools or runtime dependencies. The implemented layout is:

```text
para-saga/
  DESIGN.md
  index.html                 entry DOM and ordered classic script loading
  styles.css                 safe areas, readable HUD, touch surface and overlays
  main.js                    boot and dependency wiring
  core/
    config.js                namespace, chapter metadata, initial camera settings
    scene-manager.js         active stage lifetime, routing, transitions and pause
    clock.js                 one loop, fixed steps, pause/resume
    input.js                 pointer ownership and keyboard/mouse equivalents
    render.js                adapter around shared engine globals and rebaking
    particles.js             shared bounded pools and draw routines
    economy.js               rewards, purchases and upgrade modifiers
    save.js                  schema, validation, checkpoints and receipts
    audio.js                 one gesture-unlocked Web Audio service and mute
    hud.js                   ready/pause/shop/settings and focus management
    hub-navigation.js        composes the HUD for hub selection, hit targets and Play
  stages/
    hub.js                   five-zone neighbourhood diorama
    stub.js                  retained reference preview; no chapter route uses it
    stage1-tea.js            seeded Chapter 1 simulation and tea-stall scene factory
    stage1-ui.js             page-lifetime HUD composition for tea controls/results
    stage2-ghat.js            seeded ferry physics and river-ghat scene factory
    stage2-ui.js              page-lifetime HUD composition for ferry controls/results
    stage3-football.js        DOM-free swipe/3D rules and afternoon pitch scene
    stage3-ui.js              page-lifetime HUD composition for football controls/results
    stage3-audio.js           procedural football cues on the shared AudioContext
    stage4-kite.js            seeded 3D kite-string simulation and sunset rooftop scene
    stage4-ui.js              page-lifetime HUD composition for kite controls/results
    stage4-audio.js           procedural rooftop cues on the shared AudioContext
    stage5-siege.js           DOM-free 3D ballistics, lane waves and night courtyard scene
    stage5-ui.js              page-lifetime siege HUD and finale/results composition
    stage5-audio.js           procedural slingshot/impact/firework cues on shared audio
  ghat.css                   isolated ferry layout and mirrored thumb controls
  football.css               isolated football layout and mirrored kick zone
  kite.css                   isolated rooftop layout and mirrored tension controls
  siege.css                  isolated siege layout and mirrored slingshot controls
```

Chapters 1–5 register isolated factories (`ParaSaga.Tea`, `ParaSaga.Ghat`, `ParaSaga.Football`, `ParaSaga.Kite` and `ParaSaga.Siege`) and DOM-free simulation rules. Page-lifetime chapter UI and audio facades compose the existing HUD, shared audio and hub navigation, preserving the Upgrade Shop and core service APIs.

Each stage script registers a factory taking shared services and returning an isolated stage instance. The instance exposes its ID, `enter(runContext)`, `exit()`, and a scene descriptor. The descriptor contains `originY`, `shadowX`, `shadowY`, `groundColor`, a synchronous `bake()`, `update(dt, input)` and `draw(alpha, time)`. Mutable physics/round data stays in the instance's closure. A real chapter's final result reports clear/fail, normalised score, optional challenge and summary statistics through the controller exactly once. The optional `overlay()` runs after world edges/particles for readable action cues. Preview instances declare `preview: true` and cannot award chapter stars or unlocks.

The descriptor is a game-level convention. The shared engine does not automatically invoke its ground/update/draw callbacks. `core/scene-manager.js` calls only the active descriptor's update/draw; its bake method uses `core/render.js` to sample ground, run the static draw pipeline, and commit `bakedPix.set(pix)` / `bakedZ.set(zb)` before any deliberate cache post-processing. Shared services own listeners, input, persistence, coins, particle pools and audio; stages request these services and release their own references on exit.

Boot order: create `#c`/`#mute` and UI; load `shell.js`; let `config.js` create `ParaSaga` and set initial `PP_SCENE`; load classic `engine.js`; load save/economy/input/particles/audio/render/clock/HUD/scene-manager/hub-navigation/stub/hub factory scripts in dependency order; load `main.js`. Main calls `PixelPlays.mount({ id: 'para-saga', song, ... })` once, then creates the services and starts one manager loop. The shell owns the synth scheduler. `core/audio.js` attaches procedural SFX to that same AudioContext via `PixelPlays.getAudioContext()` and follows persisted mute through `setMusicMuted()` and pause through `setMusicPaused()`. Gesture-end listeners also retry audio unlock for iOS. No external music file is fetched.

`manager.registerStage(id, factory)` installs a hub or 1–5 route; `go(id)` queues a switch for the next frame, and `restart()` recreates the active instance. `ParaSaga.app` exposes routing and read-only diagnostic snapshots for integration checks. All five chapters use the hub's Campaign/Endless choice, save a ready checkpoint and resume its attempt/seed/mode after reload. Restart creates a new attempt. A result is queued during simulation and settled between frames: the economy validates its checkpoint and atomically saves coins, stars, unlocks, finale completion and receipt, then the manager pauses and opens results. Leaving results clears their pause reason. Scene switches cancel outgoing SFX. Mute and pause stop active and delayed SFX voices; teardown releases all facade nodes, stops the shell synth scheduler through `PixelPlays.stopMusic()`, closes its AudioContext and clears the final renderer descriptor. Destroy is idempotent and rejects further routes.

### Neighbourhood hub contract

`ParaSaga.Hub.create(services)` is the hub factory. It bakes a single cohesive crossroad with five miniature places: a striped tea stall with bench/kettle/cups, a plank pier at the water's edge, a chalked grass football pitch and goal, a rooftop with clothesline/kite, and a courtyard gate with barricade and a warm lantern post. Trees and potted plants use the shared stepped wind renderer. The requested clothesline hint also moves in whole pixels at 8 fps; reduced motion freezes it along with the foliage. Water, lantern lighting and the kite remain static. The hub follows the same enter/exit/scene contract as chapters, runs on the existing manager loop, and reaches `PP_REBAKE` through the renderer once per entry.

`Hub.ZONES` describes the five place anchors and outlines. `core/hub-navigation.js` projects the same anchors into transparent, labelled DOM hit targets of at least 48 CSS pixels over the diorama. A ResizeObserver keeps targets aligned with the canvas, including scene reflow, handedness and orientation changes. These are ordinary buttons, so direct map selection works above the thumb-only gameplay region without changing or bypassing the input service's chapter gesture rules. Keyboard focus and arrow/Home/End navigation select the same zones and numbered cards.

The hub navigation service composes `hud.js` with a facade: the original `bind`, `scene`, shop, dialogs, settings and teardown continue to run. Hub card actions select a chapter; a separate explicit Play action invokes the original manager route handler. In chapter previews the original Hub/Restart/Rules/shop flows are retained. No listener, timer or separate animation loop belongs to `hub.js`; map buttons, navigation listeners and a save subscription belong to the page-lifetime navigation service and are removed on destroy.

All places remain selectable so locked chapters can show their requirement. Saved `unlockedChapters` gates Play, and `chapterStars` determines cleared status and the displayed 0–3 stars. Locked places use dashed outlines plus a pixel padlock; unlocked places show a check; the selected place has a gold outline and bordered badge. Selection, focus, mode changes and shop purchases do not rebake scenery, award coins or unlock chapters. The current hub selection and mode survive returning from a preview within the page session.

Per the hub request, a cleared chapter exposes a Campaign/Endless toggle before the complete five-chapter Campaign is finished. All five chapters launch their real Campaign/Endless rules. The full five-chapter Endless cycle remains future work. A fresh save can play Chapter 1 Campaign; locked chapters remain selectable for their requirement text. Public diagnostic routing does not alter the hub's campaign locks.

Primary hub actions (Play, mode, Upgrade Shop) form a lower-screen row with Play nearest the selected thumb. Landscape mirrors the complete control column for a left-handed preference. The existing toolbar and upgrade modal retain their own controls. Hub and preview layouts are switched by `data-scene` without reloading scripts or remounting the shell.

The input service exposes `consume(deadline)` once per fixed simulation step. Its reusable snapshot contains `held`, `duration`, logical canvas `x/y`, CSS `dx/dy`, normalised `nx/ny` capped at 96 CSS pixels, and one-use `events` (`press`, `tap`, `holdstart`, `holdend`, `release`). Release events include CSS-pixels-per-second `vx/vy`, speed, a maximum 64-point path, signed turn and `curve` (`straight`, `clockwise`, `counterclockwise`). Timestamps use the performance clock; the manager annotates each consumed edge with simulation time. Pointer cancellation, scene switches and blocking overlays clear pending edges without committing a release. Pointer Events are preferred; older browsers use a mutually exclusive touch/mouse fallback.

The particle service provides `burst(type, origin, count, options)`, `emitRate(type, origin, rate, dt, emitterId)`, `update(dt)`, `draw(renderer, alpha)` and `clear()`. Types are `steam`, `wake`, `splash`, `dust`, `sparks`, `debris`, `paper` and `coins`. Pools, emitter IDs and bursts are bounded. Auto quality can lower cosmetic density after measured frame cost exceeds the 60/120 Hz budget. It never changes physics or reward timing.

The hub only selects/launches chapters and never awards coins. All five playable chapters award actual round rewards through the manager and never issue practice coins. The retained generic preview source is not registered as a chapter route.

A chapter transition blocks input, cancels its gesture, exits the outgoing instance, clears its game-owned particle/hit-map state, enters the next instance and calls `window.PP_REBAKE(next.scene)`. The hook updates the camera/shadow globals, clears renderer state and calls the bake once; the bake commits its static output. The controller resets time and presents the new chapter's ready screen. It must not add another loop, reload scripts or recreate shell/music listeners.

`window.PP_REBAKE()` rebuilds the current descriptor when it has a bake method. For legacy functions the explicit form is `window.PP_REBAKE(window.PP_SCENE, bake)`. Rebakes are synchronous and belong between frames; they do not paint the canvas or manage chapter lifetime. The next ordinary draw presents the newly cached scene. Keep the ready/transition overlay until that draw is complete.

## Save format and recovery

Use a single versioned key, `pixel-plays:para-saga:v1`, containing `version`, `coins`, total `stars`, per-chapter `chapterStars`, `unlockedChapters` (contiguous 1–5), `campaignCompleted`, `highScores` (Campaign by chapter, Endless, practice), `upgrades.shared` and `upgrades.stages` (1–5 ranks), `checkpoint`, bounded transaction `receipts` and settings (handedness, muted, haptics, quality). An active checkpoint records its seed, mode, chapter, day and attempt ID, so a future resume flow can restart that ready challenge consistently. A save with an aggregate star count but no chapter breakdown retains its total when loaded and saved again.

Validate finite nonnegative integer balances, known chapter/upgrade IDs and capped ranks. Migrate recognised older data explicitly. A malformed or unavailable save must leave the game playable with safe defaults or in-memory progress. Persist at results, purchases and ready checkpoints; never perform storage writes during physics updates. Store reward receipt and resulting wallet/progress in the same object to prevent partial updates or refresh farming.

## Acceptance for later implementation

- Complete one unupgraded Campaign on a touch phone, buy an upgrade from shared earnings, resume a checkpoint and unlock an Endless day that cycles all five chapters.
- All five chapters work with one thumb and with keyboard/mouse. Cancelled pointers, second fingers and overlay-closing taps produce no accidental action.
- Recorded input produces equivalent simulation outcomes at 60 Hz and 120 Hz. Pause/hidden time never advances goals, enemies, particles or countdowns.
- Repeat at least 25 chapter switches, including different origins/shadows and A → B → A. Check that grass, leaves, masks, particles, listeners and loops do not accumulate and old scenery does not remain.
- Reload after results and purchases, double-tap their controls, and disable/corrupt storage. Verify one reward/debit per valid transaction, bounded upgrade ranks and playable recovery.
- Inspect native-resolution frames and scaled portrait/landscape layouts for pixel sharpness, white background, consistent shadows, readable characters, reachable controls and unobscured cues. Verify reduced motion and mute.
- Measure sustained frame cost and memory on representative iOS Safari and Android Chrome hardware at normal/high particle caps; browser emulation alone does not establish mobile performance or iOS audio compatibility.
- Start `node serve.mjs` and verify the eight existing games as well as Para Saga once it exists. Run the engine lifecycle regression tests for shared changes. A stage is ready only after its play loop, state transitions, effects and touch behaviour have been exercised.
