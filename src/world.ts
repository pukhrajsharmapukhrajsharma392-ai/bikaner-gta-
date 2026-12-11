import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  CookingSlot,
  PreparedItem,
  SaveState,
  ShopData,
  VehicleData,
  VehicleType,
} from './types';
import { EnvironmentSystem } from './environment';
import { createContactShadow, createSnackMesh } from './character';
import { PhysicsSystem } from './systems/physics';
import { buildJunagarhComplex, JunagarhRefs } from './junagarh';
import {
  BIKANER_GIS_ROADS,
  distToGisRoads,
  GOAL_PARK_POLYGON,
  isPointInGisPolygon,
  PUBLIC_PARK_RESERVOIR_POLYGON,
  SOORSAGAR_LAKE_POLYGON,
} from './systems/bikaner_gis';
import { createJunagarhExteriorMaterials } from './systems/junagarh_materials';
import {
  BikanerCityGisRuntime,
  buildBikanerGisCity,
  isPointExcludedByRealGisZones,
} from './systems/bikaner_city_gis';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export interface ShopStations {
  storagePos: THREE.Vector3;
  prepPos: THREE.Vector3;
  kadhaiPos: THREE.Vector3;
  teaPos: THREE.Vector3;
  counterPos: THREE.Vector3;
  cleanPos: THREE.Vector3;
  doorEntryPos: THREE.Vector3;
  streetSpawnPos: THREE.Vector3;
  kadhaiTipPos: THREE.Vector3;
  teaTipPos: THREE.Vector3;
  queueSlots: THREE.Vector3[];
  seatSlots: Array<{ pos: THREE.Vector3; lookAt: THREE.Vector3; occupiedBy: string | null }>;
}

export interface ShopVisuals {
  shopId: string;
  group: THREE.Group;
  stations: ShopStations;
  laptopGroup: THREE.Object3D;
  equipUpgradeGroup: THREE.Group;
  interiorUpgradeGroup: THREE.Group;
  bannerMesh: THREE.Mesh;
  signMesh: THREE.Mesh;
  kadhaiFoodGroup: THREE.Group;
  teaPotGroup: THREE.Group;
  trayFoodGroup: THREE.Group;
  dirtySpotsGroup: THREE.Group;
  oilGlowMat: THREE.MeshStandardMaterial;
  emberLight: THREE.PointLight;
}

export interface VehicleInstance {
  data: VehicleData;
  root: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheels?: THREE.Object3D[];
  steerPivot: THREE.Object3D | null;
  speed: number;
  steerAngle: number;
  wheelSpinSign?: number;
}

export interface WorldRefs {
  colliders: ColliderBox[];
  shopVisuals: Map<string, ShopVisuals>;
  vehicleInstances: Map<string, VehicleInstance>;
  employerPos: THREE.Vector3;
  exercisePos: THREE.Vector3;
  houseDoorPositions: Map<string, THREE.Vector3>;
  bedPositions: Map<string, THREE.Vector3>;
  wardrobePositions: Map<string, THREE.Vector3>;
  ceilingFans: THREE.Object3D[];
  matkaPositions: THREE.Vector3[];
  lodDetails: THREE.Object3D[];
  junagarh: JunagarhRefs;
  bikanerGis: BikanerCityGisRuntime;
}

const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

async function loadRepeatingTexture(
  url: string,
  rx: number,
  ry: number,
  isColor = true,
  anisotropy = 4
): Promise<THREE.Texture> {
  const tex = await texLoader.loadAsync(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = anisotropy;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMarwariSignTexture(
  title: string,
  subtitle: string,
  bgHex = '#6e2412',
  borderHex = '#f0b95b'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, bgHex);
  grad.addColorStop(1, '#26100a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle decorative inner band
  ctx.fillStyle = 'rgba(240, 185, 91, 0.08)';
  ctx.fillRect(14, 14, c.width - 28, c.height - 28);

  // Outer & inner Rajasthani brass frame
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.strokeStyle = 'rgba(253, 243, 227, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

  // Corner diamond motifs
  ctx.fillStyle = borderHex;
  for (const [cx, cy] of [
    [22, 22],
    [c.width - 22, 22],
    [22, c.height - 22],
    [c.width - 22, c.height - 22],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  ctx.fillStyle = '#fff5e4';
  ctx.font = 'bold 46px Spectral, FreeSans, Noto Sans Devanagari, sans-serif';
  ctx.fillText(title, c.width / 2, 72, c.width - 64);

  ctx.shadowBlur = 3;
  ctx.fillStyle = '#f5c267';
  ctx.font = 'bold 26px Spectral, FreeSans, Noto Sans Devanagari, sans-serif';
  ctx.fillText(subtitle, c.width / 2, 138, c.width - 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makePlazaMedallionTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;

  // Concentric sandstone rings
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(155, 76, 44, 0.36)';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(232, 184, 114, 0.52)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 185, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(214, 146, 78, 0.45)';
  ctx.stroke();

  // 16-petal Rajasthani lotus mandala
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    ctx.beginPath();
    ctx.moveTo(0, -45);
    ctx.quadraticCurveTo(22, -110, 0, -172);
    ctx.quadraticCurveTo(-22, -110, 0, -45);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(222, 152, 76, 0.28)' : 'rgba(164, 62, 34, 0.28)';
    ctx.fill();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240, 185, 91, 0.38)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addBoxCollider(
  colliders: ColliderBox[],
  cx: number,
  cz: number,
  sx: number,
  sz: number,
  rotY = 0
): void {
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  const hx = (sx * cos + sz * sin) * 0.5;
  const hz = (sx * sin + sz * cos) * 0.5;
  colliders.push({
    minX: cx - hx,
    maxX: cx + hx,
    minZ: cz - hz,
    maxZ: cz + hz,
  });
}

async function loadGlbSafe(url: string): Promise<THREE.Group> {
  let g;
  try {
    g = await gltfLoader.loadAsync(url);
  } catch (err) {
    // Retry once on transient load glitch before surfacing error
    g = await gltfLoader.loadAsync(url);
  }
  const root = g.scene;
  const b = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(b.min.y)) root.position.y -= b.min.y;
  root.traverse((o: THREE.Object3D) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return root;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((o: THREE.Object3D) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      const std = m as THREE.MeshStandardMaterial;
      std.map?.dispose();
      std.normalMap?.dispose();
      std.roughnessMap?.dispose();
      m.dispose();
    }
  });
}

function createMarigoldGarland(width: number, sag = 0.24, count = 11): THREE.Group {
  const g = new THREE.Group();
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf47a16, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf6b926, roughness: 0.68 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e28, roughness: 0.8 });

  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const x = (t - 0.5) * width;
    const y = -Math.sin(t * Math.PI) * sag;
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 7, 6),
      i % 2 === 0 ? orangeMat : goldMat
    );
    puff.position.set(x, y, 0);
    g.add(puff);
    if (i % 3 === 1) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), leafMat);
      leaf.rotation.z = Math.PI;
      leaf.position.set(x, y - 0.06, 0);
      g.add(leaf);
    }
  }
  return g;
}

function createFestoonString(
  width: number,
  count: number,
  env: EnvironmentSystem
): THREE.Group {
  const g = new THREE.Group();
  const cord = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.02, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.9 })
  );
  g.add(cord);

  const bulbGeo = new THREE.SphereGeometry(0.052, 8, 6);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = (t - 0.5) * (width - 0.35);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffe8a8,
      emissive: i % 2 === 0 ? 0xffae3d : 0xff8c2b,
      emissiveIntensity: 0.1,
      roughness: 0.25,
    });
    env.registerNightEmissive(mat, 2.2);
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(x, -0.06, 0);
    g.add(bulb);
  }
  return g;
}

function addMatkaStand(parent: THREE.Group, x: number, y: number, z: number): void {
  const stand = new THREE.Group();
  stand.position.set(x, y, z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.78 });
  const clay = new THREE.MeshStandardMaterial({ color: 0xa84f2b, roughness: 0.85 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a13c, metalness: 0.8, roughness: 0.26 });

  const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.45, 8, 1, true), wood);
  frame.position.y = 0.225;
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), clay);
  pot.position.y = 0.58;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.1, 10), clay);
  neck.position.y = 0.8;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.03, 10), brass);
  lid.position.y = 0.86;
  stand.add(frame, pot, neck, lid);
  parent.add(stand);
}

function addPottedPlanter(parent: THREE.Group, x: number, y: number, z: number): void {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.18, 0.42, 10),
    new THREE.MeshStandardMaterial({ color: 0xb2512b, roughness: 0.84 })
  );
  pot.position.y = 0.21;
  pot.castShadow = true;
  const shrub = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.32, 1),
    new THREE.MeshStandardMaterial({ color: 0x45732e, roughness: 0.82 })
  );
  shrub.position.y = 0.58;
  shrub.scale.set(1, 1.15, 1);
  shrub.castShadow = true;
  p.add(pot, shrub);
  parent.add(p);
}

function addChhatriCupola(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  sandstoneMat: THREE.Material,
  stuccoMat: THREE.Material
): void {
  const c = new THREE.Group();
  c.position.set(x, y, z);
  c.scale.setScalar(scale);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 1.7), sandstoneMat);
  plinth.position.y = 0.11;
  c.add(plinth);

  for (const [px, pz] of [
    [-0.6, -0.6],
    [0.6, -0.6],
    [-0.6, 0.6],
    [0.6, 0.6],
  ]) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.25, 8), sandstoneMat);
    pil.position.set(px, 0.84, pz);
    pil.castShadow = true;
    c.add(pil);
  }

  const eave = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 2.05), stuccoMat);
  eave.position.y = 1.5;
  c.add(eave);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.76, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    stuccoMat
  );
  dome.position.y = 1.55;
  dome.castShadow = true;
  c.add(dome);

  const kalash = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.34, 8),
    new THREE.MeshStandardMaterial({ color: 0xe6b54a, metalness: 0.85, roughness: 0.22 })
  );
  kalash.position.y = 2.45;
  c.add(kalash);

  parent.add(c);
}

