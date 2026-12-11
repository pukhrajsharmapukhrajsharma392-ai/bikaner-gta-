# Game Audit & Java/C++ Technology Architecture Report

**Project:** Bikaneri Dhandha Simulator 2.0  
**Target Branch:** `audit/mobile-repair-optimization`  
**Audit Date:** 2026-12-11

---

## Part 1 — Phase 1 Codebase Audit Findings

A full source inspection of `index.html`, `src/main.ts`, `src/ui.ts`, `src/platform.ts`, `src/audio.ts`, `src/systems/economy.ts`, `src/systems/menus.ts`, and `src/systems/graphics_settings.ts` confirmed the following root-cause defects:

| Area | Root Cause Found | Impact |
| :--- | :--- | :--- |
| **Pause & Modal Simulation** | `step(dt)` in `src/main.ts` returns early only on `this.paused` (unused by UI modals), not on `this.ui.isModalOpen`. | Clock (`timeOfDayMinutes`), hunger/thirst decay, stove burn timers, and customer patience keep ticking while players are in Pause Menu, Map, Diary, or Settings. |
| **Mobile Touch Controls** | `setTouchControls()` in `src/platform.ts` only invokes `window.pillowfort?.gamepad?.setControls(...)`; no fallback exists for mobile browsers. | Zero movement/camera/action touch controls appear on standard iOS Safari or Android Chrome devices outside Pillowfort. |
| **Multi-Touch Look Conflict** | `pointerdown`/`pointermove` listeners in `src/main.ts` do not track `pointerId`. | Simultaneous thumb joystick + camera look gestures conflict on smartphones. |
| **Mobile Layout & Safe Areas** | `index.html` lacks `viewport-fit=cover` / `safe-area-inset-*`, HUD corners exceed `<= 430px` phone widths (`224px + 252px`), and `[M]` Map canvas lacks `touch-action: none`. | Top HUD columns collide horizontally on narrow phones; map drag scrolls the modal instead of panning; notches/home bar can clip controls. |
| **Economy `NaN` Vulnerability** | `depositToBank` / `withdrawFromBank` in `src/systems/economy.ts` evaluate `if (val <= 0) return false`, which `NaN` bypasses (`NaN <= 0 === false`). | Passing `NaN` corrupts both `money` and `bankMoney` to `NaN`. |
| **Untrusted UI Parameters** | `handleOrderIngredient`, `handleBuyUpgrade`, and `handleUpdatePrice` in `src/main.ts` trust caller-supplied cost/price arguments without canonical lookup or range checks. |Tampered calls could pass negative/infinite costs or invalid prices; `openVehicleModal` also displays `₹100` while charging `₹60`. |
| **Auto-Save Outside Pillowfort** | `registerAutoSave()` hooks only `window.pillowfort.storage.onAutoSave`. | Refreshing standard desktop/mobile browsers loses unsaved progress between manual clicks; audio/graphics settings changes are not persisted automatically. |
| **Reset / Title Vehicle Leak** | `executeNewGameStart`, `executeContinueStart`, `onImportSave`, and `returnToTitleScreen` do not reset `this.activeVehicle` or hide `#vehicle-hud`. | Restarting or returning to Title while driving leaves the vehicle HUD stuck and keeps overriding movement. |
| **Low-End Mobile Rendering** | `EffectComposer` + `HalfFloatType` MSAA + `UnrealBloomPass` remain active even on `low` preset; minimap redraws at full frame rate; 45+ audio files fetch simultaneously on first click. | Excessive GPU fillrate, battery drain on background tabs, and mobile network congestion on initial tap. |

---

## Part 2 — Java & C++ Technology Architecture Evaluation

