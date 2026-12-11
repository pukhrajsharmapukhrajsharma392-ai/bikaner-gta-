import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EnvironmentSystem } from '../environment';
import { ColliderBox } from '../world';
import {
  BIKANER_GIS_LANDMARKS,
  BIKANER_GIS_ROADS,
  GOAL_PARK_POLYGON,
  PUBLIC_PARK_RESERVOIR_POLYGON,
  SOORSAGAR_LAKE_POLYGON,
} from './bikaner_gis';
import { createHeritagePlaqueTexture, JunagarhExteriorMaterials } from './junagarh_materials';
import { buildGisWaterBasin, LakeWaterInstance } from './soorsagar_water';

export type SignalLightState = 'green' | 'yellow' | 'red';

export interface CityTrafficSignal {
  id: string;
  x: number;
  z: number;
  nsGroup: { red: THREE.Mesh; yellow: THREE.Mesh; green: THREE.Mesh };
  ewGroup: { red: THREE.Mesh; yellow: THREE.Mesh; green: THREE.Mesh };
  phaseOffsetSec: number;
}

export interface CityStreamChunk {
  id: string;
  center: THREE.Vector3;
  radius: number;
  group: THREE.Group;
}

export interface CityPoiInfo {
  id: string;
  label: string;
  title: string;
  description: string;
  x: number;
  z: number;
  radius: number;
}

export interface BikanerCityGisRuntime {
  group: THREE.Group;
  lakes: LakeWaterInstance[];
  signals: CityTrafficSignal[];
  chunks: CityStreamChunk[];
  cityPois: CityPoiInfo[];
  getSignalStateForAxis: (signalId: string, axis: 'ns' | 'ew', elapsedSec: number) => SignalLightState;
  shouldYieldAtIntersection: (axis: 'ns' | 'ew', posCoord: number, laneCoord: number, dir: 1 | -1, elapsedSec: number) => boolean;
  update: (
    dt: number,
    elapsedSec: number,
    playerPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    skyColor: THREE.Color,
    horizonColor: THREE.Color,
    sunColor: THREE.Color,
    isRain: boolean,
    isDusty: boolean,
    allowReflector: boolean,
    viewDistance: 'near' | 'medium' | 'far'
  ) => void;
}

async function loadOptionalCityGlb(loader: GLTFLoader, path: string): Promise<THREE.Group | null> {
  try {
    const res = await loader.loadAsync(path);
    res.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return res.scene;
  } catch {
    return null;
  }
}

function addRoadStripWithSidewalks(
  parent: THREE.Object3D,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  width: number,
  roadMat: THREE.MeshStandardMaterial,
  sidewalkMat: THREE.Material,
  curbMat: THREE.Material,
  lineMat: THREE.Material,
  hasSidewalks: boolean,
  hasDrainage: boolean
): void {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 1) return;
  const cx = (ax + bx) * 0.5;
  const cz = (az + bz) * 0.5;
  const yaw = Math.atan2(bx - ax, bz - az);

  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = yaw;

  const isRoundaboutNode = (px: number, pz: number): boolean =>
    Math.hypot(px - 299, pz + 4) < 5 || Math.hypot(px - 386, pz + 161) < 5;
  const startR = isRoundaboutNode(ax, az);
  const endR = isRoundaboutNode(bx, bz);
  const roadTrimStart = startR ? 11.5 : 0;
  const roadTrimEnd = endR ? 11.5 : 0;
  const roadLen = Math.max(4, len + 2.2 - roadTrimStart - roadTrimEnd);
  const roadShiftZ = (roadTrimStart - roadTrimEnd) * 0.5;

  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(width, roadLen), roadMat);
  asphalt.rotation.x = -Math.PI * 0.5;
  asphalt.position.set(0, 0.022, roadShiftZ);
  asphalt.receiveShadow = true;
  g.add(asphalt);

  // Dashed lane divider kept clear of roundabout circles
  const dashCount = Math.max(2, Math.floor(roadLen / 9));
  for (let i = 0; i < dashCount; i++) {
    const t = (i + 0.5) / dashCount - 0.5;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 3.0), lineMat);
    d.rotation.x = -Math.PI * 0.5;
    d.position.set(0, 0.033, roadShiftZ + t * Math.max(2, roadLen - 6));
    g.add(d);
  }

  if (hasSidewalks) {
    // Inset sidewalks well clear of roundabouts (16.5m) & street intersections (17.5m) so slabs never touch crosswalks
    const swInsetStart = startR ? 16.5 : 17.5;
    const swInsetEnd = endR ? 16.5 : 17.5;
    const swLen = len - swInsetStart - swInsetEnd;
    if (swLen > 4) {
      const swCenterZ = (swInsetStart - swInsetEnd) * 0.5;
      for (const side of [-1, 1]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, swLen), sidewalkMat);
        sw.position.set(side * (width * 0.5 + 1.15), 0.07, swCenterZ);
        sw.receiveShadow = true;
        g.add(sw);
        if (hasDrainage) {
          const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, swLen), curbMat);
          gutter.position.set(side * (width * 0.5 - 0.16), 0.028, swCenterZ);
          g.add(gutter);
        }
      }
    }
  }
  parent.add(g);
}

