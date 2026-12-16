import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AnimState, CarriedItem, SnackId } from './types';

export type CharacterRoleStyle =
  | 'player'
  | 'owner'
  | 'delivery'
  | 'cust_m'
  | 'cust_f'
  | 'cust_old'
  | 'cust_young';

export type FacialExpression = 'neutral' | 'happy' | 'angry' | 'speaking';

export interface CharacterAnimOptions {
  /** Terrain slope dot forward vector (-dh/dfwd, negative when walking uphill) */
  slopeFwd?: number;
  /** Terrain slope dot right vector */
  slopeRight?: number;
  /** Target relative head look yaw offset (radians) */
  lookAtYaw?: number;
  /** Target relative head look pitch offset (radians) */
  lookAtPitch?: number;
  /** Landing impact squash amount [0..1] */
  landingSquash?: number;
  /** Locomotion speed scale (e.g., 0.85 on sand, 0.7 in water) */
  surfaceSpeedScale?: number;
}

export interface ArticulatedCharacter {
  root: THREE.Group;
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  handL: THREE.Object3D | null;
  handR: THREE.Object3D | null;
  handLSocket: THREE.Group;
  handRSocket: THREE.Group;
  carryTraySocket: THREE.Group;
  turbanMeshes: THREE.Mesh[];
  shirtMeshes: THREE.Mesh[];
  eyelidL: THREE.Mesh;
  eyelidR: THREE.Mesh;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  mouth: THREE.Mesh;
  phase: number;
  blinkTimer: number;
  lastStepHalf: number;
}

export interface FirstPersonHands {
  root: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  sleeveL: THREE.Mesh;
  sleeveR: THREE.Mesh;
  propSocketR: THREE.Group;
  propSocketCenter: THREE.Group;
  phase: number;
}

const loader = new GLTFLoader();
const cachedTemplates = new Map<string, THREE.Group>();

let contactShadowTex: THREE.CanvasTexture | null = null;
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTex) return contactShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  grad.addColorStop(0, 'rgba(16, 8, 3, 0.56)');
  grad.addColorStop(0.55, 'rgba(16, 8, 3, 0.24)');
  grad.addColorStop(1, 'rgba(16, 8, 3, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  contactShadowTex = new THREE.CanvasTexture(c);
  return contactShadowTex;
}

export function createContactShadow(width = 1.0, depth = 1.0, opacity = 0.65): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  m.rotation.x = -Math.PI * 0.5;
  m.position.y = 0.022;
  return m;
}

async function loadTemplate(url: string): Promise<THREE.Group> {
  const existing = cachedTemplates.get(url);
  if (existing) return existing;
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  const box = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(box.min.y)) {
    root.position.y -= box.min.y;
  }
  root.traverse((obj: THREE.Object3D) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  cachedTemplates.set(url, root);
  return root;
}

