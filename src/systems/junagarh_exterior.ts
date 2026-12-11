import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EnvironmentSystem } from '../environment';
import { PhysicsSystem } from './physics';
import {
  createHeritagePlaqueTexture,
  JunagarhExteriorMaterials,
} from './junagarh_materials';
import { WalkRampSpec } from './junagarh_math';

export interface JunagarhColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export type { WalkRampSpec };

export interface JunagarhPOI {
  id: string;
  label: string;
  title: string;
  description: string;
  x: number;
  y: number;
  z: number;
  radius?: number;
}

export interface ExteriorBuildResult {
  exteriorGroup: THREE.Group;
  surajPolPos: THREE.Vector3;
  flagMesh: THREE.Mesh;
  flagGeo: THREE.PlaneGeometry;
  baseFlagPositions: Float32Array;
  ramps: WalkRampSpec[];
  pois: JunagarhPOI[];
  exteriorLodGroup: THREE.Group;
  fountainWaterMesh: THREE.Mesh;
  cachedTemplates: {
    archBay: THREE.Group | null;
    chhatri: THREE.Group | null;
    jharokha: THREE.Group | null;
    stairFlight: THREE.Group | null;
  };
}

function addBoxWall(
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
  castShadow = true,
  registerGroundCollider = true,
  excludeCamRay = false
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(cx, cy, cz);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);

  const minY = cy - sy * 0.5;
  const maxY = cy + sy * 0.5;
  if (registerGroundCollider && minY < 3.6) {
    colliders.push({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
      minY,
      maxY,
    });
  }
  if (physics) {
    physics.registerBoxCollider3D(cx, cy, cz, sx, sy, sz, 0, excludeCamRay);
  }
  return m;
}

function createPointedArchVaultFrame(spanW: number, openH: number, depth: number): THREE.ExtrudeGeometry {
  const hw = spanW * 0.5 + 0.65;
  const aw = spanW * 0.5;
  const springY = openH * 0.62;
  const crownY = openH + 0.35;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, crownY + 0.75);
  shape.lineTo(-hw, crownY + 0.75);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-aw, 0);
  hole.lineTo(aw, 0);
  hole.lineTo(aw, springY);
  hole.quadraticCurveTo(aw * 0.78, openH * 0.94, 0, openH);
  hole.quadraticCurveTo(-aw * 0.78, openH * 0.94, -aw, springY);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/** Gateway portal cutout wall (Left pier + Right pier + Sculpted Pointed Arch Vault, unobstructed transit!) */