function buildKitchenFixtures(g: THREE.Group): {
  kadhaiFoodGroup: THREE.Group;
  teaPotGroup: THREE.Group;
  trayFoodGroup: THREE.Group;
  dirtySpotsGroup: THREE.Group;
  oilGlowMat: THREE.MeshStandardMaterial;
  emberLight: THREE.PointLight;
} {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4022, roughness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd4, metalness: 0.82, roughness: 0.22, envMapIntensity: 1.1 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x353940, metalness: 0.65, roughness: 0.42, envMapIntensity: 0.9 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdca43b, metalness: 0.86, roughness: 0.24, envMapIntensity: 1.25 });

  // 1. Storage Rack at (-3.0, 0, -2.6)
  const rack = new THREE.Group();
  rack.position.set(-3.0, 0.14, -2.6);
  for (const sx of [-0.55, 0.55]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.75, 0.52), woodMat);
    post.position.set(sx, 0.875, 0);
    post.castShadow = true;
    rack.add(post);
  }
  for (const sy of [0.35, 0.95, 1.55]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 0.56), woodMat);
    shelf.position.set(0, sy, 0);
    rack.add(shelf);
  }
  const sackMat = new THREE.MeshStandardMaterial({ color: 0xdcc59b, roughness: 0.92 });
  for (const ox of [-0.28, 0.25]) {
    const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.38, 10), sackMat);
    sack.position.set(ox, 0.55, 0);
    rack.add(sack);
  }
  for (const ox of [-0.32, 0, 0.32]) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 12), brassMat);
    jar.position.set(ox, 1.11, 0);
    rack.add(jar);
  }
  const milkCan = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.42, 14), steelMat);
  milkCan.position.set(0.28, 1.78, 0);
  rack.add(milkCan);
  const spiceTin = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.22, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xb83c24, roughness: 0.48, metalness: 0.25 })
  );
  spiceTin.position.set(-0.24, 1.69, 0);
  rack.add(spiceTin);
  g.add(rack);

  // 2. Prep Table at (-1.2, 0, -2.6)
  const prep = new THREE.Group();
  prep.position.set(-1.2, 0.14, -2.6);
  const prepTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.72), steelMat);
  prepTop.position.y = 0.86;
  prepTop.castShadow = true;
  prep.add(prepTop);
  const prepBase = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.82, 0.62), woodMat);
  prepBase.position.y = 0.41;
  prep.add(prepBase);
  const chakla = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14), woodMat);
  chakla.position.set(-0.28, 0.93, 0.06);
  const belan = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), woodMat);
  belan.rotation.z = Math.PI * 0.5;
  belan.rotation.y = 0.4;
  belan.position.set(-0.18, 0.96, 0.22);
  const doughBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4dfba, roughness: 0.85 })
  );
  doughBall.scale.set(1, 0.65, 1);
  doughBall.position.set(-0.28, 0.98, 0.06);
  const masalaBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.11, 0.1, 12),
    brassMat
  );
  masalaBowl.position.set(0.28, 0.96, 0);
  prep.add(chakla, belan, doughBall, masalaBowl);
  g.add(prep);

  // 3. Frying Kadhai Station at (0.5, 0, -2.6)
  const fryBench = new THREE.Group();
  fryBench.position.set(0.5, 0.14, -2.6);
  const stoveBody = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.78, 0.7), ironMat);
  stoveBody.position.y = 0.39;
  stoveBody.castShadow = true;
  fryBench.add(stoveBody);

  // Glowing stove hearth ring
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff621a,
    emissive: 0xff4500,
    emissiveIntensity: 1.4,
    roughness: 0.4,
  });
  const emberRing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.05, 14), emberMat);
  emberRing.position.set(0, 0.79, 0);
  fryBench.add(emberRing);

  const emberLight = new THREE.PointLight(0xff6b1a, 0.0, 5.5);
  emberLight.position.set(0, 1.08, 0);
  fryBench.add(emberLight);

  const oilGlowMat = new THREE.MeshStandardMaterial({
    color: 0xde8e1f,
    emissive: 0x6b2800,
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.15,
    envMapIntensity: 1.2,
  });
  const kadhaiRim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.24, 0.25, 18, 1, true), ironMat);
  kadhaiRim.position.set(0, 0.91, 0);
  const oilSurface = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.04, 18), oilGlowMat);
  oilSurface.position.set(0, 0.95, 0);
  const kadhaiFoodGroup = new THREE.Group();
  kadhaiFoodGroup.position.set(0, 0.97, 0);
  fryBench.add(kadhaiRim, oilSurface, kadhaiFoodGroup);
  g.add(fryBench);

  // 4. Tea Stove at (2.0, 0, -2.6)
  const teaBench = new THREE.Group();
  teaBench.position.set(2.0, 0.14, -2.6);
  const teaBase = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.78, 0.68), steelMat);
  teaBase.position.y = 0.39;
  teaBase.castShadow = true;
  const burnerGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: 0x3b88ff, emissive: 0x2277ff, emissiveIntensity: 1.5 })
  );
  burnerGlow.position.set(-0.18, 0.8, 0);
  const teaPotGroup = new THREE.Group();
  teaPotGroup.position.set(-0.18, 0.92, 0);
  const patila = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.2, 16), steelMat);
  const patilaTea = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.02, 14),
    new THREE.MeshStandardMaterial({ color: 0xc9874f, roughness: 0.2 })
  );
  patilaTea.position.y = 0.085;
  teaPotGroup.add(patila, patilaTea);
  for (let i = 0; i < 4; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.04, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0xb8643a, roughness: 0.84 })
    );
    cup.position.set(0.28, 0.83 + i * 0.055, 0.08);
    teaBench.add(cup);
  }
  teaBench.add(teaBase, burnerGlow, teaPotGroup);
  g.add(teaBench);

  // 5. Serving Tray & Dirty Spots on Counter
  const trayFoodGroup = new THREE.Group();
  trayFoodGroup.position.set(-0.7, 1.07, -0.7);
  const trayBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.03, 18), steelMat);
  trayFoodGroup.add(trayBase);
  g.add(trayFoodGroup);

  const dirtySpotsGroup = new THREE.Group();
  dirtySpotsGroup.position.set(-1.1, 1.06, -0.7);
  for (const [dx, dz] of [
    [-0.5, 0.1],
    [0.2, -0.15],
    [0.75, 0.12],
    [-0.15, 0.18],
  ]) {
    const spot = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b2312, roughness: 0.95 })
    );
    spot.rotation.x = -Math.PI * 0.5;
    spot.position.set(dx, 0.005, dz);
    dirtySpotsGroup.add(spot);
  }
  dirtySpotsGroup.visible = false;
  g.add(dirtySpotsGroup);

  // 6. Interior Tiled Kitchen Backsplash, Wall Spice Shelf & Framed Calendar
  const backsplash = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 1.35, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xded4c3, roughness: 0.35 })
  );
  backsplash.position.set(-0.4, 1.52, -3.32);
  g.add(backsplash);

  const wallShelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.32), woodMat);
  wallShelf.position.set(0.4, 2.05, -3.18);
  g.add(wallShelf);
  for (let ji = 0; ji < 4; ji++) {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.2, 10),
      ji % 2 === 0 ? brassMat : new THREE.MeshStandardMaterial({ color: 0xc24926, roughness: 0.45 })
    );
    jar.position.set(-0.4 + ji * 0.55, 2.18, -3.18);
    g.add(jar);
  }

  // Cash Galla Box + Brass Counter Bell
  const galla = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.16, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x542e18, roughness: 0.55 })
  );
  galla.position.set(-2.25, 1.11, -0.7);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), brassMat);
  bell.scale.set(1, 0.65, 1);
  bell.position.set(-1.9, 1.07, -0.62);
  g.add(galla, bell);

  return { kadhaiFoodGroup, teaPotGroup, trayFoodGroup, dirtySpotsGroup, oilGlowMat, emberLight };
}

function tuneHeroModelMaterials(root: THREE.Object3D, env: EnvironmentSystem): void {
  root.traverse((o: THREE.Object3D) => {
    if ((o as THREE.Mesh).isMesh) {
      const m = o as THREE.Mesh;
      if (m.material instanceof THREE.MeshStandardMaterial) {
        m.material.envMapIntensity = 1.15;
        const n = (m.name + ' ' + m.material.name).toLowerCase();
        if (n.includes('glass') || n.includes('windshield')) {
          m.material.transparent = true;
          m.material.opacity = n.includes('display') ? 0.36 : 0.62;
          m.material.roughness = 0.06;
          m.material.envMapIntensity = 1.6;
        } else if (n.includes('chrome') || n.includes('alloy') || n.includes('brass')) {
          m.material.envMapIntensity = 1.55;
        } else if (n.includes('headlight') || n.includes('headlamp') || n.includes('autolamp')) {
          m.material.emissive.setHex(0xffecb8);
          m.material.emissiveIntensity = 0.15;
          env.registerNightEmissive(m.material, 2.2);
        } else if (n.includes('taillamp')) {
          m.material.emissive.setHex(0xff2b1f);
          m.material.emissiveIntensity = 0.1;
          env.registerNightEmissive(m.material, 1.8);
        }
      }
    }
  });
}

