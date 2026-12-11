# Junagarh Fort (Bikaner) — Architectural Reference Library & Reconstruction Blueprint

> **Purpose**: Authoritative historical & spatial reference guide for the explorable 3D reconstruction of **Junagarh Fort (Chintamani Fort)** inside *Bikaner Dhandha Simulator* (`src/junagarh.ts`, `src/systems/junagarh_exterior.ts`, `src/systems/junagarh_interiors.ts`, `assets/models/junagarh/`).  
> **Verification Standard**: Every dimension or architectural claim below explicitly distinguishes between **documented historical measurements** and **proportional game-scale / photographic estimates** where Archaeological Survey of India (ASI) internal room blueprints are unavailable.

---

## 1. Site Overview & Documented Dimensions

| Attribute | Documented Historical Fact | Simulation Reconstruction Mapping (`world.ts` / `junagarh`) |
| --- | --- | --- |
| **Historical Name & Dates** | Originally *Chintamani Fort*; built **1589–1594 AD** under Raja Rai Singh & PM Karan Chand; successive palaces added until early 20th c. | Preserved at Junagarh Fort Plaza `(240, -210)` north of Junagarh Heritage Boulevard (`z = -161`). |
| **Terrain** | Built on flat Thar desert alluvial plain (unlike hill forts). | Level desert plaza (`y = 0.0` outside, `y = 0.15..0.20` courtyard flagstone plinths). |
| **Footprint & Perimeter** | Quadrangular plan enclosing **~5.28–5.3 hectares (13 acres)**; **986 m** outer rampart perimeter. | **194 m × 148 m** (`2.87 ha`, `684 m` perimeter bounding `x: 128..322`, `z: -322..-174`) fitting cleanly between Boulevard (`z = -167`) and Inner Ring Roads (`x = 340`, `z = -340`) without clipping city blocks. *Scale factor ~1:1.44 compact urban footprint; vertical monument scale 1:1.* |
| **Outer Rampart Walls** | **~12 m (40 ft)** height, **~4.4 m (14.5 ft)** wall thickness, slight exterior batter. | Outer battered sandstone ramparts **11.6 m – 12.2 m** tall (with `4.2 m` walk-top rampart thickness & `khurra` string-course). |
| **Defensive Bastions (`Burjs`)** | **37 bastions** reinforcing the outer circuit. | All **37** battered cylindrical/semicircular *Burjs* instanced around the four walls (11 South, 11 North, 8 West, 7 East/corners) with window slits and pierced roof parapets. |
| **Historic Outer Dry Moat** | **6.1–7.6 m (20–25 ft)** deep, **4.6 m (15 ft)** base width, **9.1 m (30 ft)** top width (no longer filled/preserved around public avenue). | Documented recessed green/sandstone dry-moat **glacis terrace strip** outside the West, North, and East ramparts + outer rounded *kangura* parapet wall along the South approach (matching reference photography). |
| **Primary Stonework** | Red & golden/yellow sandstone (*Dulmera* & *Khari* quarries) + Italian/Makrana white marble in royal courts. | Custom procedural PBR normal/roughness/albedo maps (`Dulmera` red, `Khari` golden-yellow, cream limestone *kanguras*, veined Carrara/Makrana marble). |

---

## 2. Verified Photographic Features (User Reference Kit)

Cross-referenced directly from supplied Bikaner photographs (`media_1796869957539_5480daa8.jpg`, `media_1796869973469_f017531f.jpg`, `media_1796869983015_a099c25c.jpg`):

1. **Boulevard Approach & Suraj Pol**:
   - Modern blacktop road right outside the outer wall with white crosswalk zebra stripes aligned cleanly into the gate threshold.
   - Flanking painted terracotta/crimson curb planters featuring white folk/elephant motif borders (`gaj` relief bands) and bright green garden shrubs below a heavy stone corner bastion.
   - Tall yellow/golden sandstone gateway rectangular massif (`Suraj Pol`), recessed pointed cusped arch, dark stone/timber vault tunnel opening into a sunlit inner booth court (`museum/ticket verandah`), twin square lantern-lamp pillars (`stambh`) mounted on projecting stone pedestals, twin sculpted stone elephants flanks, and a tall steel flagpole rigged with 4 diagonal guy wires flying a triangular saffron banner above rounded battlements.
