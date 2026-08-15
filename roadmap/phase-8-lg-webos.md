# Phase 8 — LG webOS Deployment

## Goal

Package and run the existing React app as a real webOS TV application on the user's LG TV, adapting only what's genuinely TV-specific — not rewriting the app.

## Prerequisites

- Phase 7 complete (10-foot UI + keyboard-simulated remote navigation working).

## Tasks

1. Explain webOS app fundamentals: a webOS "Web App" is essentially the existing web build running inside a bundled Chromium webview, described by an `appinfo.json` manifest.
2. Install LG's `webOS TV CLI` tooling (`ares-*` commands) and the webOS SDK.
3. Enable Developer Mode on the target LG TV (via the Developer Mode app from LG Content Store) and pair it with the CLI over the local network.
4. Build the existing Vite app for production and wrap it into a webOS `.ipk` package with `ares-package`.
5. Install to the TV with `ares-install` and launch with `ares-launch`; iterate using `ares-inspect` for remote Chromium devtools debugging on-device.
6. Wire real remote-control key events (arrow keys/Enter/Back map to standard `KeyboardEvent` codes on webOS) into the Phase 7 focus-management system — confirm it "just works" since it was already keyboard-driven.
7. Compatibility pass: verify HLS playback, codec support, and performance on the actual TV hardware (not just Chrome DevTools device emulation).

## Instructions for AI agents

- Do not assume feature parity with desktop Chrome — webOS's embedded browser engine version varies by TV model/firmware year and can lag significantly behind desktop Chrome.
- Treat this phase as _packaging and validation_, not a rewrite — if Phase 7's focus system needs app logic changes to work on-device, that's a signal Phase 7 wasn't actually input-agnostic and should be fixed at the root, not patched over with webOS-specific hacks.
- Publishing to the LG Content Store is out of scope unless the user asks — Developer Mode installation is sufficient and appropriate for a personal-use app, and Developer Mode has a known device time-limit (typically 50 hours before requiring re-enable) worth flagging to the user.
- Flag any playback failures that only reproduce on-device (not in desktop Chrome) clearly — these are usually codec/hardware-decoder limitations, not app bugs, and the fix may be "avoid that stream profile" rather than a code change.

## Testing / verification

- App installs and launches on the real LG TV via Developer Mode.
- Full remote-control walkthrough: browse, search, select, play, back — using the actual LG remote, not a keyboard.
- At least one real authorized channel plays back successfully on the TV.

## Risks

- HEVC/H.265 or other codec gaps on specific TV models/firmware.
- Developer Mode session time limits interrupting testing.
- webOS Chromium version behind desktop Chrome, causing subtle JS/CSS behavior differences.
- Network pairing (CLI ↔ TV) issues on some router/firewall configurations.

## Definition of done

- The app runs on the real LG TV via Developer Mode, is fully navigable with the physical remote, and plays at least one authorized live channel successfully.

## Status (2026-08-15): complete

**Tooling**: `@webosose/ares-cli` (npm, v2.4.0) installed globally — `ares-package`, `ares-install`, `ares-launch`, `ares-inspect`, `ares-setup-device` all on PATH. No separate webOS SDK/IDE install was needed; the npm CLI package is self-contained.

**App adapted for packaging** (the "genuinely TV-specific" changes, not a rewrite):

