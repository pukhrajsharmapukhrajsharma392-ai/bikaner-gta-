# Junagarh Fort (Bikaner) — AAA Reconstruction Progress & QA Report

**Branch**: `feat/junagarh-reconstruction`  
**Engine & Stack**: Three.js `0.186.1`, TypeScript `5.8.3`, Rapier3D (`@dimforge/rapier3d-compat@0.21.0`), Blender `5.2.1 LTS` (`GLB` pipeline)  
**Primary Reference Library**: [JUNAGARH_REFERENCE_LIBRARY.md](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/docs/JUNAGARH_REFERENCE_LIBRARY.md)

---

## 1. Completed Architectural Sections

### A. Exterior Citadel, Perimeter & Seven Documented Gates (`src/systems/junagarh_exterior.ts`)
- **Suraj Pol Boulevard Approach**: White painted crosswalk aligned straight to **Suraj Pol** (`x = 256, z = -161 .. -174.5`), terracotta-and-white folk elephant motif planters with multi-cluster bougainvillea greenery, twin sandstone pillar lanterns (`PointLight` night-registered), and Blender-built sandstone war elephant statues (`suraj_pol_elephant.glb`).
- **Outer Ramparts & 37 Bastions (`Burjs`)**: Battered *Dulmera* red sandstone curtain walls (`11.8 m` tall, `4.2 m` thick) enclosed by a **194 m × 148 m** citadel perimeter (`x: 134..324, z: -322..-177`) with dry-moat landscaped terrace traces along West, North, and East flanks, *khurra* cornice string-courses, blind arched South niches, foreground rounded cream *kangura* battlements with dark firing arrow slits, **37 instanced *Burjs*** (`InstancedMesh`), **Twin White *Bangla* Pavilions**, dark carved *Jharokhas* (`jharokha_carved.glb`), and upper **Fluted *Chhatri* Domes** (`chhatri_dome.glb`).
- **Seven Documented *Pols* with Pointed Arch Vaults & Hinged Doors (`spiked_pol_door.glb`)**:
  1. **Suraj Pol** *(Sun Gate — Khari golden sandstone, tall guy-wired saffron flag)*
  2. **Karan Pol** *(Original entrance turn, iron-spiked teak leaves)*
  3. **Daulat Pol** *(Features 41 crimson palm memorial impressions niche plaque)*
  4. **Chand Pol** *(Double-lock defense portal)*
  5. **Fateh Pol** *(Victory transit gate)*
  6. **Tripolia Pol** *(Triple-arched marble threshold opening into Holi Chowk)*
  7. **Har Mandir Gate** *(Private royal chapel portal)*
- **Connected Open-Sky Ground Courtyards & Water Station**:
  - **Suraj Pol Chowk** -> defensive Pol passage -> **Holi Chowk (`Karan Mahal Chowk`)** with Carrara/Makrana marble paving, central **Holi Kund** marble fountain basin, cusped colonnade arcades (`cusped_arch_pillar.glb`), **Anup Mahal Chowk**, and chilled **Pyaau Matka** stations (`Suraj Pol Chowk` & `Holi Chowk`).

### B. Blender 5.2 GLB Asset Pipeline (`scripts/blender/build_junagarh_assets.py`)
All 8 clean GLTF 2.0 `.glb` assets generated under `assets/models/junagarh/`:
- `suraj_pol_elephant.glb` (`41,640` bytes)
- `spiked_pol_door.glb` (`68,424` bytes)
- `jharokha_carved.glb` (`25,160` bytes)
- `chhatri_dome.glb` (`31,848` bytes)
- `cusped_arch_pillar.glb` (`19,748` bytes)
- `sandstone_stair_flight.glb` (`21,400` bytes)
- `ww1_biplane_exhibit.glb` (`31,260` bytes)
- `royal_swing_jhoola.glb` (`15,488` bytes)

