import * as THREE from 'three';

export interface JunagarhExteriorMaterials {
  dulmeraRedMat: THREE.MeshStandardMaterial;
  khariGoldMat: THREE.MeshStandardMaterial;
  creamKanguraMat: THREE.MeshStandardMaterial;
  marbleWhiteMat: THREE.MeshStandardMaterial;
  darkTeakMat: THREE.MeshStandardMaterial;
  forgedIronMat: THREE.MeshStandardMaterial;
  giltBrassMat: THREE.MeshStandardMaterial;
  jaaliScreenMat: THREE.MeshStandardMaterial;
  surajPlinthArtMat: THREE.MeshStandardMaterial;
  daulatHandprintsMat: THREE.MeshStandardMaterial;
  moatGrassMat: THREE.MeshStandardMaterial;
  courtyardFlagstoneMat: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

export interface InteriorMaterialPack {
  textures: THREE.Texture[];
  materials: THREE.Material[];
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRand(seedInit: number): () => number {
  let s = seedInit % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createAshlarStoneMaps(
  albedoCols: string[],
  mortarCol: string,
  roughMin: number,
  roughMax: number,
  seed: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  texturesOut: THREE.Texture[]
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 512;
  const rnd = seededRand(seed);
  const [ac, actx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);
  const [rc, rctx] = makeCanvas(w, h);

  actx.fillStyle = mortarCol;
  actx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#363636';
  bctx.fillRect(0, 0, w, h);
  rctx.fillStyle = `rgb(${Math.round(roughMax * 255)},${Math.round(roughMax * 255)},${Math.round(roughMax * 255)})`;
  rctx.fillRect(0, 0, w, h);

  const rows = 14;
  const cols = 7;
  const rowH = h / rows;
  const colW = w / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 1.5;
      const by = r * rowH + 1.5;
      const bw = colW - 3;
      const bh = rowH - 3;

      actx.fillStyle = albedoCols[Math.floor(rnd() * albedoCols.length)];
      actx.fillRect(bx, by, bw, bh);

      // Subtle sandstone grain bedding & chisel dressing inside each fine stone block
      for (let k = 0; k < 3; k++) {
        actx.fillStyle = rnd() > 0.5 ? 'rgba(255,232,195,0.055)' : 'rgba(58,24,14,0.065)';
        actx.fillRect(bx + 1, by + rnd() * bh, bw - 2, 1.5 + rnd() * 2.5);
      }

      const bumpVal = Math.round(145 + rnd() * 68);
      bctx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bctx.fillRect(bx, by, bw, bh);

      const rv = Math.round((roughMin + rnd() * (roughMax - roughMin)) * 255);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(bx, by, bw, bh);
    }
  }

  // Natural weathering dust streaks from desert monsoon runoff
  for (let i = 0; i < 42; i++) {
    const wx = rnd() * w;
    const wy = rnd() * h;
    const grad = actx.createLinearGradient(wx, wy, wx, wy + 70 + rnd() * 90);
    grad.addColorStop(0, 'rgba(72,40,26,0.12)');
    grad.addColorStop(1, 'rgba(72,40,26,0)');
    actx.fillStyle = grad;
    actx.fillRect(wx, wy, 4 + rnd() * 14, 90);
  }

  const wrapSetup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = anisotropy;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    texturesOut.push(t);
    return t;
  };

  return {
    map: wrapSetup(ac, true),
    bumpMap: wrapSetup(bc, false),
    roughnessMap: wrapSetup(rc, false),
  };
}

function createMarbleMaps(anisotropy: number, repeatX: number, repeatY: number, texturesOut: THREE.Texture[]) {
  const [c, ctx] = makeCanvas(512, 512);
  const [rc, rctx] = makeCanvas(512, 512);
  const rnd = seededRand(91042);

  ctx.fillStyle = '#efe9dc';
  ctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#4c4c4c';
  rctx.fillRect(0, 0, 512, 512);

  // Makrana/Carrara mineral veins
  for (let i = 0; i < 24; i++) {
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(176,144,98,0.16)' : 'rgba(128,124,118,0.14)';
    ctx.lineWidth = 1 + rnd() * 2.5;
    ctx.beginPath();
    let x = rnd() * 512;
    let y = rnd() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rnd() - 0.35) * 90;
      y += (rnd() - 0.35) * 90;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Polished square marble tile seam lines
  ctx.strokeStyle = 'rgba(115,102,88,0.34)';
  ctx.lineWidth = 2;
  rctx.strokeStyle = '#999999';
  rctx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(512, g); ctx.stroke();
    rctx.beginPath(); rctx.moveTo(g, 0); rctx.lineTo(g, 512); rctx.stroke();
    rctx.beginPath(); rctx.moveTo(0, g); rctx.lineTo(512, g); rctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = anisotropy;
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  texturesOut.push(map, roughnessMap);
  return { map, roughnessMap };
}

