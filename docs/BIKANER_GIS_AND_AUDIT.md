# Bikaner GTA — Technical Audit & Real-World GIS Reference Ledger

> **Anchor**: **Junagarh Fort Center** = **`28.02222° N, 73.31800° E`** (mapped cleanly to game world center `(229, -247)`, preserving Kote Gate starter market around `(0, 0)` and full-scale Junagarh exterior/interiors across `(132..326, -324..-171)`).

---

## Phase 1 — Existing Engine & Bottleneck Audit (Pre-Upgrade State)

| Subsystem | Inspected Implementation (`src/`) | Identified Gaps & Upgrade Targets |
| --- | --- | --- |
| **Rendering Backend** | WebGL2 `THREE.WebGLRenderer` (`src/main.ts:151-190`), `HalfFloatType` MSAA `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass`, ACES Filmic Tone Mapping. | No WebGPU adapter diagnostic probe; no screen-space ambient occlusion / crevice depth shader pass; no planar/screen-space lake reflection; no rain-puddle normal ripple shader. |
| **Lighting & Sky** | Custom GLSL Rayleigh/Mie atmospheric dome (`src/environment.ts:98-197`), dynamic `PMREMGenerator` IBL, `FogExp2`, `2048x2048` single DirectionalLight PCFSoftShadowMap (`d = 44`). | Single fixed `d = 44` shadow box without texel-snapping or driving expansion; zero rain puddle surface response beyond scalar `roughness` shift. |
| **World Layout & Cityscape** | `src/world.ts` uses synthetic axial grid (`±340`, `±880`, `±1350`, `r=1926`) + random `InstancedMesh` box blocks outside central ring. | Lacks real Bikaner GIS coordinates for **Soorsagar Lake**, **Collectorate**, **Goal Park**, **Indira Fountain**, **Kuchilpura**, **Hanuman Hatha**, **Rathkhana**, **Minerva Cinema**, **Prachina/Karni Museum**. |
| **Water Shader** | Holi Kund uses flat `MeshStandardMaterial`; Bikaner city lacks Soorsagar Lake & Public Park reservoirs. | Needs real OSM reservoir polygons + tiered stone *ghats* + custom GLSL wave/Fresnel/depth water shader + optional dynamic planar reflections (`Reflector`). |
| **Vehicles & Traffic** | Kinematic integration in `src/main.ts:1309-1380` + constant-speed auto/sedan lines in `src/traffic_customers.ts`. | Lacks pitch/roll suspension springs, wet-tire cornering traction curve, traffic signal phases (`Red/Yellow/Green`), and pedestrian crosswalk stopping. |
| **Streaming & Performance** | `lodDetails` distance cutoff in `src/main.ts:980` + 6-zone interior streaming inside Junagarh (`src/systems/junagarh_interiors.ts`). | Needs chunk-based regional streaming for outer real Bikaner districts (landmarks, foliage, lights, planar reflections) + `NativeTouchController` (`300` lines, intact!) preserved across mobile & desktop. |

---

## Phase 2 — Real-World Bikaner GIS Anchor & Verified Coordinates

Local Tangent Projection centered at **`28.02222° N, 73.31800° E`** -> World `(229, -247)`:
- `metersPerDegLat = 110,820 m` (North = `-Z`)
- `metersPerDegLon = 98,269 m` (East = `+X`)

| # | Location | Source Verification | Verified Lat / Lon | Game World `(x, z)` | Notes |
| --- | --- | --- | --- | --- | --- |
| **0** | **Junagarh Fort** | User Anchor + OSM `117-pt` Polygon | `28.02222° N, 73.31800° E` | `(229, -247)` | Suraj Pol off Junagarh Boulevard `(256, -174.5)`; full 37 burjs & interiors preserved. |
| **1** | **Soorsagar Lake (Sur Sagar)** | OSM Overpass `way 195630461` (`9` exact vertices) | `28.02357° N, 73.32021° E` *(center)* | `x: 403..515, z: -529..-349` | Exact stepped L-notched trapezoidal masonry tank (`~112 m × 180 m`) directly ENE across Fort Rd! |
| **2** | **Goal Park** | OSM Overpass `way 648255585` (`5` exact vertices) | `28.02447° N, 73.31919° E` | `x: 325..377, z: -526..-476` | Heritage polygonal park immediately NW of Soorsagar Lake. |
| **3** | **Prachina Museum & Karni Heritage** | OSM Nominatim `28.02270° N, 73.31781° E` (`15-pt` Polygon) + Ganga Museum `28.01693° N, 73.32855° E` | `28.02270° N, 73.31781° E` & `28.01693° N, 73.32855° E` | `(210, -300)` & `(1265, +339)` | Prachina Museum wing on NW Fort Court; Ganga Golden Jubilee / Museum Circle on SE NH89. |
| **4** | **Collectorate (Bikaner)** | OSM Nominatim Point | `28.02121° N, 73.32184° E` | `(606.5, -134.7)` | Along Mahatma Gandhi / Kutchery Road SE of Junagarh. |
| **5** | **Indira / Sardul Fountain Circle** | OSM Overpass Roundabout `way 803857317` (`27` pts) + Fort Corner Circle | `28.02000° N, 73.31871° E` | `(299, -4)` | Real circular roundabout connecting Kote Gate / MG Road toward Collectorate & Junagarh. |
| **6** | **Public Park & Civic Reservoir** | OSM Overpass `way 503283694` (`48` exact water vertices) + `way 503283695` | `28.01942° N, 73.32435° E` | `(852.6, +63.7)` | Real 48-vertex curved basin + lush green Civic Public Park directly SE of Collectorate. |
| **7** | **Kuchilpura** | OSM Nominatim Point | `28.02814° N, 73.31604° E` | `(36.5, -902.7)` | Historic sandstone residential mohalla NNW of Junagarh & Sur Sagar. |
| **8** | **Hanuman Hatha** | Geodetic Locality Index | `28.0252° N, 73.3244° E` | `(858, -577)` | Established neighborhood ENE of Soorsagar Lake along Transport/Karni Stadium corridor. |
| **9** | **Rathkhana Colony** | Geodetic Locality Index | `28.0209° N, 73.3244° E` | `(858, -101)` | Adjoins Collectorate & Public Park on the East Bikaner civic grid. |
| **10** | **Minerva Cinema (KEM Road)** | Verified Street Corridor (`KEM Rd / Kote Gate < 300 m`) | Exact corridor alignment on `KEM Rd` | `(-74, -52)` | Note: exact OSM building polygon unavailable; placed faithfully along verified `KEM Road / Kote Gate` block. |