export async function buildBikanerWorld(
  scene: THREE.Scene,
  env: EnvironmentSystem,
  save: SaveState,
  maxAnisotropy = 4,
  physics?: PhysicsSystem
): Promise<WorldRefs> {
  const colliders: ColliderBox[] = [];
  const shopVisuals = new Map<string, ShopVisuals>();
  const vehicleInstances = new Map<string, VehicleInstance>();
  const houseDoorPositions = new Map<string, THREE.Vector3>();
  const bedPositions = new Map<string, THREE.Vector3>();
  const wardrobePositions = new Map<string, THREE.Vector3>();
  const ceilingFans: THREE.Object3D[] = [];
  const matkaPositions: THREE.Vector3[] = [];
  const lodDetails: THREE.Object3D[] = [];

  const addCeilingFan = (parent: THREE.Group, yPos: number) => {
    const fanMount = new THREE.Group();
    fanMount.position.set(0, yPos, -0.2);
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2a1e, metalness: 0.6, roughness: 0.35 })
    );
    rod.position.y = -0.2;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0xb88635, metalness: 0.75, roughness: 0.3 })
    );
    hub.position.y = -0.42;
    const blades = new THREE.Group();
    blades.position.y = -0.42;
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x6e3a20, roughness: 0.5 });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.015, 0.15), bladeMat);
      blade.rotation.y = (i * Math.PI * 2) / 3;
      blade.position.set(Math.cos((i * Math.PI * 2) / 3) * 0.46, 0, -Math.sin((i * Math.PI * 2) / 3) * 0.46);
      blades.add(blade);
    }
    fanMount.add(rod, hub, blades);
    parent.add(fanMount);
    ceilingFans.push(blades);
  };

  const spawnMovableProp = (
    id: string,
    label: string,
    weightKg: number,
    kind: 'crate' | 'sack' | 'stool',
    wx: number,
    wz: number
  ) => {
    const grp = new THREE.Group();
    let halfExt = { x: 0.25, y: 0.22, z: 0.25 };
    if (kind === 'crate') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.44, 0.48),
        new THREE.MeshStandardMaterial({ color: 0x824f28, roughness: 0.82 })
      );
      box.castShadow = true;
      box.receiveShadow = true;
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.08, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xc29248, roughness: 0.65 })
      );
      grp.add(box, slat);
      halfExt = { x: 0.27, y: 0.22, z: 0.24 };
    } else if (kind === 'sack') {
      const sack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.25, 0.52, 10),
        new THREE.MeshStandardMaterial({ color: 0xd9c296, roughness: 0.94 })
      );
      sack.castShadow = true;
      sack.receiveShadow = true;
      grp.add(sack);
      halfExt = { x: 0.24, y: 0.26, z: 0.24 };
    } else {
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.06, 0.46),
        new THREE.MeshStandardMaterial({ color: 0x733f20, roughness: 0.72 })
      );
      top.position.y = 0.2;
      top.castShadow = true;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3218, roughness: 0.75 })
      );
      base.castShadow = true;
      grp.add(top, base);
      halfExt = { x: 0.23, y: 0.23, z: 0.23 };
    }
    scene.add(grp);
    if (physics) {
      physics.registerDynamicProp(id, label, weightKg, grp, halfExt, { x: wx, y: 0.04, z: wz });
    } else {
      grp.position.set(wx, halfExt.y, wz);
    }
  };

  const addBuildingDoor = (
    id: string,
    label: string,
    hingeWorld: THREE.Vector3,
    closedAngle: number,
    openAngle: number,
    startOpen: boolean
  ) => {
    const pivot = new THREE.Group();
    pivot.position.copy(hingeWorld);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x5c3018, roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xaad8e6,
      transparent: true,
      opacity: 0.45,
      roughness: 0.1,
    });
    const brassHandleMat = new THREE.MeshStandardMaterial({ color: 0xe0aa42, metalness: 0.85, roughness: 0.25 });

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.38, 0.075), leafMat);
    leaf.position.set(0.68, 1.19, 0);
    leaf.castShadow = true;
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 0.088), glassMat);
    pane.position.set(0.68, 1.62, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.14), brassHandleMat);
    handle.position.set(1.22, 1.05, 0);
    pivot.add(leaf, pane, handle);
    scene.add(pivot);

    if (physics) {
      physics.registerDoor(
        id,
        label,
        hingeWorld,
        pivot,
        closedAngle,
        openAngle,
        1.36,
        2.38,
        startOpen
      );
    }
  };

  // Shared PBR Materials with crisp anisotropic filtering
  const [
    desertMap,
    paveMap,
    roadMap,
    roadNormal,
    roadRough,
    sandMap,
    sandNorm,
    sandRough,
    stuccoMap,
  ] = await Promise.all([
    loadRepeatingTexture('assets/textures/desert_sand_albedo.png', 180, 180, true, maxAnisotropy),
    loadRepeatingTexture('assets/textures/pavement_albedo.png', 260, 260, true, maxAnisotropy),
    loadRepeatingTexture('assets/textures/road_albedo.png', 1, 1, true, maxAnisotropy),
    loadRepeatingTexture('assets/textures/road_normal.png', 1, 1, false, maxAnisotropy),
    loadRepeatingTexture('assets/textures/road_roughness.png', 1, 1, false, maxAnisotropy),
    loadRepeatingTexture('assets/textures/sandstone_albedo.png', 3, 3, true, maxAnisotropy),
    loadRepeatingTexture('assets/textures/sandstone_normal.png', 3, 3, false, maxAnisotropy),
    loadRepeatingTexture('assets/textures/sandstone_roughness.png', 3, 3, false, maxAnisotropy),
    loadRepeatingTexture('assets/textures/stucco_albedo.png', 2, 2, true, maxAnisotropy),
  ]);

  const desertMat = new THREE.MeshStandardMaterial({ map: desertMap, roughness: 0.94, envMapIntensity: 0.45 });
  const paveMat = new THREE.MeshStandardMaterial({
    map: paveMap,
    roughness: 0.84,
    bumpMap: paveMap,
    bumpScale: 0.025,
    envMapIntensity: 0.55,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadMap,
    normalMap: roadNormal,
    roughnessMap: roadRough,
    roughness: 0.84,
    envMapIntensity: 0.75,
  });
  env.registerRoadMaterial(roadMat);

  const sandstoneMat = new THREE.MeshStandardMaterial({
    map: sandMap,
    normalMap: sandNorm,
    roughnessMap: sandRough,
    roughness: 0.82,
    envMapIntensity: 0.6,
  });

  const stuccoMat = new THREE.MeshStandardMaterial({
    map: stuccoMap,
    bumpMap: stuccoMap,
    bumpScale: 0.02,
    roughness: 0.86,
    envMapIntensity: 0.55,
  });

  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd9a87a,
    normalMap: sandNorm,
    roughness: 0.78,
    envMapIntensity: 0.6,
  });

  // 1. Sculpted 2 km Radius Bikaner + Outer Thar Desert Terrain (5.4 km x 5.4 km)
  const duneGeo = new THREE.PlaneGeometry(5400, 5400, 120, 120);
  duneGeo.rotateX(-Math.PI * 0.5);
  const posAttr = duneGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const rad = Math.hypot(vx, vz);
    if (rad > 2020) {
      const blend = Math.min(1, (rad - 2020) / 380);
      const dune =
        (Math.sin(vx * 0.012) * Math.cos(vz * 0.01) + 0.65 * Math.sin((vx + vz) * 0.008)) * 7.5 + 4.8;
      posAttr.setY(i, Math.max(0, dune * blend));
    } else if (
      isPointInGisPolygon(vx, vz, SOORSAGAR_LAKE_POLYGON, 52) ||
      isPointInGisPolygon(vx, vz, PUBLIC_PARK_RESERVOIR_POLYGON, 52)
    ) {
      // Depress underlying ground cleanly below both lake beds (-3.4m) so zero desert triangles poke through water
      posAttr.setY(i, -4.2);
    } else if (rad < 1945) {
      // Keep base terrain slightly below cityPlinth (0.012m) inside city footprint
      posAttr.setY(i, -0.18);
    }
  }
  duneGeo.computeVertexNormals();
  const ground = new THREE.Mesh(duneGeo, desertMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // 2. City Paved Plinth covering 2 km Bikaner footprint, carved with exact OSM holes for Soorsagar & Public Park Lakes
  const plinthOuter: THREE.Vector2[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    plinthOuter.push(new THREE.Vector2(Math.cos(a) * 1965, Math.sin(a) * 1965));
  }
  if (THREE.ShapeUtils.isClockWise(plinthOuter)) plinthOuter.reverse();
  const plinthShape = new THREE.Shape(plinthOuter);
  const addLakeHoleToPlinth = (poly: Array<{ x: number; z: number }>) => {
    const holePts = poly.map((p) => new THREE.Vector2(p.x, -p.z));
    if (!THREE.ShapeUtils.isClockWise(holePts)) holePts.reverse();
    const hole = new THREE.Path();
    hole.setFromPoints(holePts);
    hole.closePath();
    plinthShape.holes.push(hole);
  };
  addLakeHoleToPlinth(SOORSAGAR_LAKE_POLYGON);
  addLakeHoleToPlinth(PUBLIC_PARK_RESERVOIR_POLYGON);

  const cityPlinth = new THREE.Mesh(new THREE.ShapeGeometry(plinthShape, 1), paveMat);
  cityPlinth.rotation.x = -Math.PI * 0.5;
  cityPlinth.position.y = 0.012;
  cityPlinth.receiveShadow = true;
  scene.add(cityPlinth);

  const plazaMandalaMat = new THREE.MeshBasicMaterial({
    map: makePlazaMedallionTexture(),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  for (const [mx, mz] of [
    [0, 14],
    [0, -18],
  ]) {
    const med = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), plazaMandalaMat);
    med.rotation.x = -Math.PI * 0.5;
    med.position.set(mx, 0.018, mz);
    scene.add(med);
  }

  // 3. 2 km Bikaner Road Network + Instanced Center Lane Dashes + Crosswalks
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf0e0be, transparent: true, opacity: 0.72 });
  const dashMatrices: THREE.Matrix4[] = [];
  const dTmpM = new THREE.Matrix4();
  const dTmpQ = new THREE.Quaternion();
  const dTmpS = new THREE.Vector3(1, 1, 1);

  const addRoad = (x: number, z: number, w: number, l: number, horizontal: boolean) => {
    const geo = new THREE.PlaneGeometry(w, l);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const uScale = horizontal ? w / 10 : Math.max(1, w / 9.5);
    const vScale = horizontal ? Math.max(1, l / 9.5) : l / 10;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
    }
    const mesh = new THREE.Mesh(geo, roadMat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(x, 0.026, z);
    mesh.receiveShadow = true;
    scene.add(mesh);

    const len = horizontal ? w : l;
    const step = len > 400 ? 14.0 : 6.2;
    dTmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), horizontal ? Math.PI * 0.5 : 0);
    for (let d = -len * 0.485; d <= len * 0.485; d += step) {
      dTmpM.compose(
        new THREE.Vector3(horizontal ? x + d : x, 0.036, horizontal ? z : z + d),
        dTmpQ,
        dTmpS
      );
      dashMatrices.push(dTmpM.clone());
    }
  };

  // Primary 2 km Arterial Axes (KEM / Station Road + Ganga Shahar / Naya Shahar Spine)
  addRoad(0, 0, 11, 3960, false);
  addRoad(0, -4, 3960, 11, true);
  // Central Kote Gate Market Loop (unchanged starter gameplay core)
  addRoad(0, -52, 130, 8.5, true);
  addRoad(0, 42, 130, 8.5, true);
  addRoad(-56, -4, 8.5, 110, false);
  addRoad(56, -4, 8.5, 110, false);
  // Junagarh Fort Heritage Boulevard (runs flush along Suraj Pol Plaza at z = -161!)
  addRoad(300, -161, 1220, 12, true);
  addRoad(160, -82, 10, 168, false);
  // Inner Ring (±340m), Mid-City Ring (±880m), and 2 km Bypass Ring (±1600m)
  addRoad(-340, 0, 10, 690, false);
  addRoad(340, 0, 10, 690, false);
  addRoad(0, 340, 690, 10, true);
  addRoad(0, -340, 690, 10, true);
  addRoad(-880, 0, 11, 1770, false);
  addRoad(880, 0, 11, 1770, false);
  addRoad(0, 880, 1770, 11, true);
  addRoad(0, -880, 1770, 11, true);
  // Outer Urban Bypass Ring (±1350m, corners inside r = 1910m) & 2 km Circular Parikrama Ring Highway (r = 1926m)
  addRoad(-1350, 0, 12, 2712, false);
  addRoad(1350, 0, 12, 2712, false);
  addRoad(0, 1350, 2712, 12, true);
  addRoad(0, -1350, 2712, 12, true);

  const parikramaRoad = new THREE.Mesh(new THREE.RingGeometry(1920, 1932, 96), roadMat);
  parikramaRoad.rotation.x = -Math.PI * 0.5;
  parikramaRoad.position.y = 0.025;
  parikramaRoad.receiveShadow = true;
  scene.add(parikramaRoad);
  const parikramaLine = new THREE.Mesh(new THREE.RingGeometry(1925.85, 1926.15, 96), lineMat);
  parikramaLine.rotation.x = -Math.PI * 0.5;
  parikramaLine.position.y = 0.035;
  scene.add(parikramaLine);

  const dashGeo = new THREE.PlaneGeometry(0.18, 2.8);
  dashGeo.rotateX(-Math.PI * 0.5);
  const dashInst = new THREE.InstancedMesh(dashGeo, lineMat, dashMatrices.length);
  dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
  dashInst.instanceMatrix.needsUpdate = true;
  scene.add(dashInst);

  // Zebra crosswalk stripes around Kote Gate Chowk
  for (const zOff of [-10.5, 6.5]) {
    for (let sx = -3.4; sx <= 3.4; sx += 1.15) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.2), lineMat);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(sx, 0.035, zOff);
      scene.add(stripe);
    }
  }

  // Raised sandstone curbstones bordering central bazaar quadrants (leaving all roads open)
  const addCurbSegment = (x: number, z: number, w: number, d: number) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), trimStoneMat);
    curb.position.set(x, 0.05, z);
    curb.receiveShadow = true;
    scene.add(curb);
  };
  for (const [cx, cz, cw, cd] of [
    [-28, 19, 44, 0.38],
    [28, 19, 44, 0.38],
    [-28, -28, 44, 0.38],
    [28, -28, 44, 0.38],
    [-5.1, 20, 0.38, 36],
    [5.1, 20, 0.38, 36],
    [-5.1, -28, 0.38, 36],
    [5.1, -28, 0.38, 36],
  ]) {
    addCurbSegment(cx, cz, cw, cd);
  }

  // 4. Load Hero GLBs
  const [
    koteGateTpl,
    foodCartTpl,
    laptopDeskTpl,
    bedTpl,
    scooterTpl,
    autoTpl,
    sedanTpl,
    fortunerTpl,
    tharTpl,
    camperTpl,
  ] = await Promise.all([
    loadGlbSafe('assets/models/kote_gate.glb'),
    loadGlbSafe('assets/models/food_cart.glb'),
    loadGlbSafe('assets/models/laptop_desk.glb'),
    loadGlbSafe('assets/models/house_bed.glb'),
    loadGlbSafe('assets/models/scooter.glb'),
    loadGlbSafe('assets/models/auto_rickshaw.glb'),
    loadGlbSafe('assets/models/sedan.glb'),
    loadGlbSafe('assets/models/vehicles/fortuner.glb'),
    loadGlbSafe('assets/models/vehicles/thar_og.glb'),
    loadGlbSafe('assets/models/vehicles/bolero_camper.glb'),
  ]);

  tuneHeroModelMaterials(foodCartTpl, env);
  tuneHeroModelMaterials(laptopDeskTpl, env);
  tuneHeroModelMaterials(bedTpl, env);

  // 5. Kote Gate at (0, 0, 0) + Ceremonial Toran & Uplights
  const koteGate = koteGateTpl.clone(true);
  koteGate.position.set(0, 0, 0);
  koteGate.traverse((o: THREE.Object3D) => {
    if ((o as THREE.Mesh).isMesh) {
      const m = o as THREE.Mesh;
      if (m.name.includes('PierBase') || m.name.includes('ArchSpandrel') || m.name.includes('Dome')) {
        m.material = sandstoneMat;
      } else if (m.material instanceof THREE.MeshStandardMaterial) {
        m.material.envMapIntensity = 0.85;
      }
    }
  });
  scene.add(koteGate);

  const kgSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 1.15),
    new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Kote Gate — Bikaner', 'Aitihasik Mukhya Dwar') })
  );
  kgSign.position.set(0, 5.55, 2.02);
  scene.add(kgSign);
  const kgSignBack = kgSign.clone();
  kgSignBack.rotation.y = Math.PI;
  kgSignBack.position.z = -2.02;
  scene.add(kgSignBack);

  const kgToranF = createMarigoldGarland(4.6, 0.45, 13);
  kgToranF.position.set(0, 4.7, 2.05);
  scene.add(kgToranF);
  const kgToranB = kgToranF.clone();
  kgToranB.position.z = -2.05;
  scene.add(kgToranB);

  // Warm sandstone uplights on Kote Gate piers for dusk/night grandeur
  for (const gx of [-4.2, 4.2]) {
    const upGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4aa,
      emissive: 0xffa638,
      emissiveIntensity: 0.2,
    });
    const fix = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.25), upGlowMat);
    fix.position.set(gx, 0.08, 2.25);
    scene.add(fix);
    const upLight = new THREE.PointLight(0xffad47, 14, 15);
    upLight.position.set(gx, 2.2, 2.7);
    scene.add(upLight);
    env.registerNightLight(upLight, fix, 14);
  }

  addBoxCollider(colliders, -4.5, 0, 3.6, 4.2);
  addBoxCollider(colliders, 4.5, 0, 3.6, 4.2);

  // 6. Monumental Photorealistic Junagarh Fort Complex (x: 132..326, z: -324..-171) facing Junagarh Boulevard
  const junagarh = await buildJunagarhComplex(scene, env, 240, -210, stuccoMat, colliders, maxAnisotropy, physics);
  const junaMats = createJunagarhExteriorMaterials(maxAnisotropy);
  const bikanerGis = await buildBikanerGisCity(
    scene,
    env,
    roadMat,
    paveMat,
    sandstoneMat,
    lineMat,
    junaMats,
    colliders
  );
  const junaRoadSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.35),
    new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Junagarh Qila — Suraj Pol', 'Maharaja Rai Singhji (1589 AD)') })
  );
  junaRoadSign.position.set(272, 3.4, -166.5);
  scene.add(junaRoadSign);
  for (const px of [269.6, 274.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.4, 0.26), trimStoneMat);
    post.position.set(px, 1.7, -166.55);
    scene.add(post);
  }

  // 6b. Authentic 2 km Bikaner Outer Landmarks & Batched InstancedMesh Cityscape (4 km x 4 km)
  {
    const lmGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffdf9e,
      emissive: 0xffa83c,
      emissiveIntensity: 0.14,
      roughness: 0.35,
    });
    env.registerNightEmissive(lmGlowMat, 1.4);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b54b, metalness: 0.85, roughness: 0.24 });

    // A) Bikaner Junction Railway Station (-760, 0, -28)
    const stg = new THREE.Group();
    stg.position.set(-760, 0, -28);
    const stMain = new THREE.Mesh(new THREE.BoxGeometry(44, 10.5, 14), sandstoneMat);
    stMain.position.y = 5.25;
    stMain.castShadow = true;
    stMain.receiveShadow = true;
    const stTrim = new THREE.Mesh(new THREE.BoxGeometry(45, 0.5, 14.8), trimStoneMat);
    stTrim.position.y = 10.6;
    const stTower = new THREE.Mesh(new THREE.BoxGeometry(10, 16, 9), sandstoneMat);
    stTower.position.set(0, 8, 1);
    const stDome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), stuccoMat);
    stDome.position.set(0, 16, 1);
    const stClock = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 18), lmGlowMat);
    stClock.rotation.x = Math.PI * 0.5;
    stClock.position.set(0, 13.6, 5.6);
    const stSign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 2.0),
      new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Bikaner Junction', 'Uttar Paschim Railway') })
    );
    stSign.position.set(0, 8.6, 7.2);
    stg.add(stMain, stTrim, stTower, stDome, stClock, stSign);
    addChhatriCupola(stg, -17, 10.8, 4, 1.15, sandstoneMat, stuccoMat);
    addChhatriCupola(stg, 17, 10.8, 4, 1.15, sandstoneMat, stuccoMat);
    scene.add(stg);
    addBoxCollider(colliders, -760, -28, 44, 14);

    // B) Shri Laxminath Mandir & Heritage Kund (-280, 0, -880 + 26)
    const lmg = new THREE.Group();
    lmg.position.set(-280, 0, -906);
    const lmBase = new THREE.Mesh(new THREE.BoxGeometry(22, 2.2, 22), trimStoneMat);
    lmBase.position.y = 1.1;
    const lmHall = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 16), stuccoMat);
    lmHall.position.y = 5.95;
    lmHall.castShadow = true;
    const lmShikhar = new THREE.Mesh(new THREE.ConeGeometry(5.6, 12.5, 8), sandstoneMat);
    lmShikhar.position.y = 15.8;
    lmShikhar.castShadow = true;
    const lmKalash = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.6, 8), goldMat);
    lmKalash.position.y = 22.8;
    const lmSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.45),
      new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Shri Laxminath Mandir', 'Naya Shahar Virasat') })
    );
    lmSign.position.set(0, 6.2, 8.2);
    lmg.add(lmBase, lmHall, lmShikhar, lmKalash, lmSign);
    scene.add(lmg);
    addBoxCollider(colliders, -280, -906, 22, 22);

    // C) Sadul Ganj Public Park Rotunda (880, 0, -215)
    const sdg = new THREE.Group();
    sdg.position.set(880, 0, -215);
    const sdPlinth = new THREE.Mesh(new THREE.CylinderGeometry(14, 14.5, 0.6, 24), trimStoneMat);
    sdPlinth.position.y = 0.3;
    sdg.add(sdPlinth);
    addChhatriCupola(sdg, 0, 0.6, 0, 2.8, sandstoneMat, stuccoMat);
    const sdSign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 1.3),
      new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Sadul Ganj & Public Park', 'Heritage Chowk, Bikaner') })
    );
    sdSign.position.set(0, 4.5, 11.2);
    sdg.add(sdSign);
    scene.add(sdg);
    addBoxCollider(colliders, 880, -215, 7, 7);

    // D) Karni Nagar Bhujia & Mithai Udyog Mandi (920, 0, 920)
    const kng = new THREE.Group();
    kng.position.set(940, 0, 930);
    const knWarehouse = new THREE.Mesh(new THREE.BoxGeometry(36, 9, 20), stuccoMat);
    knWarehouse.position.y = 4.5;
    knWarehouse.castShadow = true;
    const knRoof = new THREE.Mesh(
      new THREE.BoxGeometry(37, 0.6, 21),
      new THREE.MeshStandardMaterial({ color: 0xa64628, roughness: 0.78 })
    );
    knRoof.position.y = 9.3;
    const siloMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd4, metalness: 0.68, roughness: 0.3 });
    for (const sx of [-13, -6]) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 12.5, 16), siloMat);
      silo.position.set(sx, 6.25, -13);
      kng.add(silo);
    }
    const knSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.6),
      new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Karni Nagar Bhujia Mandi', 'Bikaner Namkeen Udyog') })
    );
    knSign.position.set(0, 6.2, -10.2);
    knSign.rotation.y = Math.PI;
    kng.add(knWarehouse, knRoof, knSign);
    scene.add(kng);
    addBoxCollider(colliders, 940, 930, 36, 22);

    // E) Outer 2 km Highway Gates spanning clear above roads without blocking lanes!
    const addHighwayGate = (gx: number, gz: number, rotY: number, title: string, sub: string) => {
      const gg = new THREE.Group();
      gg.position.set(gx, 0, gz);
      gg.rotation.y = rotY;
      for (const px of [-7.5, 7.5]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9.2, 3.2), sandstoneMat);
        pier.position.set(px, 4.6, 0);
        pier.castShadow = true;
        gg.add(pier);
        addBoxCollider(
          colliders,
          gx + px * Math.cos(rotY),
          gz - px * Math.sin(rotY),
          2.6,
          3.2,
          rotY
        );
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(18.2, 2.4, 3.4), sandstoneMat);
      beam.position.set(0, 9.8, 0);
      gg.add(beam);
      addChhatriCupola(gg, -5.5, 11.0, 0, 1.0, sandstoneMat, stuccoMat);
      addChhatriCupola(gg, 5.5, 11.0, 0, 1.0, sandstoneMat, stuccoMat);
      const gs = new THREE.Mesh(
        new THREE.PlaneGeometry(6.4, 1.4),
        new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture(title, sub) })
      );
      gs.position.set(0, 9.8, 1.78);
      const gsB = gs.clone();
      gsB.rotation.y = Math.PI;
      gsB.position.z = -1.78;
      gg.add(gs, gsB);
      scene.add(gg);
    };
    addHighwayGate(0, 1450, 0, 'Ganga Shahar Dwar', 'Dakshin Bikaner 2 km Marg');
    addHighwayGate(-1450, -4, Math.PI * 0.5, 'Gajner Highway Dwar', 'Paschim Bikaner Seema');

    // F) Batched InstancedMesh 2 km City Havelis, Trees, Lamp Poles & Perimeter Milestones
    const hBodyMats: THREE.Matrix4[] = [];
    const hRoofMats: THREE.Matrix4[] = [];
    const hWinMats: THREE.Matrix4[] = [];
    const treeTrunkMats: THREE.Matrix4[] = [];
    const treeCrownMats: THREE.Matrix4[] = [];
    const pillarMats: THREE.Matrix4[] = [];

    let seed = 20261210;
    const nextRnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const hitsRoad = (x: number, z: number, pad: number) => {
      if (Math.abs(x) < 12 + pad) return true;
      if (Math.abs(z + 4) < 12 + pad) return true;
      if (Math.abs(z + 161) < 14 + pad && x > -320 && x < 920) return true;
      if (Math.abs(x - 160) < 12 + pad && z > -172 && z < 8) return true;
      if (Math.abs(Math.abs(x) - 340) < 12 + pad && Math.abs(z) < 355) return true;
      if (Math.abs(Math.abs(z) - 340) < 12 + pad && Math.abs(x) < 355) return true;
      if (Math.abs(Math.abs(x) - 880) < 14 + pad && Math.abs(z) < 895) return true;
      if (Math.abs(Math.abs(z) - 880) < 14 + pad && Math.abs(x) < 895) return true;
      if (Math.abs(Math.abs(x) - 1350) < 15 + pad && Math.abs(z) < 1365) return true;
      if (Math.abs(Math.abs(z) - 1350) < 15 + pad && Math.abs(x) < 1365) return true;
      if (Math.abs(Math.hypot(x, z) - 1926) < 15 + pad) return true;
      if (distToGisRoads(x, z, BIKANER_GIS_ROADS) < pad + 5.5) return true;
      return false;
    };

    const hitsLandmark = (x: number, z: number) => {
      if (Math.abs(x) < 96 && Math.abs(z) < 96) return true; // Keep Kote Gate starter market clean
      if (x >= 114 && x <= 333 && z >= -333 && z <= -165) return true; // Expanded historic Junagarh Fort & moat glacis
      if (isPointInGisPolygon(x, z, SOORSAGAR_LAKE_POLYGON, 24)) return true; // Soorsagar Lake + ghat promenade
      if (isPointInGisPolygon(x, z, GOAL_PARK_POLYGON, 16)) return true; // Goal Park OSM footprint
      if (isPointInGisPolygon(x, z, PUBLIC_PARK_RESERVOIR_POLYGON, 24)) return true; // Public Park reservoir
      if (isPointExcludedByRealGisZones(x, z)) return true; // Collectorate, Kuchilpura, Hanuman Hatha, Rathkhana, Minerva, Museums
      if (Math.hypot(x + 760, z + 28) < 48) return true; // Bikaner Junction
      if (Math.hypot(x + 280, z + 906) < 36) return true; // Laxminath Mandir
      if (Math.hypot(x - 880, z + 215) < 34) return true; // Sadul Ganj Park
      if (Math.hypot(x - 940, z - 930) < 46) return true; // Karni Nagar Mandi
      return false;
    };

    const qId = new THREE.Quaternion();
    const tmpMat = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();

    for (let gx = -1750; gx <= 1750; gx += 76) {
      for (let gz = -1750; gz <= 1750; gz += 76) {
        if (Math.hypot(gx, gz) > 1860) continue;
        // Up to 2 buildings + 2 trees per outer city block
        for (let bi = 0; bi < 2; bi++) {
          const bx = gx + (nextRnd() - 0.5) * 44;
          const bz = gz + (nextRnd() - 0.5) * 44;
          const rDist = Math.hypot(bx, bz);
          if (rDist > 1840) continue;
          const densityCutoff = rDist < 650 ? 0.92 : rDist < 1250 ? 0.72 : 0.48;
          if (nextRnd() > densityCutoff) continue;
          const w = 10 + nextRnd() * 11;
          const d = 9 + nextRnd() * 9;
          const h = 6.5 + nextRnd() * (rDist < 700 ? 7.5 : 5.0);
          if (hitsRoad(bx, bz, Math.max(w, d) * 0.65) || hitsLandmark(bx, bz)) continue;

          const yaw = Math.floor(nextRnd() * 4) * (Math.PI * 0.5);
          tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
          tmpMat.compose(new THREE.Vector3(bx, h * 0.5, bz), tmpQuat, new THREE.Vector3(w, h, d));
          hBodyMats.push(tmpMat.clone());

          tmpMat.compose(
            new THREE.Vector3(bx, h + 0.35, bz),
            tmpQuat,
            new THREE.Vector3(w + 0.7, 0.7, d + 0.7)
          );
          hRoofMats.push(tmpMat.clone());

          tmpMat.compose(
            new THREE.Vector3(bx, h * 0.62, bz),
            tmpQuat,
            new THREE.Vector3(w + 0.14, h * 0.2, d + 0.14)
          );
          hWinMats.push(tmpMat.clone());

          addBoxCollider(colliders, bx, bz, w, d, yaw);
        }

        // Roadside & Mohalla trees
        for (let ti = 0; ti < 2; ti++) {
          const tx = gx + (nextRnd() - 0.5) * 58;
          const tz = gz + (nextRnd() - 0.5) * 58;
          if (Math.hypot(tx, tz) > 1920) continue;
          if (hitsRoad(tx, tz, 4.5) || hitsLandmark(tx, tz)) continue;
          const sc = 0.85 + nextRnd() * 0.65;
          tmpScale.set(sc, sc, sc);
          tmpMat.compose(new THREE.Vector3(tx, 1.55 * sc, tz), qId, tmpScale);
          treeTrunkMats.push(tmpMat.clone());
          tmpScale.set(sc * 1.15, sc * 0.9, sc * 1.15);
          tmpMat.compose(new THREE.Vector3(tx, 3.85 * sc, tz), qId, tmpScale);
          treeCrownMats.push(tmpMat.clone());
        }
      }
    }

    // 48 Sandstone Boundary Milestone Pillars marking the 2.0 km Radius Perimeter
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const px = Math.cos(a) * 1988;
      const pz = Math.sin(a) * 1988;
      tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      tmpMat.compose(new THREE.Vector3(px, 2.4, pz), tmpQuat, new THREE.Vector3(1.8, 4.8, 1.8));
      pillarMats.push(tmpMat.clone());
    }

    const pushBatch = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      mats: THREE.Matrix4[],
      cast = true
    ) => {
      if (mats.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      im.castShadow = cast;
      im.receiveShadow = true;
      mats.forEach((m, idx) => im.setMatrixAt(idx, m));
      im.instanceMatrix.needsUpdate = true;
      scene.add(im);
    };

    pushBatch(new THREE.BoxGeometry(1, 1, 1), sandstoneMat, hBodyMats, true);
    pushBatch(new THREE.BoxGeometry(1, 1, 1), trimStoneMat, hRoofMats, false);
    pushBatch(new THREE.BoxGeometry(1, 1, 1), lmGlowMat, hWinMats, false);
    pushBatch(
      new THREE.CylinderGeometry(0.22, 0.34, 3.1, 7),
      new THREE.MeshStandardMaterial({ color: 0x523723, roughness: 0.9 }),
      treeTrunkMats,
      false
    );
    pushBatch(
      new THREE.DodecahedronGeometry(1.55, 1),
      new THREE.MeshStandardMaterial({ color: 0x456f30, roughness: 0.85 }),
      treeCrownMats,
      true
    );
    pushBatch(new THREE.BoxGeometry(1, 1, 1), trimStoneMat, pillarMats, false);
  }

  // Helper to transform local shop coords to world coords
  const makeToWorld = (sx: number, sz: number, rotY: number) => {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    return (lx: number, lz: number) =>
      new THREE.Vector3(sx + lx * cos + lz * sin, 0, sz - lx * sin + lz * cos);
  };

  // 7. Starter Job Shop (Bhanwarji's Open-front Bikaneri Dhaba Pavilion) at (-11, 0, 11)
  const jobStall = save.shops.find((s) => s.isJobStall)!;
  {
    const g = new THREE.Group();
    g.position.set(jobStall.x, 0, jobStall.z);
    g.rotation.y = jobStall.rotY;

    const W = 8.4;
    const D = 7.4;
    const H = 3.7;

    // Platform floor + stone plinth step
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.08, D + 0.3), trimStoneMat);
    plinth.position.y = 0.04;
    plinth.receiveShadow = true;
    g.add(plinth);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.14, D),
      new THREE.MeshStandardMaterial({ color: 0xc9a37a, roughness: 0.68, map: paveMap })
    );
    floor.position.y = 0.08;
    floor.receiveShadow = true;
    g.add(floor);

    // Carved sandstone back wall + ornamental niche & wainscot band
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.36), sandstoneMat);
    backWall.position.set(0, H * 0.5, -D * 0.5 + 0.18);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.2, 0.42), trimStoneMat);
    backTrim.position.set(0, 1.35, -D * 0.5 + 0.18);
    g.add(backTrim);

    // Four carved sandstone pillars with stepped bases & capitals
    for (const [px, pz] of [
      [-W * 0.48, D * 0.45],
      [W * 0.48, D * 0.45],
      [-W * 0.48, -D * 0.45],
      [W * 0.48, -D * 0.45],
    ]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.46), trimStoneMat);
      base.position.set(px, 0.25, pz);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, H, 0.32), sandstoneMat);
      pillar.position.set(px, H * 0.5, pz);
      pillar.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.5), trimStoneMat);
      cap.position.set(px, H - 0.1, pz);
      g.add(base, pillar, cap);
    }

    // Sloped Rajasthani roof + Terracotta fascia valence + Kangura top accents
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.55, 0.26, D + 0.55),
      new THREE.MeshStandardMaterial({ color: 0x9c3b1c, roughness: 0.76 })
    );
    roof.position.set(0, H + 0.13, 0);
    roof.castShadow = true;
    g.add(roof);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, 0.14, D + 0.7), trimStoneMat);
    cornice.position.set(0, H + 0.28, 0);
    g.add(cornice);

    // Scalloped saffron-and-crimson awning fringe along front
    const frontValence = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.4, 0.28, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xc94a1f, roughness: 0.82 })
    );
    frontValence.position.set(0, H - 0.1, D * 0.5 + 0.24);
    g.add(frontValence);

    // Festive Marigold Garland & Festoon String Bulbs across stall entrance
    const toran = createMarigoldGarland(W - 0.8, 0.36, 17);
    toran.position.set(0, H - 0.26, D * 0.5 + 0.25);
    g.add(toran);
    lodDetails.push(toran);

    const festoon = createFestoonString(W - 0.5, 9, env);
    festoon.position.set(0, H - 0.12, D * 0.5 + 0.3);
    g.add(festoon);
    lodDetails.push(festoon);

    addCeilingFan(g, H);

    // Classic Food Cart placed as the iconic front display counter
    const cart = foodCartTpl.clone(true);
    cart.position.set(-1.1, 0.14, -0.7);
    g.add(cart);

    // Fixtures: Storage, Prep, Kadhai, Tea Stove, Tray, Dirty Spots
    const fixtures = buildKitchenFixtures(g);

    // Matka water stand & wooden A-frame menu board beside front left pillar
    const stallTw = makeToWorld(jobStall.x, jobStall.z, jobStall.rotY);
    addMatkaStand(g, -3.55, 0.14, 2.75);
    matkaPositions.push(stallTw(-3.55, 2.75));
    physics?.registerShopPlatform(jobStall.x, jobStall.z, W, D, 0.14, jobStall.rotY);
    const menuGroup = new THREE.Group();
    menuGroup.position.set(-3.45, 0.14, 4.05);
    menuGroup.rotation.y = 0.24;
    const legMat = new THREE.MeshStandardMaterial({ color: 0x54301a, roughness: 0.78 });
    for (const lx of [-0.46, 0.46]) {
      const legF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 0.06), legMat);
      legF.position.set(lx, 0.55, 0.06);
      legF.rotation.x = -0.14;
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 0.06), legMat);
      legB.position.set(lx, 0.55, -0.14);
      legB.rotation.x = 0.18;
      menuGroup.add(legF, legB);
    }
    const menuBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.56, 0.06),
      new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Taaza Nashta', 'Kachori ₹20 • Samosa ₹18 • Chai ₹12', '#261812', '#e0a44e') })
    );
    menuBoard.position.set(0, 0.84, 0.03);
    menuBoard.rotation.x = -0.12;
    menuGroup.add(menuBoard);
    g.add(menuGroup);

    // Customer Seating (2 Bikaneri tables + benches on front right)
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x7d4826, roughness: 0.68 });
    const runnerMat = new THREE.MeshStandardMaterial({ color: 0xc95226, roughness: 0.78 });
    for (const [tx, tz] of [
      [2.4, 0.9],
      [2.4, 2.3],
    ]) {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.8), benchMat);
      tbl.position.set(tx, 0.72, tz);
      tbl.castShadow = true;
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.015, 0.82), runnerMat);
      runner.position.set(tx, 0.768, tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 8), benchMat);
      leg.position.set(tx, 0.36, tz);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.38), benchMat);
      seat.position.set(tx, 0.44, tz + 0.62);
      seat.castShadow = true;
      g.add(tbl, runner, leg, seat);
    }

    const stallSign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 1.28),
      new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture(jobStall.name, 'Kachori • Samosa • Bhujia • Chai') })
    );
    stallSign.position.set(0, H + 0.95, D * 0.5 + 0.14);
    g.add(stallSign);

    const stallBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffe4a0, emissive: 0xffaa33, emissiveIntensity: 1.5 })
    );
    stallBulb.position.set(0, H - 0.3, 0);
    g.add(stallBulb);
    const stallLight = new THREE.PointLight(0xffb44c, 16, 18);
    stallLight.position.set(0, H - 0.4, 0);
    g.add(stallLight);
    env.registerNightLight(stallLight, stallBulb, 16);

    scene.add(g);

    const tw = makeToWorld(jobStall.x, jobStall.z, jobStall.rotY);
    const addLocalCol = (lx: number, lz: number, sx: number, sz: number) => {
      const wp = tw(lx, lz);
      addBoxCollider(colliders, wp.x, wp.z, sx, sz, jobStall.rotY);
    };
    addLocalCol(0, -D * 0.5 + 0.2, W, 0.5);
    addLocalCol(-1.1, -0.7, 2.3, 0.9);
    addLocalCol(-0.5, -2.6, 6.2, 0.7);

    const stations: ShopStations = {
      storagePos: tw(-3.0, -1.7),
      prepPos: tw(-1.2, -1.7),
      kadhaiPos: tw(0.5, -1.7),
      teaPos: tw(2.0, -1.7),
      counterPos: tw(-1.1, -0.05),
      cleanPos: tw(0.35, -0.55),
      doorEntryPos: tw(-0.8, 3.6),
      streetSpawnPos: tw(1.5, 8.5),
      kadhaiTipPos: tw(0.5, -2.6).add(new THREE.Vector3(0, 1.15, 0)),
      teaTipPos: tw(1.82, -2.6).add(new THREE.Vector3(0, 1.16, 0)),
      queueSlots: [tw(-1.1, 0.3), tw(-1.9, 1.1), tw(-0.3, 1.1), tw(-1.1, 2.0)],
      seatSlots: [
        { pos: tw(2.4, 1.52), lookAt: tw(2.4, 0.9), occupiedBy: null },
        { pos: tw(2.4, 2.92), lookAt: tw(2.4, 2.3), occupiedBy: null },
      ],
    };

    const dummyGroup = new THREE.Group();
    shopVisuals.set(jobStall.id, {
      shopId: jobStall.id,
      group: g,
      stations,
      laptopGroup: dummyGroup,
      equipUpgradeGroup: dummyGroup,
      interiorUpgradeGroup: dummyGroup,
      bannerMesh: new THREE.Mesh(),
      signMesh: stallSign,
      ...fixtures,
    });
  }

  const employerPos = new THREE.Vector3(jobStall.x + 3.2, 0, jobStall.z - 0.2);

  // 8. Build Purchasable & Competitor Shops (Rajasthani Heritage Facades)
  const buildShopStructure = (
    x: number,
    z: number,
    rotY: number,
    title: string,
    subtitle: string,
    isCompetitor: boolean,
    shopData?: ShopData
  ) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const W = 8.4;
    const D = 7.4;
    const H = 4.35;

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.14, D),
      new THREE.MeshStandardMaterial({ color: 0xc9a37a, roughness: 0.68, map: paveMap })
    );
    floor.position.y = 0.07;
    floor.receiveShadow = true;
    g.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.35), sandstoneMat);
    backWall.position.set(0, H * 0.5, -D * 0.5 + 0.17);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    for (const sx of [-W * 0.5 + 0.17, W * 0.5 - 0.17]) {
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.35, H, D), stuccoMat);
      sideW.position.set(sx, H * 0.5, 0);
      sideW.castShadow = true;
      sideW.receiveShadow = true;
      g.add(sideW);
    }

    for (const fx of [-3.0, 3.0]) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(2.4, H, 0.35), sandstoneMat);
      fw.position.set(fx, H * 0.5, D * 0.5 - 0.17);
      fw.castShadow = true;
      fw.receiveShadow = true;
      g.add(fw);

      // Carved jharokha display niche on left & right facade panels
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.55, 0.22), trimStoneMat);
      frame.position.set(fx, 2.05, D * 0.5 + 0.02);
      const winGlassMat = new THREE.MeshStandardMaterial({
        color: 0xffd79e,
        emissive: 0xffa640,
        emissiveIntensity: 0.1,
        roughness: 0.2,
      });
      env.registerNightEmissive(winGlassMat, 1.5);
      const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.2, 0.24), winGlassMat);
      winPane.position.set(fx, 2.05, D * 0.5 + 0.04);
      g.add(frame, winPane);
    }

    // Carved entrance arch lintel & side pilasters
    for (const px of [-1.85, 1.85]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 0.45), trimStoneMat);
      jamb.position.set(px, 1.7, D * 0.5 - 0.1);
      g.add(jamb);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.42, 0.48), trimStoneMat);
    lintel.position.set(0, 3.55, D * 0.5 - 0.05);
    g.add(lintel);

    // Roof & Parapet Kangura battlements
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.65, 0.42, D + 0.65), sandstoneMat);
    roof.position.set(0, H + 0.2, 0);
    roof.castShadow = true;
    g.add(roof);

    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.78, 0.16, D + 0.78), trimStoneMat);
    roofTrim.position.set(0, H + 0.44, 0);
    g.add(roofTrim);

    for (let kx = -W * 0.44; kx <= W * 0.44; kx += 0.95) {
      const kangura = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.24), trimStoneMat);
      kangura.position.set(kx, H + 0.7, D * 0.5 + 0.2);
      g.add(kangura);
    }

    // Heritage fabric awning + scalloped trim
    const awningColor = isCompetitor ? 0x265d78 : 0xb8401e;
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.25, 0.12, 1.65),
      new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.78 })
    );
    awning.position.set(0, 3.15, D * 0.5 + 0.72);
    awning.rotation.x = 0.2;
    awning.castShadow = true;
    g.add(awning);

    const awningFringe = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.26, 0.18, 0.08),
      new THREE.MeshStandardMaterial({ color: isCompetitor ? 0xe0b74f : 0xf0b243, roughness: 0.7 })
    );
    awningFringe.position.set(0, 2.94, D * 0.5 + 1.48);
    g.add(awningFringe);

    const festoon = createFestoonString(W - 0.6, 8, env);
    festoon.position.set(0, 2.86, D * 0.5 + 1.45);
    g.add(festoon);
    lodDetails.push(festoon);

    addCeilingFan(g, H);

    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.38),
      new THREE.MeshBasicMaterial({
        map: makeMarwariSignTexture(title, subtitle, isCompetitor ? '#1b384a' : '#6b2210'),
      })
    );
    signMesh.position.set(0, 4.3, D * 0.5 + 0.3);
    g.add(signMesh);

    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.96, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.55 })
    );
    counter.position.set(-1.1, 0.55, -0.7);
    counter.castShadow = true;
    g.add(counter);

    const glassTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.45, 0.6),
      new THREE.MeshStandardMaterial({
        color: 0xaad8e6,
        transparent: true,
        opacity: 0.36,
        roughness: 0.06,
        envMapIntensity: 1.5,
      })
    );
    glassTop.position.set(-1.7, 1.25, -0.7);
    g.add(glassTop);

    const benchMat = new THREE.MeshStandardMaterial({ color: 0x7d4826, roughness: 0.68 });
    for (const [tx, tz] of [
      [2.2, 0.9],
      [2.2, 2.2],
    ]) {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.72), benchMat);
      tbl.position.set(tx, 0.72, tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 8), benchMat);
      leg.position.set(tx, 0.36, tz);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.34), benchMat);
      seat.position.set(tx, 0.44, tz + 0.56);
      g.add(tbl, leg, seat);
    }

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff0c2, emissive: 0xffba52, emissiveIntensity: 1.0 })
    );
    bulb.position.set(0, H - 0.35, 0);
    g.add(bulb);
    const pLight = new THREE.PointLight(0xffcb78, 12, 16);
    pLight.position.set(0, H - 0.5, 0);
    g.add(pLight);
    env.registerNightLight(pLight, bulb, 12);

    scene.add(g);

    const tw = makeToWorld(x, z, rotY);
    const addLocalCol = (lx: number, lz: number, sx: number, sz: number) => {
      const wp = tw(lx, lz);
      addBoxCollider(colliders, wp.x, wp.z, sx, sz, rotY);
    };
    addLocalCol(0, -D * 0.5 + 0.17, W, 0.45);
    addLocalCol(-W * 0.5 + 0.17, 0, 0.45, D);
    addLocalCol(W * 0.5 - 0.17, 0, 0.45, D);
    addLocalCol(-3.0, D * 0.5 - 0.17, 2.4, 0.45);
    addLocalCol(3.0, D * 0.5 - 0.17, 2.4, 0.45);

    if (shopData) {
      physics?.registerShopPlatform(x, z, W, D, 0.14, rotY);
      addLocalCol(-1.1, -0.7, 3.0, 0.75);
      addLocalCol(-0.5, -2.6, 6.2, 0.7);

      // Physical hinged entrance door (starts open so customers walk in smoothly, toggleable with [E])
      const hingeWorld = tw(-0.68, D * 0.5 - 0.17);
      hingeWorld.y = 0.14;
      addBuildingDoor(
        `door_${shopData.id}`,
        `${shopData.name} Ka Door`,
        hingeWorld,
        rotY,
        rotY - Math.PI * 0.48,
        true
      );

      addMatkaStand(g, 3.55, 0.14, 2.65);
      matkaPositions.push(tw(3.55, 2.65));

      const fixtures = buildKitchenFixtures(g);

      const laptopGroup = laptopDeskTpl.clone(true);
      laptopGroup.position.set(3.15, 0.14, -1.45);
      laptopGroup.rotation.y = -Math.PI * 0.5;
      laptopGroup.visible = shopData.owned;
      g.add(laptopGroup);

      const equipUpgradeGroup = new THREE.Group();
      const fridge = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 1.75, 0.75),
        new THREE.MeshStandardMaterial({ color: 0xdce4ea, metalness: 0.65, roughness: 0.2, envMapIntensity: 1.3 })
      );
      fridge.position.set(3.2, 1.0, -2.7);
      equipUpgradeGroup.add(fridge);
      equipUpgradeGroup.visible = shopData.upgrades.equipmentLevel > 1;
      g.add(equipUpgradeGroup);

      const interiorUpgradeGroup = new THREE.Group();
      for (const tz of [0.9, 2.2]) {
        const cloth = new THREE.Mesh(
          new THREE.BoxGeometry(1.04, 0.03, 0.76),
          new THREE.MeshStandardMaterial({ color: 0xb84a2a, roughness: 0.7 })
        );
        cloth.position.set(2.2, 0.77, tz);
        interiorUpgradeGroup.add(cloth);
      }
      addPottedPlanter(interiorUpgradeGroup, -1.9, 0.14, D * 0.5 + 0.55);
      addPottedPlanter(interiorUpgradeGroup, 1.9, 0.14, D * 0.5 + 0.55);
      interiorUpgradeGroup.visible = shopData.upgrades.interiorLevel > 1;
      g.add(interiorUpgradeGroup);

      const bannerMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 0.9),
        new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Taaza & Swadisht!', 'Khas Offer Jari', '#9c2d19') })
      );
      bannerMesh.position.set(-2.9, 2.15, D * 0.5 + 0.16);
      bannerMesh.visible = shopData.upgrades.marketingLevel > 1;
      g.add(bannerMesh);

      const stations: ShopStations = {
        storagePos: tw(-3.0, -1.7),
        prepPos: tw(-1.2, -1.7),
        kadhaiPos: tw(0.5, -1.7),
        teaPos: tw(2.0, -1.7),
        counterPos: tw(-1.7, 0.1),
        cleanPos: tw(-0.35, -0.65),
        doorEntryPos: tw(0, 4.1),
        streetSpawnPos: tw(0, 7.8),
        kadhaiTipPos: tw(0.5, -2.6).add(new THREE.Vector3(0, 1.15, 0)),
        teaTipPos: tw(1.82, -2.6).add(new THREE.Vector3(0, 1.16, 0)),
        queueSlots: [tw(-1.1, 0.4), tw(-1.8, 1.3), tw(-0.4, 1.3), tw(-1.1, 2.2)],
        seatSlots: [
          { pos: tw(2.2, 1.46), lookAt: tw(2.2, 0.9), occupiedBy: null },
          { pos: tw(2.2, 2.76), lookAt: tw(2.2, 2.2), occupiedBy: null },
        ],
      };

      shopVisuals.set(shopData.id, {
        shopId: shopData.id,
        group: g,
        stations,
        laptopGroup,
        equipUpgradeGroup,
        interiorUpgradeGroup,
        bannerMesh,
        signMesh,
        ...fixtures,
      });
    }
  };

  for (const s of save.shops) {
    if (s.isJobStall) continue;
    const sub = s.owned ? 'Apna Dhandha • Open Hai' : `Keemat: ₹${s.price.toLocaleString('en-IN')}`;
    buildShopStructure(s.x, s.z, s.rotY, s.name, sub, false, s);
  }

  for (const c of save.competitors) {
    buildShopStructure(c.x, c.z, c.rotY, c.name, 'Competitor Vyapar', true);
  }

  // 9. Purchasable Houses (Verandah pillars, chhajja roof trim, warm windows, interior rug)
  for (const h of save.houses) {
    const hg = new THREE.Group();
    hg.position.set(h.x, 0, h.z);

    const W = 9.5;
    const D = 8.4;
    const H = 4.45;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.16, D),
      new THREE.MeshStandardMaterial({ color: 0xd9c2a3, roughness: 0.65 })
    );
    floor.position.y = 0.08;
    floor.receiveShadow = true;
    hg.add(floor);

    const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.35), sandstoneMat);
    back.position.set(0, H * 0.5, D * 0.5 - 0.17);
    back.castShadow = true;
    hg.add(back);

    for (const sx of [-W * 0.5 + 0.17, W * 0.5 - 0.17]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.35, H, D), stuccoMat);
      sw.position.set(sx, H * 0.5, 0);
      sw.castShadow = true;
      hg.add(sw);
    }
    for (const fx of [-3.2, 3.2]) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(3.1, H, 0.35), sandstoneMat);
      fw.position.set(fx, H * 0.5, -D * 0.5 + 0.17);
      fw.castShadow = true;
      hg.add(fw);

      const hWinMat = new THREE.MeshStandardMaterial({
        color: 0xffe2a8,
        emissive: 0xffaa42,
        emissiveIntensity: 0.1,
        roughness: 0.25,
      });
      env.registerNightEmissive(hWinMat, 1.4);
      const hWin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.42), hWinMat);
      hWin.position.set(fx, 2.2, -D * 0.5 + 0.17);
      hg.add(hWin);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.65, 0.4, D + 0.65), sandstoneMat);
    roof.position.set(0, H + 0.2, 0);
    roof.castShadow = true;
    hg.add(roof);

    const houseTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.15, D + 0.8), trimStoneMat);
    houseTrim.position.set(0, H + 0.44, 0);
    hg.add(houseTrim);

    addChhatriCupola(hg, 0, H + 0.48, 0, 0.72, sandstoneMat, stuccoMat);
    addPottedPlanter(hg, -2.1, 0.16, -D * 0.5 - 0.5);
    addPottedPlanter(hg, 2.1, 0.16, -D * 0.5 - 0.5);

    // Rajasthani woven rug inside room
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.03, 2.8),
      new THREE.MeshStandardMaterial({ color: 0xa33422, roughness: 0.92 })
    );
    rug.position.set(0, 0.175, 0.6);
    hg.add(rug);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.2),
      new THREE.MeshBasicMaterial({
        map: makeMarwariSignTexture(
          h.name,
          h.owned ? 'Mhara Ghar • Aaram Ghar' : `Keemat: ₹${h.price.toLocaleString('en-IN')}`,
          '#3a2a1d'
        ),
      })
    );
    sign.position.set(0, 3.85, -D * 0.5 - 0.08);
    sign.rotation.y = Math.PI;
    hg.add(sign);

    const bed = bedTpl.clone(true);
    bed.position.set(-2.3, 0.16, 1.8);
    hg.add(bed);

    const wardrobe = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.2, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x5c3318, roughness: 0.55 })
    );
    wardrobe.position.set(2.5, 1.25, 2.3);
    wardrobe.castShadow = true;
    hg.add(wardrobe);

    const lampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffe9b5, emissive: 0xffb347, emissiveIntensity: 1.2 })
    );
    lampBulb.position.set(0, H - 0.35, 0);
    hg.add(lampBulb);
    const hLight = new THREE.PointLight(0xffca7a, 14, 15);
    hLight.position.set(0, H - 0.45, 0);
    hg.add(hLight);
    env.registerNightLight(hLight, lampBulb, 14);

    scene.add(hg);

    physics?.registerShopPlatform(h.x, h.z, W, D, 0.16, 0);
    addBuildingDoor(
      `door_${h.id}`,
      `${h.name} Ka Door`,
      new THREE.Vector3(h.x - 0.68, 0.16, h.z - D * 0.5 + 0.17),
      0,
      Math.PI * 0.48,
      false
    );

    addBoxCollider(colliders, h.x, h.z + D * 0.5 - 0.17, W, 0.45);
    addBoxCollider(colliders, h.x - W * 0.5 + 0.17, h.z, 0.45, D);
    addBoxCollider(colliders, h.x + W * 0.5 - 0.17, h.z, 0.45, D);
    addBoxCollider(colliders, h.x - 3.2, h.z - D * 0.5 + 0.17, 3.1, 0.45);
    addBoxCollider(colliders, h.x + 3.2, h.z - D * 0.5 + 0.17, 3.1, 0.45);

    houseDoorPositions.set(h.id, new THREE.Vector3(h.x, 0, h.z - D * 0.5 - 1.2));
    bedPositions.set(h.id, new THREE.Vector3(h.x - 2.3, 0, h.z + 1.8));
    wardrobePositions.set(h.id, new THREE.Vector3(h.x + 2.5, 0, h.z + 2.3));
  }

  // 10. Exercise Akhara (Sandstone coping, Mudgar clubs & Saffron Pennant)
  const akharaGroup = new THREE.Group();
  akharaGroup.position.set(14, 0, -14);
  const akharaBase = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.95, 0.28, 20), sandstoneMat);
  akharaBase.position.y = 0.14;
  akharaBase.receiveShadow = true;
  akharaGroup.add(akharaBase);
  const mudRing = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.15, 0.08, 20),
    new THREE.MeshStandardMaterial({ color: 0x915331, roughness: 0.96 })
  );
  mudRing.position.y = 0.29;
  mudRing.receiveShadow = true;
  akharaGroup.add(mudRing);
  const akharaSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 0.8),
    new THREE.MeshBasicMaterial({ map: makeMarwariSignTexture('Vyayam Akhara', 'Taaqat & Dam Badhao', '#422817') })
  );
  akharaSign.position.set(0, 1.9, -2.5);
  akharaGroup.add(akharaSign);

  // Saffron dhwaja flag & wooden mugdar mace pair
  const flagPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.05, 3.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x6e4324, roughness: 0.85 })
  );
  flagPole.position.set(-2.2, 1.8, -2.1);
  const flagCloth = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 0.95, 3),
    new THREE.MeshStandardMaterial({ color: 0xf46e16, roughness: 0.72 })
  );
  flagCloth.rotation.z = -Math.PI * 0.5;
  flagCloth.position.set(-1.72, 3.35, -2.1);
  akharaGroup.add(flagPole, flagCloth);

  for (const mx of [1.85, 2.15]) {
    const club = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.14, 0.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x5c341a, roughness: 0.75 })
    );
    club.position.set(mx, 0.65, -1.8);
    club.rotation.z = 0.15;
    akharaGroup.add(club);
  }
  scene.add(akharaGroup);
  physics?.registerShopPlatform(14, -14, 4.8, 4.8, 0.28, 0);
  addBoxCollider(colliders, 14, -14 - 2.45, 3.2, 0.45);
  addBoxCollider(colliders, 14 - 2.15, -14 - 2.1, 0.75, 0.75);
  const exercisePos = new THREE.Vector3(14, 0, -14);

  // 11. Vehicles (with contact shadows + unified +Z forward orientation + front-wheel steering)
  const modelForType: Record<VehicleType, THREE.Group> = {
    scooter: scooterTpl,
    auto: autoTpl,
    sedan: sedanTpl,
    fortuner: fortunerTpl,
    thar: tharTpl,
    camper: camperTpl,
  };
  for (const v of save.vehicles) {
    const vInner = modelForType[v.type].clone(true);
    vInner.traverse((o: THREE.Object3D) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        if (m.material instanceof THREE.MeshStandardMaterial) {
          m.material = m.material.clone();
        }
      }
    });
    tuneHeroModelMaterials(vInner, env);

    const isLegacyNegZ = v.type === 'scooter' || v.type === 'auto' || v.type === 'sedan';
    if (isLegacyNegZ) {
      vInner.rotation.y = Math.PI;
    }

    const vRoot = new THREE.Group();
    vRoot.add(vInner);
    const shadowSize =
      v.type === 'fortuner' || v.type === 'camper'
        ? [2.35, 4.9]
        : v.type === 'thar'
        ? [2.15, 4.1]
        : v.type === 'sedan'
        ? [2.2, 4.3]
        : v.type === 'auto'
        ? [1.7, 2.8]
        : [0.95, 1.85];
    vRoot.add(createContactShadow(shadowSize[0], shadowSize[1], 0.55));
    vRoot.position.set(v.x, 0, v.z);
    vRoot.rotation.y = v.rotY;
    scene.add(vRoot);

    const wheels: THREE.Object3D[] = [];
    const frontWheels: THREE.Object3D[] = [];
    let steerPivot: THREE.Object3D | null = null;
    vInner.traverse((o: THREE.Object3D) => {
      if (o.name.includes('Wheel') && o.name.includes('Pivot')) {
        wheels.push(o);
        if (v.type !== 'scooter' && /^Wheel(Front|FL|FR)Pivot$/.test(o.name)) {
          frontWheels.push(o);
        }
      }
      if (o.name === 'SteerPivot') steerPivot = o;
    });

    vehicleInstances.set(v.id, {
      data: v,
      root: vRoot,
      wheels,
      frontWheels,
      steerPivot,
      speed: 0,
      steerAngle: 0,
      wheelSpinSign: isLegacyNegZ ? -1 : 1,
    });
  }

  // 12. Heritage Rajasthani Cast-Iron Streetlights, Neem/Palm Trees & Multi-Story Havelis
  const ironPoleMat = new THREE.MeshStandardMaterial({
    color: 0x222629,
    metalness: 0.72,
    roughness: 0.34,
    envMapIntensity: 1.0,
  });
  const brassCapMat = new THREE.MeshStandardMaterial({
    color: 0xd9a13c,
    metalness: 0.85,
    roughness: 0.25,
  });
  const addStreetlight = (x: number, z: number) => {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.65, 10), ironPoleMat);
    plinth.position.y = 0.325;
    plinth.castShadow = true;
    lamp.add(plinth);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 4.15, 10), ironPoleMat);
    pole.position.y = 2.65;
    pole.castShadow = true;
    lamp.add(pole);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), brassCapMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = 4.65;
    lamp.add(collar);

    const cageCap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.24, 6), brassCapMat);
    cageCap.position.y = 5.08;
    lamp.add(cageCap);

    const bulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.11, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: 0xffefc2, emissive: 0xffaf42, emissiveIntensity: 0.15 })
    );
    bulb.position.y = 4.82;
    lamp.add(bulb);

    const pl = new THREE.PointLight(0xffb857, 0, 20);
    pl.position.set(0, 4.6, 0);
    lamp.add(pl);
    env.registerNightLight(pl, bulb, 18);

    scene.add(lamp);
    addBoxCollider(colliders, x, z, 0.52, 0.52);
  };

  for (const [lx, lz] of [
    [-6.2, 16],
    [6.2, 16],
    [-6.2, -14],
    [6.2, -14],
    [-28, -9],
    [28, -9],
    [-50, 2],
    [50, 2],
    [-26, 37],
    [26, 37],
    [-5.8, -34],
    [5.8, 34],
  ]) {
    addStreetlight(lx, lz);
  }

  // Sculpted Neem & Date Palm trees with sandstone thala curbs
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x523723, roughness: 0.9 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x416b2d, roughness: 0.82 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x537f38, roughness: 0.84 });
  const addTree = (x: number, z: number, palm = false) => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);

    const thala = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.88, 0.24, 12), trimStoneMat);
    thala.position.y = 0.12;
    thala.receiveShadow = true;
    t.add(thala);

    if (palm) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 4.8, 8), trunkMat);
      trunk.position.y = 2.4;
      trunk.rotation.z = 0.05;
      trunk.castShadow = true;
      t.add(trunk);
      for (let i = 0; i < 7; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 5), i % 2 === 0 ? leafMatA : leafMatB);
        frond.rotation.z = Math.PI * 0.62;
        frond.rotation.y = (i / 7) * Math.PI * 2;
        frond.position.set(Math.cos((i / 7) * Math.PI * 2) * 0.75, 4.7, -Math.sin((i / 7) * Math.PI * 2) * 0.75);
        frond.castShadow = true;
        t.add(frond);
      }
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 2.9, 9), trunkMat);
      trunk.position.y = 1.45;
      trunk.castShadow = true;
      t.add(trunk);
      for (const [cx, cy, cz, r, mat] of [
        [0, 3.6, 0, 1.45, leafMatA],
        [-0.75, 3.25, 0.45, 1.05, leafMatB],
        [0.75, 3.3, -0.4, 1.1, leafMatB],
        [0.2, 4.25, 0.2, 1.0, leafMatA],
      ] as Array<[number, number, number, number, THREE.Material]>) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
        crown.position.set(cx, cy, cz);
        crown.scale.set(1.15, 0.85, 1.15);
        crown.castShadow = true;
        t.add(crown);
      }
    }
    scene.add(t);
    addBoxCollider(colliders, x, z, 0.8, 0.8);
  };
  for (const [idx, [tx, tz]] of [
    [-16, 26],
    [27, 25],
    [-34, -28],
    [35, 30],
    [-65, 22],
    [66, 22],
    [-66, -34],
    [66, 46],
    [-40, 62],
    [40, 62],
  ].entries()) {
    addTree(tx, tz, idx % 3 === 1);
  }

  // Grand Bikaneri Multi-Story Sandstone Havelis (with Jharokha balconies, Chhatri cupolas, & glowing windows!)
  const addHaveliBlock = (x: number, z: number, w: number, h: number, d: number) => {
    const hg = new THREE.Group();
    hg.position.set(x, 0, z);

    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6), trimStoneMat);
    basePlinth.position.y = 0.25;
    hg.add(basePlinth);

    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sandstoneMat);
    b.position.y = h * 0.5;
    b.castShadow = true;
    b.receiveShadow = true;
    hg.add(b);

    // Horizontal story belt mouldings
    for (const bandY of [h * 0.48, h + 0.16]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.36, d + 0.45), trimStoneMat);
      band.position.y = bandY;
      hg.add(band);
    }

    // Kangura parapet crenellations around front & back eaves
    for (let kx = -w * 0.44; kx <= w * 0.44; kx += 1.45) {
      for (const kz of [-d * 0.5 - 0.05, d * 0.5 + 0.05]) {
        const k = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.28), trimStoneMat);
        k.position.set(kx, h + 0.55, kz);
        hg.add(k);
      }
    }

    // Glowing arched window niches & projecting jharokha balconies on front/back faces
    const winGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe2a3,
      emissive: 0xffa840,
      emissiveIntensity: 0.12,
      roughness: 0.25,
    });
    env.registerNightEmissive(winGlowMat, 1.45);

    const cols = Math.max(2, Math.floor(w / 4.2));
    for (let ci = 0; ci < cols; ci++) {
      const wx = -w * 0.34 + (ci / Math.max(1, cols - 1)) * (w * 0.68);
      for (const faceZ of [-d * 0.5 - 0.04, d * 0.5 + 0.04]) {
        const sgn = Math.sign(faceZ);
        // Upper jharokha projection
        const jhBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.26, 0.72), trimStoneMat);
        jhBase.position.set(wx, h * 0.64, faceZ + sgn * 0.28);
        const jhWin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.45, 0.3), winGlowMat);
        jhWin.position.set(wx, h * 0.74, faceZ + sgn * 0.12);
        const jhCap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 0.85), trimStoneMat);
        jhCap.position.set(wx, h * 0.85, faceZ + sgn * 0.32);
        hg.add(jhBase, jhWin, jhCap);

        // Ground floor arched window
        const gWin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.22), winGlowMat);
        gWin.position.set(wx, 2.2, faceZ);
        hg.add(gWin);
      }
    }

    // Twin rooftop Chhatri pavilions
    addChhatriCupola(hg, -w * 0.28, h + 0.34, 0, 1.05, sandstoneMat, stuccoMat);
    addChhatriCupola(hg, w * 0.28, h + 0.34, 0, 1.05, sandstoneMat, stuccoMat);

    scene.add(hg);
    addBoxCollider(colliders, x, z, w, d);
  };
  addHaveliBlock(-36, -64, 16, 9, 10);
  addHaveliBlock(16, -64, 18, 10, 10);
  addHaveliBlock(-68, -14, 10, 8.5, 16);
  addHaveliBlock(68, -14, 10, 9.5, 16);
  addHaveliBlock(-68, 28, 10, 7.5, 14);
  addHaveliBlock(68, 28, 10, 8, 14);

  // 13. Overhead Electrical Utility Poles & Catenary Wires + Akhara Matka + Dynamic Rapier Props
  addMatkaStand(akharaGroup, -2.55, 0.0, 1.5);
  matkaPositions.push(new THREE.Vector3(14 - 2.55, 0, -14 + 1.5));

  // Junagarh Fort Courtyard Heritage Pyaau (Chilled Drinking Water Matka Stations)
  const junaPyaau = new THREE.Group();
  addMatkaStand(junaPyaau, 250.5, 0.14, -182.5);
  addMatkaStand(junaPyaau, 194.5, 0.14, -242.5);
  scene.add(junaPyaau);
  matkaPositions.push(new THREE.Vector3(250.5, 0.14, -182.5), new THREE.Vector3(194.5, 0.14, -242.5));

  const utilityGroup = new THREE.Group();
  const utilPoleMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, metalness: 0.55, roughness: 0.45 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1e1a18, transparent: true, opacity: 0.75 });
  const wirePoles: Array<[number, number]> = [
    [-7.4, -36],
    [-7.4, -12],
    [-7.4, 22],
    [-7.4, 48],
    [7.4, -36],
    [7.4, -12],
    [7.4, 22],
    [7.4, 48],
    [-32, -10.2],
    [-52, -10.2],
    [32, -10.2],
    [52, -10.2],
  ];
  for (const [ux, uz] of wirePoles) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.8, 8), utilPoleMat);
    pole.position.set(ux, 3.4, uz);
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), utilPoleMat);
    arm.position.set(ux, 6.55, uz);
    utilityGroup.add(pole, arm);
    addBoxCollider(colliders, ux, uz, 0.44, 0.44);
  }
  const addWireSpan = (ax: number, az: number, bx: number, bz: number) => {
    for (const off of [-0.38, 0.38]) {
      const p0 = new THREE.Vector3(ax + off, 6.52, az);
      const p2 = new THREE.Vector3(bx + off, 6.52, bz);
      const mid = p0.clone().lerp(p2, 0.5);
      mid.y -= 0.78;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(10)), wireMat);
      utilityGroup.add(line);
    }
  };
  for (const [a, b] of [
    [0, 1],
    [1, 2],
    [2, 3],
    [4, 5],
    [5, 6],
    [6, 7],
    [1, 8],
    [8, 9],
    [5, 10],
    [10, 11],
  ]) {
    addWireSpan(wirePoles[a][0], wirePoles[a][1], wirePoles[b][0], wirePoles[b][1]);
  }
  scene.add(utilityGroup);
  lodDetails.push(utilityGroup);

  // Dynamic Rapier3D physics props placed near bazaar stalls & shops
  spawnMovableProp('prop_crate_1', 'Kachha Maal Peti', 8, 'crate', -15.6, 13.8);
  spawnMovableProp('prop_sack_1', 'Besan Ki Bori', 10, 'sack', -15.4, 12.6);
  spawnMovableProp('prop_stool_1', 'Lakdi Ka Stool', 4.5, 'stool', -6.8, 13.4);
  spawnMovableProp('prop_crate_2', 'Supply Carton', 7, 'crate', 11.4, 14.0);
  spawnMovableProp('prop_stool_2', 'Chai Stool', 4.5, 'stool', -18.2, -16.5);

  // Register all static colliders & dynamic props in Rapier3D
  if (physics) {
    physics.registerStaticBoxColliders(colliders);
  }

  return {
    colliders,
    shopVisuals,
    vehicleInstances,
    employerPos,
    exercisePos,
    houseDoorPositions,
    bedPositions,
    wardrobePositions,
    ceilingFans,
    matkaPositions,
    lodDetails,
    junagarh,
    bikanerGis,
  };
}

