# CrowdText V1 — Shared Interface Contract

This contract defines exact file ownership, HTML element IDs, CSS state classes, JavaScript module exports, and state shapes so Agents A, B, and C can work in parallel worktrees without merge conflicts.

## 1. File Ownership

- **Shared (committed before worktrees)**:
  - `CONTRACT.md` (this file)
  - `.gitignore`
- **Agent A (`worktree-logic`)**:
  - `js/state.js`
  - `js/fitter.js`
  - `js/display.js`
  - `js/app.js`
- **Agent B (`worktree-ui`)**:
  - `index.html`
  - `styles.css`
- **Agent C (`worktree-pwa`)**:
  - `manifest.webmanifest`
  - `sw.js`
  - `vercel.json`
  - `icons/icon-180.png`
  - `icons/icon-192.png`
  - `icons/icon-512.png`
  - `icons/icon.svg`

No agent may create or modify files outside its owned paths.

## 2. HTML Element IDs & Data Attributes (`index.html`)

### Views & Banners
- `#composer-view` (`<main>` or `<section>`): Main message-entry screen (visible when `mode === 'composing'`).
- `#display-view` (`<section>`): Full-bleed display stage (visible when `mode === 'displaying'`, `hidden` otherwise).
- `#update-banner` (`<div role="status" hidden>`): Shown when a new Service Worker version is waiting.
- `#btn-update` (`<button type="button">`): Triggers `SKIP_WAITING` on waiting SW.

### Composer Controls (inside `#composer-view`)
- `#message-input` (`<textarea>`): Multiline message input.
- `#btn-clear` (`<button type="button">`): Clears `#message-input` and saved message in `localStorage`.
- `#btn-display` (`<button type="button">`): Enters display mode with current message.
- `#preset-list` (`<div role="radiogroup">`): Container for high-contrast preset buttons (`data-preset-id="<id>"`).
- `#bg-color-input` (`<input type="color">`): Custom background color picker.
- `#text-color-input` (`<input type="color">`): Custom text color picker.
- `#btn-swap-colors` (`<button type="button">`): Swaps `bgColor` and `textColor`.
- `#contrast-badge` (`<span aria-live="polite">`): Shows WCAG contrast ratio (e.g. `19.6:1 · AAA` or `Low contrast`).
- `#pulse-toggle` (`<input type="checkbox">`): Enables/disables gentle attention pulse (unchecked/false by default).

### Display Stage (inside `#display-view`)
- `#display-stage` (`<div>`): Rotatable container holding the text and controls; styled with `--display-bg` and `--display-fg` CSS custom properties.
- `#display-text` (`<div aria-live="polite">`): Holds the displayed message text. Uses `white-space: pre-wrap; overflow-wrap: anywhere; word-break: normal;`.
- `#display-controls` (`<div data-visible="true|false">`): Floating HUD controls, auto-hidden after inactivity, toggled on stage tap.
- `#btn-edit` (`<button type="button">`): Exits display mode back to composer.
- `#btn-rotate` (`<button type="button">`): Toggles manual 90° rotation override.
- `#btn-display-pulse` (`<button type="button" aria-pressed="false|true">`): Toggles pulse while in display mode.

## 3. CSS State Classes (`styles.css`)

- `body.is-displaying`: Hides `#composer-view`, shows `#display-view` full-bleed (`100dvw` x `100dvh`).
- `#display-stage.is-rotated`: Applies 90° clockwise CSS rotation (`width: 100dvh; height: 100dvw; transform: rotate(90deg) translateY(-100%); transform-origin: top left;`) with safe-area padding mapped to rotated edges.
- `#display-text.is-pulsing`: Gentle GPU-composited pulse (`opacity` 1 <-> 0.42 and `transform: scale(1)` <-> `scale(0.95)`, ~2.4s ease-in-out infinite). Never scales > 1 so fitted text never clips. Disabled under `@media (prefers-reduced-motion: reduce)`.
- `#display-controls.is-hidden`: Fades/hides floating controls (`opacity: 0; pointer-events: none;`).

## 4. JavaScript Module Exports (`js/*.js`)