export async function createCharacter(
  modelUrl: string,
  shirtHex = '#dca95c',
  turbanHex = '#d93d1f',
  showTurban = true,
  roleStyle: CharacterRoleStyle = 'player'
): Promise<ArticulatedCharacter> {
  const tpl = await loadTemplate(modelUrl);
  const clone = tpl.clone(true);

  const wrapper = new THREE.Group();
  wrapper.add(clone);
  wrapper.add(createContactShadow(0.96, 0.96, 0.54));

  const shirtMeshes: THREE.Mesh[] = [];
  const turbanMeshes: THREE.Mesh[] = [];

  const enableShadows = (m: THREE.Object3D) => {
    m.castShadow = true;
    m.receiveShadow = true;
  };

  // Use native photorealistic Blender hero GLB directly when HeroBodyMarker exists
  const isHeroGlb = roleStyle === 'player' && Boolean(clone.getObjectByName('HeroBodyMarker'));
  if (isHeroGlb) {
    clone.traverse((obj: THREE.Object3D) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        enableShadows(m);
        const mat = m.material as THREE.MeshStandardMaterial | undefined;
        if (mat && mat.name?.startsWith('JacketCloth')) {
          mat.color.set(shirtHex);
          mat.envMapIntensity = 0.65;
          shirtMeshes.push(m);
        } else if (mat && obj.name.startsWith('HeroHair')) {
          mat.roughness = 0.48;
          mat.envMapIntensity = 0.9;
          mat.emissive.setHex(0x16110e);
          mat.emissiveIntensity = 0.45;
        } else if (mat && (obj.name.startsWith('HeroBeard') || obj.name.startsWith('HeroMustache'))) {
          mat.roughness = 0.62;
          mat.emissive.setHex(0x0b0907);
          mat.emissiveIntensity = 0.25;
        } else if (mat) {
          mat.envMapIntensity = 0.6;
        }
      }
    });

    const torso = clone.getObjectByName('TorsoPivot') ?? new THREE.Group();
    torso.userData.isHeroGlb = true;
    const head = clone.getObjectByName('HeadPivot') ?? new THREE.Group();
    const armL = clone.getObjectByName('ArmLPivot') ?? new THREE.Group();
    const armR = clone.getObjectByName('ArmRPivot') ?? new THREE.Group();
    const elbowL = (clone.getObjectByName('ElbowLPivot') as THREE.Group) ?? new THREE.Group();
    const elbowR = (clone.getObjectByName('ElbowRPivot') as THREE.Group) ?? new THREE.Group();
    const legL = clone.getObjectByName('LegLPivot') ?? new THREE.Group();
    const legR = clone.getObjectByName('LegRPivot') ?? new THREE.Group();
    const kneeL = (clone.getObjectByName('KneeLPivot') as THREE.Group) ?? new THREE.Group();
    const kneeR = (clone.getObjectByName('KneeRPivot') as THREE.Group) ?? new THREE.Group();
    const handL = clone.getObjectByName('HandL') ?? null;
    const handR = clone.getObjectByName('HandR') ?? null;

    const fallbackMesh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshStandardMaterial());
    fallbackMesh.visible = false;
    const eyelidL = (clone.getObjectByName('EyelidL') as THREE.Mesh) ?? fallbackMesh.clone();
    const eyelidR = (clone.getObjectByName('EyelidR') as THREE.Mesh) ?? fallbackMesh.clone();
    const browL = (clone.getObjectByName('BrowL') as THREE.Mesh) ?? fallbackMesh.clone();
    const browR = (clone.getObjectByName('BrowR') as THREE.Mesh) ?? fallbackMesh.clone();
    const mouth = (clone.getObjectByName('Mouth') as THREE.Mesh) ?? fallbackMesh.clone();

    // Optional Rajasthani Pagri Turban (hidden for original hero look unless toggled in Wardrobe)
    const turbanMat = new THREE.MeshStandardMaterial({ color: turbanHex, roughness: 0.74 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3af48, metalness: 0.8, roughness: 0.28 });
    const turbanGroup = new THREE.Group();
    turbanGroup.position.set(0, 0.275, 0.008);
    const tBase = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.04, 10, 18), turbanMat);
    tBase.rotation.x = Math.PI * 0.48;
    const tWrap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.035, 10, 16), turbanMat);
    tWrap.rotation.x = Math.PI * 0.42;
    tWrap.rotation.z = 0.22;
    tWrap.position.y = 0.035;
    const tCrown = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8), turbanMat);
    tCrown.scale.set(1.05, 0.56, 1.05);
    tCrown.position.y = 0.045;
    turbanGroup.add(tBase, tWrap, tCrown);
    turbanGroup.traverse((o: THREE.Object3D) => {
      if ((o as THREE.Mesh).isMesh) {
        enableShadows(o);
        turbanMeshes.push(o as THREE.Mesh);
        o.visible = showTurban;
      }
    });
    head.add(turbanGroup);

    const handLSocket = new THREE.Group();
    handLSocket.position.set(0, -0.27, -0.02);
    elbowL.add(handLSocket);

    const handRSocket = new THREE.Group();
    handRSocket.position.set(0, -0.27, -0.02);
    elbowR.add(handRSocket);

    const carryTraySocket = new THREE.Group();
    carryTraySocket.position.set(0, 0.18, -0.44);
    torso.add(carryTraySocket);

    // Unused placeholder reference suppression
    void goldMat;

    return {
      root: wrapper,
      torso,
      head,
      armL,
      armR,
      elbowL,
      elbowR,
      legL,
      legR,
      kneeL,
      kneeR,
      handL,
      handR,
      handLSocket,
      handRSocket,
      carryTraySocket,
      turbanMeshes,
      shirtMeshes,
      eyelidL,
      eyelidR,
      browL,
      browR,
      mouth,
      phase: Math.random() * Math.PI * 2,
      blinkTimer: 1.5 + Math.random() * 3.5,
      lastStepHalf: 0,
    };
  }

  // Hide legacy blocky GLB meshes while preserving exact rig pivots & bones for NPC roles!
  let baseSkinHex = roleStyle === 'cust_old' ? 0xb57c59 : roleStyle === 'cust_f' ? 0xcf936a : 0xc68860;
  let basePantHex = 0x333845;
  clone.traverse((obj: THREE.Object3D) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      const n = m.name.toLowerCase();
      if (m.material instanceof THREE.MeshStandardMaterial) {
        if (n.includes('pant')) basePantHex = m.material.color.getHex();
      }
      m.visible = false;
    }
  });

  const torso = clone.getObjectByName('TorsoPivot') ?? new THREE.Group();
  const head = clone.getObjectByName('HeadPivot') ?? new THREE.Group();
  const armL = clone.getObjectByName('ArmLPivot') ?? new THREE.Group();
  const armR = clone.getObjectByName('ArmRPivot') ?? new THREE.Group();
  const legL = clone.getObjectByName('LegLPivot') ?? new THREE.Group();
  const legR = clone.getObjectByName('LegRPivot') ?? new THREE.Group();
  const handL = clone.getObjectByName('HandL') ?? null;
  const handR = clone.getObjectByName('HandR') ?? null;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: baseSkinHex,
    roughness: 0.56,
    metalness: 0.02,
    clearcoat: 0.08,
    clearcoatRoughness: 0.68,
    sheen: 0.24,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xe6b595),
    envMapIntensity: 0.68,
  });
  const shirtMat = new THREE.MeshPhysicalMaterial({
    color: shirtHex,
    roughness: 0.84,
    sheen: 0.52,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(shirtHex).lerp(new THREE.Color(0xffffff), 0.28),
    envMapIntensity: 0.55,
  });
  const pantMat = new THREE.MeshPhysicalMaterial({
    color: roleStyle === 'owner' || roleStyle === 'cust_old' ? 0xeae0cc : basePantHex,
    roughness: 0.86,
    sheen: 0.35,
    sheenRoughness: 0.82,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.45 });
  const hairColor = roleStyle === 'owner' || roleStyle === 'cust_old' ? 0xd2cec8 : 0x1a1410;
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });
  const turbanMat = new THREE.MeshPhysicalMaterial({
    color: turbanHex,
    roughness: 0.74,
    sheen: 0.55,
    sheenRoughness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3af48, metalness: 0.8, roughness: 0.28 });

  // --- 1. Sculpted Torso & Rajasthani Kurta / Clothing ---
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.155, 0.46, 14), shirtMat);
  chest.scale.set(1.18, 1, 0.76);
  chest.position.set(0, 0.31, 0);
  enableShadows(chest);
  shirtMeshes.push(chest);

  const kurtaSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.185, 0.24, 14), shirtMat);
  kurtaSkirt.scale.set(1.12, 1, 0.82);
  kurtaSkirt.position.set(0, 0.01, 0);
  enableShadows(kurtaSkirt);
  shirtMeshes.push(kurtaSkirt);

  const collarBand = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.05, 12), shirtMat);
  collarBand.position.set(0, 0.56, 0);
  shirtMeshes.push(collarBand);

  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.02), goldMat);
  placket.position.set(0, 0.41, -0.132);

  torso.add(chest, kurtaSkirt, collarBand, placket);

  // Role-specific clothing variations
  if (roleStyle === 'owner') {
    // Bhanwarlalji traditional cream/maroon Nehru vest + shoulder gamchha
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x6e2418, roughness: 0.8 });
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.164, 0.42, 14), vestMat);
    vest.scale.set(1.19, 1, 0.78);
    vest.position.set(0, 0.3, 0);
    enableShadows(vest);
    torso.add(vest);
  } else if (roleStyle === 'delivery') {
    const vest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.194, 0.165, 0.38, 14),
      new THREE.MeshStandardMaterial({ color: 0x2c5a7a, roughness: 0.75 })
    );
    vest.scale.set(1.19, 1, 0.78);
    vest.position.set(0, 0.31, 0);
    torso.add(vest);
  } else if (roleStyle === 'cust_f') {
    // Graceful draped dupatta sash over left shoulder
    const dupatta = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.56, 0.29),
      new THREE.MeshStandardMaterial({ color: turbanHex, roughness: 0.76 })
    );
    dupatta.rotation.z = -0.32;
    dupatta.position.set(-0.04, 0.28, -0.01);
    torso.add(dupatta);
  } else if (roleStyle === 'player') {
    // Subtle shoulder angochha scarf accent
    const scarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.44, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xb54422, roughness: 0.82 })
    );
    scarf.position.set(-0.14, 0.33, 0);
    torso.add(scarf);
  }

  // --- 2. Sculpted Head, Expressive Face, Hair, Mustache & Turban ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.11, 12), skinMat);
  neck.position.set(0, 0.045, 0);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), skinMat);
  cranium.scale.set(0.92, 1.08, 0.96);
  cranium.position.set(0, 0.195, 0);
  enableShadows(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skinMat);
  jaw.scale.set(0.9, 0.85, 0.92);
  jaw.position.set(0, 0.135, -0.022);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.052, 6), skinMat);
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0, 0.185, -0.12);

  // Ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), skinMat);
    ear.scale.set(0.5, 1.1, 0.8);
    ear.position.set(sx * 0.115, 0.185, 0.005);
    head.add(ear);
  }

  // Eyes + animated blinking eyelids
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ef, roughness: 0.2 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x241710, roughness: 0.1 });
  const makeEye = (sx: number) => {
    const ey = new THREE.Group();
    ey.position.set(sx * 0.044, 0.205, -0.106);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), eyeWhiteMat);
    sclera.scale.set(1.1, 0.85, 0.65);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), irisMat);
    iris.position.set(0, 0, -0.008);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0185, 10, 6), skinMat);
    lid.scale.set(1.15, 0.15, 0.72);
    lid.position.set(0, 0.012, -0.002);
    ey.add(sclera, iris, lid);
    head.add(ey);
    return lid;
  };
  const eyelidL = makeEye(-1);
  const eyelidR = makeEye(1);

  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.014), hairMat);
  browL.position.set(-0.044, 0.23, -0.11);
  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.014), hairMat);
  browR.position.set(0.044, 0.23, -0.11);

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.01, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x7d362c, roughness: 0.6 })
  );
  mouth.position.set(0, 0.132, -0.11);

  head.add(neck, cranium, jaw, nose, browL, browR, mouth);

  // Hair / Bindi / Mustache / Spectacles by role
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(0.93, 1.05, 0.98);
  hairCap.position.set(0, 0.205, 0.012);
  hairCap.rotation.x = 0.22;
  head.add(hairCap);

  if (roleStyle === 'cust_f') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), hairMat);
    bun.position.set(0, 0.18, 0.125);
    const bindi = new THREE.Mesh(
      new THREE.CircleGeometry(0.009, 8),
      new THREE.MeshStandardMaterial({ color: 0xc91e28, roughness: 0.4 })
    );
    bindi.position.set(0, 0.23, -0.118);
    bindi.rotation.y = Math.PI;
    head.add(bun, bindi);
  } else if (roleStyle === 'owner' || roleStyle === 'cust_old') {
    // Classic Rajasthani handlebar mustache & round glasses
    for (const sx of [-1, 1]) {
      const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.032, 4, 6), hairMat);
      stache.rotation.z = sx * 1.15;
      stache.position.set(sx * 0.025, 0.15, -0.115);
      head.add(stache);
    }
    if (roleStyle === 'owner') {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0xc99c4a, metalness: 0.8, roughness: 0.25 });
      for (const sx of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 6, 12), frameMat);
        rim.position.set(sx * 0.044, 0.204, -0.122);
        head.add(rim);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.004), frameMat);
      bridge.position.set(0, 0.207, -0.122);
      head.add(bridge);
    }
  }

  // Sculpted layered Rajasthani Pagri Turban
  const turbanGroup = new THREE.Group();
  turbanGroup.position.set(0, 0.265, 0.006);
  const tBase = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.042, 10, 18), turbanMat);
  tBase.rotation.x = Math.PI * 0.48;
  const tWrap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.036, 10, 16), turbanMat);
  tWrap.rotation.x = Math.PI * 0.42;
  tWrap.rotation.z = 0.22;
  tWrap.position.y = 0.035;
  const tCrown = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8), turbanMat);
  tCrown.scale.set(1.05, 0.58, 1.05);
  tCrown.position.y = 0.045;
  const tKalgi = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 6), goldMat);
  tKalgi.position.set(0.06, 0.07, -0.075);
  tKalgi.rotation.z = -0.35;
  turbanGroup.add(tBase, tWrap, tCrown, tKalgi);
  turbanGroup.traverse((o: THREE.Object3D) => {
    if ((o as THREE.Mesh).isMesh) {
      enableShadows(o);
      if (o !== tKalgi) turbanMeshes.push(o as THREE.Mesh);
      o.visible = showTurban;
    }
  });
  head.add(turbanGroup);

  // --- 3. Sculpted Articulated Arms (Shoulder + Upper Arm + ElbowPivot + Forearm + Hand) ---
  const buildArm = (pivot: THREE.Object3D, side: -1 | 1) => {
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), shirtMat);
    shoulderCap.position.set(0, -0.02, 0);
    enableShadows(shoulderCap);
    shirtMeshes.push(shoulderCap);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.22, 10), shirtMat);
    upperArm.position.set(0, -0.13, 0);
    enableShadows(upperArm);
    shirtMeshes.push(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.24, 0);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.034, 0.21, 10), skinMat);
    forearm.position.set(0, -0.11, 0);
    enableShadows(forearm);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skinMat);
    palm.scale.set(0.8, 1.15, 0.95);
    palm.position.set(0, -0.24, 0);
    enableShadows(palm);

    elbow.add(forearm, palm);
    if (side === 1) {
      const kada = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.007, 6, 12), goldMat);
      kada.rotation.x = Math.PI * 0.5;
      kada.position.set(0, -0.2, 0);
      elbow.add(kada);
    }

    pivot.add(shoulderCap, upperArm, elbow);
    return { elbow, palm };
  };

  const leftArmBuilt = buildArm(armL, -1);
  const rightArmBuilt = buildArm(armR, 1);

  // --- 4. Sculpted Articulated Legs (Hip + Thigh + KneePivot + Shin + Mojari Shoe) ---
  const buildLeg = (pivot: THREE.Object3D) => {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.42, 10), pantMat);
    thigh.position.set(0, -0.21, 0);
    enableShadows(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.046, 0.39, 10), pantMat);
    shin.position.set(0, -0.195, 0);
    enableShadows(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.068, 0.19), shoeMat);
    shoe.position.set(0, -0.405, -0.035);
    enableShadows(shoe);

    knee.add(shin, shoe);
    pivot.add(thigh, knee);
    return knee;
  };

  const kneeL = buildLeg(legL);
  const kneeR = buildLeg(legR);

  // Sockets attached cleanly to Elbow ends / Torso front so held props track bent arms!
  const handLSocket = new THREE.Group();
  handLSocket.position.set(0, -0.24, -0.02);
  leftArmBuilt.elbow.add(handLSocket);

  const handRSocket = new THREE.Group();
  handRSocket.position.set(0, -0.24, -0.02);
  rightArmBuilt.elbow.add(handRSocket);

  const carryTraySocket = new THREE.Group();
  carryTraySocket.position.set(0, 0.18, -0.44);
  torso.add(carryTraySocket);

  return {
    root: wrapper,
    torso,
    head,
    armL,
    armR,
    elbowL: leftArmBuilt.elbow,
    elbowR: rightArmBuilt.elbow,
    legL,
    legR,
    kneeL,
    kneeR,
    handL,
    handR,
    handLSocket,
    handRSocket,
    carryTraySocket,
    turbanMeshes,
    shirtMeshes,
    eyelidL,
    eyelidR,
    browL,
    browR,
    mouth,
    phase: Math.random() * Math.PI * 2,
    blinkTimer: 1.5 + Math.random() * 3.5,
    lastStepHalf: 0,
  };
}

