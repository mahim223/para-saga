# Para Saga deployment and agent handoff

Para Saga is a complete five-chapter game with Campaign, per-chapter Endless,
shared coins, upgrades and local saves. Hosting needs only static files: no npm
install, build command, account keys, CDN, backend or external assets. Use a
current Node.js LTS to run the supplied development server.

## 1. Run locally and on a phone

1. Clone branch `para-saga-game`, or unzip `dist/para-saga-release.zip` into an
   empty folder. Open a terminal in the folder containing `serve.mjs`.
2. Run `node serve.mjs` and leave the terminal open.
3. On the computer open `http://localhost:5300/para-saga/`.
4. Connect the phone to the same Wi-Fi. Find the computer's LAN IPv4 address in
   its network settings (for example, `192.168.1.42`). On the phone open
   `http://192.168.1.42:5300/para-saga/`, substituting the real address.
5. If the phone cannot connect, allow Node/port 5300 through the computer's
   firewall and check that the Wi-Fi does not isolate clients. Stop with Ctrl+C.

The server binds `0.0.0.0` by default. Optional overrides:

```sh
PORT=5400 node serve.mjs
HOST=127.0.0.1 node serve.mjs
```

Plain HTTP on the LAN supports gameplay. **PWA installation and offline caching
need HTTPS**, except for `localhost`/`127.0.0.1` on the device running the browser.
Use Vercel or GitHub Pages below to test installation on a phone. Opening the
HTML as a `file://` URL does not install a service worker.

## 2. Give another agent a GitHub repository

In the full source checkout, create an empty GitHub repository in your account
(leave its README/license options unchecked), then run these commands with your
actual GitHub username and repository name:

```sh
git switch para-saga-game
git status --short
git remote add handoff https://github.com/YOUR_ACCOUNT/para-saga.git
git push -u handoff para-saga-game
```

This preserves the existing repository history and original remote. If `handoff`
already exists, inspect `git remote -v` and use its correct URL or another remote
name. In GitHub repository settings, make `para-saga-game` the default branch.
Give Muse or another agent the new repo URL and this instruction:

> Clone branch `para-saga-game`, read `AGENTS.md`, `README.md`,
> `para-saga/DESIGN.md`, `para-saga/QA.md` and `para-saga/DEPLOY.md`, then run
> `node serve.mjs` and open `/para-saga/`. There is no runtime build or npm install.
> Preserve the ordered classic scripts, one simulation loop and shared save APIs.

The recipient can start directly:

```sh
git clone --branch para-saga-game https://github.com/YOUR_ACCOUNT/para-saga.git
cd para-saga
node serve.mjs
```

The ZIP is a playable distribution with `para-saga/`, `engine.js`, `shell.js`,
`serve.mjs`, `vercel.json` and `README.md`. It includes this guide, design/QA docs
and license notice, and excludes `.git`, tests, tooling, other games, recorded
music and build output. Use the full GitHub repository for further development
and automated tests. Keep the parent directory structure: `para-saga/` loads
`../engine.js` and `../shell.js`.

## 3. Deploy free to Vercel

1. Push the full repository as above. In Vercel, choose **Add New → Project** and
   import the new repository using the Hobby/free plan where eligible.
2. Select branch `para-saga-game` (set it as the Production Branch in Git settings
   if needed). Set the Root Directory to the repository root, Framework Preset
   to **Other**, Build Command to empty/disabled, and Output Directory to `.`.
   No install command or environment variables are needed.
3. Deploy. Open `https://YOUR_PROJECT.vercel.app/para-saga/` on the phone.
   Always share the `/para-saga/` URL. The full repository retains its catalogue
   at `/`; a ZIP-only deployment has no catalogue page.
4. `vercel.json` supplies trailing slashes and disables HTTP caching for the
   worker script. Its existing canonical-host redirects apply only to the named
   original Pixel Plays hosts, so a new project URL works without editing them.

For a ZIP-only deployment, unzip, run the optional Vercel CLI from that folder
(`npx vercel` for a preview, then `npx vercel --prod` when ready), choose **Other**,
and use the same empty build/output settings. Hosting remains static; the CLI
is a deployment tool and is not shipped with the game.

## 4. Deploy free to GitHub Pages

1. Push the full repository and open **Settings → Pages**.
2. Choose **Deploy from a branch**, select `para-saga-game` and **/(root)**, and
   save. Use a public repository for the ordinary free Pages option.
3. Wait for the Pages deployment to finish, then open
   `https://YOUR_ACCOUNT.github.io/REPO_NAME/para-saga/`.
4. Enable **Enforce HTTPS** if it is not already enabled. Keep the whole
   repository root deployed, including the two shared scripts next to
   `para-saga/`. No project-specific path edits or build step are required.

`vercel.json` is ignored by Pages. The manifest, registration, worker scope and
precache URLs are relative, so both root and repository-subdirectory hosting
work. Use the trailing slash in `/para-saga/`; the server also redirects that
directory correctly if it is omitted. Keep the full repository's empty
`.nojekyll` file so Pages publishes the precached Markdown docs unchanged. If
creating a Pages repository from the ZIP instead, add an empty `.nojekyll` at
its root before pushing. A custom domain works with the same layout.