function createJaaliScreenTexture(texturesOut: THREE.Texture[]): {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(256, 256);
  const [ac, actx] = makeCanvas(256, 256);
  ctx.fillStyle = '#b8764c';
  ctx.fillRect(0, 0, 256, 256);
  actx.fillStyle = '#ffffff';
  actx.fillRect(0, 0, 256, 256);

  // Octagonal carved stone jali lattice cutouts
  ctx.fillStyle = '#4e281a';
  actx.fillStyle = '#181818';
  for (let y = 24; y < 248; y += 44) {
    for (let x = 24; x < 248; x += 44) {
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
      actx.beginPath();
      actx.arc(x, y, 11, 0, Math.PI * 2);
      actx.fill();
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  const alphaMap = new THREE.CanvasTexture(ac);
  alphaMap.wrapS = alphaMap.wrapT = THREE.RepeatWrapping;
  alphaMap.repeat.set(3, 2);
  texturesOut.push(map, alphaMap);
  return { map, alphaMap };
}

function createSurajPlanterArtTexture(texturesOut: THREE.Texture[]): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#c45b42';
  ctx.fillRect(0, 0, 512, 160);

  // Cream top & bottom cornice bands + 4 folk elephant panels matching Photo 3
  ctx.fillStyle = '#f0dec6';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 144, 512, 16);

  for (let p = 0; p < 4; p++) {
    const px = 14 + p * 124;
    ctx.strokeStyle = '#f5e7d2';
    ctx.lineWidth = 4;
    ctx.strokeRect(px, 24, 108, 108);
    ctx.strokeStyle = 'rgba(245,231,210,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 8, 32, 92, 92);

    // Stylized Rajasthani white elephant silhouette inside relief frame
    ctx.fillStyle = '#f7efe0';
    ctx.beginPath();
    ctx.ellipse(px + 54, 84, 24, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px + 75, 76, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(px + 34, 90, 8, 18);
    ctx.fillRect(px + 46, 90, 8, 18);
    ctx.fillRect(px + 60, 90, 8, 18);
    ctx.fillRect(px + 68, 90, 7, 18);
    ctx.fillRect(px + 82, 76, 5, 19);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  texturesOut.push(tex);
  return tex;
}

function createDaulatHandprintsTexture(texturesOut: THREE.Texture[]): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#d3975c';
  ctx.fillRect(0, 0, 512, 256);

  // Niche stone recess border
  ctx.strokeStyle = '#8b4e2b';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = '#e5be8b';
  ctx.fillRect(24, 24, 464, 208);

  // 41 documented red kumkum palm memorial impressions arranged neatly in tiers
  let count = 0;
  for (let row = 0; row < 4 && count < 41; row++) {
    for (let col = 0; col < 11 && count < 41; col++) {
      count += 1;
      const hx = 46 + col * 39;
      const hy = 58 + row * 46;
      ctx.fillStyle = count % 2 === 0 ? '#a82218' : '#bf2a1d';
      ctx.beginPath();
      ctx.ellipse(hx, hy + 4, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let f = -2; f <= 2; f++) {
        ctx.fillRect(hx + f * 3.1 - 1, hy - 12 + Math.abs(f) * 1.4, 2.2, 10);
      }
    }
  }

  ctx.fillStyle = '#532512';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAULAT POL — 41 ROYAL MEMORIAL IMPRESSIONS', 256, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texturesOut.push(tex);
  return tex;
}

export function createJunagarhExteriorMaterials(anisotropy = 4): JunagarhExteriorMaterials {
  const textures: THREE.Texture[] = [];

  const redMaps = createAshlarStoneMaps(
    ['#be6c4c', '#b45f42', '#a14e35', '#c87755', '#aa5439'],
    '#7c3f2b',
    0.72,
    0.92,
    1589,
    6,
    2.5,
    anisotropy,
    textures
  );
  const goldMaps = createAshlarStoneMaps(
    ['#d8a165', '#ce9457', '#dfa96d', '#c4864b', '#d1985c'],
    '#9a6c3f',
    0.66,
    0.88,
    1631,
    5,
    2.5,
    anisotropy,
    textures
  );
  const creamMaps = createAshlarStoneMaps(
    ['#efe3cf', '#e4d4ba', '#f3e9d8', '#dac8ab'],
    '#b9a88e',
    0.58,
    0.76,
    1746,
    3,
    1.5,
    anisotropy,
    textures
  );
  const marbleMaps = createMarbleMaps(anisotropy, 8, 8, textures);
  const flagMaps = createAshlarStoneMaps(
    ['#b8825a', '#a8714c', '#c39066', '#9e6945'],
    '#704934',
    0.78,
    0.94,
    1887,
    12,
    10,
    anisotropy,
    textures
  );
  const jaali = createJaaliScreenTexture(textures);
  const planterTex = createSurajPlanterArtTexture(textures);
  const daulatTex = createDaulatHandprintsTexture(textures);

  return {
    dulmeraRedMat: new THREE.MeshStandardMaterial({
      map: redMaps.map,
      bumpMap: redMaps.bumpMap,
      bumpScale: 0.055,
      roughnessMap: redMaps.roughnessMap,
      roughness: 0.85,
      metalness: 0.02,
    }),
    khariGoldMat: new THREE.MeshStandardMaterial({
      map: goldMaps.map,
      bumpMap: goldMaps.bumpMap,
      bumpScale: 0.048,
      roughnessMap: goldMaps.roughnessMap,
      roughness: 0.78,
      metalness: 0.02,
    }),
    creamKanguraMat: new THREE.MeshStandardMaterial({
      map: creamMaps.map,
      bumpMap: creamMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: creamMaps.roughnessMap,
      roughness: 0.68,
      metalness: 0.03,
    }),
    marbleWhiteMat: new THREE.MeshStandardMaterial({
      map: marbleMaps.map,
      roughnessMap: marbleMaps.roughnessMap,
      roughness: 0.34,
      metalness: 0.04,
      envMapIntensity: 1.05,
    }),
    darkTeakMat: new THREE.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.72, metalness: 0.05 }),
    forgedIronMat: new THREE.MeshStandardMaterial({ color: 0x242529, roughness: 0.42, metalness: 0.86 }),
    giltBrassMat: new THREE.MeshStandardMaterial({ color: 0xd9a841, roughness: 0.26, metalness: 0.88 }),
    jaaliScreenMat: new THREE.MeshStandardMaterial({
      map: jaali.map,
      alphaMap: jaali.alphaMap,
      transparent: true,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.80,
    }),
    surajPlinthArtMat: new THREE.MeshStandardMaterial({ map: planterTex, roughness: 0.72 }),
    daulatHandprintsMat: new THREE.MeshStandardMaterial({ map: daulatTex, roughness: 0.65 }),
    moatGrassMat: new THREE.MeshStandardMaterial({ color: 0x5c723e, roughness: 0.94 }),
    courtyardFlagstoneMat: new THREE.MeshStandardMaterial({
      map: flagMaps.map,
      bumpMap: flagMaps.bumpMap,
      bumpScale: 0.04,
      roughness: 0.86,
    }),
    textures,
  };
}