export function buildGatePortalWall(
  parent: THREE.Object3D,
  colliders: JunagarhColliderBox[],
  physics: PhysicsSystem | undefined,
  cx: number,
  cz: number,
  spanLen: number,
  thick: number,
  wallH: number,
  openWidth: number,
  openHeight: number,
  orientation: 'EW' | 'NS',
  mat: THREE.Material,
  trimMat: THREE.Material,
  label: string,
  sub: string,
  doorTemplate: THREE.Group | null,
  startDoorOpen: boolean,
  doorId: string
): void {
  const pierLen = Math.max(0.8, (spanLen - openWidth) * 0.5);
  const offset = openWidth * 0.5 + pierLen * 0.5;

  if (orientation === 'EW') {
    // Wall spans X axis, passageway passes North-South along Z
    addBoxWall(parent, colliders, physics, cx - offset, wallH * 0.5, cz, pierLen, wallH, thick, mat);
    addBoxWall(parent, colliders, physics, cx + offset, wallH * 0.5, cz, pierLen, wallH, thick, mat);
    const archStart = openHeight + 0.9;
    const lintelH = Math.max(0.9, wallH - archStart);
    addBoxWall(parent, colliders, physics, cx, archStart + lintelH * 0.5, cz, openWidth + 0.9, lintelH, thick + 0.12, mat, true, false);
    const archFrame = new THREE.Mesh(createPointedArchVaultFrame(openWidth, openHeight, thick + 0.28), mat);
    archFrame.position.set(cx, 0, cz);
    archFrame.castShadow = true;
    archFrame.receiveShadow = true;
    parent.add(archFrame);

    const archTrim = new THREE.Mesh(new THREE.BoxGeometry(openWidth + 1.4, 0.28, thick + 0.48), trimMat);
    archTrim.position.set(cx, openHeight + 0.95, cz);
    parent.add(archTrim);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(4.6, openWidth * 0.95), 1.05),
      new THREE.MeshBasicMaterial({ map: createHeritagePlaqueTexture(label, sub, 'Dwar khula hai — aage badho') })
    );
    sign.position.set(cx, openHeight + 1.75, cz + thick * 0.5 + 0.16);
    parent.add(sign);

    // Optional physical hinged spiked Pol leaf
    if (doorTemplate && physics) {
      const leaf = doorTemplate.clone();
      const scaleW = (openWidth * 0.48) / 2.1;
      const scaleH = Math.min(1.0, (openHeight - 0.15) / 4.2);
      leaf.scale.set(scaleW, scaleH, 1);
      const pivot = new THREE.Group();
      pivot.position.set(cx - openWidth * 0.49, 0.05, cz);
      pivot.add(leaf);
      parent.add(pivot);
      physics.registerDoor(
        doorId,
        label,
        pivot.position.clone(),
        pivot,
        0,
        -Math.PI * 0.48,
        openWidth * 0.48,
        openHeight - 0.2,
        startDoorOpen
      );
    }
  } else {
    // Wall spans Z axis, passageway passes East-West along X
    addBoxWall(parent, colliders, physics, cx, wallH * 0.5, cz - offset, thick, wallH, pierLen, mat);
    addBoxWall(parent, colliders, physics, cx, wallH * 0.5, cz + offset, thick, wallH, pierLen, mat);
    const archStart = openHeight + 0.9;
    const lintelH = Math.max(0.9, wallH - archStart);
    addBoxWall(parent, colliders, physics, cx, archStart + lintelH * 0.5, cz, thick + 0.12, lintelH, openWidth + 0.9, mat, true, false);
    const archFrame = new THREE.Mesh(createPointedArchVaultFrame(openWidth, openHeight, thick + 0.28), mat);
    archFrame.position.set(cx, 0, cz);
    archFrame.rotation.y = Math.PI * 0.5;
    archFrame.castShadow = true;
    archFrame.receiveShadow = true;
    parent.add(archFrame);

    const archTrim = new THREE.Mesh(new THREE.BoxGeometry(thick + 0.48, 0.28, openWidth + 1.4), trimMat);
    archTrim.position.set(cx, openHeight + 0.95, cz);
    parent.add(archTrim);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(4.4, openWidth * 0.95), 1.0),
      new THREE.MeshBasicMaterial({ map: createHeritagePlaqueTexture(label, sub, 'Dwar parichay patti') })
    );
    sign.position.set(cx + thick * 0.5 + 0.16, openHeight + 1.7, cz);
    sign.rotation.y = Math.PI * 0.5;
    parent.add(sign);

    if (doorTemplate && physics) {
      const leaf = doorTemplate.clone();
      const scaleW = (openWidth * 0.48) / 2.1;
      const scaleH = Math.min(1.0, (openHeight - 0.15) / 4.2);
      leaf.scale.set(scaleW, scaleH, 1);
      const pivot = new THREE.Group();
      pivot.position.set(cx, 0.05, cz - openWidth * 0.49);
      pivot.add(leaf);
      parent.add(pivot);
      physics.registerDoor(
        doorId,
        label,
        pivot.position.clone(),
        pivot,
        Math.PI * 0.5,
        0.06,
        openWidth * 0.48,
        openHeight - 0.2,
        startDoorOpen
      );
    }
  }
}

function buildBanglaPavilion(
  stoneMat: THREE.Material,
  creamMat: THREE.Material,
  goldMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.65, 5.0), creamMat);
  base.position.y = 0.32;
  base.castShadow = true;
  g.add(base);

  for (const bx of [-3.6, -1.2, 1.2, 3.6]) {
    for (const bz of [-1.85, 1.85]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.9, 10), creamMat);
      pil.position.set(bx, 1.9, bz);
      pil.castShadow = true;
      g.add(pil);
    }
  }
  const frieze = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.55, 4.9), creamMat);
  frieze.position.y = 3.5;
  g.add(frieze);

  const eave = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 5.8), stoneMat);
  eave.position.y = 3.85;
  g.add(eave);

  // Curved Bangla vault roof matching Photos 1 & 2 white rooftop kiosks
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.55, 7.6, 12, 1, false, 0, Math.PI), creamMat);
  vault.rotation.z = Math.PI * 0.5;
  vault.scale.set(0.68, 1.0, 1.05);
  vault.position.y = 4.0;
  vault.castShadow = true;
  g.add(vault);

  for (const fx of [-2.4, 0, 2.4]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.62, 8), goldMat);
    fin.position.set(fx, 5.82, 0);
    g.add(fin);
  }
  return g;
}