## 5. Install, play offline and ship updates

1. Open the HTTPS `/para-saga/` URL while online. Wait for the initial load and
   offline installation to finish. Chrome DevTools **Application → Service
   Workers** should show an activated worker scoped to `/para-saga/` (or
   `/REPO_NAME/para-saga/` on Pages). The **Cache Storage** snapshot contains
   every Para Saga file plus the two shared scripts.
2. Android Chrome: use **Install app** or **Add to Home screen** in the menu.
   iPhone/iPad Safari: **Share → Add to Home Screen → Open as Web App**, where
   offered. Launch the new icon. Fullscreen is preferred on browsers supporting
   `display_override`; standalone is the fallback. Orientation stays unlocked.
3. Turn on airplane mode, then close/reopen or reload the installed game. All
   five chapters, the shop, saves and procedural audio work from the snapshot.
   An internet connection is still required for external credit links.

The cache is namespaced by the app's hosting path. Installing Para Saga never
controls the other Pixel Plays pages or deletes another app's caches. Progress
stays under `pixel-plays:para-saga:v1` in localStorage on that origin; moving to a
different origin does not transfer saves. Browser storage eviction or clearing
site data can remove offline files and/or progress, so keep the hosted URL.

To ship a change from the full repository:

```sh
# Only when changing the icon artwork:
node tools/generate-para-saga-icons.mjs
# After any game, shared-script, worker or Para Saga documentation change:
node tools/package-para-saga.mjs
node tools/package-para-saga.mjs --check
```

The packager updates the worker's complete file inventory and content-derived
cache version and writes a deterministic `dist/para-saga-release.zip`. Commit
the generated `para-saga/sw.js` with its source changes; `dist/` stays ignored.
Deploy all files together. The worker installs the entire next snapshot or
retains the old one if any download fails. An update waits while an old game
tab/window is open; close **all** tabs and installed game windows, then reopen
online to receive it. There is no forced refresh during gameplay.

For development, use DevTools **Application → Service Workers → Unregister**
and remove just the `para-saga:<app-path>:` Cache Storage entries, then reload
online to see freshly edited files. This preserves localStorage. Avoid **Clear
site data** when keeping game progress matters. An old cached page can remain
visible while a new worker waits; ordinary reload alone does not activate it.

## 6. Optional Android APK with Capacitor

This optional wrapper has its own npm/Android toolchain. It bundles the existing
static game locally; the browser release itself still needs no dependencies.
Install a current Node LTS, Android Studio with its Android SDK and compatible
JDK, then create a separate wrapper folder outside the game checkout:

```sh
mkdir para-saga-android
cd para-saga-android
npm init -y
npm install @capacitor/core @capacitor/android
npm install --save-dev @capacitor/cli
mkdir www
cp -R /absolute/path/to/game-checkout/para-saga www/para-saga
cp /absolute/path/to/game-checkout/engine.js /absolute/path/to/game-checkout/shell.js www/
```

Create `www/index.html` containing:

```html
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Para Saga</title><meta http-equiv="refresh" content="0;url=para-saga/"></head><body><a href="para-saga/">Play Para Saga</a></body></html>
```

Then initialise, sync and open the native project:

```sh
npx cap init "Para Saga" com.yourname.parasaga --web-dir www
npx cap add android
npx cap sync android
npx cap open android
```

Use your own unique application ID. Leave `server.url` unset so the APK loads
its bundled `www/` assets. The wrapper needs the parent shared scripts; pointing
`webDir` only at `para-saga/` would omit them. Android Studio can build a debug
APK; from the wrapper's `android/` directory, `./gradlew assembleDebug` writes
`app/build/outputs/apk/debug/app-debug.apk`. Install it on a connected test phone
with Android Studio or `adb install -r app/build/outputs/apk/debug/app-debug.apk`.
Use Android Studio's signed APK/App Bundle flow for distribution.

The APK's bundled assets already work offline even in a WebView without service
workers; registration failure is harmless. Copy updated web files and run
`npx cap sync android` before each new native build. Configure Android launcher
icons from `para-saga/icons/icon-512.png` in Android Studio, then verify touch,
safe areas, audio unlock, pause/resume and offline restart on the actual phone.

## 7. Verification for the next agent

From the full repository, use the unit/engine and external Playwright commands
in `README.md`. Include `tests/para-saga-pwa-browser.test.mjs` in the browser run
and all eight games in `tests/pixel-plays-browser.test.mjs`. The PWA suite checks
offline chapter startup/reload, complete cached content, update failure/waiting,
cache isolation and nested paths. Run syntax checks, `git diff --check` and the
packager's `--check` before committing.

Unzip each release into an empty temporary directory, verify the ZIP's CRCs,
start that copy's `node serve.mjs` (override `PORT` if necessary), and test its
`/para-saga/` URL in Chromium online and offline. Physical-phone performance,
iOS installation/audio and the optional native APK need device testing; desktop
Chromium checks do not establish those properties.