export function applyCharacterAppearance(
  char: ArticulatedCharacter,
  shirtHex: string,
  hasTurban: boolean,
  turbanHex: string
): void {
  for (const m of char.shirtMeshes) {
    if (m.material instanceof THREE.MeshStandardMaterial) {
      m.material.color.set(shirtHex);
    }
  }
  for (const m of char.turbanMeshes) {
    m.visible = hasTurban;
    if (m.material instanceof THREE.MeshStandardMaterial) {
      m.material.color.set(turbanHex);
    }
  }
}

export function createSnackMesh(snack: SnackId, burnt = false, overcooked = false): THREE.Group {
  const g = new THREE.Group();
  const darken = (hex: number) => (burnt ? 0x261c17 : overcooked ? 0x8a481e : hex);

  if (snack === 'kachori') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.086, 12, 10),
      new THREE.MeshStandardMaterial({ color: darken(0xdc9134), roughness: 0.58 })
    );
    body.scale.set(1.16, 0.54, 1.16);
    body.position.y = 0.032;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.078, 0.015, 6, 14),
      new THREE.MeshStandardMaterial({ color: darken(0xc97b24), roughness: 0.65 })
    );
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.032;
    g.add(body, rim);
    if (!burnt) {
      const garnish = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0x3b8f3a, roughness: 0.5 })
      );
      garnish.scale.set(1.2, 0.45, 1.2);
      garnish.position.y = 0.075;
      g.add(garnish);
    }
  } else if (snack === 'samosa') {
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(0.088, 0.14, 3),
      new THREE.MeshStandardMaterial({ color: darken(0xe0a244), roughness: 0.54 })
    );
    m.position.y = 0.068;
    const edge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.086, 0.014, 3),
      new THREE.MeshStandardMaterial({ color: darken(0xc27c22), roughness: 0.65 })
    );
    edge.position.y = 0.01;
    g.add(m, edge);
  } else if (snack === 'mirchi_bada') {
    const m = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, 0.11, 6, 10),
      new THREE.MeshStandardMaterial({ color: darken(0xd4912a), roughness: 0.62 })
    );
    m.rotation.z = 0.48;
    m.position.y = 0.048;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.012, 0.045, 6),
      new THREE.MeshStandardMaterial({ color: burnt ? 0x2a241f : 0x2f7529, roughness: 0.75 })
    );
    stem.rotation.z = 0.52;
    stem.position.set(-0.07, 0.095, 0);
    g.add(m, stem);
  } else if (snack === 'jalebi') {
    const jMat = new THREE.MeshStandardMaterial({
      color: darken(0xf77d19),
      roughness: 0.16,
      metalness: 0.08,
      emissive: burnt ? 0x000000 : 0x421800,
    });
    const outer = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 7, 16), jMat);
    outer.rotation.x = Math.PI * 0.5;
    outer.position.y = 0.022;
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.015, 7, 14), jMat);
    inner.rotation.x = Math.PI * 0.5;
    inner.position.y = 0.028;
    g.add(outer, inner);
  } else if (snack === 'chai') {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.038, 0.115, 12),
      new THREE.MeshStandardMaterial({ color: 0xba653b, roughness: 0.82 })
    );
    cup.position.y = 0.058;
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(0.054, 0.007, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xa6532c, roughness: 0.85 })
    );
    lip.rotation.x = Math.PI * 0.5;
    lip.position.y = 0.113;
    const tea = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.014, 12),
      new THREE.MeshStandardMaterial({ color: burnt ? 0x1e140e : 0xd4965a, roughness: 0.18 })
    );
    tea.position.y = 0.106;
    g.add(cup, lip, tea);
  } else {
    const pkt = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.155, 0.048),
      new THREE.MeshStandardMaterial({ color: 0xd94322, roughness: 0.34, metalness: 0.25 })
    );
    pkt.position.y = 0.078;
    const label = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.085, 0.052),
      new THREE.MeshStandardMaterial({ color: 0xf9d152, roughness: 0.42 })
    );
    label.position.y = 0.082;
    const seal = new THREE.Mesh(
      new THREE.BoxGeometry(0.132, 0.014, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xd8e0e6, metalness: 0.8, roughness: 0.25 })
    );
    seal.position.y = 0.158;
    g.add(pkt, label, seal);
  }
  return g;
}