### C. Multi-Level Palace Interiors & Zone Streaming (`src/systems/junagarh_interiors.ts`, `src/systems/junagarh_materials.ts`, `src/systems/junagarh_math.ts`)
Demand-driven proximity zone streaming (`6` independent zones loading/unloading & disposing interior textures/geometries/lights around player proximity):
- **Ground Floor (`y = 0.16–0.22 m`)**:
  - `Ganga Niwas` *(Durbar hall carpet, ceiling timbers, glass armory vitrines, chandeliers, centerpiece `ww1_biplane_exhibit.glb`)*
  - `Vikram Vilas` *(Crimson carpet, tall north arched glass bays, sculpted silver-gilt Royal Throne dais)*
  - `Har Mandir` *(Lacquered sanctum torana, brass bells, oil-lamp diyas, sacred prayer altar, tulsi pedestal)*
  - `Dungar Niwas` *(Wrought-iron lattice heritage lift grille cage & historic corridor landing)*
- **First Floor (`y = 4.16 m` via `Staircase #1`)**:
  - `Karan Mahal` *(White marble Diwan-i-Aam hall, cusped arch bays, royal velvet gaddi dais)*
  - `Anup Mahal` *(Wrapped vermilion lacquer & metallic embossed **Usta gold-leaf** walls, coffered teak ceiling, council seating)*
  - `Phool Mahal` *(1589 oldest wing with polychrome star mirror-rosette mosaic walls & ceiling)*
  - `Lal Niwas Heritage Wing` *(Dulmera red sandstone royal residential suite gallery with clarifying plaque noting external Lalgarh Palace)*
- **Second Floor & Perimeter Roof Promenade (`y = 8.16 m` via `Staircase #2`, keeping central courtyards open-to-sky)**:
  - `Gaj Mandir` *(Chini-khana mirror inlay chamber & suspended `royal_swing_jhoola.glb`)*
  - `Chandra Mahal` *(Araish plaster bedchamber, carved charpai, angled circular surveillance mirrors)*
  - `Badal Mahal` *(4-wall + ceiling cerulean/indigo monsoon cloud & golden lightning fresco chamber)*
  - `Hawa Mahal` *(Junagarh upper roof pierced-jaali cool-breeze pavilion overlooking open Holi Chowk & 2 km Bikaner skyline)*

### D. Physics, Lighting, POIs & NPCs (`src/systems/physics.ts`, `src/main.ts`, `src/junagarh.ts`)
- **3D Height-Aware Physics**: Added `registerBoxCollider3D`, `registerRampCollider`, vertical bounds (`minY`/`maxY`) on `ColliderBox` / `FortCollider`, and `evaluateJunagarhFloorY` JS fallback across stairs (`0.16 -> 4.16 -> 8.16 m`).
- **Atmosphere & Life**: Daylight solar sunbeams slanting into open courts, warm interior `PointLight` flickering pools, `15` Hinglish heritage POI interactions (`[E]`), `7` physical hinged Pol gates, and `6` patrolling animated palace guard/tourist NPCs.

---

## 2. Verified Dimensions vs Proportional Estimates & Missing Reference Data

| Element | Verified Historical Data | Game Reconstruction / Estimation Status |
| --- | --- | --- |
| **Outer Fort Perimeter & Area** | **986 m**, ~**5.28–5.3 ha**, **~12 m** wall height, **~4.4 m** thickness, **37 bastions** | Implemented all **37 bastions**, **11.8 m** wall height, and **4.2 m** wall thickness on a compact **194 m × 148 m** (**684 m** perimeter) urban footprint fitting between existing Junagarh Boulevard (`z = -161`) and Inner Ring Roads (`±340`). |
| **Historic Dry Moat** | **6.1–7.6 m deep**, **4.6 m bottom**, **9.1 m top width** | Represented along West, North, and East ramparts as sunken landscaped dry-moat glacis terraces. |
| **Gates (`7 Pols`)** | Suraj, Karan, Daulat (41 handprints), Chand (double gate), Fateh, Tripolia (triple gate), Har Mandir gate | All 7 gates modeled cleanly in continuous visitor transit flow. |
| **Individual Interior Room Sizes** | **Missing public ASI laser-scan room metrics** (`width × depth × ceiling height` per suite) | Proportions (`10–30 m` hall spans, `4.0 m` tier height) are visual approximations derived from courtyard photographs; **not claimed as ASI blueprint surveys**. |
| **Distinctions Documented In-Game** | *Hawa Mahal* in Junagarh vs Jaipur; *Lal Niwas* residential quarter vs *Lalgarh Palace* | Both distinctions clearly explained in `JUNAGARH_REFERENCE_LIBRARY.md` and Hinglish heritage plaques. |

---