export function createHeritagePlaqueTexture(title: string, subtitle: string, bodyLine1: string, bodyLine2 = ''): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(640, 260);
  ctx.fillStyle = '#241814';
  ctx.fillRect(0, 0, 640, 260);
  ctx.strokeStyle = '#dfb05a';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 620, 240);
  ctx.strokeStyle = '#995732';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 604, 224);

  ctx.fillStyle = '#f2c873';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 320, 62);

  ctx.fillStyle = '#dcb88a';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(subtitle, 320, 96);

  ctx.fillStyle = '#f7ede0';
  ctx.font = '18px sans-serif';
  ctx.fillText(bodyLine1, 320, 148);
  if (bodyLine2) ctx.fillText(bodyLine2, 320, 182);

  ctx.fillStyle = '#9fd89f';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('BIKANER HERITAGE ARCHIVE • [E] PRESS KARO', 320, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createUstaGoldLacquerMaterial(pack: InteriorMaterialPack, repeat = 2): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(512, 512);
  const [mc, mctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#731312';
  ctx.fillRect(0, 0, 512, 512);
  mctx.fillStyle = '#181818';
  mctx.fillRect(0, 0, 512, 512);

  // Embossed gold leaf filigree panels (Signature Anup Mahal Usta Art)
  const drawGoldMotif = (cx: number, cy: number, r: number) => {
    ctx.strokeStyle = '#e5b842';
    ctx.lineWidth = 4;
    mctx.strokeStyle = '#ededed';
    mctx.lineWidth = 5;
    for (const target of [ctx, mctx]) {
      target.beginPath();
      target.arc(cx, cy, r, 0, Math.PI * 2);
      target.stroke();
      for (let p = 0; p < 8; p++) {
        const a = (p * Math.PI) / 4;
        target.beginPath();
        target.ellipse(cx + Math.cos(a) * r * 0.65, cy + Math.sin(a) * r * 0.65, r * 0.28, r * 0.12, a, 0, Math.PI * 2);
        target.stroke();
      }
    }
    ctx.fillStyle = '#f0ca59';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  };

  for (let gy = 128; gy <= 384; gy += 256) {
    for (let gx = 128; gx <= 384; gx += 256) {
      drawGoldMotif(gx, gy, 72);
    }
  }
  ctx.strokeStyle = '#d9a433';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 488, 488);
  mctx.strokeStyle = '#dcdcdc';
  mctx.lineWidth = 8;
  mctx.strokeRect(12, 12, 488, 488);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  const metalnessMap = new THREE.CanvasTexture(mc);
  metalnessMap.wrapS = metalnessMap.wrapT = THREE.RepeatWrapping;
  metalnessMap.repeat.set(repeat, 1);

  const mat = new THREE.MeshStandardMaterial({
    map,
    metalnessMap,
    bumpMap: metalnessMap,
    bumpScale: 0.04,
    metalness: 0.85,
    roughness: 0.34,
    envMapIntensity: 1.35,
  });
  pack.textures.push(map, metalnessMap);
  pack.materials.push(mat);
  return mat;
}

