import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EnvironmentSystem } from '../environment';
import {
  JunagarhColliderBox,
  JunagarhPOI,
} from './junagarh_exterior';
import {
  createBadalCloudMuralMaterial,
  createHeritagePlaqueTexture,
  createInteriorMaterialPack,
  createPhoolMirrorMosaicMaterial,
  createUstaGoldLacquerMaterial,
  InteriorMaterialPack,
  JunagarhExteriorMaterials,
} from './junagarh_materials';
import { WalkRampSpec } from './junagarh_math';
import { PhysicsSystem } from './physics';

export interface InteriorZoneState {
  id: string;
  label: string;
  center: THREE.Vector3;
  loadRadius: number;
  unloadRadius: number;
  loaded: boolean;
  visible: boolean;
  group: THREE.Group | null;
  pack: InteriorMaterialPack | null;
  lights: THREE.PointLight[];
  build: (zoneGroup: THREE.Group, pack: InteriorMaterialPack, lightsOut: THREE.PointLight[]) => void;
}

export interface FortNpcAgent {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  speed: number;
  pauseTimer: number;
  walkPhase: number;
}

export interface JunagarhInteriorsRuntime {
  interiorsGroup: THREE.Group;
  update: (dt: number, elapsedSec: number, playerPos: THREE.Vector3, timeOfDayMin: number) => void;
  getStreamStats: () => {
    activeZones: string[];
    cachedZones: number;
    npcCount: number;
    drawCallTier: string;
  };
  ramps: WalkRampSpec[];
  pois: JunagarhPOI[];
  disposeAll: () => void;
}

function addStructBox(
  parent: THREE.Object3D,
  colliders: JunagarhColliderBox[],
  physics: PhysicsSystem | undefined,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  mat: THREE.Material,
  registerGround = true,
  excludeCam = false
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(cx, cy, cz);
  m.castShadow = sy > 0.6;
  m.receiveShadow = true;
  parent.add(m);

  const minY = cy - sy * 0.5;
  const maxY = cy + sy * 0.5;
  if (registerGround && minY < 3.6) {
    colliders.push({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
      minY,
      maxY,
    });
  }
  physics?.registerBoxCollider3D(cx, cy, cz, sx, sy, sz, 0, excludeCam);
  return m;
}

function createDoorwayWallWithGap(
  parent: THREE.Object3D,
  colliders: JunagarhColliderBox[],
  physics: PhysicsSystem | undefined,
  cx: number,
  floorY: number,
  cz: number,
  totalLen: number,
  wallH: number,
  thick: number,
  gapCenterOffset: number,
  gapW: number,
  gapH: number,
  orientation: 'EW' | 'NS',
  mat: THREE.Material
): void {
  const halfTot = totalLen * 0.5;
  const gapStart = gapCenterOffset - gapW * 0.5;
  const gapEnd = gapCenterOffset + gapW * 0.5;
  const leftLen = Math.max(0.2, gapStart + halfTot);
  const rightLen = Math.max(0.2, halfTot - gapEnd);
  const leftMid = -halfTot + leftLen * 0.5;
  const rightMid = halfTot - rightLen * 0.5;
  const lintelH = Math.max(0.45, wallH - gapH);

  if (orientation === 'EW') {
    if (gapStart > -halfTot + 0.15) {
      addStructBox(parent, colliders, physics, cx + leftMid, floorY + wallH * 0.5, cz, leftLen, wallH, thick, mat, floorY < 1);
    }
    if (gapEnd < halfTot - 0.15) {
      addStructBox(parent, colliders, physics, cx + rightMid, floorY + wallH * 0.5, cz, rightLen, wallH, thick, mat, floorY < 1);
    }
    addStructBox(parent, colliders, physics, cx + gapCenterOffset, floorY + gapH + lintelH * 0.5, cz, gapW + 0.15, lintelH, thick, mat, false);
  } else {
    if (gapStart > -halfTot + 0.15) {
      addStructBox(parent, colliders, physics, cx, floorY + wallH * 0.5, cz + leftMid, thick, wallH, leftLen, mat, floorY < 1);
    }
    if (gapEnd < halfTot - 0.15) {
      addStructBox(parent, colliders, physics, cx, floorY + wallH * 0.5, cz + rightMid, thick, wallH, rightLen, mat, floorY < 1);
    }
    addStructBox(parent, colliders, physics, cx, floorY + gapH + lintelH * 0.5, cz + gapCenterOffset, thick, lintelH, gapW + 0.15, mat, false);
  }
}

function createDisplayPlaque(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY: number,
  title: string,
  sub: string,
  line1: string,
  line2: string,
  pack: InteriorMaterialPack
): void {
  const tex = createHeritagePlaqueTexture(title, sub, line1, line2);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  pack.textures.push(tex);
  pack.materials.push(mat);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.96), mat);
  pl.position.set(x, y, z);
  pl.rotation.y = rotY;
  parent.add(pl);
}

function createRoyalThroneSet(
  parent: THREE.Object3D,
  x: number,
  floorY: number,
  z: number,
  brassMat: THREE.Material,
  marbleMat: THREE.Material,
  velvetMat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);

  const dais = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 3.2), marbleMat);
  dais.position.y = 0.18;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.34, 1.3), velvetMat);
  seat.position.set(0, 0.53, -0.2);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 0.18), brassMat);
  back.position.set(0, 1.25, -0.78);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 0.45, 12), brassMat);
  crown.position.set(0, 2.08, -0.78);
  for (const ax of [-0.95, 0.95]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 1.3), brassMat);
    arm.position.set(ax, 0.72, -0.2);
    g.add(arm);
  }
  const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.35, 10), brassMat);
  bolster.rotation.z = Math.PI * 0.5;
  bolster.position.set(0, 0.8, -0.58);

  g.add(dais, seat, back, crown, bolster);
  parent.add(g);
}

