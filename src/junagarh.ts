import * as THREE from 'three';
import { EnvironmentSystem } from './environment';

export interface FortCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface JunagarhRefs {
  group: THREE.Group;
  surajPolPos: THREE.Vector3;
  flagMesh: THREE.Mesh;
  flagGeo: THREE.PlaneGeometry;
  baseFlagPositions: Float32Array;
}

function addFortCollider(
  list: FortCollider[],
  originX: number,
  originZ: number,
  lx: number,
  lz: number,
  sx: number,
  sz: number
): void {
  const cx = originX + lx;
  const cz = originZ + lz;
  list.push({
    minX: cx - sx * 0.5,
    maxX: cx + sx * 0.5,
    minZ: cz - sz * 0.5,
    maxZ: cz + sz * 0.5,
  });
}

function makeDulmeraStoneTexture(anisotropy: number, darkShade = false): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const btx = b.getContext('2d')!;

  ctx.fillStyle = darkShade ? '#a65c37' : '#cf7f4c';
  ctx.fillRect(0, 0, w, h);
  btx.fillStyle = '#888888';
  btx.fillRect(0, 0, w, h);

  // Subtle horizontal Dulmera ashlar sandstone masonry courses + natural grain
  const rows = 16;
  const rowH = h / rows;
  let seed = darkShade ? 913 : 427;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 6 + (r % 2);
    const colW = w / cols;
    const xOff = r % 2 === 0 ? 0 : colW * 0.45;
    for (let col = -1; col <= cols; col++) {
      const bx = col * colW + xOff;
      const v = rnd();
      const baseR = darkShade ? 156 : 206;
      const baseG = darkShade ? 86 : 124;
      const baseB = darkShade ? 52 : 76;
      const delta = (v - 0.5) * 24;
      const warm = (rnd() - 0.5) * 10;
      ctx.fillStyle = `rgb(${Math.round(baseR + delta + warm)}, ${Math.round(baseG + delta * 0.7)}, ${Math.round(
        baseB + delta * 0.45
      )})`;
      ctx.fillRect(bx + 1, y + 1, colW - 2, rowH - 2);

      const bv = Math.round(115 + v * 50);
      btx.fillStyle = `rgb(${bv},${bv},${bv})`;
      btx.fillRect(bx + 2, y + 2, colW - 4, rowH - 4);
    }
    // Mortar joint
    ctx.fillStyle = 'rgba(72, 34, 18, 0.28)';
    ctx.fillRect(0, y, w, 1.5);
    btx.fillStyle = '#404040';
    btx.fillRect(0, y, w, 2);
  }

  // Natural weathering & desert patina streaks
  for (let i = 0; i < 650; i++) {
    const px = rnd() * w;
    const py = rnd() * h;
    const r = 1 + rnd() * 3.5;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(244, 198, 152, 0.14)' : 'rgba(64, 30, 16, 0.12)';
    ctx.fillRect(px, py, r, r * (1 + rnd() * 2));
  }

  const grad = ctx.createLinearGradient(0, h * 0.65, 0, h);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(66, 36, 22, 0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function makeElephantPlanterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#b94c2c';
  ctx.fillRect(0, 0, 512, 128);

  // Decorative white Rajasthani rectangular panels & folk elephants matching Suraj Pol planters
  const panels = 4;
  const pw = 512 / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * pw;
    ctx.strokeStyle = '#f8f1e4';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 8, 10, pw - 16, 108);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 14, 16, pw - 28, 96);

    // Stylized white elephant / mandala in center of panel
    const ex = x + pw * 0.5;
    const ey = 68;
    ctx.fillStyle = '#f8f1e4';
    // Body & head
    ctx.beginPath();
    ctx.ellipse(ex - 4, ey + 2, 18, 12, 0, 0, Math.PI * 2);
    ctx.arc(ex + 16, ey - 3, 9, 0, Math.PI * 2);
    ctx.fill();
    // Legs
    ctx.fillRect(ex - 16, ey + 8, 5, 16);
    ctx.fillRect(ex - 6, ey + 8, 5, 16);
    ctx.fillRect(ex + 5, ey + 8, 5, 16);
    // Raised trunk & tusk
    ctx.strokeStyle = '#f8f1e4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ex + 22, ey - 2);
    ctx.quadraticCurveTo(ex + 32, ey + 8, ex + 26, ey + 20);
    ctx.stroke();
    // Decorative blanket / lotus
    ctx.fillStyle = '#d9693b';
    ctx.fillRect(ex - 13, ey - 8, 16, 10);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCourtyardSignTexture(title: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 140;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f1d28';
  ctx.fillRect(0, 0, 512, 140);
  ctx.strokeStyle = '#f5ede0';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 124);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px Spectral, sans-serif';
  ctx.fillText(title, 256, 52);
  ctx.fillStyle = '#f5d284';
  ctx.font = 'bold 20px Spectral, sans-serif';
  ctx.fillText(sub, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoundedKanguraGeometry(width = 1.08, height = 1.48, depth = 0.42): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const archR = hw;
  const bodyH = height - archR;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, bodyH);
  shape.absarc(0, bodyH, archR, 0, Math.PI, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function createPointedArchPortalGeometry(
  outerW: number,
  outerH: number,
  archW: number,
  archH: number,
  depth: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const ow = outerW * 0.5;
  shape.moveTo(-ow, 0);
  shape.lineTo(ow, 0);
  shape.lineTo(ow, outerH);
  shape.lineTo(-ow, outerH);
  shape.closePath();

  const aw = archW * 0.5;
  const springY = archH * 0.56;
  const hole = new THREE.Path();
  hole.moveTo(-aw, 0);
  hole.lineTo(aw, 0);
  hole.lineTo(aw, springY);
  hole.quadraticCurveTo(aw * 0.85, archH * 0.88, 0, archH);
  hole.quadraticCurveTo(-aw * 0.85, archH * 0.88, -aw, springY);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function addSandstoneChhatri(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  stoneMat: THREE.Material,
  darkMat: THREE.Material,
  goldMat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 0.55, 8), darkMat);
  base.position.y = 0.275;
  g.add(base);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.25, 8), stoneMat);
    pil.position.set(Math.cos(a) * 1.25, 1.65, Math.sin(a) * 1.25);
    pil.castShadow = true;
    g.add(pil);
  }

  // Curved projecting stone chhajja eave
  const chhajja = new THREE.Mesh(new THREE.ConeGeometry(2.25, 0.45, 8, 1, true), darkMat);
  chhajja.position.y = 2.72;
  g.add(chhajja);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.44, 0.48, 8), stoneMat);
  drum.position.y = 3.0;
  g.add(drum);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.36, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    stoneMat
  );
  dome.scale.set(1, 1.18, 1);
  dome.position.y = 3.15;
  dome.castShadow = true;
  g.add(dome);

  const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 8), goldMat);
  kalash.position.y = 4.95;
  g.add(kalash);

  parent.add(g);
}

