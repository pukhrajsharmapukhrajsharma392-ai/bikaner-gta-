<div align="center">

# Bikaneri Dhandha Simulator 2.0

**3D Open-World Business & Street-Life Simulator set in a 2 km-Radius Bikaner**  
Built with **TypeScript**, **Three.js**, **Rapier3D Physics**, and **Web Audio** — **100% Hinglish Edition**

[![CI](https://github.com/pukhrajsharmapukhrajsharma392-ai/bikaner-gta-/actions/workflows/ci.yml/badge.svg)](https://github.com/pukhrajsharmapukhrajsharma392-ai/bikaner-gta-/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Vercel-Play_Live-c98a4b?style=flat&logo=vercel&logoColor=white)](https://bikaneri-dhandha-simulator.vercel.app/)
![TypeScript](https://img.shields.io/badge/TypeScript-ES2022-3178C6?style=flat&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.186.1-000000?style=flat&logo=threedotjs&logoColor=white)
![Rapier3D](https://img.shields.io/badge/Physics-Rapier3D-EA5E3D?style=flat)

[Play Live on Vercel](https://bikaneri-dhandha-simulator.vercel.app/) • [Report Bug](../../issues/new?template=bug_report.yml) • [Request Feature](../../issues/new?template=feature_request.yml)

<br />

<img src="docs/screenshots/kote-gate-gameplay.png" alt="Bikaneri Dhandha Simulator 2.0 gameplay at Kote Gate Chowk" width="900" />

</div>

---

## Overview

Start from scratch in Bikaner as **Ramesh Bissa**, taking morning shifts at **Bhanwarji Ka Kachori Thela** near **Kote Gate**. Collect raw ingredients from storage, shape snacks on the prep table, fry/brew in real time without burning, plate orders for waiting customers, build capital (`Rokda` & `Bank`), beat rival vendors, train at **Vyayam Akhara**, buy vehicles, and grow a city-wide food business empire across a **2 km radius** Bikaner map.

---

## Key Features

### 2 km Open-World Bikaner & Heritage Architecture
- **Junagarh Fort Complex (`src/junagarh.ts`)**: Detailed sandstone citadel featuring the **Suraj Pol** arched gateway, crosswalk, white-elephant relief planters, flanking heritage lanterns, round **Burj** bastion with jharokhas, carved **kangura** merlons, tall animated **Kesariya** flagpole, upper colonnaded palace gallery, **twin cream-white Bangla pavilions**, octagonal **Chhatri** domes, and open **Baradari**.
- **2 km Urban Districts (`src/world.ts`)**: Paved city core, inner **Kote Gate** market loop, concentric ring roads (`±340 m`, `±880 m`, `±1350 m`), a circular **2 km Parikrama Ring Highway** (`r = 1926 m`), **Bikaner Junction**, **Shri Laxminath Mandir**, **Sadul Ganj & Public Park**, **Karni Nagar Bhujia Mandi**, **Ganga Shahar Gate**, **Gajner Gate**, batched `InstancedMesh` city blocks/foliage, and surrounding Thar desert dunes.
- **Dynamic Day/Night & Weather (`src/environment.ts`)**: Procedural sky dome shader, morning/afternoon/sunset/night lighting transitions, indoor lighting, streetlights, volumetric-style fog depth, and **Low / Medium / High / Ultra** presets (`src/systems/graphics_settings.ts`).

### Authentic Street-Food Gameplay & Economy
- **Physical Kitchen Pipeline**: Real sequential workflow — take customer orders -> collect ingredients from `Bhandar Rack` -> prepare raw snacks on the prep counter -> fry `Kachori`/`Samosa`/`Mirchi Bada`/`Bhujia`/`Jalebi` or brew `Chai` under active timers -> plate items -> serve matching customers -> earn revenue & reputation (`Saakh`).
- **8 Dynamic Quests (`src/systems/quests.ts`)**: Event-driven live HUD tracker (`q_daily_job`, `q_akhara_health`, `q_first_shop`, `q_supply_delivery`, `q_shop_upgrade`, `q_buy_vehicle`, `q_competitor_beat`, `q_haveli_home`) tied directly to real gameplay events via `GameEventBus`.
- **Business Progression (`src/platform.ts`, `src/systems/economy.ts`)**:
  - **1 Daily Job Stall**: *Bhanwarji Ka Kachori Thela*
  - **7 Ownable Shops & Restaurants**: *Chhoti Kachori Dukaan*, *Samosa Corner*, *Bikaneri Bhujia Bhandar*, *Kesariya Chai Thadi*, *Marwari Mithai Mahal*, *Rajasthani Bhojnalaya*, *Shahi Bikaner Restaurant* (each with upgradable gear & hireable staff)
  - **4 Competitor Shops**: Dynamic rival pricing & reputation competition
  - **2 Ownable Homes**: *Simple Room* and *Bikaneri Haveli Nivas*
  - **4 Driveable Vehicles**: *Mohalla Scooter (Rental)*, *Chetak Scooter*, *Bikaneri Auto Rickshaw*, *Rajasthani Sedan Car*

### Immersion, Audio & UI/UX
- **3D Characters & NPC Traffic (`src/character.ts`, `src/traffic_customers.ts`)**: Articulated character rigs, carry poses, queue/seating customer AI, street pedestrians, and circulating auto-rickshaws and sedans.
- **Audio & Voice (`src/audio.ts`)**: Web Audio API spatial footsteps (`asphalt`, `sandstone`, `wood_tile`, `desert_sand`), ambient market bed, cooking/cash/horn SFX, Bikaner background music, and 33 localized voice clips.
- **Full Simulator Menu Suite (`src/systems/menus.ts`, `src/ui.ts`)**: Start/Continue, Pause Menu, Mission Diary, Interactive 2 km Pan/Zoom GPS Map (`[M]`), Inventory, Business & Shop Hubs, Vehicle Selection, Character Profile, Daily Ledger, Save/Load slots, Graphics Settings, and Controls Guide — cleanly styled in sandstone/charcoal/gold Hinglish with zero Devanagari text.

---

## Controls

| Key / Input | Action |
| :--- | :--- |
| **`W A S D` / Arrow Keys** | Move on foot / Drive vehicle |
| **`Shift`** | Sprint (uses Stamina / `Dam`) |
| **`Space`** | Jump / Vehicle Brake |
| **`E`** | Context interact (talk, doors, prep/cook/plate, drink water, mount/dismount vehicle) |
| **`Q`** | Set down carried snack tray / supply crate |
| **`H`** | Sound vehicle horn |
| **`V`** | Toggle Third-Person / First-Person camera (on foot) |
| **`M`** | Open interactive 2 km Bikaner Map & GPS waypoint selector |
| **`J`** | Open Mission Diary |
| **`I`** | Open Inventory & Bhandar stock |
| **`P`** | Open Character Profile |
| **`Esc`** | Pause / Close modal (`click outside modal` also closes) |

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 20+** (Node 22 recommended)
- **npm**

### Setup & Run
```bash
# 1. Clone the repository
git clone https://github.com/pukhrajsharmapukhrajsharma392-ai/bikaner-gta-.git
cd bikaner-gta-

# 2. Install dev dependencies (esbuild & TypeScript)
npm install

# 3. Start local dev server (http://127.0.0.1:4173)
npm run dev
```

### Build & Verification Commands
```bash
# Rebuild minified ESM bundle (dist/bundle.v3.js)
npm run build

# Run Hinglish (0-Devanagari) audit, entrypoint check & TypeScript verification
npm run check

# Full CI pipeline (build + check)
npm run ci
```

> **Note on Dependencies:** `three@0.186.1`, `three/addons/*`, and `@dimforge/rapier3d-compat@0.21.0` are loaded at runtime via the `<script type="importmap">` in `index.html` and marked as externals in `scripts/build.mjs`, keeping bundle size fast (~296 KB minified).

---

## Repository Structure

```text
bikaneri-dhandha-simulator/
├── .github/                  # CI workflow, PR template & issue forms
├── assets/
│   ├── audio/                # BGM, spatial SFX (.wav) & voice clips (.mp3)
│   ├── fonts/                # Spectral-Regular & Spectral-Bold (SIL OFL)
│   ├── models/               # GLB props, vehicles, characters & landmarks
│   └── textures/             # Albedo, normal & roughness maps
├── dist/
│   └── bundle.v3.js          # Built production ESM bundle
├── docs/screenshots/         # Verified gameplay screenshots
├── pillowfort/               # Gamepad & storage TypeScript declarations
├── scripts/
│   ├── build.mjs             # esbuild production bundler
│   ├── check.mjs             # TypeScript, Hinglish & entrypoint verification
│   └── dev.mjs               # Zero-dependency local static HTTP server
├── src/
│   ├── systems/              # Modular simulation subsystems
│   │   ├── economy.ts        # Daily revenue, expenses, wages & ledger snapshots
│   │   ├── event_bus.ts      # Typed event bus connecting gameplay & quests
│   │   ├── graphics_settings.ts # Quality presets & shadow/AA/distance config
│   │   ├── menus.ts          # All simulator modal menus & settings UI
│   │   ├── physics.ts        # Rapier3D character controller & camera raycasts
│   │   └── quests.ts         # Event-driven quest state machine (8 quests)
│   ├── audio.ts              # Web Audio engine & positional/surface SFX
│   ├── character.ts          # Articulated player/NPC rig & animation blending
│   ├── environment.ts        # Time-of-day sky shader, lighting & weather
│   ├── junagarh.ts           # Junagarh Fort Suraj Pol & palace 3D generator
│   ├── main.ts               # Core game loop, input, interactions & persistence
│   ├── marwari.ts            # Hinglish copy, locality lookup & economy tables
│   ├── platform.ts           # Initial SaveState, shops, staff, homes & migration
│   ├── traffic_customers.ts  # Customer queues, street NPCs & AI vehicles
│   ├── types.ts              # Shared TypeScript interfaces & contracts
│   ├── ui.ts                 # HUD manager, minimap, 2 km GPS map & station modals
│   └── world.ts              # 2 km Bikaner terrain, roads, landmarks & instances
├── index.html                # Entry HTML, importmap, HUD markup & styling
├── package.json              # Build, dev, and CI verification scripts
├── tsconfig.json             # TypeScript configuration
├── vercel.json               # Cache-control headers & Vercel deployment config
├── CONTRIBUTING.md           # Contributor workflow & repo guidelines
├── CHANGELOG.md              # Release history
├── SECURITY.md               # Security reporting policy
└── LICENSES.txt              # Third-party software notices
```

---

## Licenses & Attribution

- Third-party engine and library notices (`Three.js` MIT, `Rapier` Apache-2.0, `Phaser` MIT, `Godot` MIT notices) are preserved in [`LICENSES.txt`](LICENSES.txt).
- UI typography (`Spectral`) is licensed under the SIL Open Font License 1.1 (`assets/fonts/OFL.txt`).