const kitchenVisualCache = new WeakMap<ShopVisuals, { trayKey: string; kadhaiKey: string }>();

function clearAndDisposeGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject3D(child);
  }
}

export function syncShopKitchenVisuals(
  shop: ShopData,
  vis: ShopVisuals,
  kadhaiSlots: CookingSlot[],
  teaSlot: CookingSlot | null
): void {
  let cache = kitchenVisualCache.get(vis);
  if (!cache) {
    cache = { trayKey: '__init__', kadhaiKey: '__init__' };
    kitchenVisualCache.set(vis, cache);
  }

  // 1. Dirty spots visibility based on cleanliness
  vis.dirtySpotsGroup.visible = shop.upgrades.cleanliness < 78;

  // 2. Tray items on counter (rebuild only when contents change to avoid per-frame GPU leak)
  const count = Math.min(8, shop.trayItems.length);
  let trayKey = String(count);
  for (let i = 0; i < count; i++) {
    const it: PreparedItem = shop.trayItems[i];
    trayKey += `|${it.snack}:${it.burnt ? 1 : it.overcooked ? 2 : 0}`;
  }
  if (trayKey !== cache.trayKey) {
    cache.trayKey = trayKey;
    clearAndDisposeGroup(vis.trayFoodGroup);
    const trayBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: 0xc4ced6, metalness: 0.78, roughness: 0.22 })
    );
    vis.trayFoodGroup.add(trayBase);
    for (let i = 0; i < count; i++) {
      const it: PreparedItem = shop.trayItems[i];
      const m = createSnackMesh(it.snack, it.burnt, it.overcooked);
      const ang = (i / Math.max(1, count)) * Math.PI * 2;
      const r = count === 1 ? 0 : 0.14;
      m.position.set(Math.cos(ang) * r, 0.025, Math.sin(ang) * r);
      vis.trayFoodGroup.add(m);
    }
  }

  // 3. Kadhai frying items (rebuild only when slots change) + oil sizzle glow + warm hearth light
  let kadhaiKey = String(kadhaiSlots.length);
  for (let i = 0; i < kadhaiSlots.length; i++) {
    const slot = kadhaiSlots[i];
    kadhaiKey += `|${slot.snack}:${slot.state}`;
  }
  if (kadhaiKey !== cache.kadhaiKey) {
    cache.kadhaiKey = kadhaiKey;
    clearAndDisposeGroup(vis.kadhaiFoodGroup);
    for (let i = 0; i < kadhaiSlots.length; i++) {
      const slot = kadhaiSlots[i];
      const m = createSnackMesh(slot.snack, slot.state === 'burnt', slot.state === 'overcooked');
      const ang = (i / Math.max(1, kadhaiSlots.length)) * Math.PI * 2;
      const r = kadhaiSlots.length === 1 ? 0 : 0.14;
      m.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
      vis.kadhaiFoodGroup.add(m);
    }
  }
  const hasBurnt = kadhaiSlots.some((s) => s.state === 'burnt');
  vis.oilGlowMat.color.setHex(hasBurnt ? 0x3b2416 : 0xde8e1f);
  vis.oilGlowMat.emissive.setHex(hasBurnt ? 0x240b00 : kadhaiSlots.length > 0 ? 0xa34200 : 0x451800);
  vis.emberLight.intensity = kadhaiSlots.length > 0 ? (hasBurnt ? 1.5 : 4.2 + Math.sin(performance.now() * 0.015) * 0.7) : 0;

  // 4. Tea pot gentle simmer bob when active
  vis.teaPotGroup.scale.setScalar(teaSlot ? 1.06 + Math.sin(performance.now() * 0.012) * 0.02 : 1.0);
}

export function refreshShopVisuals(shop: ShopData, vis: ShopVisuals): void {
  vis.laptopGroup.visible = shop.owned;
  vis.equipUpgradeGroup.visible = shop.upgrades.equipmentLevel > 1;
  vis.interiorUpgradeGroup.visible = shop.upgrades.interiorLevel > 1;
  vis.bannerMesh.visible = shop.upgrades.marketingLevel > 1;
  const mat = vis.signMesh.material as THREE.MeshBasicMaterial;
  const sub = shop.isJobStall
    ? 'Kachori • Samosa • Bhujia • Chai'
    : shop.owned
    ? 'Apna Dhandha • Open Hai'
    : `Keemat: ₹${shop.price.toLocaleString('en-IN')}`;
  mat.map = makeMarwariSignTexture(shop.name, sub, '#6b2210');
  mat.needsUpdate = true;
}