async function loadOptionalGlb(loader: GLTFLoader, path: string): Promise<THREE.Group | null> {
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

export async function buildJunagarhExterior(
  env: EnvironmentSystem,
  mats: JunagarhExteriorMaterials,
  colliders: JunagarhColliderBox[],
  physics?: PhysicsSystem
): Promise<ExteriorBuildResult> {
  const exteriorGroup = new THREE.Group();
  const exteriorLodGroup = new THREE.Group();
  exteriorGroup.add(exteriorLodGroup);
  const ramps: WalkRampSpec[] = [];
  const pois: JunagarhPOI[] = [];

  const gltf = new GLTFLoader();
  const [elephantGlb, doorGlb, jharokhaGlb, chhatriGlb, archGlb, stairGlb] = await Promise.all([
    loadOptionalGlb(gltf, 'assets/models/junagarh/suraj_pol_elephant.glb'),
    loadOptionalGlb(gltf, 'assets/models/junagarh/spiked_pol_door.glb'),
    loadOptionalGlb(gltf, 'assets/models/junagarh/jharokha_carved.glb'),
    loadOptionalGlb(gltf, 'assets/models/junagarh/chhatri_dome.glb'),
    loadOptionalGlb(gltf, 'assets/models/junagarh/cusped_arch_pillar.glb'),
    loadOptionalGlb(gltf, 'assets/models/junagarh/sandstone_stair_flight.glb'),
  ]);

  // 1. Boulevard Crosswalk, Plaza Stone Apron & Dry Moat Glacis Trace (194m x 148m fort footprint)
  const plazaSlab = new THREE.Mesh(new THREE.BoxGeometry(198, 0.14, 158), mats.courtyardFlagstoneMat);
  plazaSlab.position.set(229, 0.05, -246);
  plazaSlab.receiveShadow = true;
  exteriorGroup.add(plazaSlab);

  // White Zebra Crosswalk across Junagarh Boulevard aligned straight into Suraj Pol (x = 256)
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4eee2, roughness: 0.78 });
  for (let i = -3; i <= 3; i++) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 8.2), stripeMat);
    stripe.rotation.x = -Math.PI * 0.5;
    stripe.position.set(256 + i * 1.45, 0.042, -161);
    stripe.receiveShadow = true;
    exteriorGroup.add(stripe);
  }

  // Historic Dry Moat Landscaped Terrace outside West/North/East outer walls
  const moatSegments: Array<[number, number, number, number]> = [
    [127, -249, 7.5, 162], // West glacis
    [330.5, -249, 6.0, 162], // East glacis
    [229, -327, 206, 7.5], // North glacis
  ];
  for (const [mx, mz, mw, md] of moatSegments) {
    const ditch = new THREE.Mesh(new THREE.BoxGeometry(mw, 0.08, md), mats.moatGrassMat);
    ditch.position.set(mx, 0.02, mz);
    ditch.receiveShadow = true;
    exteriorGroup.add(ditch);
  }

  // 2. Photo 1 & 2 Foreground Outer Rounded-Kangura Screen Wall along South Boulevard (z = -170.5)
  addBoxWall(exteriorGroup, colliders, physics, 192.5, 2.1, -170.5, 118, 4.2, 1.4, mats.dulmeraRedMat, true, true, true);
  addBoxWall(exteriorGroup, colliders, physics, 293.0, 2.1, -170.5, 64, 4.2, 1.4, mats.dulmeraRedMat, true, true, true);

  // Photo 3 Painted Elephant-Motif Planter Borders & Bougainvillea Greenery Flanking Suraj Pol Approach
  const bushLeafMat = new THREE.MeshStandardMaterial({ color: 0x2f6d2c, roughness: 0.85 });
  const bougFlowerMat = new THREE.MeshStandardMaterial({ color: 0xd93870, roughness: 0.65 });
  for (const [px, pw] of [
    [244.5, 15.0],
    [267.5, 15.0],
  ]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.45, 2.2), mats.surajPlinthArtMat);
    planter.position.set(px, 0.72, -168.4);
    planter.castShadow = true;
    planter.receiveShadow = true;
    exteriorGroup.add(planter);
    colliders.push({ minX: px - pw * 0.5, maxX: px + pw * 0.5, minZ: -169.5, maxZ: -167.3, minY: 0, maxY: 2.0 });
    physics?.registerBoxCollider3D(px, 0.75, -168.4, pw, 1.5, 2.2, 0, true);

    for (let sx = -pw * 0.43; sx <= pw * 0.43; sx += 1.65) {
      for (const [ox, oy, oz, r] of [
        [0, 1.8, -0.1, 0.62],
        [-0.45, 1.65, 0.12, 0.48],
        [0.42, 1.68, 0.08, 0.50],
      ]) {
        const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), bushLeafMat);
        shrub.position.set(px + sx + ox, oy, -168.5 + oz);
        exteriorLodGroup.add(shrub);
      }
      for (const [fx, fy, fz] of [
        [-0.25, 2.25, 0.22],
        [0.18, 2.15, 0.35],
        [0.42, 1.95, 0.18],
      ]) {
        const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), bougFlowerMat);
        bloom.position.set(px + sx + fx, fy, -168.5 + fz);
        exteriorLodGroup.add(bloom);
      }
    }
  }

  // Twin Suraj Pol Sandstone Pedestals + Lantern Pillar Lamps (Photo 3) + Blender Elephant Statues
  for (const side of [-1, 1]) {
    const lx = 256 + side * 7.2;
    const ped = addBoxWall(exteriorGroup, colliders, physics, lx, 1.15, -168.9, 1.8, 2.3, 1.8, mats.khariGoldMat);
    ped.receiveShadow = true;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.1, 8), mats.khariGoldMat);
    post.position.set(lx, 3.2, -168.9);
    const lanternGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.78, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xffdf9a, emissive: 0xff9f38, emissiveIntensity: 0.45, roughness: 0.25 })
    );
    lanternGlass.position.set(lx, 4.45, -168.9);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.45, 4), mats.dulmeraRedMat);
    lanternCap.rotation.y = Math.PI * 0.25;
    lanternCap.position.set(lx, 5.05, -168.9);
    exteriorGroup.add(post, lanternGlass, lanternCap);

    const lampPt = new THREE.PointLight(0xffb45a, 0, 18, 1.7);
    lampPt.position.set(lx, 4.45, -168.4);
    exteriorGroup.add(lampPt);
    env.registerNightLight(lampPt, lanternGlass, 10);

    if (elephantGlb) {
      const ele = elephantGlb.clone();
      ele.position.set(256 + side * 4.5, 0.14, -170.2);
      ele.rotation.y = Math.PI; // facing South onto Boulevard
      exteriorGroup.add(ele);
    }
  }

  // 3. GATE #1: SURAJ POL (Sun Gate, Golden Khari Sandstone, x = 256, z = -174.5)
  const surajPolPos = new THREE.Vector3(256, 0.15, -174.5);
  buildGatePortalWall(
    exteriorGroup,
    colliders,
    physics,
    256,
    -174.8,
    18.0,
    4.6,
    11.8,
    5.4,
    5.4,
    'EW',
    mats.khariGoldMat,
    mats.dulmeraRedMat,
    '1. SURAJ POL (Sun Gate)',
    'East-Style Golden Khari Entrance • 1589 AD',
    doorGlb,
    true,
    'pol_suraj'
  );

  // Tall Flagpole over Suraj Pol + 4 Diagonal Steel Guy Wires + Animated Royal Saffron Banner (Photo 3)
  const poleH = 12.6;
  const poleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, poleH, 8), mats.forgedIronMat);
  poleMesh.position.set(256, 11.8 + poleH * 0.5, -174.8);
  exteriorGroup.add(poleMesh);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x3b3835, transparent: true, opacity: 0.7 });
  for (const [wx, wz] of [
    [-5.8, -2.0],
    [5.8, -2.0],
    [-5.8, 2.0],
    [5.8, 2.0],
  ]) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(256, 11.8 + poleH * 0.72, -174.8),
      new THREE.Vector3(256 + wx, 11.9, -174.8 + wz),
    ]);
    exteriorLodGroup.add(new THREE.Line(geo, wireMat));
  }
  const flagGeo = new THREE.PlaneGeometry(4.2, 2.1, 14, 7);
  const baseFlagPositions = new Float32Array(flagGeo.attributes.position.array);
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xe86d1c, roughness: 0.72, side: THREE.DoubleSide });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(258.1, 11.8 + poleH - 1.2, -174.8);
  exteriorGroup.add(flagMesh);

  // 4. Outer Curtain Walls (11.8m High, 4.2m Thick) + ALL 37 INSTANCED BATTERED BASTIONS (Burjs)
  // South Curtain (split symmetrically around Suraj Pol entrance at x=247..265)
  addBoxWall(exteriorGroup, colliders, physics, 190.5, 5.9, -177.2, 113, 11.8, 4.2, mats.dulmeraRedMat);
  addBoxWall(exteriorGroup, colliders, physics, 294.5, 5.9, -177.2, 59, 11.8, 4.2, mats.dulmeraRedMat);
  // North, West, East Solid Perimeter Curtain Walls (x: 134..324, z: -322..-177)
  addBoxWall(exteriorGroup, colliders, physics, 229, 5.9, -322, 190, 11.8, 4.2, mats.dulmeraRedMat);
  addBoxWall(exteriorGroup, colliders, physics, 134, 5.9, -249.6, 4.2, 11.8, 145, mats.dulmeraRedMat);
  addBoxWall(exteriorGroup, colliders, physics, 324, 5.9, -249.6, 4.2, 11.8, 145, mats.dulmeraRedMat);

  // Continuous Khurra String Course Moldings & 37 Battered Burjs (InstancedMesh for crisp FPS!)
  const bastionCoords: Array<{ x: number; z: number; corner: boolean }> = [];
  const pushRow = (x0: number, z0: number, x1: number, z1: number, count: number, includeEnds: boolean) => {
    for (let i = 0; i < count; i++) {
      if (!includeEnds && (i === 0 || i === count - 1)) continue;
      const t = i / (count - 1);
      const bx = x0 + (x1 - x0) * t;
      const bz = z0 + (z1 - z0) * t;
      // Leave clear flanking space around Suraj Pol portal (x: 249..263 on South)
      if (Math.abs(bz + 177.2) < 1 && Math.abs(bx - 256) < 7.5) {
        bastionCoords.push({ x: bx < 256 ? 245.5 : 266.5, z: -176.2, corner: false });
        continue;
      }
      bastionCoords.push({ x: bx, z: bz, corner: includeEnds && (i === 0 || i === count - 1) });
    }
  };
  pushRow(134, -177.2, 324, -177.2, 11, true); // 11 bastions (incl SW & SE corners)
  pushRow(134, -322, 324, -322, 11, true); // 11 bastions (incl NW & NE corners)
  pushRow(134, -177.2, 134, -322, 9, false); // 7 intermediate West bastions
  pushRow(324, -177.2, 324, -322, 10, false); // 8 intermediate East bastions -> Total 11+11+7+8 = 37 BURJS!

  const burjDrumGeo = new THREE.CylinderGeometry(4.2, 5.1, 12.6, 18);
  const burjBandGeo = new THREE.CylinderGeometry(4.65, 4.85, 0.72, 18);
  const burjCapGeo = new THREE.CylinderGeometry(4.4, 4.4, 1.35, 18);

  const burjInst = new THREE.InstancedMesh(burjDrumGeo, mats.dulmeraRedMat, bastionCoords.length);
  const bandInst = new THREE.InstancedMesh(burjBandGeo, mats.khariGoldMat, bastionCoords.length);
  const capInst = new THREE.InstancedMesh(burjCapGeo, mats.creamKanguraMat, bastionCoords.length);
  burjInst.castShadow = true;
  burjInst.receiveShadow = true;

  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  bastionCoords.forEach((b, idx) => {
    const s = b.corner ? 1.24 : 1.0;
    tmpScale.set(s, 1, s);
    tmpMat.compose(new THREE.Vector3(b.x, 6.3, b.z), tmpQuat, tmpScale);
    burjInst.setMatrixAt(idx, tmpMat);
    tmpMat.compose(new THREE.Vector3(b.x, 4.8, b.z), tmpQuat, tmpScale);
    bandInst.setMatrixAt(idx, tmpMat);
    tmpMat.compose(new THREE.Vector3(b.x, 13.0, b.z), tmpQuat, tmpScale);
    capInst.setMatrixAt(idx, tmpMat);
    // Keep outer bastions outside walk paths crisp in colliders
    colliders.push({ minX: b.x - 4.4 * s, maxX: b.x + 4.4 * s, minZ: b.z - 4.4 * s, maxZ: b.z + 4.4 * s, minY: 0, maxY: 12.8 });
    physics?.registerBoxCollider3D(b.x, 6.3, b.z, 8.8 * s, 12.6, 8.8 * s);
  });
  burjInst.instanceMatrix.needsUpdate = true;
  bandInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  exteriorGroup.add(burjInst, bandInst, capInst);

  // Instanced Rounded Cream-Sandstone Kangura Battlements along foreground outer parapet & curtain crest
  const kanguraGeo = new THREE.CylinderGeometry(0.66, 0.66, 0.42, 12);
  kanguraGeo.rotateX(Math.PI * 0.5);
  const kanguraPositions: Array<{ pos: THREE.Vector3; rotY: number; scale: number }> = [];
  for (let x = 135; x <= 323; x += 1.45) {
    if (Math.abs(x - 256) > 3.6) {
      kanguraPositions.push({ pos: new THREE.Vector3(x, 4.45, -170.5), rotY: 0, scale: 1.05 });
    }
    if (Math.abs(x - 256) > 3.2) {
      kanguraPositions.push({ pos: new THREE.Vector3(x, 12.25, -175.6), rotY: 0, scale: 0.72 });
    }
    kanguraPositions.push({ pos: new THREE.Vector3(x, 12.25, -320.4), rotY: 0, scale: 0.72 });
  }
  for (let z = -319; z <= -180; z += 1.55) {
    kanguraPositions.push({ pos: new THREE.Vector3(135.6, 12.25, z), rotY: Math.PI * 0.5, scale: 0.72 });
    kanguraPositions.push({ pos: new THREE.Vector3(322.4, 12.25, z), rotY: Math.PI * 0.5, scale: 0.72 });
  }
  const kanguraInst = new THREE.InstancedMesh(kanguraGeo, mats.creamKanguraMat, kanguraPositions.length);
  const slitGeo = new THREE.BoxGeometry(0.16, 0.72, 0.48);
  const slitMat = new THREE.MeshStandardMaterial({ color: 0x3b2217, roughness: 0.9 });
  const slitInst = new THREE.InstancedMesh(slitGeo, slitMat, kanguraPositions.length);
  kanguraPositions.forEach((k, idx) => {
    tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), k.rotY);
    tmpScale.setScalar(k.scale);
    tmpMat.compose(k.pos, tmpQuat, tmpScale);
    kanguraInst.setMatrixAt(idx, tmpMat);
    tmpMat.compose(new THREE.Vector3(k.pos.x, k.pos.y - 0.12, k.pos.z), tmpQuat, tmpScale);
    slitInst.setMatrixAt(idx, tmpMat);
  });
  kanguraInst.instanceMatrix.needsUpdate = true;
  slitInst.instanceMatrix.needsUpdate = true;
  exteriorGroup.add(kanguraInst, slitInst);

  // Sculpted Khurra String Course Moldings & Photo 1 Blind Arched Wall Niches along South Curtain
  const southKhurra = new THREE.Mesh(new THREE.BoxGeometry(114, 0.55, 4.6), mats.khariGoldMat);
  southKhurra.position.set(190.5, 4.9, -177.2);
  exteriorGroup.add(southKhurra);
  const nicheArchGeo = new THREE.BoxGeometry(3.4, 3.6, 0.35);
  const nicheFrames: THREE.Vector3[] = [];
  for (let nx = 144; nx <= 238; nx += 5.4) nicheFrames.push(new THREE.Vector3(nx, 7.6, -174.95));
  const nicheInst = new THREE.InstancedMesh(nicheArchGeo, mats.khariGoldMat, nicheFrames.length);
  nicheFrames.forEach((p, idx) => {
    tmpQuat.set(0, 0, 0, 1);
    tmpScale.set(1, 1, 1);
    tmpMat.compose(p, tmpQuat, tmpScale);
    nicheInst.setMatrixAt(idx, tmpMat);
  });
  nicheInst.instanceMatrix.needsUpdate = true;
  exteriorLodGroup.add(nicheInst);

  // 5. Iconic Photo 1 & 2 Stepped 4-Tier South Citadel Skyline rising behind SW Curtain Wall (x: 152..236, z: -214..-184)
  for (const tier of [
    { x: 194, y: 12.6, z: -187, w: 80, h: 4.4, d: 14, mat: mats.dulmeraRedMat },
    { x: 194, y: 15.8, z: -195, w: 72, h: 3.4, d: 12, mat: mats.khariGoldMat },
    { x: 194, y: 18.4, z: -201, w: 58, h: 2.8, d: 10, mat: mats.dulmeraRedMat },
  ]) {
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(tier.w, tier.h, tier.d), tier.mat);
    tMesh.position.set(tier.x, tier.y, tier.z);
    tMesh.castShadow = true;
    tMesh.receiveShadow = true;
    exteriorGroup.add(tMesh);
  }
  // Twin White Plaster Bangla Pavilions (left/center terrace, Photo 1 & 2 focal hallmark!)
  for (const wx of [174, 206]) {
    const whitePav = buildBanglaPavilion(mats.khariGoldMat, mats.creamKanguraMat, mats.giltBrassMat);
    whitePav.position.set(wx, 17.5, -193);
    exteriorGroup.add(whitePav);
  }
  // Crowned Fluted Corner Chhatris on South Citadel Crest + Dark Wood Carved Jharokhas
  if (chhatriGlb) {
    for (const [cx, cy, cz] of [
      [158, 17.5, -193],
      [226, 17.5, -193],
      [172, 19.8, -201],
      [216, 19.8, -201],
    ]) {
      const ch = chhatriGlb.clone();
      ch.position.set(cx, cy, cz);
      exteriorGroup.add(ch);
    }
  }
  if (jharokhaGlb) {
    for (let jx = 160; jx <= 228; jx += 17) {
      const jh = jharokhaGlb.clone();
      jh.position.set(jx, 11.4, -179.8);
      exteriorLodGroup.add(jh);
    }
  }

  // 6. CONNECTED SEVEN-GATE TRANSIT & COURTYARD LABYRINTH (y = 0.16m courtyard paved plaza)
  // Gate #2: Karan Pol (x = 242, z = -188, NS passageway turning West)
  buildGatePortalWall(
    exteriorGroup, colliders, physics,
    242, -188, 17.0, 2.2, 7.6, 5.0, 4.6, 'NS',
    mats.khariGoldMat, mats.dulmeraRedMat,
    '2. KARAN POL (Original Entry)', 'Spiked Defense Portal • Turning West',
    doorGlb, true, 'pol_karan'
  );
  // South courtyard enclosure wall behind Suraj Pol booths (closing z=-195 between 242..270)
  addBoxWall(exteriorGroup, colliders, physics, 256, 3.8, -195.8, 28, 7.6, 1.6, mats.dulmeraRedMat);
  addBoxWall(exteriorGroup, colliders, physics, 270, 3.8, -186.5, 1.8, 7.6, 20.5, mats.dulmeraRedMat);

  // Gate #3: Daulat Pol (x = 230, z = -196, EW passageway turning North) + 41 Sati Handprints Shrine Wall
  buildGatePortalWall(
    exteriorGroup, colliders, physics,
    230, -196, 22.0, 2.2, 7.8, 5.0, 4.6, 'EW',
    mats.khariGoldMat, mats.creamKanguraMat,
    '3. DAULAT POL (Memorial Gate)', '41 Royal Sati Handprints Niche Right Pier',
    doorGlb, true, 'pol_daulat'
  );
  const satiWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.1, 0.28), mats.daulatHandprintsMat);
  satiWall.position.set(234.6, 1.65, -194.7);
  exteriorGroup.add(satiWall);

  // Gate #4: Chand Pol (Double Vaulted Gate at z = -209 & z = -214, EW)
  buildGatePortalWall(
    exteriorGroup, colliders, physics,
    224, -209.5, 22.0, 2.0, 7.8, 4.8, 4.6, 'EW',
    mats.dulmeraRedMat, mats.khariGoldMat,
    '4. CHAND POL (Double Lock)', 'Outer Double Fortification Portal',
    doorGlb, true, 'pol_chand_a'
  );
  buildGatePortalWall(
    exteriorGroup, colliders, physics,
    220, -214.2, 22.0, 2.0, 7.8, 4.8, 4.6, 'EW',
    mats.dulmeraRedMat, mats.khariGoldMat,
    '4B. CHAND POL INNER LOCK', 'Fortified Zigzag Transit Bay',
    null, true, 'pol_chand_b'
  );

  // Gate #5: Fateh Pol (Victory Gate at z = -222, x = 214)
  buildGatePortalWall(
    exteriorGroup, colliders, physics,
    214, -222, 24.0, 2.0, 7.8, 5.0, 4.6, 'EW',
    mats.khariGoldMat, mats.dulmeraRedMat,
    '5. FATEH POL (Victory Gate)', 'Approach to Royal Marble Quad',
    doorGlb, true, 'pol_fateh'
  );

  // Gate #6: TRIPOLIA POL (Grand Triple Arch Threshold at z = -231, x = 205 opening into Holi Chowk!)
  buildGatePortalWall(
    exteriorGroup, colliders, physics,
    205, -231, 28.0, 2.2, 8.2, 6.0, 4.8, 'EW',
    mats.marbleWhiteMat, mats.dulmeraRedMat,
    '6. TRIPOLIA POL (Triple Gate)', 'Opening into Holi Chowk & Karan Mahal Court',
    null, true, 'pol_tripolia'
  );
  if (archGlb) {
    for (const tx of [199.5, 210.5]) {
      const bay = archGlb.clone();
      bay.position.set(tx, 0.14, -229.7);
      exteriorLodGroup.add(bay);
    }
  }

  // Side defense boundary walls boxing Suraj->Tripolia approach so pathfinding follows the historic zigzag
  addBoxWall(exteriorGroup, colliders, physics, 213, 3.8, -203.5, 1.8, 7.6, 26, mats.dulmeraRedMat);
  addBoxWall(exteriorGroup, colliders, physics, 236, 3.8, -214, 1.8, 7.6, 34, mats.dulmeraRedMat);

  // 7. CENTRAL MARBLE QUADRANGLE: KARAN MAHAL CHOWK / HOLI CHOWK (x: 176..232, z: -272..-232)
  const marbleFloor = new THREE.Mesh(new THREE.BoxGeometry(56, 0.16, 40), mats.marbleWhiteMat);
  marbleFloor.position.set(204, 0.14, -252);
  marbleFloor.receiveShadow = true;
  exteriorGroup.add(marbleFloor);

  // Holi Kund Raised Marble Pool & Fountain Pavilion at Center (204, -252)
  for (const [kx, kz, kw, kd] of [
    [204, -255.2, 7.2, 0.7],
    [204, -248.8, 7.2, 0.7],
    [200.7, -252, 0.7, 6.4],
    [207.3, -252, 0.7, 6.4],
  ]) {
    addBoxWall(exteriorGroup, colliders, physics, kx, 0.48, kz, kw, 0.65, kd, mats.marbleWhiteMat, true, true, true);
  }
  const fountainWaterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.9, 5.9),
    new THREE.MeshStandardMaterial({ color: 0x3f8ca3, roughness: 0.12, metalness: 0.15, envMapIntensity: 1.5 })
  );
  fountainWaterMesh.rotation.x = -Math.PI * 0.5;
  fountainWaterMesh.position.set(204, 0.56, -252);
  exteriorGroup.add(fountainWaterMesh);
  const lotusPed = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 1.15, 12), mats.marbleWhiteMat);
  lotusPed.position.set(204, 0.85, -252);
  exteriorGroup.add(lotusPed);

  // Cusped Arch Colonnades framing East & North galleries around Holi Chowk
  if (archGlb) {
    for (let z = -268; z <= -238; z += 6) {
      const eArch = archGlb.clone();
      eArch.position.set(230.2, 0.16, z);
      eArch.rotation.y = Math.PI * 0.5;
      exteriorLodGroup.add(eArch);
    }
    for (let x = 186; x <= 224; x += 6.2) {
      const nArch = archGlb.clone();
      nArch.position.set(x, 0.16, -270.4);
      exteriorLodGroup.add(nArch);
    }
  }

  // Gate #7: HAR MANDIR GATE (West Sanctum Threshold at x = 175.5, z = -250)
  buildGatePortalWall(
    exteriorGroup, colliders, physics,
    175.5, -250, 40.0, 2.0, 7.6, 4.4, 4.2, 'NS',
    mats.dulmeraRedMat, mats.giltBrassMat,
    '7. HAR MANDIR DWAR (Sacred Portal)', 'Royal State Chapel Courtyard Entrance',
    doorGlb, true, 'pol_harmandir'
  );

  // 8. GRAND PALACE STAIRCASE #1: Ground Holi Chowk (y=0.16) -> Level 1 Terrace (y=4.16)
  // Positioned at (x=179.5, z=-263.5): climbs North (-Z) from z=-260.3 (y=0.16) to z=-266.7 (y=4.16)
  if (stairGlb) {
    const st1 = stairGlb.clone();
    st1.position.set(179.5, 0.16, -263.5);
    exteriorGroup.add(st1);
  }
  const ramp1Pitch = Math.atan2(4.0, 6.4);
  physics?.registerRampCollider(179.5, 0.16 + 2.0, -263.5, 3.2, 0.28, Math.hypot(4.0, 6.4), 0, ramp1Pitch);
  ramps.push({
    minX: 177.8,
    maxX: 181.2,
    minZ: -266.8,
    maxZ: -260.2,
    yStart: 0.16,
    yEnd: 4.16,
    axis: 'z_neg',
  });

  // Heritage Interactive Exterior POIs
  pois.push(
    {
      id: 'poi_suraj_pol',
      label: 'Suraj Pol (Sun Gate 1589 AD)',
      title: 'Junagarh Qila — Suraj Pol',
      description:
        'Suraj Pol purab disha ki taraf khulne wala mukhya Khari peele patthar ka dwar hai. Dawaar ke dono taraf Raja Rai Singh ke ladai mein shaheed senapati Jaimal aur Patta / Shahi Hathi ki murtiyan sthapit hain!',
      x: 256,
      y: 0.2,
      z: -171.2,
      radius: 4.2,
    },
    {
      id: 'poi_daulat_sati',
      label: 'Daulat Pol — 41 Sati Handprints',
      title: 'Daulat Pol Itihasik Smarak',
      description:
        'Daulat Pol ki diwar par 41 Maharaniyon ke lal kumkum haath ke chhape (Sati Smarak) aaj bhi Bikaner ke itihaas ki gawahi dete hain.',
      x: 234.4,
      y: 0.2,
      z: -195.0,
      radius: 3.4,
    },
    {
      id: 'poi_holi_chowk',
      label: 'Holi Chowk & Marble Kund',
      title: 'Karan Mahal Chowk (Holi Chowk)',
      description:
        'Tripolia Pol paar karte hi yeh Makrana/Carrara sangemarmar ka vishal aangan aata hai, jahan shahi Holi utsav aur rajdarbar ayojit hote the. Yahan se saare mahalon ka raasta khulta hai!',
      x: 204,
      y: 0.2,
      z: -246.5,
      radius: 4.0,
    }
  );

  return {
    exteriorGroup,
    surajPolPos,
    flagMesh,
    flagGeo,
    baseFlagPositions,
    ramps,
    pois,
    exteriorLodGroup,
    fountainWaterMesh,
    cachedTemplates: {
      archBay: archGlb,
      chhatri: chhatriGlb,
      jharokha: jharokhaGlb,
      stairFlight: stairGlb,
    },
  };
}