export function buildCarriedPropMesh(item: CarriedItem | null): THREE.Group | null {
  if (!item) return null;
  const g = new THREE.Group();

  if (item.kind === 'cloth') {
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x3882b8, roughness: 0.9 })
    );
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.184, 0.042, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.9 })
    );
    g.add(cloth, stripe);
    return g;
  }

  if (item.kind === 'prop') {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.28, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x87542b, roughness: 0.8 })
    );
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.37, 0.06, 0.33),
      new THREE.MeshStandardMaterial({ color: 0xc29248, roughness: 0.6 })
    );
    g.add(crate, band);
    return g;
  }

  if (item.kind === 'ingredient') {
    const colors: Record<string, number> = {
      dough: 0xf2dfc0,
      filling: 0x9c4824,
      milk: 0xf7f7f2,
      water: 0x7bc7e8,
      tea_leaves: 0x3b2818,
      sugar: 0xffffff,
      bhujia_stock: 0xe6a632,
      packet: 0xd94e28,
      batter: 0xf59527,
    };
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.09, 0.11, 14),
      new THREE.MeshStandardMaterial({ color: 0xc2ccd4, metalness: 0.72, roughness: 0.26 })
    );
    const content = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 12, 8),
      new THREE.MeshStandardMaterial({ color: colors[item.ingredient] ?? 0xead4aa, roughness: 0.72 })
    );
    content.scale.set(1, 0.55, 1);
    content.position.y = 0.05;
    g.add(bowl, content);
    return g;
  }

  if (item.kind === 'raw_shaped') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.15, 0.025, 16),
      new THREE.MeshStandardMaterial({ color: 0xd2dae0, metalness: 0.75, roughness: 0.22 })
    );
    g.add(plate);
    for (let i = 0; i < Math.min(4, item.qty); i++) {
      const raw = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xebd7ae, roughness: 0.85 })
      );
      raw.scale.set(1.1, 0.65, 1.1);
      raw.position.set(((i % 2) - 0.5) * 0.11, 0.04, (Math.floor(i / 2) - 0.5) * 0.11);
      g.add(raw);
    }
    return g;
  }

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xdbe2e8, metalness: 0.82, roughness: 0.18 });
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.215, 0.024, 20), steelMat);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.013, 8, 20), steelMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.015;
  const liner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.21, 0.004, 18),
    new THREE.MeshStandardMaterial({ color: 0xf7edd7, roughness: 0.92 })
  );
  liner.position.y = 0.014;
  const katori = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.032, 10), steelMat);
  katori.position.set(0, 0.028, 0);
  const chutney = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.008, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b8f38, roughness: 0.35 })
  );
  chutney.position.set(0, 0.042, 0);
  g.add(tray, rim, liner, katori, chutney);

  const count = Math.min(6, item.items.length);
  for (let i = 0; i < count; i++) {
    const it = item.items[i];
    const sm = createSnackMesh(it.snack, it.burnt, it.overcooked);
    const angle = (i / Math.max(1, count)) * Math.PI * 2;
    const rad = count === 1 ? 0.095 : 0.125;
    sm.position.set(Math.cos(angle) * rad, 0.022, Math.sin(angle) * rad);
    g.add(sm);
  }
  return g;
}

