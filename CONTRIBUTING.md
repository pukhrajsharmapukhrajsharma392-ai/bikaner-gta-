# Contributing to Bikaneri Dhandha Simulator

Thank you for helping improve **Bikaneri Dhandha Simulator 2.0**!

## Development Setup
1. Fork and clone the repository:
   ```bash
   git clone https://github.com/pukhrajsharmapukhrajsharma392-ai/bikaner-gta-.git
   cd bikaner-gta-
   npm install
   ```
2. Start the local dev server:
   ```bash
   npm run dev
   ```
   Open `http://127.0.0.1:4173` in a modern desktop or mobile browser.

## Project Standards
- **Hinglish-Only Copy:** All player-facing UI, quest steps, dialogue labels, and map strings use Hinglish (Latin script) with zero Devanagari characters. `npm run check` enforces this automatically.
- **Modular Systems:** Keep reusable logic inside [`src/systems/`](src/systems/) connected via [`GameEventBus`](src/systems/event_bus.ts) rather than coupling modals or audio directly into physics/rendering code.
- **Bundle Sync:** Whenever source files in `src/` change, rebuild the ESM bundle before committing so `dist/bundle.v3.js` and `index.html` stay synchronized:
  ```bash
  npm run ci
  ```
- **Performance Awareness:** Prefer `InstancedMesh` batching for repeated geometry and test across **Low / Medium / High / Ultra** presets when adding dense world objects.

## Pull Request Checklist
1. Ensure `npm run ci` passes cleanly with zero errors.
2. Verify modified UI modals, HUD bars, quests, or vehicle interactions in a browser (checking desktop ~1280px and narrow viewports for HUD overlaps).
3. Keep PRs focused and fill out the Pull Request template cleanly.