### `js/state.js`
- `STORAGE_KEY = 'crowdtext:v1'`
- `COLOR_PRESETS`: Array of `{ id, name, bg, fg }` (at least 6 high-contrast presets; default `{ id: 'yellow-black', name: 'Signal Yellow', bg: '#000000', fg: '#FFE600' }`).
- `DEFAULT_STATE`: `{ message: '', bgColor: '#000000', textColor: '#FFE600', presetId: 'yellow-black', pulseEnabled: false }`
- `loadState()`: returns merged state object from `localStorage` (safe fallback on parse/storage error).
- `saveState(partial)`: merges and persists to `localStorage`, returns updated state.
- `clearSavedMessage()`: clears `message` to `''` in `localStorage`, returns updated state.
- `getContrastRatio(hexA, hexB)`: returns numeric WCAG contrast ratio (`1` to `21`).

### `js/fitter.js`
- `fitText(textEl, containerEl, options?)`:
  - Computes `maxFont = Math.max(48, Math.floor(Math.min(containerEl.clientWidth, containerEl.clientHeight) * 0.95))` dynamically (no hardcoded `420px` cap). Wait: for single-line wide text or short text in landscape, `containerHeight * 0.95` is the true height ceiling, while `maxFont = Math.max(48, Math.floor(Math.max(containerEl.clientWidth, containerEl.clientHeight) * 0.95))` or `containerEl.clientHeight * 0.95` works cleanly. Specifically, use `Math.max(48, Math.floor(containerEl.clientHeight * 0.95))` as `maxFont` (and `minFont = 12`).
  - Binary search between `minFont` and `maxFont` checking `textEl.scrollWidth <= containerEl.clientWidth && textEl.scrollHeight <= containerEl.clientHeight`.
  - Returns `{ fontSize, clipped }` (`clipped` is `true` only if even `minFont` overflows).

### `js/display.js`
- `createDisplayController({ stageEl, textEl, controlsEl, onExit, onPulseChange })`:
  - `enter(text, { bgColor, textColor, pulseEnabled })`
  - `exit()`
  - `updateColors(bgColor, textColor)`
  - `setPulse(enabled)`
  - `toggleRotation()`
  - `refit()`
  - `isActive()`
  - Orientation logic: Attempts `requestFullscreen()` + `screen.orientation.lock('landscape')` on `enter()`. If orientation lock is unsupported/rejected, applies `.is-rotated` ONLY when viewport is portrait (`window.innerHeight > window.innerWidth`), and automatically removes `.is-rotated` if the user physically rotates the device to landscape (preventing double rotation). Manual `toggleRotation()` flips rotation state cleanly.
  - Wake Lock: Acquires `navigator.wakeLock.request('screen')` on `enter()`, re-acquires on `visibilitychange` when visible and active, releases on `exit()`.

### `js/app.js`
- Boots on `DOMContentLoaded` (or immediately if `readyState !== 'loading'`), wires `state.js`, `fitter.js`, `display.js`, and registers `./sw.js` with update detection (`#update-banner` / `#btn-update`).
- Exposes `window.__CROWDTEXT__` (for V2 extensibility & automated browser testing):
  - `getMode()`: `'composing' | 'displaying'` (V2-ready for `'listening'`)
  - `setDraft(text, source = 'manual')`
  - `clearDraft()`
  - `commitDisplay()`
  - `exitDisplay()`
  - `getState()`

## 5. PWA & Hosting (`manifest.webmanifest`, `sw.js`, `vercel.json`)

- `manifest.webmanifest`: `name: "CrowdText"`, `short_name: "CrowdText"`, `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `orientation: "any"`, `theme_color: "#000000"`, `background_color: "#000000"`, icons `192x192` and `512x512` PNGs (`purpose: "any maskable"`).
- `sw.js`: Versioned cache `const CACHE_VERSION = 'v1.0.0'`, `const CACHE_NAME = 'crowdtext-' + CACHE_VERSION`, precaches all app shell files, cleans old `crowdtext-*` caches on `activate`, supports `SKIP_WAITING` message.
- `vercel.json`: Static headers (`Service-Worker-Allowed: /`, `Cache-Control: no-cache` on `sw.js`).