export function attachCarriedVisualToCharacter(
  char: ArticulatedCharacter,
  item: CarriedItem | null
): void {
  char.handRSocket.clear();
  char.carryTraySocket.clear();
  const mesh = buildCarriedPropMesh(item);
  if (!mesh) return;

  if (item?.kind === 'cloth') {
    char.handRSocket.add(mesh);
  } else {
    char.carryTraySocket.add(mesh);
  }
}

export function createFirstPersonHands(shirtHex: string): FirstPersonHands {
  const root = new THREE.Group();
  root.position.set(0, -0.26, -0.42);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc58b64, roughness: 0.58 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.68 });
  const cuffTabMat = new THREE.MeshStandardMaterial({ color: 0x242829, roughness: 0.5 });

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.24, -0.05, 0.05);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.34, 14), sleeveMat);
    sleeve.rotation.x = Math.PI * 0.45;
    sleeve.position.set(-side * 0.01, -0.025, -0.03);

    const cuffStrap = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.044), cuffTabMat);
    cuffStrap.position.set(side * 0.035, -0.008, -0.17);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.075, 12), skinMat);
    forearm.rotation.x = Math.PI * 0.46;
    forearm.position.set(-side * 0.032, -0.005, -0.205);

    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.038, 6, 10), skinMat);
    palm.rotation.x = Math.PI * 0.5;
    palm.scale.set(1.28, 1.0, 0.58);
    palm.position.set(-side * 0.044, 0.004, -0.255);

    arm.add(sleeve, cuffStrap, forearm, palm);
    // Natural staggered 5 fingers curving softly in 1st-person
    const fingerSpecs = [
      { ox: -0.022, len: 0.038, z: -0.304 },
      { ox: -0.007, len: 0.044, z: -0.309 },
      { ox: 0.008, len: 0.040, z: -0.306 },
      { ox: 0.022, len: 0.031, z: -0.298 },
    ];
    for (const fs of fingerSpecs) {
      const fx = -side * 0.044 + fs.ox * side;
      const fin = new THREE.Mesh(new THREE.CapsuleGeometry(0.0056, fs.len, 4, 8), skinMat);
      fin.rotation.x = Math.PI * 0.64;
      fin.position.set(fx, -0.004, fs.z);
      arm.add(fin);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.032, 4, 8), skinMat);
    thumb.rotation.set(Math.PI * 0.45, 0, -side * 0.55);
    thumb.position.set(-side * 0.075, 0.006, -0.27);
    arm.add(thumb);
    return { arm, sleeve };
  };

  const left = makeArm(-1);
  const right = makeArm(1);
  root.add(left.arm, right.arm);

  const propSocketR = new THREE.Group();
  propSocketR.position.set(-0.04, 0.04, -0.27);
  right.arm.add(propSocketR);

  const propSocketCenter = new THREE.Group();
  propSocketCenter.position.set(0, 0.02, -0.24);
  root.add(propSocketCenter);

  return {
    root,
    armL: left.arm,
    armR: right.arm,
    sleeveL: left.sleeve,
    sleeveR: right.sleeve,
    propSocketR,
    propSocketCenter,
    phase: 0,
  };
}