2. **Iconic Multi-Tier South/East Citadels Rising Over Bastions**:
   - Foreground outer curtain parapet composed of large tight-spaced rounded sandstone merlons (`kangura`) with vertical arrow-slit apertures.
   - Sweeping semicircular main corner *Burj* seamlessly tied into recessed blind pointed-arch curtain walls above a sloped *khurra* cornice, topped by pierced lattice stone parapets.
   - Four receding palace facade tiers rising behind the curtain wall: lower arcade loggias, dark timber projecting carved *jharokha* box balcony suspended between blind arches, continuous sloped sandstone *chhajja* drip-eaves, **two crisp white-plaster triple-arched *Bangla* roof kiosks**, an open pillared *baradari* colonnade on the right terrace, and tall red sandstone corner chhatri pavilions capped with ribbed/fluted domes and brass *kalash* finials.

---

## 3. Documented Seven Gates (`Pols`) & Courtyard Flow

Visitors and players walk physically through all seven documented gateways from outer city boulevard into the innermost temple quadrangle:

| # | Gate Name | Architectural Style & Notable Historical Features | Reconstruction Placement |
| --- | --- | --- | --- |
| **1** | **Suraj Pol** *(Sun Gate)* | Yellow sandstone eastern ceremonial entry (positioned along Boulevard frontage for landmark alignment); twin carved red/painted stone elephant statues (`Jaimall`/`Patta` tradition & modern flanking plinths), iron-spiked teak doors, guy-wired flagpole. | `(256, -172)` facing South Plaza off `Junagarh Boulevard` |
| **2** | **Karan Pol** | Original eastern entry gate inside the outer zigzag defense perimeter; heavy studded wood doors with horizontal iron elephant-spikes. | `(256, -196)` turning inward West (`-X`) into zigzag passage |
| **3** | **Daulat Pol** | Inner security gate famous for **41 red handprint *sati* memorial impressions** along the flanking gate pier wall + Hinglish heritage plaque. | `(236, -198)` aligned North-West into inner court |
| **4** | **Chand Pol** | Heavily fortified double archway creating a tight defensive bottleneck. | `(230, -214)` dual vaulted archway |
| **5** | **Fateh Pol** | Inner victory portal guarding transit from the outer defense courts toward palace thresholds. | `(214, -222)` |
| **6** | **Tripolia Pol** | Iconic **Triple Archway** threshold opening directly into the grand central royal courtyard (*Karan Mahal Chowk / Holi Chowk*). | `(206, -230)` three-bay cusped entrance |
| **7** | **Har Mandir Gate** | Private inner ceremonial portal connecting the main marble court to the sacred royal family chapel courtyard. | `(174, -248)` Western chapel court entrance |

### Connected Ground Courtyards (*Chowks*)
1. **Suraj Pol Outer Forecourt** (`x: 244..268, z: -196..-174`): Red-brick/sandstone paving, ticket veranda booths, museum shop arcade.
2. **Defense Passageway Court (Karan -> Daulat -> Chand -> Fateh)** (`x: 214..242, z: -222..-192`): High fortress curtain walls, gun slits, staggered security bends.
3. **Karan Mahal Chowk & Holi Chowk (Grand Central Quadrangle)** (`x: 182..230, z: -272..-232`): Carrara/Makrana marble paving, central square raised marble pool pavilion (`Holi Kund`) with stone carved fountains, shaded pillared verandahs on all four sides, and grand ceremonial sandstone staircases climbing to upper floors (`y = 4.2 m` & `y = 8.4 m`).
4. **Anup Mahal Inner Courtyard** (`x: 234..266, z: -274..-240`): Multi-story *jali*-screened haveli quadrangle surrounded by *Anup Mahal*, *Badal Mahal*, and overlooking balconies.
5. **Har Mandir Sanctuary Court** (`x: 148..172, z: -264..-232`): Sacred paved plaza with tulsi *vrindavan* pedestal and bell colonnade.