function addWhiteBanglaPavilion(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  stuccoMat: THREE.Material,
  darkWindowMat: THREE.Material,
  goldMat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Plinth & main white Araish plastered facade block
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.35, depth + 0.35), stuccoMat);
  plinth.position.y = 0.175;
  g.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), stuccoMat);
  body.position.y = 0.35 + height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Three distinctive arched balcony windows along front/back just like Junagarh white pavilions
  const winOffsets = [-width * 0.3, 0, width * 0.3];
  for (const wx of winOffsets) {
    for (const wz of [depth * 0.5 + 0.03, -depth * 0.5 - 0.03]) {
      const recess = new THREE.Mesh(new THREE.BoxGeometry(width * 0.21, height * 0.54, 0.12), darkWindowMat);
      recess.position.set(wx, 0.35 + height * 0.46, wz);
      g.add(recess);
      const archTop = new THREE.Mesh(
        new THREE.CylinderGeometry(width * 0.105, width * 0.105, 0.13, 12, 1, false, 0, Math.PI),
        darkWindowMat
      );
      archTop.rotation.z = Math.PI * 0.5;
      archTop.rotation.y = Math.PI * 0.5;
      archTop.position.set(wx, 0.35 + height * 0.72, wz);
      g.add(archTop);
    }
  }

  // Projecting curved Bangla chhajja cornice & arched Bengal roof
  const eave = new THREE.Mesh(new THREE.BoxGeometry(width + 0.85, 0.24, depth + 0.75), stuccoMat);
  eave.position.y = 0.35 + height + 0.12;
  g.add(eave);

  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(depth * 0.58, depth * 0.64, width + 0.3, 14, 1, false, 0, Math.PI),
    stuccoMat
  );
  roof.rotation.z = Math.PI * 0.5;
  roof.scale.set(0.68, 1, 1);
  roof.position.y = 0.35 + height + 0.24;
  roof.castShadow = true;
  g.add(roof);

  // Crest finials along curved Bangla ridge
  for (const fx of [-width * 0.36, 0, width * 0.36]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 8), goldMat);
    fin.position.set(fx, 0.35 + height + depth * 0.44 + 0.32, 0);
    g.add(fin);
  }

  parent.add(g);
}

function addCarvedJharokhaWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  stoneMat: THREE.Material,
  darkMat: THREE.Material,
  recessMat: THREE.Material
): void {
  const j = new THREE.Group();
  j.position.set(x, y, z);
  j.rotation.y = rotY;

  // Corbel bracket base
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 0.95), darkMat);
  sill.position.set(0, -1.05, 0.42);
  j.add(sill);

  const back = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.85, 0.28), recessMat);
  back.position.set(0, 0, 0.14);
  j.add(back);

  // Ornate mullions & side colonnettes
  for (const px of [-0.72, 0.72]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.82, 8), stoneMat);
    col.position.set(px, 0, 0.58);
    j.add(col);
  }

  // Curved projecting stone chhajja hood above window
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 1.25), stoneMat);
  hood.rotation.x = 0.24;
  hood.position.set(0, 1.02, 0.52);
  j.add(hood);

  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.36, 10, 1, false, -Math.PI * 0.5, Math.PI),
    darkMat
  );
  crown.rotation.z = Math.PI * 0.5;
  crown.rotation.y = Math.PI * 0.5;
  crown.position.set(0, 1.26, 0.38);
  j.add(crown);

  parent.add(j);
}

export function buildJunagarhComplex(
  scene: THREE.Scene,
  env: EnvironmentSystem,
  worldX: number,
  worldZ: number,
  stuccoMat: THREE.Material,
  colliders: FortCollider[],
  anisotropy = 4
): JunagarhRefs {
  const root = new THREE.Group();
  root.position.set(worldX, 0, worldZ);

  const dulmera = makeDulmeraStoneTexture(anisotropy, false);
  const dulmeraDark = makeDulmeraStoneTexture(anisotropy, true);

  const fortStoneMat = new THREE.MeshStandardMaterial({
    map: dulmera.map,
    bumpMap: dulmera.bumpMap,
    bumpScale: 0.05,
    roughness: 0.84,
    envMapIntensity: 0.65,
  });

  const fortDarkStoneMat = new THREE.MeshStandardMaterial({
    map: dulmeraDark.map,
    bumpMap: dulmeraDark.bumpMap,
    bumpScale: 0.06,
    roughness: 0.86,
    envMapIntensity: 0.58,
  });

  const sandstoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdca06f,
    bumpMap: dulmera.bumpMap,
    bumpScale: 0.04,
    roughness: 0.78,
    envMapIntensity: 0.62,
  });

  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x26150e,
    roughness: 0.9,
  });

  const jaaliGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9e,
    emissive: 0xff9a34,
    emissiveIntensity: 0.08,
    roughness: 0.45,
  });
  env.registerNightEmissive(jaaliGlowMat, 1.25);

  const brassGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b54b,
    metalness: 0.84,
    roughness: 0.25,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x242628,
    metalness: 0.72,
    roughness: 0.38,
  });

  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x3b6729, roughness: 0.86 });
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x2f5721, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d331f, roughness: 0.92 });

  // Track instanced rounded kanguras (Photo 1 & 2 battlements!)
  const kanguraTransforms: THREE.Matrix4[] = [];
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3(1, 1, 1);
  const pushKanguraLine = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    y: number,
    step = 1.24,
    scale = 1.0,
    rotOffset = 0
  ) => {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const count = Math.max(1, Math.floor(len / step));
    const yaw = Math.atan2(dx, dz) + Math.PI * 0.5 + rotOffset;
    tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    tmpS.set(scale, scale, scale);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const kx = ax + dx * t;
      const kz = az + dz * t;
      tmpM.compose(new THREE.Vector3(kx, y, kz), tmpQ, tmpS);
      kanguraTransforms.push(tmpM.clone());
    }
  };

  // 1. Wide Paved Heritage Courtyard Plaza & Elephant Planters (Photo 3 Forecourt)
  const plazaFloor = new THREE.Mesh(
    new THREE.BoxGeometry(116, 0.18, 88),
    new THREE.MeshStandardMaterial({ color: 0x9b8672, roughness: 0.88, envMapIntensity: 0.45 })
  );
  plazaFloor.position.set(0, 0.09, 2);
  plazaFloor.receiveShadow = true;
  root.add(plazaFloor);

  // Foreground cross-walk zebra stripes on boulevard in front of Suraj Pol (+Z edge: z = +47)
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf4eee0, transparent: true, opacity: 0.85 });
  for (let zx = 8; zx <= 24; zx += 1.45) {
    const zStripe = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 2.8), zebraMat);
    zStripe.rotation.x = -Math.PI * 0.5;
    zStripe.position.set(zx, 0.045, 48.2);
    root.add(zStripe);
  }

  // Terracotta Elephant Folk-Art Planter Walls flanking Suraj Pol (exact match to Photo 3)
  const planterTex = makeElephantPlanterTexture();
  const planterMat = new THREE.MeshStandardMaterial({ map: planterTex, roughness: 0.78 });
  for (const [px, pw] of [
    [-2.5, 21.5],
    [34.5, 16.5],
  ]) {
    const plWall = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.35, 2.3), planterMat);
    plWall.position.set(px, 0.75, 41.2);
    plWall.castShadow = true;
    plWall.receiveShadow = true;
    root.add(plWall);

    const coping = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.25, 0.16, 2.5), sandstoneTrimMat);
    coping.position.set(px, 1.48, 41.2);
    root.add(coping);

    // Dense green hedge bushes crowning the planters
    const shrubCount = Math.floor(pw / 1.45);
    for (let si = 0; si < shrubCount; si++) {
      const sx = px - pw * 0.44 + (si / Math.max(1, shrubCount - 1)) * (pw * 0.88);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), si % 2 === 0 ? shrubMat : leafDarkMat);
      bush.position.set(sx, 1.92, 41.15 + ((si % 3) - 1) * 0.18);
      bush.scale.set(1.25, 0.9, 1.15);
      bush.castShadow = true;
      root.add(bush);
    }
    addFortCollider(colliders, worldX, worldZ, px, 41.2, pw, 2.4);
  }

  // Two Flanking Heritage Sandstone Lamp Pillars (Stambhs) in front of Suraj Pol (Photo 3)
  for (const lx of [9.6, 22.4]) {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.1, 1.55), fortStoneMat);
    pedestal.position.set(lx, 1.05, 42.8);
    pedestal.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.22, 1.75), sandstoneTrimMat);
    cap.position.set(lx, 2.18, 42.8);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.85, 8), fortStoneMat);
    shaft.position.set(lx, 3.15, 42.8);
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.3, 0.72, 6),
      new THREE.MeshStandardMaterial({ color: 0xffe8a6, emissive: 0xffa638, emissiveIntensity: 0.2 })
    );
    lanternGlass.position.set(lx, 4.4, 42.8);
    const lanternRoof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.45, 6), ironMat);
    lanternRoof.position.set(lx, 4.95, 42.8);
    const lLight = new THREE.PointLight(0xffb24c, 0, 22);
    lLight.position.set(lx, 4.35, 43.2);
    env.registerNightLight(lLight, lanternGlass, 18);
    root.add(pedestal, cap, shaft, lanternGlass, lanternRoof, lLight);
    addFortCollider(colliders, worldX, worldZ, lx, 42.8, 1.65, 1.65);
  }

  // 2. Monumental SURAJ POL Main Gatehouse (Photo 3 Centerpiece at local x = +16, z = +34)
  const gateX = 16;
  const gateZ = 34;
  const gateWall = new THREE.Mesh(
    createPointedArchPortalGeometry(16.5, 11.4, 6.2, 6.8, 3.6),
    fortStoneMat
  );
  gateWall.position.set(gateX, 0, gateZ);
  gateWall.castShadow = true;
  gateWall.receiveShadow = true;
  root.add(gateWall);

  // Ornamental rectangular architrave frame + corner spandrel trim around Suraj Pol arch
  const archFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.6, 4.0), sandstoneTrimMat);
  archFrameL.position.set(gateX - 4.2, 4.3, gateZ);
  const archFrameR = archFrameL.clone();
  archFrameR.position.x = gateX + 4.2;
  const archFrameTop = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.55, 4.0), sandstoneTrimMat);
  archFrameTop.position.set(gateX, 8.6, gateZ);
  const corniceBand = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.45, 4.15), sandstoneTrimMat);
  corniceBand.position.set(gateX, 11.2, gateZ);
  root.add(archFrameL, archFrameR, archFrameTop, corniceBand);

  // Heritage plaques flanking the Suraj Pol Archway (visible pink-white ASI notices in Photo 3!)
  for (const px of [gateX - 5.4, gateX + 5.4]) {
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.25, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xe6b5a5, roughness: 0.7 })
    );
    plaque.position.set(px, 3.3, gateZ + 1.9);
    root.add(plaque);
  }

  // Flanking wing rampart extensions left & right of Suraj Pol
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(24, 10.6, 3.2), fortStoneMat);
  eastWall.position.set(36, 5.3, gateZ);
  eastWall.castShadow = true;
  eastWall.receiveShadow = true;
  const eastBand = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.42, 3.5), sandstoneTrimMat);
  eastBand.position.set(36, 10.5, gateZ);
  root.add(eastWall, eastBand);

  // Gatehouse Colliders leaving center arch (6.2m wide) OPEN for walking through!
  addFortCollider(colliders, worldX, worldZ, gateX - 5.8, gateZ, 5.4, 4.0);
  addFortCollider(colliders, worldX, worldZ, gateX + 5.8, gateZ, 5.4, 4.0);
  addFortCollider(colliders, worldX, worldZ, 36, gateZ, 24, 3.5);

  // Suraj Pol Kangura Battlements across top of gatehouse + East wall
  pushKanguraLine(gateX - 7.4, gateZ + 1.5, 47, gateZ + 1.4, 11.35, 1.38, 1.0);

  // Tall Central Flagpole + Guy Wires + Animated Kesariya Saffron Flag above Suraj Pol (Photo 3!)
  const poleX = gateX;
  const poleZ = gateZ - 0.5;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 16.5, 10), ironMat);
  mast.position.set(poleX, 11.4 + 8.25, poleZ);
  mast.castShadow = true;
  root.add(mast);

  // Diagonal guy wires anchored down to Suraj Pol cornice
  const wireMat = new THREE.LineBasicMaterial({ color: 0x3b3530, transparent: true, opacity: 0.7 });
  for (const [ax, az] of [
    [-7.5, -1.2],
    [7.5, -1.2],
    [-6.5, 1.4],
    [6.5, 1.4],
  ]) {
    const pts = [new THREE.Vector3(poleX, 18.2, poleZ), new THREE.Vector3(poleX + ax, 11.5, poleZ + az)];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }

  const flagGeo = new THREE.PlaneGeometry(3.4, 1.75, 10, 4);
  flagGeo.translate(1.7, 0, 0);
  const baseFlagPositions = new Float32Array(flagGeo.attributes.position.array);
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xe66a19,
    emissive: 0x5c2204,
    emissiveIntensity: 0.15,
    side: THREE.DoubleSide,
    roughness: 0.65,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(poleX, 26.8, poleZ);
  flagMesh.castShadow = true;
  root.add(flagMesh);

  // Inner Courtyard Glimpse visible right through Suraj Pol Archway (Photo 3 Interior!)
  const courtPavilion = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 8), fortDarkStoneMat);
  courtPavilion.position.set(gateX, 3.1, 14);
  courtPavilion.receiveShadow = true;
  root.add(courtPavilion);

  const innerSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.15),
    new THREE.MeshBasicMaterial({
      map: makeCourtyardSignTexture('JUNAGARH FORT', 'Suraj Pol • Est. 1589 AD'),
    })
  );
  innerSign.position.set(gateX, 4.7, 18.12);
  root.add(innerSign);

  const innerCanopy = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.25, 2.2), sandstoneTrimMat);
  innerCanopy.position.set(gateX, 3.65, 19.0);
  root.add(innerCanopy);
  for (const ix of [gateX - 2.2, gateX + 2.2]) {
    const whiteDoor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.8, 0.2), stuccoMat);
    whiteDoor.position.set(ix, 1.4, 18.12);
    root.add(whiteDoor);
  }
  addFortCollider(colliders, worldX, worldZ, gateX, 14, 16.2, 8.2);

  // 3. ICONIC BASTION TOWER ("BURJ") + SWEPT BATTERED OUTER RAMPART WALL (Photos 1 & 2!)
  const burjX = -12;
  const burjZ = 24;

  // Massive battered circular bastion lower & upper stone drums
  const burjLower = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 10.2, 6.8, 24), fortDarkStoneMat);
  burjLower.position.set(burjX, 3.4, burjZ);
  burjLower.castShadow = true;
  burjLower.receiveShadow = true;
  root.add(burjLower);

  // Prominent protruding Khurra horizontal stone torus ring halfway up Bastion (Photo 1 & 2!)
  const khurra = new THREE.Mesh(new THREE.TorusGeometry(9.05, 0.34, 10, 28), sandstoneTrimMat);
  khurra.rotation.x = Math.PI * 0.5;
  khurra.position.set(burjX, 6.75, burjZ);
  root.add(khurra);

  const burjUpper = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.85, 6.4, 24), fortStoneMat);
  burjUpper.position.set(burjX, 9.9, burjZ);
  burjUpper.castShadow = true;
  burjUpper.receiveShadow = true;
  root.add(burjUpper);

  // Top perforated Jaali carved parapet railing crowning the bastion cylinder
  const burjParapet = new THREE.Mesh(
    new THREE.CylinderGeometry(8.72, 8.72, 1.45, 24, 1, true),
    sandstoneTrimMat
  );
  burjParapet.material.side = THREE.DoubleSide;
  burjParapet.position.set(burjX, 13.75, burjZ);
  root.add(burjParapet);

  const burjDeck = new THREE.Mesh(new THREE.CylinderGeometry(8.55, 8.55, 0.35, 24), fortDarkStoneMat);
  burjDeck.position.set(burjX, 13.1, burjZ);
  root.add(burjDeck);

  // Two ornate projecting Carved Jharokha Windows on front curve of Bastion (exact match to Photo 1!)
  addCarvedJharokhaWindow(root, burjX - 3.6, 9.8, burjZ + 7.9, -0.38, sandstoneTrimMat, fortDarkStoneMat, darkRecessMat);
  addCarvedJharokhaWindow(root, burjX + 4.1, 9.8, burjZ + 7.6, 0.42, sandstoneTrimMat, fortDarkStoneMat, darkRecessMat);

  // Blind recessed arched Mehrab ribs around Bastion upper drum
  for (let ai = 0; ai < 14; ai++) {
    const ang = (ai / 14) * Math.PI * 1.45 - Math.PI * 0.22;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.4, 0.28), fortDarkStoneMat);
    pil.position.set(burjX + Math.sin(ang) * 8.65, 9.7, burjZ + Math.cos(ang) * 8.65);
    pil.rotation.y = ang;
    root.add(pil);
  }
  addFortCollider(colliders, worldX, worldZ, burjX, burjZ, 18.8, 18.8);

  // Long South-West Battered Outer Rampart Wall sweeping Left from Bastion (Photo 1 & Photo 2)
  const swWall = new THREE.Mesh(new THREE.BoxGeometry(40, 12.2, 3.8), fortStoneMat);
  swWall.position.set(-34, 6.1, 14);
  swWall.rotation.y = 0.28;
  swWall.castShadow = true;
  swWall.receiveShadow = true;
  root.add(swWall);

  const swWallCap = new THREE.Mesh(new THREE.BoxGeometry(40.5, 0.45, 4.1), sandstoneTrimMat);
  swWallCap.position.set(-34, 12.3, 14);
  swWallCap.rotation.y = 0.28;
  root.add(swWallCap);

  // Wall connecting Burj Eastward to Suraj Pol with curved Chhajja hood on top (Photo 3 left edge!)
  const linkWall = new THREE.Mesh(new THREE.BoxGeometry(16, 11.4, 3.4), fortStoneMat);
  linkWall.position.set(1.5, 5.7, 30);
  linkWall.rotation.y = -0.35;
  linkWall.castShadow = true;
  root.add(linkWall);

  const curveChhajja = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.26, 2.2), fortDarkStoneMat);
  curveChhajja.rotation.x = 0.35;
  curveChhajja.rotation.y = -0.35;
  curveChhajja.position.set(2.5, 11.1, 31.4);
  root.add(curveChhajja);

  addFortCollider(colliders, worldX, worldZ, -34, 14, 38, 12);
  addFortCollider(colliders, worldX, worldZ, 1.5, 30, 15, 6);

  // Continuous Rounded Kangura Merlons along SW Curtain Wall & Foreground Lower Moat Wall (Photos 1 & 2!)
  pushKanguraLine(-52.5, 19.6, -14.8, 8.8, 12.45, 1.32, 1.0);
  pushKanguraLine(-4.8, 33.4, 8.2, 28.6, 11.45, 1.32, 0.96);

  // Foreground low moat-side sandstone merlon parapet along front-left boulevard (visible at bottom of Photo 1 & diagonal Photo 2)
  const frontMoatWall = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 1.25), fortDarkStoneMat);
  frontMoatWall.position.set(-28, 1.1, 38.2);
  frontMoatWall.castShadow = true;
  frontMoatWall.receiveShadow = true;
  root.add(frontMoatWall);
  pushKanguraLine(-53.2, 38.2, -3.5, 38.2, 2.15, 1.28, 0.88);
  addFortCollider(colliders, worldX, worldZ, -28, 38.2, 52, 1.5);

  // Beveled Southern Plaza Curb separating Junagarh forecourt cleanly from boulevard asphalt
  const plazaCurb = new THREE.Mesh(new THREE.BoxGeometry(106, 0.24, 0.72), sandstoneTrimMat);
  plazaCurb.position.set(0, 0.12, 43.8);
  plazaCurb.receiveShadow = true;
  root.add(plazaCurb);

  // 4. ROYAL PALACE SUPERSTRUCTURE (ANUP MAHAL / KARAN MAHAL — Photos 1 & 2 Upper Tiers!)
  // Rising boldly above the SW wall & Bastion so twin white Bangla pavilions read from street level
  const palaceGroup = new THREE.Group();
  palaceGroup.position.set(-21.5, 0, 6.2);
  palaceGroup.rotation.y = 0.22;
  root.add(palaceGroup);

  // Main multi-story palace sandstone block
  const palaceBody = new THREE.Mesh(new THREE.BoxGeometry(54, 24.6, 17), fortStoneMat);
  palaceBody.position.set(0, 12.3, 0);
  palaceBody.castShadow = true;
  palaceBody.receiveShadow = true;
  palaceGroup.add(palaceBody);

  // Recessed dark colonnaded Baradari veranda gallery (Photo 1 & 2 mid-upper facade)
  const galleryBackdrop = new THREE.Mesh(new THREE.BoxGeometry(50, 3.2, 1.4), darkRecessMat);
  galleryBackdrop.position.set(0, 17.9, 8.2);
  palaceGroup.add(galleryBackdrop);

  for (let px = -24; px <= 24; px += 2.6) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 3.2, 8), sandstoneTrimMat);
    pil.position.set(px, 17.9, 8.85);
    palaceGroup.add(pil);
    if (px < 24) {
      const archLintel = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.65, 0.45), fortDarkStoneMat);
      archLintel.position.set(px + 1.3, 19.35, 8.85);
      palaceGroup.add(archLintel);
    }
  }

  // Continuous carved sandstone balcony rail + horizontal stringcourses across entire palace
  for (const bandY of [16.0, 19.8, 22.2, 24.65]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(54.8, 0.45, 17.9), sandstoneTrimMat);
    band.position.set(0, bandY, 0);
    palaceGroup.add(band);
  }

  // Central dark projecting Jali lattice clock/balcony bay in veranda (clearly visible in Photo 1!)
  const clockBalcony = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.9, 1.6), darkRecessMat);
  clockBalcony.position.set(-2.5, 21.3, 8.95);
  const clockFrame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 1.9), sandstoneTrimMat);
  clockFrame.position.set(-2.5, 22.85, 9.05);
  const clockEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.18, 16), brassGoldMat);
  clockEmblem.rotation.x = Math.PI * 0.5;
  clockEmblem.position.set(-2.5, 21.4, 9.8);
  palaceGroup.add(clockBalcony, clockFrame, clockEmblem);

  // Twin Signature Cream-White Rooftop Bangla Pavilions (exact silhouette from Photos 1 & 2!)
  addWhiteBanglaPavilion(palaceGroup, -14.0, 24.8, 3.0, 9.4, 5.2, 4.2, stuccoMat, darkRecessMat, brassGoldMat);
  addWhiteBanglaPavilion(palaceGroup, -1.2, 24.8, 3.0, 9.4, 5.2, 4.2, stuccoMat, darkRecessMat, brassGoldMat);

  // Far-left corner sandstone pavilion chhatri turret (seen on left edge of Photos 1 & 2)
  addSandstoneChhatri(palaceGroup, -24.5, 24.8, 4.5, 0.96, fortStoneMat, fortDarkStoneMat, brassGoldMat);

  // 5. RIGHT-SIDE TALLER CITADEL WING + TWIN OCTAGONAL CHHATRIS + BARADARI (Photo 2 Skyline!)
  const eastTower = new THREE.Mesh(new THREE.BoxGeometry(24, 29.4, 18), fortDarkStoneMat);
  eastTower.position.set(17, 14.7, -1.5);
  eastTower.castShadow = true;
  eastTower.receiveShadow = true;
  palaceGroup.add(eastTower);

  // Stacked glowing recessed palace windows on upper citadel floors
  for (const wy of [18.2, 22.7, 26.8]) {
    for (const wx of [9.5, 14.5, 19.5, 24.5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.1, 0.28), jaaliGlowMat);
      win.position.set(wx, wy, 7.6);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 0.8), sandstoneTrimMat);
      hood.position.set(wx, wy + 1.15, 7.9);
      palaceGroup.add(win, hood);
    }
  }

  // Two monumental Octagonal Sandstone Chhatri Dome Towers crowning the Citadel Ridge (Photo 1 & 2 top-right!)
  addSandstoneChhatri(palaceGroup, 11.5, 29.5, 3.2, 1.32, fortStoneMat, fortDarkStoneMat, brassGoldMat);
  addSandstoneChhatri(palaceGroup, 22.8, 29.5, 2.2, 1.24, fortStoneMat, fortDarkStoneMat, brassGoldMat);

  // Open Pillared Rooftop Baradari Gallery on the Right Roofline (seen clearly top-right in Photo 2!)
  const baradari = new THREE.Group();
  baradari.position.set(27.5, 29.5, -3.5);
  for (let bx = -4.2; bx <= 4.2; bx += 2.1) {
    for (const bz of [-2.0, 2.0]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.8, 8), sandstoneTrimMat);
      p.position.set(bx, 1.4, bz);
      baradari.add(p);
    }
  }
  const baraRoof = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.45, 5.2), fortDarkStoneMat);
  baraRoof.position.y = 2.95;
  const baraChhajja = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.22, 6.0), sandstoneTrimMat);
  baraChhajja.position.y = 2.7;
  baradari.add(baraRoof, baraChhajja);
  palaceGroup.add(baradari);

  // Enclosing Back & Side Fortress Curtain Walls completing the Citadel Perimeter
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(108, 12.5, 3.6), fortDarkStoneMat);
  backWall.position.set(-4, 6.25, -24);
  backWall.receiveShadow = true;
  const sideWestWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 12.5, 42), fortDarkStoneMat);
  sideWestWall.position.set(-54, 6.25, -3);
  const sideEastWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 11.8, 60), fortDarkStoneMat);
  sideEastWall.position.set(48, 5.9, 5);
  root.add(backWall, sideWestWall, sideEastWall);
  pushKanguraLine(-52, -23, 46, -23, 12.55, 1.4, 1.0);
  addFortCollider(colliders, worldX, worldZ, -4, -24, 108, 4.2);
  addFortCollider(colliders, worldX, worldZ, -54, -3, 4.2, 42);
  addFortCollider(colliders, worldX, worldZ, 48, 5, 4.2, 60);

  // Batch-render all 150+ Extruded Rounded Kangura Merlons with 1 InstancedMesh Draw Call!
  const kanguraGeo = createRoundedKanguraGeometry(1.06, 1.46, 0.44);
  const kanguraInst = new THREE.InstancedMesh(kanguraGeo, fortStoneMat, kanguraTransforms.length);
  kanguraInst.castShadow = true;
  kanguraInst.receiveShadow = true;
  kanguraTransforms.forEach((m, idx) => kanguraInst.setMatrixAt(idx, m));
  kanguraInst.instanceMatrix.needsUpdate = true;
  root.add(kanguraInst);

  // Lush Green Banyan / Neem Foliage Cluster at Left Fort Base (exact match to Photos 1 & 2 left corner!)
  for (const [tx, tz, rad, h] of [
    [-44, 28, 3.6, 7.2],
    [-49, 32, 3.2, 6.4],
    [-39, 33, 2.8, 5.8],
    [-46, 22, 3.5, 8.2],
  ] as Array<[number, number, number, number]>) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, h * 0.55, 8), trunkMat);
    tr.position.set(tx, h * 0.27, tz);
    tr.castShadow = true;
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), tx % 2 === 0 ? shrubMat : leafDarkMat);
    crown.position.set(tx, h * 0.72, tz);
    crown.scale.set(1.2, 0.9, 1.2);
    crown.castShadow = true;
    root.add(tr, crown);
    addFortCollider(colliders, worldX, worldZ, tx, tz, 1.6, 1.6);
  }

  // Grand Architectural Uplights along Junagarh Ramparts, Bastion & Upper White Pavilions
  for (const [ux, uy, uz, intensity] of [
    [-26, 4.5, 20, 26],
    [-12, 5.0, 35, 28],
    [12, 4.5, 39, 26],
    [20, 4.5, 39, 26],
    [-4, 4.5, 16, 24],
    [-28, 22.0, 14, 24],
    [-12, 22.0, 12, 24],
    [4, 26.0, 10, 24],
  ]) {
    const up = new THREE.PointLight(0xffad4c, 0, 38);
    up.position.set(ux, uy, uz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), jaaliGlowMat);
    bulb.position.set(ux, Math.min(uy, 0.4), uz);
    root.add(up, bulb);
    env.registerNightLight(up, bulb, intensity);
  }

  scene.add(root);

  return {
    group: root,
    surajPolPos: new THREE.Vector3(worldX + gateX, 0, worldZ + gateZ + 6),
    flagMesh,
    flagGeo,
    baseFlagPositions,
  };
}

export function animateJunagarhFlag(refs: JunagarhRefs | null, elapsedSec: number): void {
  if (!refs) return;
  const pos = refs.flagGeo.attributes.position as THREE.BufferAttribute;
  const base = refs.baseFlagPositions;
  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3];
    const y = base[i * 3 + 1];
    const flex = Math.max(0, x / 3.4);
    const wave = Math.sin(x * 2.2 - elapsedSec * 5.2 + y * 1.4) * 0.28 * flex;
    const flutter = Math.cos(elapsedSec * 7.8 + x * 3.1) * 0.08 * flex;
    pos.setZ(i, wave + flutter);
    pos.setY(i, y - flex * 0.14 + flutter * 0.3);
  }
  pos.needsUpdate = true;
  refs.flagGeo.computeVertexNormals();
}