function createCrosswalkAt(parent: THREE.Object3D, x: number, z: number, rotY: number, spanWidth = 9.0): void {
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.78 });
  const grp = new THREE.Group();
  grp.position.set(x, 0.038, z);
  grp.rotation.y = rotY;
  for (let offset = -spanWidth * 0.4; offset <= spanWidth * 0.4; offset += 1.25) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.8), stripeMat);
    s.rotation.x = -Math.PI * 0.5;
    s.position.set(offset, 0, 0);
    grp.add(s);
  }
  parent.add(grp);
}

export async function buildBikanerGisCity(
  scene: THREE.Scene,
  env: EnvironmentSystem,
  roadMat: THREE.MeshStandardMaterial,
  sidewalkMat: THREE.Material,
  curbMat: THREE.Material,
  lineMat: THREE.Material,
  mats: JunagarhExteriorMaterials,
  colliders: ColliderBox[]
): Promise<BikanerCityGisRuntime> {
  const group = new THREE.Group();
  const lakes: LakeWaterInstance[] = [];
  const signals: CityTrafficSignal[] = [];
  const chunks: CityStreamChunk[] = [];
  const cityPois: CityPoiInfo[] = [];

  const gltf = new GLTFLoader();
  const [
    fountainGlb,
    collectorateGlb,
    minervaGlb,
    ghatPavilionGlb,
    signalGlb,
    haveliGlb,
  ] = await Promise.all([
    loadOptionalCityGlb(gltf, 'assets/models/bikaner/fountain_circle.glb'),
    loadOptionalCityGlb(gltf, 'assets/models/bikaner/collectorate_portico.glb'),
    loadOptionalCityGlb(gltf, 'assets/models/bikaner/minerva_facade.glb'),
    loadOptionalCityGlb(gltf, 'assets/models/bikaner/soorsagar_ghat_pavilion.glb'),
    loadOptionalCityGlb(gltf, 'assets/models/bikaner/traffic_signal_gantry.glb'),
    loadOptionalCityGlb(gltf, 'assets/models/bikaner/bikaner_haveli_detailed.glb'),
  ]);

  // 1. REAL CONNECTING GIS ROAD CORRIDORS + SIDEWALKS + STORM DRAINAGE CURBS
  const roadGroup = new THREE.Group();
  for (const rd of BIKANER_GIS_ROADS) {
    for (let i = 0; i < rd.points.length - 1; i++) {
      addRoadStripWithSidewalks(
        roadGroup,
        rd.points[i].x,
        rd.points[i].z,
        rd.points[i + 1].x,
        rd.points[i + 1].z,
        rd.width,
        roadMat,
        sidewalkMat,
        curbMat,
        lineMat,
        rd.hasSidewalks,
        rd.hasDrainageCurb
      );
    }
  }
  group.add(roadGroup);

  const registerChunk = (id: string, x: number, z: number, radius: number): THREE.Group => {
    const cg = new THREE.Group();
    group.add(cg);
    chunks.push({ id, center: new THREE.Vector3(x, 0, z), radius, group: cg });
    return cg;
  };

  const addBox = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    w: number,
    d: number,
    minY = 0,
    maxY = 8.0,
    mesh?: THREE.Object3D
  ) => {
    if (mesh) parent.add(mesh);
    colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      minY,
      maxY,
    });
  };

  const grassMat = new THREE.MeshStandardMaterial({ color: 0x456e35, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x355c28, roughness: 0.85 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x543822, roughness: 0.9 });
  const allowRef = typeof window !== 'undefined';

  // 2. SOORSAGAR LAKE (Exact 9-vertex OSM reservoir way 195630461 + stepped stone ghats + baradari + walkway)
  {
    const chunk = registerChunk('chunk_soorsagar', 459, -439, 460);
    const soorsagar = buildGisWaterBasin(
      'soorsagar_lake',
      SOORSAGAR_LAKE_POLYGON,
      mats.khariGoldMat,
      mats.dulmeraRedMat,
      mats.courtyardFlagstoneMat,
      allowRef
    );
    chunk.add(soorsagar.group);
    lakes.push(soorsagar);

    // West Ghat cantilevered sandstone terrace + domed Ghat Pavilion overlooking open water (x: 410, z: -396)
    const jetty = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.55, 9.5), mats.khariGoldMat);
    jetty.position.set(409, 0.14, -396);
    jetty.receiveShadow = true;
    chunk.add(jetty);
    if (ghatPavilionGlb) {
      const pav = ghatPavilionGlb.clone();
      pav.position.set(410, 0.42, -396);
      chunk.add(pav);
    }
    // Promenade trees & street lamps along West Ghat Walkway (x = 397, z: -520..-355)
    for (let pz = -515; pz <= -360; pz += 26) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2.4, 7), trunkMat);
      trunk.position.set(397, 1.2, pz);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 1), leafMat);
      crown.position.set(397, 3.1, pz);
      chunk.add(trunk, crown);
      const pLight = new THREE.PointLight(0xffb85c, 0, 22, 1.7);
      pLight.position.set(397, 4.2, pz + 6);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffe4a0, emissive: 0xff9a33, emissiveIntensity: 0.1 })
      );
      bulb.position.copy(pLight.position);
      chunk.add(pLight, bulb);
      env.registerNightLight(pLight, bulb, 10);
    }
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.5),
      new THREE.MeshBasicMaterial({
        map: createHeritagePlaqueTexture(
          'SOORSAGAR LAKE (SUR SAGAR)',
          'Maharaja Sur Singhji Reservoir • Real OSM Polygon',
          'Junagarh Qile ke purab mein sthit aithihasik jalashay',
          'Patthar ke ghats, chhatri mandap aur sheesh jheel'
        ),
      })
    );
    sign.position.set(395, 2.35, -376);
    sign.rotation.y = -Math.PI * 0.35;
    chunk.add(sign);

    cityPois.push({
      id: 'poi_soorsagar',
      label: 'Soorsagar Lake (Sur Sagar Ghats)',
      title: 'Soorsagar Jheel — Real OSM Basin',
      description:
        'Maharaja Sur Singhji dwara nirmit Bikaner ka aithihasik jalashay — Junagarh Fort ke purab mein stepped patthar ke ghats ke saath sthit.',
      x: 393.5,
      z: -396,
      radius: 12.0,
    });
  }

  // 3. PUBLIC PARK SECONDARY RESERVOIR (Exact 48-vertex OSM Basin way 503283694 + Park Gardens)
  {
    const chunk = registerChunk('chunk_public_park', 852, 64, 480);
    const pubBasin = buildGisWaterBasin(
      'public_park_lake',
      PUBLIC_PARK_RESERVOIR_POLYGON,
      mats.dulmeraRedMat,
      mats.khariGoldMat,
      mats.courtyardFlagstoneMat,
      allowRef
    );
    chunk.add(pubBasin.group);
    lakes.push(pubBasin);

    const lawn = new THREE.Mesh(new THREE.BoxGeometry(88, 0.08, 72), grassMat);
    lawn.position.set(780, 0.04, 64);
    chunk.add(lawn);
    for (let tx = 748; tx <= 812; tx += 16) {
      for (const tz of [40, 88]) {
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.5, 7), trunkMat);
        tr.position.set(tx, 1.25, tz);
        const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.85, 1), leafMat);
        cr.position.set(tx, 3.2, tz);
        chunk.add(tr, cr);
      }
    }
    cityPois.push({
      id: 'poi_public_park',
      label: 'Public Park & Reservoir Ghats',
      title: 'Bikaner Public Park & Civic Talab',
      description:
        'Civil Lines aur Rathkhana ke paas Bikaner ka pramukh Public Park aur aitihasik jalashay.',
      x: 780,
      z: 64,
      radius: 7.5,
    });
  }

  // 4. GOAL PARK (Exact 5-vertex OSM Polygon way 648255585 adjacent NW of Soorsagar)
  {
    const chunk = registerChunk('chunk_goal_park', 349, -501, 420);
    const gShape = new THREE.Shape();
    gShape.moveTo(GOAL_PARK_POLYGON[0].x, -GOAL_PARK_POLYGON[0].z);
    for (let i = 1; i < GOAL_PARK_POLYGON.length; i++) {
      gShape.lineTo(GOAL_PARK_POLYGON[i].x, -GOAL_PARK_POLYGON[i].z);
    }
    gShape.closePath();
    const gpGeo = new THREE.ShapeGeometry(gShape, 1);
    gpGeo.rotateX(-Math.PI * 0.5);
    const parkTurf = new THREE.Mesh(gpGeo, grassMat);
    parkTurf.position.y = 0.06;
    chunk.add(parkTurf);

    if (ghatPavilionGlb) {
      const gazebo = ghatPavilionGlb.clone();
      gazebo.scale.setScalar(0.8);
      gazebo.position.set(349, 0.08, -501);
      chunk.add(gazebo);
    }
    cityPois.push({
      id: 'poi_goal_park',
      label: 'Goal Park Heritage Garden',
      title: 'Goal Park (Junagarh North-East)',
      description:
        'Soorsagar Lake ke uttar-paschim mein sthit hara-bhara Goal Park, jahan Bikaner ke log subah-shaam sair karte hain.',
      x: 349,
      z: -480,
      radius: 7.0,
    });
  }

  // 5. INDIRA / SARDUL FOUNTAIN CIRCLE (OSM Roundabout way 803857317 at (299,-4) & Fort Circle (386,-161)) + TRAFFIC SIGNALS
  const fountainWaterMats: THREE.MeshStandardMaterial[] = [];
  const spawnRoundabout = (cx: number, cz: number, name: string) => {
    const ringAsphalt = new THREE.Mesh(new THREE.RingGeometry(5.4, 13.5, 32), roadMat);
    ringAsphalt.rotation.x = -Math.PI * 0.5;
    ringAsphalt.position.set(cx, 0.032, cz);
    ringAsphalt.receiveShadow = true;
    group.add(ringAsphalt);

    if (fountainGlb) {
      const f = fountainGlb.clone();
      f.position.set(cx, 0.02, cz);
      addBox(group, cx, cz, 9.6, 9.6, 0, 4.5, f);
    }
    const basinWatMat = new THREE.MeshStandardMaterial({
      color: 0x3b8fa8,
      roughness: 0.14,
      metalness: 0.12,
      envMapIntensity: 1.5,
    });
    fountainWaterMats.push(basinWatMat);
    const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(3.9, 24), basinWatMat);
    waterDisc.rotation.x = -Math.PI * 0.5;
    waterDisc.position.set(cx, 0.34, cz);
    group.add(waterDisc);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.15),
      new THREE.MeshBasicMaterial({ map: createHeritagePlaqueTexture(name, 'Bikaner Traffic Circle & Fountain', 'Crosswalk aur signal niyamon ka paalan karein') })
    );
    sign.position.set(cx, 4.9, cz);
    group.add(sign);
  };

  spawnRoundabout(299, -4, 'INDIRA / SARDUL FOUNTAIN CIRCLE');
  spawnRoundabout(386, -161, 'SOORSAGAR JUNCTION CIRCLE');

  const addIntersectionTrafficSignals = (id: string, x: number, z: number, phaseOffsetSec: number) => {
    const mkSignalPole = (px: number, pz: number, rotY: number) => {
      const poleWrap = new THREE.Group();
      poleWrap.position.set(px, 0, pz);
      poleWrap.rotation.y = rotY;
      if (signalGlb) {
        poleWrap.add(signalGlb.clone());
      }
      const mkBulb = (yOff: number, colHex: number) => {
        const m = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.15, roughness: 0.25 });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), m);
        mesh.position.set(3.2, yOff, 0.22);
        poleWrap.add(mesh);
        return mesh;
      };
      const red = mkBulb(5.32, 0xff2820);
      const yellow = mkBulb(4.85, 0xffbe18);
      const green = mkBulb(4.38, 0x22eb55);
      group.add(poleWrap);
      return { red, yellow, green };
    };

    const nsGroup = mkSignalPole(x + 8.5, z + 8.5, Math.PI * 0.5);
    const ewGroup = mkSignalPole(x - 8.5, z - 8.5, 0);
    createCrosswalkAt(group, x, z + 10.5, 0, 9);
    createCrosswalkAt(group, x, z - 10.5, 0, 9);
    createCrosswalkAt(group, x + 10.5, z, Math.PI * 0.5, 9);
    createCrosswalkAt(group, x - 10.5, z, Math.PI * 0.5, 9);

    signals.push({ id, x, z, nsGroup, ewGroup, phaseOffsetSec });
  };

  addIntersectionTrafficSignals('sig_kotegate', 0, -4, 0);
  addIntersectionTrafficSignals('sig_indira_fountain', 299, -4, 7.5);
  addIntersectionTrafficSignals('sig_soorsagar_jct', 386, -161, 14.0);
  addIntersectionTrafficSignals('sig_collectorate', 606.5, -161, 4.0);

  // 6. COLLECTORATE, MINERVA CINEMA, PRACHINA/GANGA MUSEUMS & DETAILED NEIGHBORHOODS
  // District Collectorate & Kutchery (606.5, -134.7)
  {
    const chunk = registerChunk('chunk_collectorate', 606.5, -134.7, 440);
    if (collectorateGlb) {
      const col = collectorateGlb.clone();
      col.position.set(606.5, 0, -124);
      col.rotation.y = Math.PI; // Portico columns & entrance face North (-Z) toward Kutchery Road
      addBox(chunk, 606.5, -126, 34, 21, 0, 12, col);
    }
    // Boundary sandstone perimeter wall
    addBox(chunk, 582, -136, 1.2, 42, 0, 2.2, new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 42), mats.dulmeraRedMat));
    chunk.children[chunk.children.length - 1].position.set(582, 1.1, -136);
    const cWallE = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 42), mats.dulmeraRedMat);
    cWallE.position.set(631, 1.1, -136);
    addBox(chunk, 631, -136, 1.2, 42, 0, 2.2, cWallE);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.6),
      new THREE.MeshBasicMaterial({ map: createHeritagePlaqueTexture('DISTRICT COLLECTORATE BIKANER', 'Kutchery Road • Official Admin Hub', 'Zila Prashasan Bhawan aur Nyayalay Parisar') })
    );
    sign.position.set(591, 2.8, -142);
    sign.rotation.y = Math.PI * 0.88;
    chunk.add(sign);

    cityPois.push({
      id: 'poi_collectorate',
      label: 'District Collectorate Bikaner',
      title: 'Bikaner District Collectorate',
      description:
        'Bikaner ka mukhya prashasnik kendra (Kutchery & Civil Lines), Mahatma Gandhi Road extension par sthit.',
      x: 606.5,
      z: -144,
      radius: 12.0,
    });
  }

  // Minerva Cinema on KEM Road / Kote Gate Corridor (-74, -52)
  {
    const chunk = registerChunk('chunk_minerva', -74, -52, 340);
    if (minervaGlb) {
      const mc = minervaGlb.clone();
      mc.position.set(-74, 0, -64);
      addBox(chunk, -74, -64, 17, 21, 0, 10, mc);
    }
    const marqueeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 1.7),
      new THREE.MeshBasicMaterial({ map: createHeritagePlaqueTexture('MINERVA TALKIES — KEM ROAD', 'Kote Gate Heritage Cinema House', 'Bikaner ki sabse purani mashhoor cinema hall!') })
    );
    marqueeSign.position.set(-74, 4.9, -52.2);
    chunk.add(marqueeSign);

    cityPois.push({
      id: 'poi_minerva',
      label: 'Minerva Cinema (KEM Road)',
      title: 'Minerva Cinema — Kote Gate',
      description:
        'KEM Road aur Kote Gate bazaar ke paas sthit aithihasik Minerva Cinema (Corridor-anchored landmark).',
      x: -74,
      z: -48,
      radius: 6.5,
    });
  }

  // Prachina Cultural Museum Wing (NW of Junagarh (210, -301)) & Ganga Govt Museum (1265, 339)
  {
    const pmChunk = registerChunk('chunk_prachina', 210, -301, 320);
    if (haveliGlb) {
      const pm = haveliGlb.clone();
      pm.position.set(210, 0, -306);
      addBox(pmChunk, 210, -306, 13.5, 10, 0, 10, pm);
    }
    cityPois.push({
      id: 'poi_prachina',
      label: 'Prachina & Karni Museum Pavilion',
      title: 'Prachina Cultural Centre & Museum',
      description:
        'Junagarh Qile ke uttar-paschim bhag mein Bikaneri rajwada poshak, kanch aur art gallery sangrahalay.',
      x: 210,
      z: -299,
      radius: 6.0,
    });

    const gmChunk = registerChunk('chunk_ganga_museum', 1265, 339, 520);
    if (collectorateGlb) {
      const gm = collectorateGlb.clone();
      gm.position.set(1265, 0, 339);
      gm.rotation.y = Math.PI;
      addBox(gmChunk, 1265, 337, 34, 21, 0, 12, gm);
    }
    cityPois.push({
      id: 'poi_ganga_museum',
      label: 'Ganga Govt Museum (Museum Circle)',
      title: 'Ganga Golden Jubilee Museum & Karni Art',
      description:
        'Museum Circle par sthit prasiddh rajkiy sangrahalay — Harappa kalakritiyon aur Rajput shastra viraasat ke liye mashhoor.',
      x: 1265,
      z: 325,
      radius: 7.5,
    });
  }

  // 7. HISTORIC RESIDENTIAL COLONIES: KUCHILPURA, HANUMAN HATHA, RATHKHANA COLONY
  const buildNeighborhoodCluster = (
    chunkId: string,
    title: string,
    desc: string,
    cx: number,
    cz: number,
    layoutOffsets: Array<[number, number, number]>
  ) => {
    const chunk = registerChunk(chunkId, cx, cz, 480);
    for (const [ox, oz, rotY] of layoutOffsets) {
      const bx = cx + ox;
      const bz = cz + oz;
      if (haveliGlb) {
        const hv = haveliGlb.clone();
        hv.position.set(bx, 0, bz);
        hv.rotation.y = rotY;
        addBox(chunk, bx, bz, 13.5, 10.5, 0, 10, hv);
      }
    }
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(6.6, 1.5),
      new THREE.MeshBasicMaterial({ map: createHeritagePlaqueTexture(title, 'Verified Bikaner Mohalla / Colony', desc.slice(0, 52)) })
    );
    board.position.set(cx, 3.6, cz);
    chunk.add(board);

    cityPois.push({
      id: `poi_${chunkId}`,
      label: title,
      title,
      description: desc,
      x: cx,
      z: cz,
      radius: 8.5,
    });
  };

  buildNeighborhoodCluster(
    'kuchilpura',
    'KUCHILPURA MOHALLA',
    'Junagarh aur Soorsagar ke uttar-paschim mein sthit prachin Dulmera patthar haveli mohalla.',
    36.5,
    -902.7,
    [
      [-24, -18, 0],
      [24, -18, 0],
      [-24, 18, Math.PI],
      [24, 18, Math.PI],
      [-46, 0, Math.PI * 0.5],
      [46, 0, -Math.PI * 0.5],
    ]
  );

  buildNeighborhoodCluster(
    'hanuman_hatha',
    'HANUMAN HATHA',
    'Soorsagar ke purab-uttar mein Bikaner ki prasiddh awasiya aur vyaparik basti.',
    858,
    -577,
    [
      [-26, -20, 0],
      [26, -20, 0],
      [-26, 20, Math.PI],
      [26, 20, Math.PI],
      [48, -2, -Math.PI * 0.5],
    ]
  );

  buildNeighborhoodCluster(
    'rathkhana',
    'RATHKHANA COLONY',
    'Public Park aur Collectorate ke paas sthit vyavasthit shahari awasiya colony.',
    858,
    -101,
    [
      [-26, -20, 0],
      [26, -20, 0],
      [-26, 20, Math.PI],
      [26, 20, Math.PI],
      [48, 0, -Math.PI * 0.5],
    ]
  );

  // Add Public POI markers at Indira Fountain
  cityPois.push({
    id: 'poi_indira_fountain',
    label: 'Indira / Sardul Fountain Circle',
    title: 'Bikaner Central Fountain Circle',
    description: 'Kote Gate MG Road aur Collectorate ko jodne wala pramukh chauraha aur patthar ka fawara.',
    x: 299,
    z: -4,
    radius: 8.0,
  });

  scene.add(group);

  const getSignalStateForAxis = (signalId: string, axis: 'ns' | 'ew', elapsedSec: number): SignalLightState => {
    const s = signals.find((sg) => sg.id === signalId);
    const offset = s?.phaseOffsetSec ?? 0;
    const cycle = (elapsedSec + offset) % 24.0;
    // NS Green [0..9.5), Yellow [9.5..12.0), Red [12.0..24.0)
    // EW Red [0..12.0), Green [12.0..21.5), Yellow [21.5..24.0)
    if (axis === 'ns') {
      if (cycle < 9.5) return 'green';
      if (cycle < 12.0) return 'yellow';
      return 'red';
    }
    if (cycle < 12.0) return 'red';
    if (cycle < 21.5) return 'green';
    return 'yellow';
  };

  const shouldYieldAtIntersection = (
    axis: 'ns' | 'ew',
    posCoord: number,
    laneCoord: number,
    dir: 1 | -1,
    elapsedSec: number
  ): boolean => {
    for (const s of signals) {
      const roadLine = axis === 'ew' ? s.z : s.x;
      if (Math.abs(laneCoord - roadLine) > 14) continue;
      const stopTarget = axis === 'ew' ? s.x - dir * 13.5 : s.z - dir * 13.5;
      const distBefore = (stopTarget - posCoord) * dir;
      if (distBefore >= 0 && distBefore <= 9.0) {
        const st = getSignalStateForAxis(s.id, axis, elapsedSec);
        if (st !== 'green') return true;
      }
    }
    return false;
  };

  let chunkAccum = 0;

  const update = (
    dt: number,
    elapsedSec: number,
    playerPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    skyColor: THREE.Color,
    horizonColor: THREE.Color,
    sunColor: THREE.Color,
    isRain: boolean,
    isDusty: boolean,
    allowReflector: boolean,
    viewDistance: 'near' | 'medium' | 'far'
  ) => {
    const windStrength = isDusty ? 2.1 : isRain ? 1.55 : 0.95;

    // 1. Update Real Lake Shaders & Distance-Throttled Planar Reflections
    for (const lake of lakes) {
      lake.update(elapsedSec, sunDir, skyColor, horizonColor, sunColor, windStrength, playerPos, allowReflector);
    }
    for (const fw of fountainWaterMats) {
      fw.roughness = 0.1 + Math.sin(elapsedSec * 4.5) * 0.04;
    }

    // 2. Update Live Animated 3-Color Traffic Signals
    for (const sig of signals) {
      const nsState = getSignalStateForAxis(sig.id, 'ns', elapsedSec);
      const ewState = getSignalStateForAxis(sig.id, 'ew', elapsedSec);
      const applyEm = (grp: CityTrafficSignal['nsGroup'], state: SignalLightState) => {
        (grp.red.material as THREE.MeshStandardMaterial).emissiveIntensity = state === 'red' ? 2.4 : 0.08;
        (grp.yellow.material as THREE.MeshStandardMaterial).emissiveIntensity = state === 'yellow' ? 2.4 : 0.08;
        (grp.green.material as THREE.MeshStandardMaterial).emissiveIntensity = state === 'green' ? 2.4 : 0.08;
      };
      applyEm(sig.nsGroup, nsState);
      applyEm(sig.ewGroup, ewState);
    }

    // 3. Chunk-Based World Streaming / Visibility Culling
    chunkAccum += dt;
    if (chunkAccum >= 0.2 || dt >= 0.15) {
      chunkAccum = 0;
      const distBias = viewDistance === 'near' ? 0.65 : viewDistance === 'medium' ? 0.9 : 1.35;
      for (const ch of chunks) {
        const rMax = ch.radius * distBias;
        const dSq = (playerPos.x - ch.center.x) ** 2 + (playerPos.z - ch.center.z) ** 2;
        ch.group.visible = dSq <= rMax * rMax;
      }
    }
  };

  return {
    group,
    lakes,
    signals,
    chunks,
    cityPois,
    getSignalStateForAxis,
    shouldYieldAtIntersection,
    update,
  };
}

export function isPointExcludedByRealGisZones(x: number, z: number): boolean {
  for (const lm of BIKANER_GIS_LANDMARKS) {
    if (Math.hypot(x - lm.x, z - lm.z) < lm.clearanceRadius) return true;
  }
  return false;
}