function buildFortNpc(
  shirtHex: number,
  turbanHex: number | null,
  waypoints: THREE.Vector3[],
  speed: number
): FortNpcAgent {
  const root = new THREE.Group();
  root.position.copy(waypoints[0]);

  const pantMat = new THREE.MeshStandardMaterial({ color: 0xf0eadc, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb67a56, roughness: 0.65 });

  const makeLimb = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const leftLeg = makeLimb(0.16, 0.74, 0.16, pantMat);
  leftLeg.position.set(-0.11, 0.37, 0);
  const rightLeg = makeLimb(0.16, 0.74, 0.16, pantMat);
  rightLeg.position.set(0.11, 0.37, 0);

  const torso = makeLimb(0.42, 0.58, 0.24, shirtMat);
  torso.position.y = 1.04;
  torso.castShadow = true;

  const leftArm = makeLimb(0.13, 0.50, 0.13, shirtMat);
  leftArm.position.set(-0.29, 1.04, 0);
  const rightArm = makeLimb(0.13, 0.50, 0.13, shirtMat);
  rightArm.position.set(0.29, 1.04, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
  head.position.y = 1.48;
  root.add(leftLeg, rightLeg, torso, leftArm, rightArm, head);

  if (turbanHex !== null) {
    const turbMat = new THREE.MeshStandardMaterial({ color: turbanHex, roughness: 0.72 });
    const pagdi = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.14, 12), turbMat);
    pagdi.position.y = 1.60;
    root.add(pagdi);
  }

  return {
    root,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    waypoints,
    wpIndex: 1 % waypoints.length,
    speed,
    pauseTimer: 0,
    walkPhase: 0,
  };
}