## 3. Verification & Observed Results (Final Bikaner GTA + Junagarh Build)

1. **Automated Build, Static Check & Unit Tests (`npm run ci` — run after final code edits)**:
   - `dist/bundle.v3.js`: Built cleanly (`376,940` bytes).
   - `Hinglish check`: **0 Devanagari script characters** detected across `src/`, `index.html`, and bundle.
   - `TypeScript check`: **0 project errors**.
   - `Regression Suite (scripts/test.mjs)`: **8/8 tests passing**, validating Economy validation, Authoritative pricing, Daily ledger rollup, Save/load persistence, Sequential Quest progression, Graphics presets & Locality names, Junagarh multi-level `evaluateJunagarhFloorY` + all `8` Junagarh `.glb` headers, AND `Bikaner GIS projection` (`28.02222° N, 73.31800° E -> (229, -247)`), `SOORSAGAR_LAKE_POLYGON` / `PUBLIC_PARK_RESERVOIR_POLYGON` geometry + all `6` city `.glb` headers (`14` Blender `.glb` assets total).
2. **Live Browser QA Verification (`http://127.0.0.1:4173/`, Desktop + Mobile)**:
   - **Core Gameplay & Junagarh Interior Walkthrough**:
     - Verified Suraj Pol exterior (`20 FPS • 50ms`), spiked wooden doors, terracotta elephant motif planters, guy-wired saffron flag, and `[E] Suraj Pol (Sun Gate 1589 AD)` (`+15 XP • +5 Mood`).
     - Verified open-sky **Holi Chowk** (`20 FPS • 50ms`), white Makrana/Carrara marble floor, square Marble Kund, sandstone colonnades, and `[E] Holi Chowk & Marble Kund`, alongside ground/Level-1/Level-2 multi-tier palace traversal (`0.16 m -> 4.16 m -> 8.16 m`).
   - **Real-World Bikaner GIS Districts & Graphics (verified live)**:
     - **Indira / Sardul Fountain Circle**: `22–24 FPS` (`41–45.5 ms`), roundabout & crosswalks clean after sidewalk inset trimming.
     - **Soorsagar Lake (Sur Sagar)**: `23 FPS` (`43 ms`), exact OSM carved basin in `cityPlinth`, West Promenade walkway standing flush on paved stone, stepped sandstone ghat tiers, white domed jetty Ghat Pavilion GLB, rippled blue/jade water shader + sky reflections, and `[E] Soorsagar Lake` interaction (`+15 XP • +5 Mood`).
     - **District Collectorate**: `22 FPS` (`45.5 ms`), rotated north toward Kutchery Road showing plinth/steps, 4 white columns, red sandstone block, and arched windows cleanly with zero overlapping sidewalks on crosswalks, and `[E] District Collectorate Bikaner` (`+15 XP • +5 Mood`). *(Honest framing note: from the default close 11 m `Safar` viewpoint on an `862×698` viewport, the upper clock pediment & domes extend above the top camera edge until panning/backing slightly.)*
     - **Minerva Cinema (KEM Road)**: `22–23 FPS` (`43–45.8 ms`), marquee & `[E] Minerva Cinema (KEM Road)` interaction (`+15 XP • +5 Mood`).
     - **Dynamic Weather (`Barsaat`)**: Observed rain particles + wet glossy road puddle specular reflections live at Collectorate / Minerva passes.
   - **Mobile `390×844` & Touch Controls**:
     - On `390×844` mobile layout (`final_step_47.png` pre-HUD-height tweak + bounding check), `#game-canvas` fills `390.4×844` cleanly with zero horizontal overflow, reading `24 FPS • 41.7 ms`, with all 4 HUD corner blocks and native touch controls (`#tc-joystick`, `#tc-sprint`, `#tc-jump`, `#tc-interact`) fitting inside the viewport.
     - On intermediate `862×698` pane with Touch Controls `'on'`, verified `#quest-tracker` bottom (`322.00 px`) vs `#hud-bottom-left` top (`331.20 px`) = **`+9.20 px` vertical clearance** (`21 FPS • 46.9 ms`).
   - **Git & Deployment Isolation**: All upgrades remain cleanly isolated on branch `feat/junagarh-reconstruction`; `main`, `backup/pre-audit-main`, and live Vercel production remain untouched pending user review & approval.