export function updateFirstPersonHands(
  fp: FirstPersonHands,
  anim: AnimState,
  carrying: boolean,
  dt: number,
  shirtHex?: string
): void {
  if (shirtHex) {
    (fp.sleeveL.material as THREE.MeshStandardMaterial).color.set(shirtHex);
    (fp.sleeveR.material as THREE.MeshStandardMaterial).color.set(shirtHex);
  }
  const isLocomoting = anim === 'walk' || anim === 'run' || anim === 'crouch_walk' || anim === 'wade';
  const spd = anim === 'run' ? 11 : anim === 'walk' ? 7 : isLocomoting ? 5.2 : 4.5;
  fp.phase += dt * spd;

  const isAction =
    anim === 'fry' ||
    anim === 'stir_tea' ||
    anim === 'pour_tea' ||
    anim === 'pack_bhujia' ||
    anim === 'clean' ||
    anim === 'pickup' ||
    anim === 'open_storage' ||
    anim === 'handover' ||
    anim === 'eat' ||
    anim === 'open_door' ||
    anim === 'punch' ||
    anim === 'collect_pay' ||
    anim === 'work';

  fp.root.visible = carrying || isAction || isLocomoting;

  const bobX = isLocomoting ? Math.sin(fp.phase) * 0.018 : 0;
  const bobY = isLocomoting ? Math.abs(Math.cos(fp.phase)) * 0.016 : Math.sin(fp.phase * 0.5) * 0.005;

  let lx = -0.24;
  let rx = 0.24;
  let ly = -0.05;
  let ry = -0.05;
  let rz = 0;

  if (carrying) {
    lx = -0.17;
    rx = 0.17;
    ly = -0.02;
    ry = -0.02;
  }
  if (anim === 'stir_tea') {
    rx = 0.14 + Math.cos(fp.phase * 2.2) * 0.05;
    ry = -0.01 + Math.sin(fp.phase * 2.2) * 0.04;
  } else if (anim === 'pour_tea') {
    ry = 0.05;
    rz = 0.45;
  } else if (anim === 'clean') {
    rx = 0.12 + Math.sin(fp.phase * 2.8) * 0.12;
    ry = -0.02;
  } else if (anim === 'fry' || anim === 'work' || anim === 'pack_bhujia') {
    ly = -0.04 + Math.sin(fp.phase * 2.0) * 0.04;
    ry = -0.04 - Math.sin(fp.phase * 2.0) * 0.04;
  } else if (anim === 'handover' || anim === 'pickup' || anim === 'open_storage' || anim === 'open_door' || anim === 'collect_pay') {
    ly = 0.04;
    ry = 0.04;
  } else if (anim === 'eat') {
    ry = 0.09 + Math.sin(fp.phase * 2.4) * 0.05;
    rx = 0.1;
  } else if (anim === 'punch') {
    ry = 0.05;
    rx = 0.14;
    rz = -0.22;
    fp.armR.position.set(rx, ry, -0.16);
    fp.root.position.set(bobX, -0.26 + bobY, -0.42);
    fp.armL.position.set(lx, ly, 0.05);
    return;
  }

  fp.root.position.set(bobX, -0.26 + bobY, -0.42);
  fp.armL.position.set(lx, ly, 0.05);
  fp.armR.position.set(rx, ry, 0.05);
  fp.armR.rotation.z = rz;
}

export function attachCarriedVisualToFirstPerson(
  fp: FirstPersonHands,
  item: CarriedItem | null
): void {
  fp.propSocketR.clear();
  fp.propSocketCenter.clear();
  const mesh = buildCarriedPropMesh(item);
  if (!mesh) return;
  if (item?.kind === 'cloth') {
    fp.propSocketR.add(mesh);
  } else {
    fp.propSocketCenter.add(mesh);
  }
}