export async function buildJunagarhInteriorsAndStreaming(
  _env: EnvironmentSystem,
  mats: JunagarhExteriorMaterials,
  colliders: JunagarhColliderBox[],
  cachedTemplates: {
    archBay: THREE.Group | null;
    chhatri: THREE.Group | null;
    jharokha: THREE.Group | null;
    stairFlight: THREE.Group | null;
  },
  physics?: PhysicsSystem
): Promise<JunagarhInteriorsRuntime> {
  const interiorsGroup = new THREE.Group();
  const ramps: WalkRampSpec[] = [];
  const pois: JunagarhPOI[] = [];

  const gltf = new GLTFLoader();
  let biplaneGlb: THREE.Group | null = null;
  let jhoolaGlb: THREE.Group | null = null;
  try {
    const [bRes, jRes] = await Promise.all([
      gltf.loadAsync('assets/models/junagarh/ww1_biplane_exhibit.glb'),
      gltf.loadAsync('assets/models/junagarh/royal_swing_jhoola.glb'),
    ]);
    biplaneGlb = bRes.scene;
    jhoolaGlb = jRes.scene;
    for (const s of [biplaneGlb, jhoolaGlb]) {
      s.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
    }
  } catch {
    // fallback shapes kept minimal
  }

  // =========================================================================
  // 1. PERSISTENT STRUCTURAL DECKS (Holi Chowk & Anup Chowk STAY OPEN-SKY!)
  // =========================================================================

  // Ground Anup Mahal Chowk Marble Deck (open sky overhead except East/North galleries)
  const anupFloor = new THREE.Mesh(new THREE.BoxGeometry(34, 0.16, 40), mats.marbleWhiteMat);
  anupFloor.position.set(250, 0.14, -252);
  anupFloor.receiveShadow = true;
  interiorsGroup.add(anupFloor);

  // Wall dividing Holi Chowk (204) & Anup Chowk (250) with wide open passage at z = -251
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 232.5, 0.16, -252, 40, 4.4, 1.2, 1.0, 5.4, 3.8, 'NS', mats.khariGoldMat);

  // Ganga Niwas / Durbar Hall Outer Sandstone Enclosure (East Wing x: 266..304, z: -258..-216)
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 266.5, 0.16, -237, 42, 7.6, 1.2, -1.0, 5.6, 4.4, 'NS', mats.khariGoldMat);
  addStructBox(interiorsGroup, colliders, physics, 304, 3.8, -237, 1.2, 7.6, 42, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 285, 3.8, -216, 38, 7.6, 1.2, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 285, 3.8, -258, 38, 7.6, 1.2, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 285, 7.5, -237, 38.5, 0.4, 42.5, mats.dulmeraRedMat, false);

  // Har Mandir Royal Sanctuary Enclosure (West Wing x: 146..175, z: -268..-234)
  addStructBox(interiorsGroup, colliders, physics, 146, 3.8, -251, 1.4, 7.6, 35, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 160.5, 3.8, -234, 30, 7.6, 1.2, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 160.5, 3.8, -268, 30, 7.6, 1.2, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 152, 7.4, -251, 13, 0.35, 34, mats.dulmeraRedMat, false);

  // Ground Level North Halls Shell (Dungar Niwas 174..204, Vikram Vilas 204..234, z: -296..-274)
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 189, 0.16, -274, 30, 4.0, 1.0, 0, 4.6, 3.4, 'EW', mats.dulmeraRedMat);
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 219, 0.16, -274, 30, 4.0, 1.0, 0, 4.6, 3.4, 'EW', mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 204, 2.0, -285, 0.9, 4.0, 22, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 174, 2.0, -285, 1.0, 4.0, 22, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 234, 2.0, -285, 1.0, 4.0, 22, mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 204, 2.0, -296, 60, 4.0, 1.2, mats.dulmeraRedMat);

  // FIRST FLOOR STRUCTURAL DECKS (y = 4.16m): Perimeter wing + North gallery OVERLOOKING OPEN HOLI CHOWK!
  addStructBox(interiorsGroup, colliders, physics, 222, 4.04, -285, 92, 0.24, 23, mats.marbleWhiteMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 226, 4.04, -270, 86, 0.24, 7.0, mats.marbleWhiteMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 179.5, 4.04, -270, 5.5, 0.24, 6.8, mats.marbleWhiteMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 189, 4.04, -248, 25, 0.24, 21, mats.marbleWhiteMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 251, 4.04, -256, 34, 0.24, 26, mats.marbleWhiteMat, false, true);

  // Protective Level-1 Open Balcony Balustrades overlooking Sunlit Holi Chowk
  addStructBox(interiorsGroup, colliders, physics, 223, 4.7, -266.5, 76, 1.1, 0.35, mats.khariGoldMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 201.4, 4.7, -248, 0.35, 1.1, 18, mats.khariGoldMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 234.2, 4.7, -254, 0.35, 1.1, 16, mats.khariGoldMat, false, true);

  // First Floor Palace Entrance Walls + Inter-suite doorways (Karan <-> Lal <-> Stair #2!)
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 199, 4.16, -273.5, 34, 4.0, 0.85, 0, 4.4, 3.3, 'EW', mats.marbleWhiteMat);
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 229, 4.16, -273.5, 26, 4.0, 0.85, 0, 4.4, 3.3, 'EW', mats.dulmeraRedMat);
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 255, 4.16, -273.5, 26, 4.0, 0.85, -8, 4.5, 3.5, 'EW', mats.khariGoldMat);
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 216, 4.16, -285, 22, 4.0, 0.75, 0, 3.8, 3.2, 'NS', mats.marbleWhiteMat);
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 241, 4.16, -285, 22, 4.0, 0.75, 0, 3.8, 3.2, 'NS', mats.dulmeraRedMat);
  addStructBox(interiorsGroup, colliders, physics, 222, 6.16, -296, 92, 4.0, 1.0, mats.dulmeraRedMat, false);
  addStructBox(interiorsGroup, colliders, physics, 176, 6.16, -268, 1.0, 4.0, 56, mats.dulmeraRedMat, false);
  addStructBox(interiorsGroup, colliders, physics, 268, 6.16, -268, 1.0, 4.0, 56, mats.dulmeraRedMat, false);

  // STAIRCASE #2: First Floor (y=4.16m) -> Second Floor / Roof Terrace (y=8.16m)
  if (cachedTemplates.stairFlight) {
    const st2 = cachedTemplates.stairFlight.clone();
    st2.position.set(248, 4.16, -280.5);
    interiorsGroup.add(st2);
  }
  const ramp2Pitch = Math.atan2(4.0, 6.4);
  physics?.registerRampCollider(248, 4.16 + 2.0, -280.5, 3.2, 0.28, Math.hypot(4.0, 6.4), 0, ramp2Pitch);
  ramps.push({
    minX: 246.3,
    maxX: 249.7,
    minZ: -283.8,
    maxZ: -277.2,
    yStart: 4.16,
    yEnd: 8.16,
    axis: 'z_neg',
  });

  // SECOND FLOOR & PERIMETER ROOF SKYBRIDGE (Holi Chowk Center x:190..233, z:-270..-232 stays 100% OPEN SKY!)
  addStructBox(interiorsGroup, colliders, physics, 211, 8.04, -285, 69, 0.24, 22, mats.marbleWhiteMat, false, true); // Gaj & Chandra Suites Deck
  addStructBox(interiorsGroup, colliders, physics, 248, 8.04, -290, 26, 0.24, 12, mats.marbleWhiteMat, false, true); // Stair #2 Upper Landing Deck North
  addStructBox(interiorsGroup, colliders, physics, 254, 8.04, -261, 28, 0.24, 26, mats.marbleWhiteMat, false, true); // Badal Mahal Wing (East)
  addStructBox(interiorsGroup, colliders, physics, 183, 8.04, -248, 14, 0.24, 48, mats.courtyardFlagstoneMat, false, true); // West Skybridge (over Phool Mahal!)
  addStructBox(interiorsGroup, colliders, physics, 205, 8.04, -219, 58, 0.24, 26, mats.courtyardFlagstoneMat, false, true); // South Roof Promenade & Hawa Mahal Breeze Terrace!
  addStructBox(interiorsGroup, colliders, physics, 258, 8.04, -280, 12, 0.24, 14, mats.marbleWhiteMat, false, true); // East bridge past Stair #2
  addStructBox(interiorsGroup, colliders, physics, 211, 8.04, -272, 68, 0.24, 4.0, mats.marbleWhiteMat, false, true); // Narrow Level-2 North Gallery Verandah (leaves Holi Chowk wide open!)

  // Level-2 Open Skybridge & Roof Balustrades overlooking Courtyard & Bikaner Cityscape
  addStructBox(interiorsGroup, colliders, physics, 205, 8.7, -206, 58, 1.15, 0.45, mats.khariGoldMat, false, true); // South parapet behind Twin Bangla
  addStructBox(interiorsGroup, colliders, physics, 212, 8.7, -231.8, 42, 1.15, 0.35, mats.khariGoldMat, false, true); // North edge of South Roof looking down into Holi Chowk
  addStructBox(interiorsGroup, colliders, physics, 189.8, 8.7, -251, 0.35, 1.15, 38, mats.khariGoldMat, false, true); // West Skybridge inner overlook rail
  addStructBox(interiorsGroup, colliders, physics, 213, 8.7, -270, 50, 1.15, 0.35, mats.khariGoldMat, false, true); // North Gallery overlook rail
  addStructBox(interiorsGroup, colliders, physics, 176.2, 8.7, -258, 0.45, 1.15, 74, mats.dulmeraRedMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 267.8, 8.7, -270, 0.45, 1.15, 50, mats.dulmeraRedMat, false, true);
  addStructBox(interiorsGroup, colliders, physics, 222, 10.2, -296, 92, 4.0, 0.9, mats.dulmeraRedMat, false);

  // Level-2 Suites Frontage & Interior Dividers
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 196, 8.16, -274, 34, 3.8, 0.7, 0, 4.2, 3.2, 'EW', mats.marbleWhiteMat);
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 226, 8.16, -274, 26, 3.8, 0.7, 0, 4.2, 3.2, 'EW', mats.creamKanguraMat);
  createDoorwayWallWithGap(interiorsGroup, colliders, physics, 240, 8.16, -261, 24, 3.8, 0.7, 0, 4.6, 3.2, 'NS', mats.khariGoldMat);

  // Roofs over Level 2 Suites only (NOT over courtyards!)
  addStructBox(interiorsGroup, colliders, physics, 211, 12.15, -285, 69, 0.35, 22, mats.dulmeraRedMat, false);
  addStructBox(interiorsGroup, colliders, physics, 254, 12.15, -261, 28, 0.35, 26, mats.dulmeraRedMat, false);

  // =========================================================================
  // 2. VOLUMETRIC SUNBEAMS SHINING INTO OPEN COURTYARDS
  // =========================================================================
  const sunbeamMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const sunbeamGroup = new THREE.Group();
  for (const [bx, by, bz] of [
    [204, 7.5, -252],
    [250, 7.5, -252],
    [284, 4.8, -236],
  ]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.6, 14, 14, 1, true), sunbeamMat);
    beam.position.set(bx, by, bz);
    beam.rotation.z = 0.32;
    beam.rotation.x = 0.2;
    sunbeamGroup.add(beam);
  }
  interiorsGroup.add(sunbeamGroup);

  // =========================================================================
  // 3. PATROLLING PALACE GUARDS & TOURIST NPCs
  // =========================================================================
  const npcs: FortNpcAgent[] = [
    buildFortNpc(0x9b2d23, 0xe8a832, [new THREE.Vector3(256, 0.14, -182), new THREE.Vector3(250, 0.14, -188), new THREE.Vector3(256, 0.14, -176)], 1.45),
    buildFortNpc(0xf4efe4, 0xd44b2a, [new THREE.Vector3(231, 0.14, -200), new THREE.Vector3(226, 0.14, -212), new THREE.Vector3(234, 0.14, -197)], 1.35),
    buildFortNpc(0x2a6988, null, [new THREE.Vector3(198, 0.22, -242), new THREE.Vector3(212, 0.22, -242), new THREE.Vector3(212, 0.22, -262), new THREE.Vector3(196, 0.22, -262)], 1.6),
    buildFortNpc(0xc28a38, 0xc92c28, [new THREE.Vector3(244, 0.22, -242), new THREE.Vector3(258, 0.22, -250), new THREE.Vector3(244, 0.22, -264)], 1.35),
    buildFortNpc(0x526b44, null, [new THREE.Vector3(276, 0.22, -244), new THREE.Vector3(294, 0.22, -230), new THREE.Vector3(278, 0.22, -224)], 1.4),
    buildFortNpc(0x7c2220, 0xf2cb5c, [new THREE.Vector3(196, 4.16, -270), new THREE.Vector3(238, 4.16, -270), new THREE.Vector3(246, 4.16, -252)], 1.3),
  ];
  for (const n of npcs) interiorsGroup.add(n.root);

  // =========================================================================
  // 4. DEMAND-DRIVEN STREAMABLE INTERIOR ZONES (Rich All-Wall Furnishings)
  // =========================================================================
  const zones: InteriorZoneState[] = [
    {
      id: 'zone_ganga_vikram',
      label: 'Ganga Niwas Durbar & Vikram Vilas',
      center: new THREE.Vector3(258, 0.2, -252),
      loadRadius: 56,
      unloadRadius: 76,
      loaded: false,
      visible: false,
      group: null,
      pack: null,
      lights: [],
      build: (zg, pack, lightsOut) => {
        const carpetMat = new THREE.MeshStandardMaterial({ color: 0x7c1618, roughness: 0.9 });
        const pinkDurbarMat = new THREE.MeshStandardMaterial({ color: 0xd99b84, roughness: 0.65 });
        const glassMat = new THREE.MeshStandardMaterial({ color: 0xd9eef5, transparent: true, opacity: 0.4, roughness: 0.12 });
        pack.materials.push(carpetMat, pinkDurbarMat, glassMat);

        // Pink Sandstone Ganga Durbar Carpet & Ceiling Beams
        const runner = new THREE.Mesh(new THREE.BoxGeometry(28, 0.04, 6.2), carpetMat);
        runner.position.set(284, 0.22, -237);
        zg.add(runner);
        for (let bx = 272; bx <= 298; bx += 6.5) {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 40), mats.darkTeakMat);
          beam.position.set(bx, 7.1, -237);
          zg.add(beam);
          if (cachedTemplates.archBay) {
            for (const az of [-246, -228]) {
              const bay = cachedTemplates.archBay.clone();
              bay.position.set(bx, 0.2, az);
              bay.rotation.y = Math.PI * 0.5;
              zg.add(bay);
            }
          }
        }

        // Chandeliers + Warm Light Pools
        for (const [lx, ly, lz] of [
          [282, 5.8, -237],
          [294, 5.8, -237],
          [219, 3.6, -285],
        ]) {
          const chan = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.45, 0.7, 12), mats.giltBrassMat);
          chan.position.set(lx, ly, lz);
          zg.add(chan);
          const pt = new THREE.PointLight(0xffcb82, 12, 26, 1.45);
          pt.position.set(lx, ly - 0.6, lz);
          zg.add(pt);
          lightsOut.push(pt);
        }

        // Centerpiece Blender WWI De Havilland Biplane
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.35, 7.6), mats.marbleWhiteMat);
        plinth.position.set(288, 0.36, -237);
        zg.add(plinth);
        if (biplaneGlb) {
          const plane = biplaneGlb.clone();
          plane.position.set(288, 0.54, -237);
          plane.rotation.y = -Math.PI * 0.35;
          zg.add(plane);
        }
        // Royal Weapons Vitrine Cases
        for (const vz of [-251, -223]) {
          const cabBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 1.4), mats.darkTeakMat);
          cabBase.position.set(284, 0.6, vz);
          const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(5.3, 1.4, 1.15), glassMat);
          cabGlass.position.set(284, 1.75, vz);
          zg.add(cabBase, cabGlass);
        }

        // VIKRAM VILAS: Crimson Palace Rug, European Tall Windows & Ornate Silver Royal Throne
        const vvRug = new THREE.Mesh(new THREE.BoxGeometry(18, 0.04, 14), carpetMat);
        vvRug.position.set(219, 0.2, -285);
        zg.add(vvRug);
        createRoyalThroneSet(zg, 219, 0.18, -292, mats.giltBrassMat, mats.marbleWhiteMat, carpetMat);
        for (const wx of [211, 219, 227]) {
          const winGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.14), glassMat);
          winGlass.position.set(wx, 2.3, -295.2);
          zg.add(winGlass);
        }
        if (cachedTemplates.archBay) {
          const bay = cachedTemplates.archBay.clone();
          bay.position.set(219, 0.18, -281);
          zg.add(bay);
        }

        createDisplayPlaque(zg, 281, 2.2, -230.5, 0, 'GANGA NIWAS (DURBAR HALL)', 'Sir Samuel Swinton Jacob Architecture', 'WWI De Havilland Biplane & Shahi Shastra', 'Maharaja Ganga Singhji Memorial Wing', pack);
        createDisplayPlaque(zg, 219, 2.2, -294.6, 0, 'VIKRAM VILAS PAVILION', 'Rajput Jharokha & European Revival', 'Red Sandstone Royal Audience Gallery', 'Silver Ceremonial Throne Display', pack);
      },
    },
    {
      id: 'zone_harmandir_dungar',
      label: 'Har Mandir Chapel & Dungar Niwas Lift',
      center: new THREE.Vector3(172, 0.2, -266),
      loadRadius: 52,
      unloadRadius: 70,
      loaded: false,
      visible: false,
      group: null,
      pack: null,
      lights: [],
      build: (zg, pack, lightsOut) => {
        const velvetMat = new THREE.MeshStandardMaterial({ color: 0x801816, roughness: 0.88 });
        const glowFlame = new THREE.MeshStandardMaterial({ color: 0xffe48c, emissive: 0xff9b28, emissiveIntensity: 1.6 });
        pack.materials.push(velvetMat, glowFlame);

        // HAR MANDIR: Carved Gilded Shrine Torana, Hanging Temple Bells & Stepped Altar
        const templeFloorCarpet = new THREE.Mesh(new THREE.BoxGeometry(18, 0.04, 14), velvetMat);
        templeFloorCarpet.position.set(158, 0.2, -250);
        const altar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 7.6), mats.marbleWhiteMat);
        altar.position.set(150.5, 0.72, -250);
        const goldArch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.6, 5.6), mats.giltBrassMat);
        goldArch.position.set(152.2, 2.4, -250);
        for (const bz of [-252, -250, -248]) {
          const diya = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 8), glowFlame);
          diya.position.set(153.2, 1.45, bz);
          const bell = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.35, 10), mats.giltBrassMat);
          bell.position.set(155.5, 4.1, bz);
          zg.add(diya, bell);
        }
        const tulsi = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.3), mats.dulmeraRedMat);
        tulsi.position.set(164, 0.72, -250);
        zg.add(templeFloorCarpet, altar, goldArch, tulsi);

        const templeLight = new THREE.PointLight(0xffb552, 13, 24, 1.4);
        templeLight.position.set(155, 3.4, -250);
        zg.add(templeLight);
        lightsOut.push(templeLight);

        // DUNGAR NIWAS: Ornate Iron Lattice Heritage Lift Enclosure & Lobby Divan
        const liftCage = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.5, 2.6), mats.jaaliScreenMat);
        liftCage.position.set(184, 1.9, -289);
        const liftCar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.7, 1.9), mats.darkTeakMat);
        liftCar.position.set(184, 1.5, -289);
        const liftTrim = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.24, 2.7), mats.giltBrassMat);
        liftTrim.position.set(184, 3.68, -289);
        const dungarRug = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.04, 13.0), velvetMat);
        dungarRug.position.set(192, 0.2, -285);
        zg.add(liftCage, liftCar, liftTrim, dungarRug);
        createRoyalThroneSet(zg, 195, 0.18, -289, mats.giltBrassMat, mats.marbleWhiteMat, velvetMat);

        const dLight = new THREE.PointLight(0xffd796, 10, 20, 1.5);
        dLight.position.set(189, 3.5, -284);
        zg.add(dLight);
        lightsOut.push(dLight);

        createDisplayPlaque(zg, 155.5, 2.2, -242.5, Math.PI * 0.5, 'HAR MANDIR CHAPEL', 'Shahi Rajparivar Puja Sthal', 'Vivah aur Dussehra Rajkiy Anushthan Kaksha', 'Gilded Sacred Deity Sanctuary', pack);
        createDisplayPlaque(zg, 189, 2.2, -294.6, 0, 'DUNGAR NIWAS & EARLY LIFT', 'Maharaja Dungar Singhji Heritage', 'Bikaner ke pratham bijli aur lift yug ki', 'itihaasik jhalak aur shahi kaksha', pack);
      },
    },
    {
      id: 'zone_level1_karan_anup',
      label: 'Karan Mahal, Anup Mahal & Lal Niwas (Level 1)',
      center: new THREE.Vector3(226, 4.2, -274),
      loadRadius: 56,
      unloadRadius: 76,
      loaded: false,
      visible: false,
      group: null,
      pack: null,
      lights: [],
      build: (zg, pack, lightsOut) => {
        const ustaMat = createUstaGoldLacquerMaterial(pack, 3);
        const royalRed = new THREE.MeshStandardMaterial({ color: 0x7e1818, roughness: 0.85 });
        pack.materials.push(royalRed);

        // ANUP MAHAL: Full Wrapped Usta Gold Lacquer Room + Coffered Timber Ceiling + Divan Seating
        const anupEast = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 22), ustaMat);
        anupEast.position.set(266.8, 6.0, -256);
        const anupNorth = new THREE.Mesh(new THREE.BoxGeometry(30, 3.6, 0.35), ustaMat);
        anupNorth.position.set(251, 6.0, -267.5);
        const anupSouth = new THREE.Mesh(new THREE.BoxGeometry(30, 3.6, 0.35), ustaMat);
        anupSouth.position.set(251, 6.0, -244);
        const anupCeil = new THREE.Mesh(new THREE.BoxGeometry(31, 0.24, 24), mats.darkTeakMat);
        anupCeil.position.set(251, 7.95, -256);
        const anupCarpet = new THREE.Mesh(new THREE.BoxGeometry(24, 0.04, 18), royalRed);
        anupCarpet.position.set(251, 4.2, -256);
        zg.add(anupEast, anupNorth, anupSouth, anupCeil, anupCarpet);
        createRoyalThroneSet(zg, 261, 4.2, -256, mats.giltBrassMat, mats.marbleWhiteMat, royalRed);

        // KARAN MAHAL: Full Public Audience Marble Pillars + Floral Dado + Gaddi Throne
        const karanCeil = new THREE.Mesh(new THREE.BoxGeometry(30, 0.24, 20), mats.marbleWhiteMat);
        karanCeil.position.set(199, 7.95, -285);
        const karanCarpet = new THREE.Mesh(new THREE.BoxGeometry(22, 0.04, 15), royalRed);
        karanCarpet.position.set(199, 4.2, -285);
        zg.add(karanCeil, karanCarpet);
        createRoyalThroneSet(zg, 199, 4.2, -292, mats.giltBrassMat, mats.marbleWhiteMat, royalRed);
        for (const px of [190, 208]) {
          if (cachedTemplates.archBay) {
            const bay = cachedTemplates.archBay.clone();
            bay.position.set(px, 4.16, -282);
            zg.add(bay);
          }
        }

        // LAL NIWAS WING: Red Sandstone Arch Walls, Coffered Ceiling & Carved Royal Chests
        const lalCeil = new THREE.Mesh(new THREE.BoxGeometry(24, 0.24, 20), mats.darkTeakMat);
        lalCeil.position.set(228, 7.95, -285);
        const lalCarpet = new THREE.Mesh(new THREE.BoxGeometry(16, 0.04, 16), mats.dulmeraRedMat);
        lalCarpet.position.set(228, 4.2, -285);
        const chest = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.2), mats.darkTeakMat);
        chest.position.set(228, 4.68, -291);
        zg.add(lalCeil, lalCarpet, chest);

        for (const [lx, lz] of [
          [251, -256],
          [199, -285],
          [228, -285],
        ]) {
          const pt = new THREE.PointLight(0xffcb78, 13, 24, 1.45);
          pt.position.set(lx, 7.2, lz);
          zg.add(pt);
          lightsOut.push(pt);
        }

        createDisplayPlaque(zg, 265.2, 6.0, -256, -Math.PI * 0.5, 'ANUP MAHAL (DIWAN-I-KHAS)', 'Gold-Leaf Usta Lacquer on Vermilion', '1669-1698 AD mein Anup Singhji dwara nirmit', 'Sone ki nakashi aur mirror mosaic chhat', pack);
        createDisplayPlaque(zg, 199, 6.0, -294.6, 0, 'KARAN MAHAL (DIWAN-I-AAM)', 'Public Audience Hall • Marble Arches', 'Sangemarmar ke stambh aur shahi Gaddi', 'Sabha aur tyohar utsav darbar kaksha', pack);
        createDisplayPlaque(zg, 228, 6.0, -294.6, 0, 'LAL NIWAS HERITAGE WING', 'Lal Patthar Shahi Niwas Kaksha', 'Purane Dulmera patthar ke shahi avas', '(Note: Lalgarh Palace qile ke bahar sthit hai)', pack);
      },
    },
    {
      id: 'zone_level1_phool',
      label: 'Phool Mahal 1589 Core (Level 1)',
      center: new THREE.Vector3(189, 4.2, -248),
      loadRadius: 46,
      unloadRadius: 62,
      loaded: false,
      visible: false,
      group: null,
      pack: null,
      lights: [],
      build: (zg, pack, lightsOut) => {
        const mosaicMat = createPhoolMirrorMosaicMaterial(pack);
        const wWest = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 18), mosaicMat);
        wWest.position.set(177.2, 6.0, -248);
        const wSouth = new THREE.Mesh(new THREE.BoxGeometry(20, 3.6, 0.35), mosaicMat);
        wSouth.position.set(188, 6.0, -238.5);
        const ceil = new THREE.Mesh(new THREE.BoxGeometry(22, 0.25, 20), mosaicMat);
        ceil.position.set(188, 7.9, -248);
        zg.add(wWest, wSouth, ceil);

        const pt = new THREE.PointLight(0xffd28c, 12, 22, 1.4);
        pt.position.set(188, 7.2, -248);
        zg.add(pt);
        lightsOut.push(pt);

        createDisplayPlaque(zg, 184, 6.0, -240, 0, 'PHOOL MAHAL (1589 AD)', 'Raja Rai Singhji ka Prachin Kaksha', 'Sheeshkari, phool-patti aur Radha-Krishna', 'chitrakala se saja sabse purana mahal', pack);
      },
    },
    {
      id: 'zone_level2_palaces',
      label: 'Badal Mahal, Chandra Mahal & Gaj Mandir (Level 2)',
      center: new THREE.Vector3(220, 8.2, -276),
      loadRadius: 56,
      unloadRadius: 76,
      loaded: false,
      visible: false,
      group: null,
      pack: null,
      lights: [],
      build: (zg, pack, lightsOut) => {
        const badalMat = createBadalCloudMuralMaterial(pack);
        const araishMat = new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.42, metalness: 0.06 });
        const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xdff2fc, roughness: 0.08, metalness: 0.92, envMapIntensity: 1.6 });
        pack.materials.push(araishMat, mirrorMat);

        // BADAL MAHAL: Signature 4-Wall + Ceiling Indigo Cloud Frescoes
        const bEast = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 24), badalMat);
        bEast.position.set(266.8, 10.0, -261);
        const bNorth = new THREE.Mesh(new THREE.BoxGeometry(25, 3.6, 0.35), badalMat);
        bNorth.position.set(254, 10.0, -273.5);
        const bSouth = new THREE.Mesh(new THREE.BoxGeometry(25, 3.6, 0.35), badalMat);
        bSouth.position.set(254, 10.0, -249.5);
        const bCeil = new THREE.Mesh(new THREE.BoxGeometry(26, 0.25, 24), badalMat);
        bCeil.position.set(254, 11.95, -261);
        zg.add(bEast, bNorth, bSouth, bCeil);

        // CHANDRA MAHAL: Araish Plaster + Angled Surveillance Mirrors + Carved Royal Charpai
        const cBack = new THREE.Mesh(new THREE.BoxGeometry(26, 3.6, 0.35), araishMat);
        cBack.position.set(226, 10.0, -295);
        const cCeil = new THREE.Mesh(new THREE.BoxGeometry(26, 0.24, 20), araishMat);
        cCeil.position.set(226, 11.95, -285);
        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.68, 2.2), mats.darkTeakMat);
        bed.position.set(226, 8.52, -288);
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 1.9), mats.creamKanguraMat);
        mattress.position.set(226, 8.95, -288);
        zg.add(cBack, cCeil, bed, mattress);
        for (const mx of [219, 233]) {
          const mDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 16), mirrorMat);
          mDisc.rotation.x = Math.PI * 0.42;
          mDisc.rotation.z = mx < 226 ? -0.35 : 0.35;
          mDisc.position.set(mx, 10.6, -294.2);
          zg.add(mDisc);
        }

        // GAJ MANDIR: Chini Khana Mirror Mosaic + Blender Shahi Jhoola Swing
        const mosaicMat = createPhoolMirrorMosaicMaterial(pack);
        const gBack = new THREE.Mesh(new THREE.BoxGeometry(30, 3.6, 0.35), mosaicMat);
        gBack.position.set(196, 10.0, -295);
        const gWest = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 20), mosaicMat);
        gWest.position.set(177.2, 10.0, -285);
        const gCeil = new THREE.Mesh(new THREE.BoxGeometry(32, 0.24, 20), mosaicMat);
        gCeil.position.set(196, 11.95, -285);
        zg.add(gBack, gWest, gCeil);
        if (jhoolaGlb) {
          const swing = jhoolaGlb.clone();
          swing.position.set(196, 8.16, -286);
          zg.add(swing);
        }

        for (const [lx, lz] of [
          [254, -261],
          [226, -285],
          [196, -285],
        ]) {
          const pt = new THREE.PointLight(0xffcf88, 12, 24, 1.45);
          pt.position.set(lx, 11.2, lz);
          zg.add(pt);
          lightsOut.push(pt);
        }

        createDisplayPlaque(zg, 265.2, 10.0, -261, -Math.PI * 0.5, 'BADAL MAHAL (CLOUD PALACE)', 'Thar Desert Monsoon Sky Frescoes', 'Neele baadal aur bijli ki chitrakala se', 'garmi mein thandak ka ehsaas karane wala mahal', pack);
        createDisplayPlaque(zg, 226, 10.0, -294.2, 0, 'CHANDRA MAHAL (MOON SUITE)', 'Araish Marble-Smooth Plaster', 'Charpai ke samne lage tirchhe sheeshe se', 'har dwar par nazar rakhi jaati thi', pack);
        createDisplayPlaque(zg, 196, 10.0, -294.2, 0, 'GAJ MANDIR & SHAHI JHOOLA', 'Chini Khana Glass Inlay Suites', 'Maharaja Gaj Singhji ka pital aur sheesham', 'ka alankarit Shahi Jhoola', pack);
      },
    },
    {
      id: 'zone_level2_hawa_terrace',
      label: 'Hawa Mahal Breeze Pavilion & South Skyline Terrace',
      center: new THREE.Vector3(205, 8.2, -219),
      loadRadius: 56,
      unloadRadius: 76,
      loaded: false,
      visible: false,
      group: null,
      pack: null,
      lights: [],
      build: (zg, pack, lightsOut) => {
        // Pierced Stone Jaali Screens framing South Citadel Roof Baradari & Hawa Mahal Breeze Pavilion (205,-219)
        for (const [jx, jz, rotY] of [
          [205, -225, 0],
          [198, -219, Math.PI * 0.5],
          [212, -219, Math.PI * 0.5],
        ]) {
          const jaali = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 3.2), mats.jaaliScreenMat);
          jaali.position.set(jx, 9.8, jz);
          jaali.rotation.y = rotY;
          zg.add(jaali);
        }
        const hawaRoof = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.35, 13.0), mats.khariGoldMat);
        hawaRoof.position.set(205, 11.75, -219);
        zg.add(hawaRoof);
        if (cachedTemplates.chhatri) {
          const ch = cachedTemplates.chhatri.clone();
          ch.position.set(205, 11.9, -219);
          zg.add(ch);
        }
        const tLight = new THREE.PointLight(0xffd088, 10, 22, 1.5);
        tLight.position.set(205, 11.0, -219);
        zg.add(tLight);
        lightsOut.push(tLight);

        createDisplayPlaque(zg, 205, 9.8, -224.2, 0, 'HAWA MAHAL (JUNAGARH ROOF PAVILION)', 'Thar Cool-Breeze Open Jaali Terrace', 'Patthar ki jaaliyon se aati thandi hawa aur', 'Bikaner shahar ka 360 degree manzar', pack);
      },
    },
  ];

  // Static POI registry placed right alongside both plaques and exhibits so [E] always activates!
  pois.push(
    { id: 'poi_ganga_biplane', label: 'Ganga Niwas & WWI Biplane Exhibit', title: 'Ganga Niwas — WWI DH.9 Biplane', description: 'Maharaja Ganga Singhji dwara Ganga Durbar Hall mein sthapit Pratham Vishwa Yuddha ka itihaasik Biplane aur shahi shastra sangrah!', x: 284, y: 0.2, z: -233, radius: 5.5 },
    { id: 'poi_vikram_vilas', label: 'Vikram Vilas Palace Gallery', title: 'Vikram Vilas (Ground Wing)', description: 'Lal patthar aur European khidkiyon ka sundar sangam, shahi Gaddi aur darbar darshan.', x: 219, y: 0.2, z: -291, radius: 5.5 },
    { id: 'poi_har_mandir', label: 'Har Mandir Royal Sanctum', title: 'Har Mandir — Shahi Mandir', description: 'Bikaner Rajparivar ka pavitra aaradhya sthal, jahan rajyabhishek, Dussehra aur shahi vivah pujan sampann hote the.', x: 155, y: 0.2, z: -249, radius: 5.5 },
    { id: 'poi_dungar_lift', label: 'Dungar Niwas & Historic Lift', title: 'Dungar Niwas — Bikaner First Lift', description: '19th shatabdi mein Maharaja Dungar Singhji ke samay lagi aitihasik loha-jali lift aur seedhi gali.', x: 189, y: 0.2, z: -290, radius: 5.5 },
    { id: 'poi_karan_mahal', label: 'Karan Mahal (Diwan-i-Aam)', title: 'Karan Mahal (Level 1)', description: '1680 ke aaspaas nirmit Diwan-i-Aam — sangemarmar stambh, phoolon ki chitrakala aur shahi sinhasan.', x: 199, y: 4.2, z: -290, radius: 5.5 },
    { id: 'poi_anup_mahal', label: 'Anup Mahal (Usta Gold Diwan-i-Khas)', title: 'Anup Mahal — Usta Gold Art (Level 1)', description: 'Lal lakh par sone ki Usta nakashi, lakdi ki jadaau chhat aur Rama-Sita kanch ke kaam ke liye duniya bhar mein prasiddh!', x: 256, y: 4.2, z: -256, radius: 5.5 },
    { id: 'poi_phool_mahal', label: 'Phool Mahal (1589 Oldest Suite)', title: 'Phool Mahal — Raja Rai Singhji (Level 1)', description: '1589 AD ka sabse prachin rajmahal — rangin kanch ke sheeshmahal phool aur Radha-Krishna patton se saja hua.', x: 186, y: 4.2, z: -244, radius: 5.5 },
    { id: 'poi_lal_niwas', label: 'Lal Niwas Residential Gallery', title: 'Lal Niwas Heritage Wing (Level 1)', description: 'Prachin lal Dulmera patthar ka rajkiy avas kaksha. (Gaur karein: 20vi sadi ka Lalgarh Palace qile se 3 km bahar sthit hai.)', x: 228, y: 4.2, z: -290, radius: 5.5 },
    { id: 'poi_gaj_mandir', label: 'Gaj Mandir & Shahi Jhoola', title: 'Gaj Mandir (Level 2)', description: 'Maharaja Gaj Singhji ka Chini Khana mirror-inlay kaksha aur behtareen brass Shahi Jhoola.', x: 196, y: 8.2, z: -288, radius: 5.5 },
    { id: 'poi_chandra_mahal', label: 'Chandra Mahal (Moon Palace)', title: 'Chandra Mahal (Level 2)', description: 'Thandak dene wala Araish chuna plaster aur suraksha ke liye dwar ki taraf jhuke hue gol sheeshe!', x: 226, y: 8.2, z: -289, radius: 5.5 },
    { id: 'poi_badal_mahal', label: 'Badal Mahal (Cloud Palace)', title: 'Badal Mahal — Cloud Frescoes (Level 2)', description: 'Thar ke registan mein barish ki thandak bharne wale neele baadal, bijli aur mor ke sundar bhitti-chitra.', x: 256, y: 8.2, z: -261, radius: 5.5 },
    { id: 'poi_hawa_mahal', label: 'Hawa Mahal Breeze Pavilion', title: 'Hawa Mahal — Roof Jaali Pavilion (Level 2)', description: 'Junagarh Qila ke chhat par hawa aur dhoop chhaanv ke liye bani patthar ki jaaliyon wali Hawa-Mahal baithak!', x: 205, y: 8.2, z: -220, radius: 5.5 }
  );

  let streamCheckAccum = 0;

  const update = (dt: number, elapsedSec: number, playerPos: THREE.Vector3, timeOfDayMin: number) => {
    const hour = timeOfDayMin / 60;
    const sunAlpha = hour >= 7 && hour <= 17.8 ? Math.sin(((hour - 7) / 10.8) * Math.PI) : 0;
    sunbeamMat.opacity = sunAlpha * 0.085;
    sunbeamGroup.visible = sunAlpha > 0.04 && playerPos.x > 120 && playerPos.x < 335 && playerPos.z < -160;

    streamCheckAccum += dt;
    if (streamCheckAccum >= 0.16 || dt >= 0.1) {
      streamCheckAccum = 0;
      for (const z of zones) {
        const dist = playerPos.distanceTo(z.center);
        if (!z.loaded && dist <= z.loadRadius) {
          const zg = new THREE.Group();
          const pack = createInteriorMaterialPack();
          const lightsOut: THREE.PointLight[] = [];
          z.build(zg, pack, lightsOut);
          interiorsGroup.add(zg);
          z.group = zg;
          z.pack = pack;
          z.lights = lightsOut;
          z.loaded = true;
          z.visible = true;
        } else if (z.loaded && dist > z.unloadRadius) {
          if (z.group) {
            interiorsGroup.remove(z.group);
            z.group.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                (obj as THREE.Mesh).geometry.dispose();
              }
            });
          }
          z.pack?.dispose();
          z.group = null;
          z.pack = null;
          z.lights = [];
          z.loaded = false;
          z.visible = false;
        } else if (z.loaded && z.group) {
          const nearEnough = dist <= z.loadRadius + 8;
          z.group.visible = nearEnough;
          z.visible = nearEnough;
        }
      }
    }

    for (const z of zones) {
      if (!z.visible) continue;
      for (let i = 0; i < z.lights.length; i++) {
        z.lights[i].intensity = 10.8 + Math.sin(elapsedSec * 4.2 + i * 1.7) * 0.65;
      }
    }

    const nearFort = Math.hypot(playerPos.x - 230, playerPos.z + 245) < 135;
    for (const npc of npcs) {
      npc.root.visible = nearFort;
      if (!nearFort) continue;
      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
        npc.leftLeg.rotation.x *= 0.85;
        npc.rightLeg.rotation.x *= 0.85;
        npc.leftArm.rotation.x *= 0.85;
        npc.rightArm.rotation.x *= 0.85;
        continue;
      }
      const target = npc.waypoints[npc.wpIndex];
      const dx = target.x - npc.root.position.x;
      const dz = target.z - npc.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.45) {
        npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
        npc.pauseTimer = 1.6;
      } else {
        const step = Math.min(d, npc.speed * dt);
        npc.root.position.x += (dx / d) * step;
        npc.root.position.z += (dz / d) * step;
        npc.root.position.y = target.y;
        npc.root.rotation.y = Math.atan2(dx, dz);
        npc.walkPhase += dt * npc.speed * 4.2;
        const swing = Math.sin(npc.walkPhase) * 0.48;
        npc.leftLeg.rotation.x = swing;
        npc.rightLeg.rotation.x = -swing;
        npc.leftArm.rotation.x = -swing * 0.65;
        npc.rightArm.rotation.x = swing * 0.65;
      }
    }
  };

  return {
    interiorsGroup,
    update,
    ramps,
    pois,
    getStreamStats: () => ({
      activeZones: zones.filter((z) => z.loaded && z.visible).map((z) => z.id),
      cachedZones: zones.filter((z) => z.loaded).length,
      npcCount: npcs.length,
      drawCallTier: 'streamed-zones-instanced',
    }),
    disposeAll: () => {
      for (const z of zones) {
        if (z.group) interiorsGroup.remove(z.group);
        z.pack?.dispose();
        z.group = null;
        z.pack = null;
        z.loaded = false;
      }
    },
  };
}
