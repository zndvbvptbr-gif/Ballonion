# Ballonion

**Dead Last**: a twin-stick zombie survival game for iPhone, in one file (`index.html`). No build step.

- **Play:** open `index.html` in a browser. Once it is hosted (GitHub Pages works), use Share > Add to Home Screen in Safari for full screen.
- **Touch:** left thumb moves, right thumb aims and fires, tap the icons to switch guns. One-thumb mode (title or pause screen) aims and fires for you.
- **Desktop:** WASD, mouse, 1-6 for guns, P to pause.
- **Tuning:** guns, zombies, rarity tiers, upgrades, wave sizes and maps are the `GUNS`, `KINDS`, `TIERS`, `offers`, `buildWave` and `MAPS` blocks in the script.
- **Test:** `node tests/smoke.js [screenshot-folder]` (needs Playwright).