---

## 4. Documented Palace Interiors (Multi-Level Explorable Plan)

> **Measured vs Estimated Data Disclaimer**: Public ASI records confirm patronage, finishes, and relative courtyard groupings, **not exact room-by-room metric widths/lengths**. Game room coordinates and ceiling heights (`4.0 m` ground/upper palace tiers; `5.6 m` Durbar Hall) below are proportional architectural reconstructions verified against published interior photographs.

### Ground Level (`y = 0.2 m`)
1. **Ganga Niwas / Ganga Durbar Hall** *(East Museum Wing, `x: 266..298, z: -252..-218`)*:
   - Pink *Dulmera* sandstone durbar hall inspired by Sir Samuel Swinton Jacob's Rajput-Indo-Saracenic revivalism; paired fluted columns, brass chandeliers, royal arms cases, and centerpiece **WWI De Havilland DH.9-style biplane display** inside the museum hall.
2. **Vikram Vilas** *(South-Central Grand Gallery, `x: 204..234, z: -294..-274`)*:
   - Red sandstone arcaded audience wing near the ceremonial stairwell; blend of traditional sandstone *jharokhas* and tall European fanlight arched bays + silver palanquin/display pedestals.
3. **Har Mandir** *(West Royal Chapel, `x: 148..172, z: -264..-236`)*:
   - Private royal deity sanctum used for state worship, royal weddings, and Gangaur/Dussehra rituals; lacquered red columns, gold trim arches, carved wood sanctum doors, ceremonial hanging bells & oil lamps.
4. **Dungar Niwas Gallery & Early Lift Stairwell** *(North-Center Court Link, `x: 174..202, z: -292..-274`)*:
   - Features late 19th-century transitional hall details, heritage staircase up to First Floor (`y = 0.2 m -> 4.2 m`), and decorative heritage cast-iron lift grille enclosure (historic early elevator landmark of Maharaja Dungar Singh).

### First Floor Terrace Level (`y = 4.2 m`) — Streamed Zone
5. **Karan Mahal** *(Public Audience Hall / Diwan-i-Aam, `x: 182..216, z: -294..-272`)*:
   - Maharaja Karan Singh (17th c.) with Anup Singh upgrades: veined white marble floors, fluted marble pillars, cusped poly-lobed arches, gilded stained-glass fanlights, recessed floral *taq* alcoves, and elevated velvet cushion *gaddi* dais overlooking the central quadrangle.
6. **Anup Mahal** *(Diwan-i-Khas / Council Hall, `x: 234..266, z: -274..-244`)*:
   - World-famous crimson vermilion lacquer interior profusely overlaid with raised gold-leaf **Usta floral embossing**, inlaid geometric coffered wooden ceiling, mirror mosaics of Rama & Sita panels, checkered marble/tile dado trim, and overhanging *jali*-screened gallery over Anup Chowk.
7. **Phool Mahal** *(Flower Palace — 1589 Raja Rai Singh Core, `x: 178..208, z: -272..-248`)*:
   - Oldest royal suite inside the fort: jewel-toned stucco floral medallions, convex tinted glass & mirror inlays, painted timber niche shutters (Radha-Krishna heritage panel motifs), intimate low sandstone arches.
8. **Lal Niwas Wing** *(Red Sandstone Residential Gallery, `x: 218..244, z: -294..-274`)*:
   - **Clarification**: Historically associated with early red-sandstone royal residential suites within the older fort core and the royal patronage lineage of Maharaj Lal Singh (distinct from 20th-century *Lalgarh Palace* built 3 km away outside the fort). Reconstructed cleanly as a carved red *Dulmera* sandstone residential chamber with *jharokha* seating alcoves and carved wooden chests.

### Second Floor & Citadel Roof Terrace (`y = 8.4 m`) — Streamed Zone
9. **Gaj Mandir** *(Maharaja Gaj Singh Apartments, `x: 182..212, z: -294..-274`)*:
   - Mughal *chini khana* recessed wall niches, polychrome floral glass mirror inlay (`sheesh mahal` motifs), white-marble dados, and centerpiece ornate gilded royal **jhoola** (suspended ceremonial swing).