### 1. Existing Stack
- **Rendering & Scene Graph:** TypeScript (ES2022) compiled to a single ESM bundle (`dist/bundle.v3.js`) via `esbuild`, driving **Three.js `0.186.1`** loaded cleanly via `importmap`.
- **Physics:** **Rapier3D `0.21.0`** (`@dimforge/rapier3d-compat`), which is **already a Rust-compiled WebAssembly (WASM)** rigid-body & kinematic character controller running locally in the browser.
- **Audio & UI:** Native DOM/CSS HUD paired with a **Web Audio API** procedural + sample mixer (`src/audio.ts`).
- **Persistence & Hosting:** Static Vercel CDN (`outputDirectory: "."`) with dual client persistence (`window.pillowfort.storage` + `localStorage` + JSON import/export).

### 2. Recommended Java Components (Spring Boot) — Optional Cloud Extension
Currently, the game is a self-contained single-player browser simulator with zero backend server cost. Adding **Java + Spring Boot 3.x** is technically justified **only when introducing multi-device accounts, tamper-proof leaderboards, or server-validated cloud saves**:
- **Service Scope:** `auth` (OAuth2/JWT + password hashing via Spring Security), `saves` (`GET/PUT /api/v1/saves` persisted in PostgreSQL with optimistic version locking), and `economy-audit` (recomputing canonical item/shop/upgrade prices server-side with `jakarta.validation`, rate limiting, and secret API keys stored exclusively on the server).
- **Clean Boundary:** Do **not** couple the static Vercel frontend to an unhosted Java API. Retain `SaveStorageProvider` interface in TypeScript so an optional Spring Boot client adapter can sync asynchronously while falling back cleanly to `localStorage`/Pillowfort offline.

### 3. Recommended C++ / WASM Components — Performance Verdict
**Verdict: Not justified for the current entity scale; keep physics in Rapier3D WASM and gameplay in TypeScript.**
- **Measured Bottleneck Reality:** Physics broadphase/sweep already executes in native WASM (`Rapier3D`). Active gameplay simulation tracks ~1 player, ~10 vehicles, ~20–30 NPCs/customers, and batched `InstancedMesh` architecture — CPU gameplay logic takes well under `< 2 ms/frame`, whereas mobile bottlenecks are GPU fragment overdraw (`EffectComposer` MSAA + Bloom), Canvas 2D minimap redraw frequency, and shadow map size (`2048x2048`).
- **When C++ / Emscripten WASM Would Be Justified:** Only if scaling to 2,000+ concurrent AI pedestrians requiring custom ORCA/RVO crowd avoidance, heavy A* city traffic routing graphs, or procedural mesh chunk triangulation in worker threads. Even then, expose a narrow typed `Float32Array` buffer boundary rather than rewriting scene/UI code in C++.

### 4. Existing Frontend Components to Retain
- Retain all Three.js world/rendering modules (`world.ts`, `junagarh.ts`, `environment.ts`, `character.ts`), `PhysicsSystem` (`Rapier3D`), `QuestSystem`, `EconomySystem`, `MarwariUI`, `AudioEngine`, `CitySimulation`, and native touch/input controllers in TypeScript.

### 5. Migration Risks
- Introducing mandatory backend API calls or `.wasm` asset toolchains risks breaking instant offline/Vercel CDN startup, adding CORS/JWT session complexity, increasing initial mobile payload size, and creating save synchronization conflicts.
- Keeping frontend rendering/gameplay intact on Vercel while cleanly hardening deterministic validation inside `src/systems/economy.ts` avoids breaking working features.

### 6. Build & Deployment Requirements
- **Frontend / Vercel:** Requires only Node.js (`esbuild` + `typescript`), producing `dist/bundle.v3.js` cleanly via `npm run build` with `outputDirectory: "."` in `vercel.json`.
- **Future Spring Boot Backend (if provisioned separately):** Java 21 LTS + Maven/Gradle + PostgreSQL 16 deployed behind TLS on a JVM host (Railway/Render/Cloud Run) with CORS whitelisting `https://bikaneri-dhandha-simulator.vercel.app`.