> **Honest Survey Disclaimer**: Where OSM lacked individual private residential building roof heights or exact Minerva building polygons, authentic Dulmera sandstone regional proportions (`4.5 m – 11.5 m`) and documented road corridor offsets are used and explicitly labeled rather than claimed as ASI/LiDAR laser surveys.

---

## Phases 3–11 — Implemented Architecture & Verified Upgrades (`feat/junagarh-reconstruction`)

| Phase | System | Key Files | Verified Details |
| --- | --- | --- | --- |
| **3–4** | **Bikaner Real-World City GIS & Chunks** | [bikaner_gis.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/systems/bikaner_gis.ts), [bikaner_city_gis.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/systems/bikaner_city_gis.ts) | 12+ verified/anchored landmarks (`Junagarh`, `Soorsagar`, `Goal Park`, `Indira Fountain`, `Collectorate`, `Public Park`, `Prachina`, `Ganga Museum`, `Kuchilpura`, `Hanuman Hatha`, `Rathkhana`, `Minerva Cinema`), connected GIS road segments with crosswalks & inset sidewalks, and `10` chunk-streamed district groups. |
| **5** | **Soorsagar & Public Park Basins + GLSL Water** | [soorsagar_water.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/systems/soorsagar_water.ts), [world.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/world.ts) | Carved exact OSM polygon lake holes directly out of `cityPlinth` (`ShapeGeometry` + `-4.2 m` depressed terrain bed), built 5 descending sandstone ghat tiers (`-0.22 m` water height), custom GLSL Fresnel/wind-ripple/sun-glint water shader, proximity planar `Reflector`, and cantilevered West Ghat pavilion (`soorsagar_ghat_pavilion.glb`). |
| **6** | **Next-Gen Renderer, Shadows & Road Puddles** | [bikaner_renderer.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/systems/bikaner_renderer.ts), [environment.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/environment.ts) | `probeWebGPUBackend()` WebGPU diagnostic with WebGL2 fallback, `createBikanerCinematicPass()` (`ShaderPass` vignette/crevice/filmic warmth), `upgradeRoadMaterialWithPuddles()` dynamic `Barsaat` puddle reflections/roughness, and texel-snapped adaptive shadow frustum (`46 m` walk / `72 m` drive). |
| **7–8** | **Vehicle Suspension, Signal Yielding & Weather** | [vehicle_physics.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/systems/vehicle_physics.ts), [traffic_customers.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/traffic_customers.ts) | `stepVehicleDynamics` pitch/roll/heave suspension + wet/dust grip curves, `4` cycled 3-bulb traffic signal intersections (`Kote Gate`, `Indira Fountain`, `Soorsagar Jct`, `Collectorate`), and AI red-light yielding. |
| **9–10** | **Blender City Assets, Map Safar & Mobile HUD** | [build_bikaner_landmarks.py](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/scripts/blender/build_bikaner_landmarks.py), [ui.ts](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/src/ui.ts), [index.html](file:///c:/Users/pukhr/Downloads/bikaneri-dhandha-simulator/index.html) | `6` city `.glb` landmarks (`fountain_circle.glb`, `collectorate_portico.glb`, `minerva_facade.glb`, `soorsagar_ghat_pavilion.glb`, `traffic_signal_gantry.glb`, `bikaner_haveli_detailed.glb`), Full Map `[M]` OSM polygons + guarded `Safar` landmark fast-travel (`onFastTravel`), and responsive `390×844` + touch-mode HUD spacing (`+9.2 px` tracker-to-minimap clearance). |