export function updateCharacterAnimation(
  char: ArticulatedCharacter,
  state: AnimState,
  dt: number,
  onFootstep?: () => void,
  carrying = false,
  expr: FacialExpression = 'neutral',
  turnLean = 0,
  carryWeightFactor = 0,
  opts?: CharacterAnimOptions
): void {
  const safeDt = Math.min(0.05, Math.max(0.0005, dt));
  const speedScale = opts?.surfaceSpeedScale ?? 1.0;
  const speed =
    state === 'run'
      ? 12.2 * speedScale
      : state === 'walk'
      ? 7.8 * speedScale
      : state === 'crouch_walk' || state === 'wade'
      ? 5.6 * speedScale
      : state === 'work' || state === 'fry' || state === 'stir_tea' || state === 'clean' || state === 'pack_bhujia' || state === 'eat'
      ? 6.4
      : 2.2;
  char.phase += safeDt * speed;

  // Natural blinking & facial expression morphing
  char.blinkTimer -= dt;
  if (char.blinkTimer <= -0.11) {
    char.blinkTimer = 2.0 + Math.random() * 3.8;
  }
  const blinkScaleY = char.blinkTimer <= 0 ? 1.1 : 0.14;
  char.eyelidL.scale.y = blinkScaleY;
  char.eyelidR.scale.y = blinkScaleY;

  if (expr === 'happy') {
    char.browL.position.y = 0.236;
    char.browR.position.y = 0.236;
    char.browL.rotation.z = 0.08;
    char.browR.rotation.z = -0.08;
    char.mouth.scale.set(1.25, 1.35, 1);
  } else if (expr === 'angry') {
    char.browL.position.y = 0.223;
    char.browR.position.y = 0.223;
    char.browL.rotation.z = -0.22;
    char.browR.rotation.z = 0.22;
    char.mouth.scale.set(0.85, 1.1, 1);
  } else if (expr === 'speaking') {
    char.browL.position.y = 0.232;
    char.browR.position.y = 0.232;
    char.browL.rotation.z = 0;
    char.browR.rotation.z = 0;
    char.mouth.scale.set(1.0, 1.2 + Math.abs(Math.sin(char.phase * 5.0)) * 1.4, 1);
  } else {
    char.browL.position.y = 0.23;
    char.browR.position.y = 0.23;
    char.browL.rotation.z = 0;
    char.browR.rotation.z = 0;
    char.mouth.scale.set(1, 1, 1);
  }

  const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, t);
  const k = 1 - Math.exp(-15.5 * safeDt);
  const armSign = char.torso?.userData?.isHeroGlb ? -1 : 1;
  const slopeFwd = THREE.MathUtils.clamp(opts?.slopeFwd ?? 0, -0.45, 0.45);
  const slopeRight = THREE.MathUtils.clamp(opts?.slopeRight ?? 0, -0.45, 0.45);
  const landingSquash = THREE.MathUtils.clamp(opts?.landingSquash ?? 0, 0, 1);

  let targetLegL = 0;
  let targetLegR = 0;
  let targetKneeL = 0;
  let targetKneeR = 0;
  let targetArmL = 0;
  let targetArmR = 0;
  let targetElbowL = 0.16;
  let targetElbowR = 0.16;
  let targetArmLZ = 0.11 * armSign;
  let targetArmRZ = -0.11 * armSign;
  let targetTorsoX = 0;
  let targetTorsoZ = THREE.MathUtils.clamp(turnLean + slopeRight * 0.25, -0.18, 0.18);
  let targetTorsoY = 0.86;
  let targetHeadX = THREE.MathUtils.clamp(opts?.lookAtPitch ?? 0, -0.35, 0.35);
  let targetHeadY = THREE.MathUtils.clamp(turnLean * 0.9 + (opts?.lookAtYaw ?? 0), -0.55, 0.55);

  if (state === 'idle' || state === 'carry') {
    const breath = Math.sin(char.phase) * 0.025;
    if (state === 'carry' || carrying) {
      targetArmL = 0.62 + breath * 0.4;
      targetArmR = 0.62 + breath * 0.4;
      targetElbowL = 0.82;
      targetElbowR = 0.82;
      targetArmLZ = 0.12 * armSign;
      targetArmRZ = -0.12 * armSign;
      targetTorsoX = -0.05 - carryWeightFactor * 0.08;
    } else {
      targetArmL = breath;
      targetArmR = -breath;
      targetElbowL = 0.16 + breath * 0.5;
      targetElbowR = 0.16 - breath * 0.5;
    }
    targetHeadX = Math.sin(char.phase * 0.45) * 0.03;
    targetHeadY += Math.sin(char.phase * 0.28) * 0.08;
  } else if (state === 'walk' || state === 'run' || state === 'wade') {
    const isWade = state === 'wade';
    const amp = state === 'run' ? 0.78 : isWade ? 0.56 : 0.48;
    const s = Math.sin(char.phase);
    targetLegL = s * amp + Math.max(0, -slopeFwd) * 0.28;
    targetLegR = -s * amp + Math.max(0, -slopeFwd) * 0.28;
    // Knees bend backward (-X rotation folds shin toward +Z behind leg) + high lift when wading
    const kneeGain = state === 'run' ? 0.85 : isWade ? 0.72 : 0.42;
    targetKneeL = -Math.max(0.06, -Math.cos(char.phase) * kneeGain + (isWade ? 0.28 : 0.12));
    targetKneeR = -Math.max(0.06, Math.cos(char.phase) * kneeGain + (isWade ? 0.28 : 0.12));

    if (carrying) {
      targetArmL = 0.64;
      targetArmR = 0.64;
      targetElbowL = 0.84;
      targetElbowR = 0.84;
      targetArmLZ = 0.12 * armSign;
      targetArmRZ = -0.12 * armSign;
      targetTorsoX = -0.07 - carryWeightFactor * 0.09;
    } else if (isWade) {
      targetArmL = -s * 0.35 + 0.18;
      targetArmR = s * 0.35 + 0.18;
      targetArmLZ = 0.32 * armSign;
      targetArmRZ = -0.32 * armSign;
      targetElbowL = 0.52;
      targetElbowR = 0.52;
      targetTorsoX = -0.08;
    } else {
      targetArmL = -s * amp * 0.78;
      targetArmR = s * amp * 0.78;
      targetElbowL = state === 'run' ? 0.95 : 0.25 + Math.max(0, -s) * 0.22;
      targetElbowR = state === 'run' ? 0.95 : 0.25 + Math.max(0, s) * 0.22;
      targetTorsoX = (state === 'run' ? -0.14 : -0.04) + slopeFwd * 0.24;
    }
    targetTorsoY = 0.86 + Math.abs(Math.cos(char.phase)) * (state === 'run' ? 0.05 : 0.022);

    const half = Math.floor(char.phase / Math.PI);
    if (half !== char.lastStepHalf) {
      char.lastStepHalf = half;
      if (onFootstep) onFootstep();
    }
  } else if (state === 'crouch' || state === 'crouch_walk') {
    const isMoving = state === 'crouch_walk';
    const s = isMoving ? Math.sin(char.phase) : 0;
    const breath = Math.sin(char.phase * 0.9) * 0.015;
    targetLegL = 0.76 + s * 0.36;
    targetLegR = 0.76 - s * 0.36;
    targetKneeL = -1.26 - (isMoving ? Math.max(0, -Math.cos(char.phase)) * 0.22 : 0);
    targetKneeR = -1.26 - (isMoving ? Math.max(0, Math.cos(char.phase)) * 0.22 : 0);
    targetArmL = carrying ? 0.65 : 0.26 - s * 0.24 + breath;
    targetArmR = carrying ? 0.65 : 0.26 + s * 0.24 - breath;
    targetElbowL = carrying ? 0.82 : 0.58;
    targetElbowR = carrying ? 0.82 : 0.58;
    targetTorsoX = -0.22;
    targetTorsoY = 0.58 + (isMoving ? Math.abs(Math.cos(char.phase)) * 0.018 : 0);
    if (isMoving) {
      const half = Math.floor(char.phase / Math.PI);
      if (half !== char.lastStepHalf) {
        char.lastStepHalf = half;
        if (onFootstep) onFootstep();
      }
    }
  } else if (state === 'jump') {
    targetLegL = 0.38;
    targetLegR = -0.25;
    targetKneeL = -0.48;
    targetKneeR = -0.58;
    targetArmL = 0.75;
    targetArmR = 0.75;
    targetElbowL = 0.4;
    targetElbowR = 0.4;
    targetTorsoX = 0.06;
  } else if (state === 'work' || state === 'pack_bhujia') {
    targetArmL = 0.65 + Math.sin(char.phase * 1.6) * 0.2;
    targetArmR = 0.65 - Math.sin(char.phase * 1.6) * 0.2;
    targetElbowL = 0.72;
    targetElbowR = 0.72;
    targetTorsoX = -0.14;
    targetHeadX = -0.2;
  } else if (state === 'pickup' || state === 'open_storage' || state === 'open_door') {
    targetArmL = state === 'open_door' ? 0.25 : 0.78;
    targetArmR = 0.88;
    targetElbowL = 0.35;
    targetElbowR = 0.48;
    targetTorsoX = state === 'open_door' ? -0.06 : -0.16;
    targetHeadX = -0.12;
  } else if (state === 'fry') {
    targetArmL = 0.32;
    targetArmR = 0.78 + Math.sin(char.phase * 1.8) * 0.22;
    targetElbowL = 0.45;
    targetElbowR = 0.62;
    targetTorsoX = -0.11;
    targetHeadX = -0.2;
  } else if (state === 'stir_tea') {
    targetArmL = 0.4;
    targetArmR = 0.74;
    targetElbowR = 0.68;
    targetArmRZ = Math.sin(char.phase * 2.2) * 0.22;
    targetTorsoX = -0.1;
  } else if (state === 'pour_tea') {
    targetArmL = 0.52;
    targetArmR = 0.96;
    targetElbowR = 0.55;
    targetArmRZ = -0.35;
    targetHeadX = -0.15;
  } else if (state === 'clean') {
    targetArmL = 0.42;
    targetArmR = 0.74;
    targetElbowR = 0.46;
    targetArmRZ = Math.sin(char.phase * 2.6) * 0.36;
    targetTorsoX = -0.16;
    targetHeadX = -0.22;
  } else if (state === 'handover' || state === 'collect_pay') {
    targetArmL = 0.55;
    targetArmR = 0.96 + (state === 'collect_pay' ? Math.sin(char.phase * 2.5) * 0.1 : 0);
    targetElbowR = 0.48;
    targetTorsoX = -0.06;
  } else if (state === 'eat') {
    targetArmL = 0.55;
    targetElbowL = 0.75;
    targetArmR = 0.78 + Math.sin(char.phase * 2.1) * 0.16;
    targetElbowR = 1.25 + Math.sin(char.phase * 2.1) * 0.25;
    targetHeadX = -0.12 + Math.sin(char.phase * 2.1) * 0.08;
  } else if (state === 'phone') {
    targetArmL = 0.15;
    targetArmR = 0.85;
    targetElbowR = 1.35;
    targetArmRZ = 0.18 * armSign;
    targetHeadX = -0.22;
  } else if (state === 'react_happy') {
    targetArmL = 0.95 + Math.sin(char.phase * 2.0) * 0.18;
    targetArmR = 0.95 + Math.sin(char.phase * 2.0) * 0.18;
    targetElbowL = 0.65;
    targetElbowR = 0.65;
    targetTorsoY = 0.86 + Math.abs(Math.sin(char.phase * 2.0)) * 0.04;
  } else if (state === 'react_angry') {
    targetArmL = 0.45;
    targetArmR = 0.72 + Math.sin(char.phase * 3.0) * 0.2;
    targetElbowL = 0.85;
    targetElbowR = 0.45;
    targetHeadY += Math.sin(char.phase * 3.5) * 0.25;
  } else if (state === 'punch') {
    const swing = Math.sin(char.phase * 3.2);
    targetLegL = 0.24;
    targetLegR = -0.28;
    targetKneeL = -0.22;
    targetKneeR = -0.16;
    targetArmL = 0.92;
    targetElbowL = 1.18;
    targetArmR = 1.48 + Math.max(0, swing) * 0.28;
    targetElbowR = 0.35;
    targetArmRZ = 0.12 * armSign;
    targetTorsoX = -0.14;
    targetTorsoZ = -0.18 * armSign;
    targetHeadX = -0.06;
  } else if (state === 'sit') {
    targetLegL = 1.22;
    targetLegR = 1.22;
    targetKneeL = -1.2;
    targetKneeR = -1.2;
    targetArmL = 0.48;
    targetArmR = 0.48;
    targetElbowL = 0.65;
    targetElbowR = 0.65;
    targetTorsoY = 0.64;
  }

  // Slope pelvis drop + landing squash IK so feet stay planted on Thar sand dunes & stairs
  const slopeDrop = Math.abs(slopeFwd) * 0.14 + Math.abs(slopeRight) * 0.08;
  const squashDrop = landingSquash * 0.16;
  targetTorsoY = Math.max(0.48, targetTorsoY - slopeDrop - squashDrop);
  targetKneeL -= landingSquash * 0.42 + Math.abs(slopeFwd) * 0.22;
  targetKneeR -= landingSquash * 0.42 + Math.abs(slopeFwd) * 0.22;
  targetLegL += landingSquash * 0.22;
  targetLegR += landingSquash * 0.22;

  if (char.legL) char.legL.rotation.x = lerp(char.legL.rotation.x, targetLegL, k);
  if (char.legR) char.legR.rotation.x = lerp(char.legR.rotation.x, targetLegR, k);
  char.kneeL.rotation.x = lerp(char.kneeL.rotation.x, targetKneeL, k);
  char.kneeR.rotation.x = lerp(char.kneeR.rotation.x, targetKneeR, k);

  if (char.armL) {
    char.armL.rotation.x = lerp(char.armL.rotation.x, targetArmL, k);
    char.armL.rotation.z = lerp(char.armL.rotation.z, targetArmLZ, k);
  }
  if (char.armR) {
    char.armR.rotation.x = lerp(char.armR.rotation.x, targetArmR, k);
    char.armR.rotation.z = lerp(char.armR.rotation.z, targetArmRZ, k);
  }
  char.elbowL.rotation.x = lerp(char.elbowL.rotation.x, targetElbowL, k);
  char.elbowR.rotation.x = lerp(char.elbowR.rotation.x, targetElbowR, k);

  if (char.torso) {
    char.torso.rotation.x = lerp(char.torso.rotation.x, targetTorsoX, k);
    char.torso.rotation.z = lerp(char.torso.rotation.z, targetTorsoZ, k);
    char.torso.position.y = lerp(char.torso.position.y, targetTorsoY, k);
  }
  if (char.head) {
    char.head.rotation.x = lerp(char.head.rotation.x, targetHeadX, k);
    char.head.rotation.y = lerp(char.head.rotation.y, targetHeadY, k);
  }
}