10. **Chandra Mahal** *(Moon Palace Bedchamber, `x: 214..238, z: -294..-274`)*:
    - Cool ivory lime-plaster (`araish`) polish, painted miniature medallions, strategic **convex round surveillance mirrors** mounted at upper wall angles to observe every doorway entrance from the royal carved *charpai* bedstead.
11. **Badal Mahal** *(Cloud Palace — 19th c. Sardar Singh / Dungar Singh, `x: 240..268, z: -276..-252`)*:
    - Celebrated indigo & cerulean-blue painted chambers with swirling white-silver monsoon thunderheads, rain-cloud scrollwork, golden lightning flashes, and peacock/crane fresco borders evoking cool rains in the Thar desert.
12. **Hawa Mahal (Junagarh Upper Breeze Chamber) + Roof Pavilions** *(Citadel Crest Level, `x: 184..256, z: -242..-224` & `y = 8.4 m..12.6 m`)*:
    - **Clarification**: Explicitly reconstructed as Junagarh Fort's **top-tier cool-breeze open-lattice pavilion** (*not* Jaipur's 5-story facade), complete with pierced red sandstone *jaali* wind-catcher screens, **Twin White *Bangla* Pavilions**, **Open Pillared *Baradari*** overlooking Karan Chowk & Bikaner cityscape, and corner **Fluted Chhatri Domes**.

---

## 5. Missing Survey Information Ledger (Honest Gaps)

The following measurements are **absent from public archaeological / heritage records** and are documented transparently rather than fabricated as survey data:
- Exact laser-scan room lengths, widths, and doorway sill elevations (`in cm`) for individual royal suites (`Phool Mahal`, `Chandra Mahal`, `Badal Mahal`, `Gaj Mandir`, `Vikram Vilas`).
- Exact stairwell tread pitch and intermediate helical winding coordinates linking Ground -> Level 1 -> Level 2.
- Exact interior footprint & original location of the subtle inner court boundaries around historic *Lal Niwas* vs later *Zenana* adaptations.

---

## 6. Modular Asset, Physics & Streaming Architecture

1. **Blender Asset Pipeline (`scripts/blender/build_junagarh_assets.py` -> `assets/models/junagarh/*.glb`)**:
   - Export lightweight, UV-unwrapped, multi-material GLBs: `suraj_pol_elephant.glb`, `spiked_pol_door.glb`, `jharokha_carved.glb`, `chhatri_dome.glb`, `cusped_arch_pillar.glb`, `ww1_biplane_exhibit.glb`, `royal_swing_jhoola.glb`, `sandstone_stair_flight.glb`.
2. **Rapier3D Multi-Level Collision (`src/systems/physics.ts`)**:
   - Extend `PhysicsSystem` with `registerBoxCollider3D(cx, cy, cz, sx, sy, sz, rotY)` (true 3D vertical walls, upper-floor decks at `y = 4.2` & `y = 8.4`, stair ramp hulls, and unobstructed headroom through arches/stairwells) so ground-floor colliders never block Level 1/2 movement and `resolveCollisions` checks vertical `y` bounds safely even in JS fallback.
3. **Demand-Driven Zone Streaming (`src/systems/junagarh_streaming.ts` / `junagarh_interiors.ts`)**:
   - Exterior walls/37 bastions/7 Pols remain visible with distance LOD (`lodDetails`), while **interior palace rooms, high-res procedural PBR canvases (Usta gold lacquer, Badal cloud mural, Araish plaster, Mirror mosaic), furniture GLBs, and interior point lights** stream in only within `~42 m` active wing radius (with manual portal pre-warm at staircase landings) and release GPU resources when exited.
4. **Hinglish & CI Rule**:
   - Every interactable label, heritage plaque, exhibit description, quest hint, and NPC line inside Junagarh Fort uses clean **Hinglish** (`0` Devanagari script characters, verified by `npm run check`).