export function createBadalCloudMuralMaterial(pack: InteriorMaterialPack): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(512, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#13315c');
  grad.addColorStop(0.55, '#27598f');
  grad.addColorStop(1, '#1d3c66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Swirling Rajput swirling monsoon clouds (Badal Mahal hallmark)
  const rnd = seededRand(1880);
  for (let i = 0; i < 28; i++) {
    const cx = rnd() * 512;
    const cy = 60 + rnd() * 340;
    const w = 48 + rnd() * 74;
    ctx.strokeStyle = 'rgba(232,244,255,0.72)';
    ctx.fillStyle = 'rgba(182,216,246,0.22)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.25, Math.PI, Math.PI * 2);
    ctx.arc(cx + w * 0.24, cy - 6, w * 0.28, Math.PI * 0.9, Math.PI * 2.1);
    ctx.arc(cx + w * 0.48, cy + 2, w * 0.22, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Golden lightning streaks & dado base frieze
  ctx.strokeStyle = '#ffd666';
  ctx.lineWidth = 2.5;
  for (const lx of [110, 265, 412]) {
    ctx.beginPath();
    ctx.moveTo(lx, 120);
    ctx.lineTo(lx - 18, 172);
    ctx.lineTo(lx + 10, 178);
    ctx.lineTo(lx - 14, 240);
    ctx.stroke();
  }
  ctx.fillStyle = '#8b2420';
  ctx.fillRect(0, 446, 512, 66);
  ctx.strokeStyle = '#e5b84b';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 448, 504, 60);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.08 });
  pack.textures.push(map);
  pack.materials.push(mat);
  return mat;
}

export function createPhoolMirrorMosaicMaterial(pack: InteriorMaterialPack): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(512, 512);
  const [rc, rctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#d9bea2';
  ctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = 64 + col * 128;
      const cy = 64 + row * 128;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#9c2d23' : '#26614d';
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.fill();

      // Mirror rosettes
      ctx.fillStyle = '#e6f5ff';
      rctx.fillStyle = '#181818';
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const mx = cx + Math.cos(a) * 26;
        const my = cy + Math.sin(a) * 26;
        ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
        rctx.beginPath(); rctx.arc(mx, my, 7, 0, Math.PI * 2); rctx.fill();
      }
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
      rctx.beginPath(); rctx.arc(cx, cy, 12, 0, Math.PI * 2); rctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1);
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    roughness: 0.45,
    metalness: 0.35,
    envMapIntensity: 1.45,
  });
  pack.textures.push(map, roughnessMap);
  pack.materials.push(mat);
  return mat;
}

export function createInteriorMaterialPack(): InteriorMaterialPack {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  return {
    textures,
    materials,
    dispose() {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