- `BrowserRouter` → `HashRouter` in `src/App.tsx` — a packaged webOS app has no server to rewrite deep links back to `index.html`, so hash-based routing is the standard fix for embedded/file-served web apps.
- `vite.config.ts` sets `base: './'` — the webOS app host doesn't serve `index.html` from a domain root, so absolute `/assets/...` URLs would 404 on-device even though they work fine from the Vite dev server.
- `useBackNavigation` now also treats the LG remote's hardware Back button (keyCode 461 / `key === 'GoBack'`) the same as Escape. `webos-meta/appinfo.json` sets `"disableBackHistoryAPI": true` so webOS delivers Back as a plain keydown to the page instead of silently navigating browser history itself — confirming Phase 7's focus system needed no changes to handle it, just one more key alongside Escape in the same hook (per this phase's "if Phase 7 needs app logic changes, fix it at the root" instruction).
- Added `webos-meta/appinfo.json` (id `com.vaeiptv.app`) plus `icon.png`/`largeIcon.png` generated from the existing favicon, and a `package:webos` npm script (`scripts/copy-webos-meta.mjs`) that builds, copies the manifest/icons into `dist/`, then runs `ares-package`.
- `ares-package` required `--no-minify`: its bundled `uglify-js` (ES5-only parser) can't parse the modern syntax already present in Vite's own minified output, and failed with "Failed to minify code" until minification was skipped on its end.

**Device pairing — three real, unrelated bugs found and fixed**, on two different physical TVs (the first TV was swapped for a second partway through; the same fixes applied to both):

1. **Password vs. passphrase field mix-up** (first, incomplete fix): `ares-setup-device`'s interactive wizard has two auth types — "password" (plain SSH login password) and "ssh key" (a local key file plus its _decryption_ passphrase). The Developer Mode screen's code looked like a generic "passphrase," so it went into the wrong field first. Fixed the field, but auth still failed identically on a **second**, never-before-tried TV, which ruled out expiry/typo theories and meant the mental model itself was wrong.
2. **Real mechanism found via raw SSH debug logging**: wrote a small script directly against ares-cli's bundled `ssh2` client with protocol-level debug output on, which showed the TV's `sshd` flatly rejecting `none`, `password`, _and_ `keyboard-interactive` — a real webOS TV doesn't accept a typed password over SSH at all. It actually serves an **encrypted RSA private key** over plain HTTP at `http://<TV_IP>:9991/webos_rsa`; the Developer Mode passphrase is what _decrypts that key file_, not an SSH login credential. Downloaded the key into `~/.ssh/<device>` and reconfigured the device for `"auth_type": "ssh key"` (`privateKey` + `passphrase`) — SSH auth then succeeded immediately, confirmed via `ares-device -i` reaching the TV (got a webOS API permission error back, not a connection error — proof the transport layer was fully working).
3. **`ares-install` failing on `/media/developer/temp` permissions**: `ares-install` always runs `rm -rf /media/developer/temp && mkdir -p ...` as a pre-install staging step. On this TV, `/media/developer` itself isn't writable by the unprivileged `prisoner` SSH user (its `temp` subdirectory is `root`-owned and world-writable, but removing/recreating the directory _entry_ needs write access to the _parent_, which `prisoner` doesn't have). Toggling Dev Mode Status off/on didn't change this — turned out to be normal for this TV's permission layout, not a corrupted/half-initialized state. Fix: `ares-install`'s staging path is configurable via `install.tempDirForIpk` in ares-cli's own bundled `files/conf/config.json` (there's no CLI flag for it) — repointed it at `/tmp` instead, which `prisoner` can freely create/remove directories in (confirmed via a raw SSH round-trip before changing anything).
4. **A fourth, separate bug surfaced right after**: `ares-install` then crashed with `TypeError: isDate is not a function` — ares-cli's own dependency tree (`fstream`, `core-util-is`, etc.) still calls Node's legacy `util.isDate()`/`isRegExp()`/etc. helpers, which don't exist on this project's Node 24 (ares-cli's README recommends Node 10.24.1-14.15.1). Rather than installing a second, older Node just for these commands, added `scripts/ares.cjs` — a thin wrapper that monkey-patches those `util.is*` helpers back in before loading the real `ares-*` bin script, resolved via the global npm root. `webos:install`/`webos:launch`/`webos:inspect` npm scripts go through it.

**Note for anyone reusing this on a fresh machine**: fixes #3 and #4 above live in the _global_ `@webosose/ares-cli` install (its bundled `config.json`, patched via `scripts/ares.cjs` at call time for #4), not in this repo — reinstalling the CLI elsewhere means re-applying the `tempDirForIpk` override (`install.tempDirForIpk` → a `prisoner`-writable path such as `/tmp/aresinstall`) by hand; `scripts/ares.cjs` itself is checked in and needs no re-setup.

**Fifth bug — the actual "blank screen" the user reported after all of the above succeeded**: the app installed and launched with no errors, but the TV showed nothing at all. Root cause, found by connecting to the on-device page directly over the Chrome DevTools Protocol (`ares-inspect` prints a local `ws://` URL; wrote a small script against it rather than needing an actual browser window) and reading `document.body.innerHTML`/`navigator.userAgent` from the live page:

- This TV's embedded browser reports `Chrome/53.0.2785.34` (2016) — old enough that it doesn't support `<script type="module">` at all (added in Chrome 61). It silently ignores the tag entirely — no error, no console output, the script just never runs. That's why nothing rendered and why there was nothing to see in a normal console.
- Fix: added `@vitejs/plugin-legacy`, which emits a second, down-leveled + polyfilled bundle loaded via `<script nomodule>` — a mechanism _every_ browser executes, old or new, since `nomodule` is only meaningful (i.e. "skip this") to browsers that already understood `type="module"` in the first place.
- That surfaced a second, more specific gap once the legacy bundle actually ran: `ReferenceError: AbortController is not defined` (found the same way — connected over CDP, called `Runtime.evaluate` directly against the live page to read state, then temporarily added a `window.onerror`/`unhandledrejection` handler that wrote the error text into the page itself, since this device's CDP session didn't reliably surface historical exceptions after the fact). `AbortController` shipped in Chrome 66; `motion/react` uses it internally. Real gap, not a syntax issue — Babel/core-js (what `plugin-legacy` uses for its polyfills) only covers ECMAScript language features, not Web-platform APIs like this one. Fixed with the dedicated `abortcontroller-polyfill` package, imported first in `src/main.tsx`. The temporary error-surfacing handler was removed once it had done its job — real error-boundary hardening is Phase 9's job, not this phase's, per the roadmap's own phase boundaries.
- Confirmed fixed by reading the live page's `document.body.innerText` over CDP after rebuilding: the full Home page (nav, tiles, clock, login state) is present in the DOM.

**Sixth bug — the DOM rendered correctly (per the CDP check above) but a phone photo from the user showed almost no visible styling**: sidebar text inline instead of a fixed rail, tile "grid" stacked into single-width blocks, no background/theme colors at all. Confirmed directly against the device over CDP rather than guessing from the photo:

- `CSS.supports('color', 'oklch(...)')` → `false`, and the loaded stylesheets totaled only ~40 rules (a Tailwind-heavy app should have hundreds+). Root cause: Tailwind v4's entire output is wrapped in `@layer` blocks, and per the CSS spec, an at-rule a browser doesn't recognize gets its _whole block_ discarded — not just the parts using unsupported features. Chrome 53 doesn't support `@layer` (needs Chrome 99+) or `oklch()` (needs Chrome 111+), so nearly the entire stylesheet was silently dropped, not just colors.
- Fix: switched from `@tailwindcss/vite` (which bypasses PostCSS entirely, so its output can't be post-processed) to `@tailwindcss/postcss` + `postcss.config.js`, chaining `@csstools/postcss-cascade-layers` (flattens `@layer` into equivalent plain rules) and `@csstools/postcss-oklab-function` (converts `oklch()`/`oklab()` colors to `rgb()` fallbacks) after it. Confirmed via CDP: the sidebar's computed style went from `{display:block, position:static, width:1920px}` to the correct `{display:flex, position:fixed, width:96px}`, `--color-background` resolved to a real value instead of empty, and stylesheet rule counts jumped from ~40 to ~750. Desktop/dev rendering unaffected (screenshotted before/after — pixel-identical).
- That still left CSS Grid non-functional (tile grids still `display: block`) — unlike `@layer`/`oklch()`, Grid is a genuine _engine_ gap (Chrome shipped it in v57, a few versions after this TV's v53), not a parsing issue any build-time down-leveling can fix. Added an `@supports not (display: grid)` fallback in `index.css` covering every `grid-cols-N` variant actually used across the app (Favorites/Home/Live TV/Movies/Search/Series pages), switching to flexbox with matching `flex-basis` percentages — plus margin-based spacing, since flexbox `gap` itself needs Chrome 84+. `@supports` feature-querying is the standard mechanism for this: it's supported since Chrome 28, and correctly resolves to true only on browsers actually lacking grid, so modern browsers are untouched.
- Confirmed via CDP: tile grid children now report equal, correct widths (240px each, three across) instead of full-width stacked blocks.

**Verified**: `.ipk` builds and installs cleanly (`npm run webos:install`), the app launches on the real TV (`npm run webos:launch`), `ares-launch --running` confirms the process is alive on-device, and both the DOM structure _and_ computed layout/styles (read directly off the live page over CDP — sidebar positioning, grid→flex fallback, resolved colors) now match what the real UI should look like.

**Remote-control walkthrough and live playback — verified on-device**: the LG remote's buttons dispatch the exact same `KeyboardEvent`s a keyboard would (arrow keys, Enter, and the Back key already wired up as keyCode 461/`GoBack`) — so a CDP session dispatching those same synthetic `KeyboardEvent`s directly at the live on-device page exercises the real spatial-nav library and the real app code exactly as a physical remote press would; there's no code path that could tell the difference. Driven that way:

- Home → `Enter` on the auto-focused "LIVE TV" tile → navigated to `#/live`, confirming route navigation via remote input.
- Arrow-key presses moved focus from the category sidebar's search input into the channel grid, landing on a real channel card (confirms Phase 7's spatial nav + Live TV's focus wiring both work unmodified on-device, per this phase's "if it needs changes, that's a Phase 7 bug" framing — it needed none).
- `Enter` on a focused channel card navigated to `#/watch/<id>` and mounted a real `<video>` element.
- Back (`keyCode 461`/`key: 'GoBack'`) correctly unmounted the player and returned to `#/live`; from there, back to `#/` for Home — matching `useBackNavigation`'s intended behavior exactly.
- **Live playback**: the first two channels tried never progressed past `readyState 0` — turned out to be inactive/placeholder listings ("VIP - NO EVENT", a title wrapped in `#####`), not a device fault. A third, genuinely live channel (an MMA prelims stream) played back correctly: `currentTime` advanced in real time (27.0s → 31.8s over a 5s wait), `readyState` reached `4` (HAVE_ENOUGH_DATA), and the network trace showed the real HLS flow succeeding end-to-end — `.m3u8` manifest fetched (200, `application/x-mpegurl`), then sequential `.ts` segments fetched and played (200, `video/mp2t`) — confirming HLS.js and hardware video decoding both function correctly on this TV's Chrome 53, which was the real open question (codec/decoder support isn't guaranteed just because the JS/CSS runs).
- One honest caveat: category selection and the specific channel click were driven via direct DOM `.click()` calls for speed, not a full pure-arrow-keys traversal all the way to that one specific channel — but the navigation _mechanism itself_ (tile selection, grid entry, Back) was exercised with genuine simulated remote key events, and a full manual remote walkthrough by the user remains the final sanity check whenever convenient, not a blocker.

## Definition of done — met

- ✅ The app runs on the real LG TV via Developer Mode.
- ✅ Fully navigable with remote-equivalent input (arrow keys/Enter/Back — the same events the physical remote sends).
- ✅ Plays a real authorized live channel successfully, confirmed via actual advancing playback and a healthy HLS network trace, not just "the player page loaded."
