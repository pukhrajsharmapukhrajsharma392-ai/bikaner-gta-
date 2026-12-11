# Changelog

All notable updates to **Bikaneri Dhandha Simulator 2.0** are documented here.

## [2.0.0] - 2026-12-11

### Added
- **2 km Radius Open-World Bikaner**: Expanded playable city footprint with concentric urban rings (`±340 m`, `±880 m`, `±1350 m`), a circular `r = 1926 m` **2 km Parikrama Ring Highway**, batched `InstancedMesh` buildings and foliage, surrounding Thar desert dunes beyond `2020 m`, and major landmarks (*Kote Gate*, *Bikaner Junction*, *Shri Laxminath Mandir*, *Sadul Ganj*, *Karni Nagar Bhujia Mandi*, *Ganga Shahar Gate*, *Gajner Gate*).
- **Monumental Junagarh Fort Complex (`src/junagarh.ts`)**: Detailed *Suraj Pol* archway, zebra crossing, white-elephant sandstone planters, flanking heritage lanterns, round *Burj* bastion with jharokhas, *kangura* battlements, animated *Kesariya* flagpole, tall upper gallery, twin cream-white curved-roof *Bangla* pavilions, octagonal *Chhatri* domes, Southern plaza curb, and grounded monument signboard.
- **Modular Simulation Systems (`src/systems/`)**: Event-driven 8-quest tracker (`quests.ts`), `economy.ts`, `physics.ts` (Rapier3D), `graphics_settings.ts`, `menus.ts` (12 functional modals + settings), and interactive Pan/Zoom GPS Full Map (`[M]`).
- **Repository Tooling & CI**: Added `package.json`, `tsconfig.json`, cross-platform `scripts/` (`dev.mjs`, `build.mjs`, `check.mjs`), `.github/workflows/ci.yml`, `.editorconfig`, `.gitattributes`, issue/PR templates, and developer documentation.

### Changed & Fixed
- **100% Hinglish Conversion**: Converted all player-facing UI, menus, quest prompts, signs, and telemetry across `src/`, `index.html`, and `dist/bundle.v3.js` to Hinglish (`0` Devanagari characters).
- **HUD & Button Layout**: Standardized modal buttons, prevented narrow-viewport wrapping across the 5-button toolbar, and positioned `#vehicle-hud` cleanly between minimap and status panels with zero overlap.
- **Economy, Quest & Input Fixes**: Included daily job salary in `EconomySystem.getTodayTotals`, fixed potential sequential quest soft-locks when serving pre-prepared dishes, cleared stuck movement keys on modal/blur events, updated footstep surfaces across all 2 km city roads and plazas, added click-outside modal backdrop closing, grounded `exitVehicle()` collision probing, and added `must-revalidate` cache headers in `vercel.json`.
