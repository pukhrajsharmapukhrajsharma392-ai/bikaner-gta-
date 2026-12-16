import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import {
  BIKANER_GIS_ROADS,
  GOAL_PARK_POLYGON,
  PUBLIC_PARK_RESERVOIR_POLYGON,
  SOORSAGAR_LAKE_POLYGON,
  distToGisRoads,
  isPointInGisPolygon,
} from './bikaner_gis';

export type TerrainSurfaceType = 'asphalt' | 'sandstone' | 'wood_tile' | 'desert_sand';

export interface TerrainSurfaceSample {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  slopeCos: number;
  surface: TerrainSurfaceType;
}

// Deterministic seeded LCG -> Noise2D so server tests, collision queries, and mesh displacement stay 100% synced
function createSeededPrng(seedInit: number): () => number {
  let state = seedInit >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const duneNoiseA = createNoise2D(createSeededPrng(2802222));
const duneNoiseB = createNoise2D(createSeededPrng(7331800));
const detailNoise = createNoise2D(createSeededPrng(158914));

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure deterministic Thar Desert dune blend mask (0 = flat paved city plateau, 1 = full sand dune).
 * Leaves Kote Gate core, Mohalla house belt (<=1852), GIS roads, lakes, and Ring Road (1926) flat.
 */
export function getTharDuneMask(x: number, z: number): number {
  const rad = Math.hypot(x, z);
  if (rad < 1852) return 0;

  // Preserve Outer Ring Road corridor (~1926m radius) cleanly flat with shoulder margin
  const ringRoadDist = Math.abs(rad - 1926);
  const ringClear = smoothstep(16, 28, ringRoadDist);

  // Preserve radial highways & GIS roads cleanly
  const roadEdgeDist = distToGisRoads(x, z, BIKANER_GIS_ROADS);
  const gisRoadClear = smoothstep(5, 16, roadEdgeDist);

  // Preserve N-S and E-W main arteries extending past 1850m
  const axialClear =
    Math.min(smoothstep(14, 26, Math.abs(x)), smoothstep(14, 26, Math.abs(z)));

  // Inner desert pocket belt (1852..1910) + playable outer rim (1944..2010) + outer horizon (2010+)
  let zoneMask = 0;
  if (rad < 1926) {
    zoneMask = smoothstep(1852, 1872, rad) * 0.42;
  } else {
    zoneMask = 0.48 * smoothstep(1942, 1966, rad) + 0.52 * smoothstep(1995, 2240, rad);
  }

  return zoneMask * ringClear * gisRoadClear * axialClear;
}

/**
 * Computes exact ground elevation (m) for any world (x, z) coordinate across Bikaner city,
 * Soorsagar/Public Park lake basins, and outer Thar barchan dunes.
 */
export function sampleTerrainHeight(x: number, z: number): number {
  if (
    isPointInGisPolygon(x, z, SOORSAGAR_LAKE_POLYGON, 2) ||
    isPointInGisPolygon(x, z, PUBLIC_PARK_RESERVOIR_POLYGON, 2)
  ) {
    return -3.4;
  }

  const mask = getTharDuneMask(x, z);
  if (mask <= 0.001) {
    return 0.012; // Flush with cityPlinth pavement
  }

  // Multi-octave barchan ridge wave (wind-sculpted sharp crests) + rolling dune base
  const rad = Math.hypot(x, z);
  const n1 = duneNoiseA(x * 0.0045, z * 0.0045);
  const ridge = 1.0 - Math.abs(duneNoiseB(x * 0.0075 + 2.4, z * 0.0075 - 1.1));
  const ripples = detailNoise(x * 0.028, z * 0.028) * 0.45;
  const maxAmp = rad > 2010 ? 11.5 : 4.2;
  const rawDune = Math.max(0, (n1 * 0.5 + 0.5) * 0.55 + ridge * ridge * 0.45) * maxAmp + Math.max(0, ripples);
  return 0.012 + rawDune * mask;
}

const TMP_POS = new THREE.Vector3();

/**
 * Samples analytical finite-difference terrain surface normal & slope cosine with zero heap allocation.
 */
export function sampleTerrainSurface(x: number, z: number, curY = 0): TerrainSurfaceSample {
  const step = 0.65;
  const hCenter = sampleTerrainHeight(x, z);
  const hRight = sampleTerrainHeight(x + step, z);
  const hLeft = sampleTerrainHeight(x - step, z);
  const hFwd = sampleTerrainHeight(x, z + step);
  const hBack = sampleTerrainHeight(x, z - step);

  // Tangent X = (2*step, hRight - hLeft, 0), Tangent Z = (0, hFwd - hBack, 2*step)
  // Normal = Z x X -> (-dh/dx, 1, -dh/dz) normalized
  const dIdx = (hRight - hLeft) / (2 * step);
  const dIdz = (hFwd - hBack) / (2 * step);
  const invLen = 1 / Math.hypot(-dIdx, 1, -dIdz);
  const nx = -dIdx * invLen;
  const ny = invLen;
  const nz = -dIdz * invLen;

  return {
    height: hCenter,
    normalX: nx,
    normalY: ny,
    normalZ: nz,
    slopeCos: ny,
    surface: classifySurfaceMaterial(x, z, curY),
  };
}

/**
 * Deterministic ground material classification shared across footsteps, tire grip, dust FX, and visuals.
 */
export function classifySurfaceMaterial(x: number, z: number, curY = 0): TerrainSurfaceType {
  const rad = Math.hypot(x, z);
  const inDesertDunes = getTharDuneMask(x, z) > 0.02 || rad > 1938;

  // Elevated historic fort palaces, ramps, and house/shop wooden upper interiors inside city
  if (curY > 0.65 && !inDesertDunes) {
    if (x >= 114 && x <= 333 && z >= -333 && z <= -165) {
      return curY > 3.2 && x > 185 ? 'wood_tile' : 'sandstone';
    }
    return 'wood_tile';
  }

  // Junagarh Fort exterior glacis, moats, & courtyards
  if (x >= 114 && x <= 333 && z >= -333 && z <= -165) {
    return 'sandstone';
  }

  // Kote Gate heritage central sandstone chowk
  if (Math.hypot(x, z - 6) < 28) {
    return 'sandstone';
  }

  // Roads: main axes + inner/middle/outer rings + ring road (1926m) + all real OSM GIS roads
  const onAxisRoad = Math.abs(x) < 12.5 || Math.abs(z + 4) < 12.5;
  const onJunagarhBlvd = Math.abs(z + 161) < 13.5 && x > -320 && x < 920;
  const onRing =
    Math.abs(rad - 1926) < 15 ||
    (Math.abs(Math.abs(x) - 340) < 12 && Math.abs(z) < 355) ||
    (Math.abs(Math.abs(z) - 340) < 12 && Math.abs(x) < 355) ||
    (Math.abs(Math.abs(x) - 880) < 14 && Math.abs(z) < 895) ||
    (Math.abs(Math.abs(z) - 880) < 14 && Math.abs(x) < 895) ||
    (Math.abs(Math.abs(x) - 1350) < 15 && Math.abs(z) < 1365) ||
    (Math.abs(Math.abs(z) - 1350) < 15 && Math.abs(x) < 1365);

  if (onAxisRoad || onJunagarhBlvd || onRing || distToGisRoads(x, z, BIKANER_GIS_ROADS) < 1.2) {
    return 'asphalt';
  }

  // Sandy desert tracks & Thar perimeter outside paved roads or in open Goal Park lawns
  if (inDesertDunes || isPointInGisPolygon(x, z, GOAL_PARK_POLYGON, 0)) {
    return 'desert_sand';
  }

  // Default city mohalla cobblestone/sandstone footpaths & shop fronts
  return 'sandstone';
}

function makeWindSwayMaterial(
  baseColor: number,
  roughness: number,
  swayAmp: number,
  swayFreq: number,
  sharedUniforms: { uTime: { value: number }; uWind: { value: number } },
  flatShading = false
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness,
    metalness: 0.02,
    flatShading,
    envMapIntensity: 0.55,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWind = sharedUniforms.uWind;
    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uWind;
      ` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float swayWeight = max(0.0, transformed.y * 0.45);
      float instSeed = 0.0;
      #ifdef USE_INSTANCING
        instSeed = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.19;
      #endif
      float gust = sin(uTime * ${swayFreq.toFixed(2)} + instSeed + position.x * 0.7) * uWind;
      transformed.x += gust * ${swayAmp.toFixed(3)} * swayWeight;
      transformed.z += cos(uTime * ${(swayFreq * 0.83).toFixed(2)} + instSeed) * uWind * ${(swayAmp * 0.65).toFixed(3)} * swayWeight;
      `
    );
  };
  mat.customProgramCacheKey = () => `wind_sway_${swayAmp}_${swayFreq}`;
  return mat;
}

function createMergedGeometry(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const p of parts) {
    totalVerts += p.attributes.position.count;
    totalIndices += p.index ? p.index.count : p.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  let baseVertex = 0;

  for (const p of parts) {
    const pos = p.attributes.position;
    const norm = p.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions[(vOffset + i) * 3] = pos.getX(i);
      positions[(vOffset + i) * 3 + 1] = pos.getY(i);
      positions[(vOffset + i) * 3 + 2] = pos.getZ(i);
      if (norm) {
        normals[(vOffset + i) * 3] = norm.getX(i);
        normals[(vOffset + i) * 3 + 1] = norm.getY(i);
        normals[(vOffset + i) * 3 + 2] = norm.getZ(i);
      }
    }
    if (p.index) {
      for (let i = 0; i < p.index.count; i++) {
        indices[iOffset + i] = p.index.getX(i) + baseVertex;
      }
      iOffset += p.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = baseVertex + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    baseVertex += pos.count;
    p.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeBoundingSphere();
  return out;
}

export class BikanerTerrainSystem {
  private readonly sharedUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0.45 },
  };

  private sandParticles: THREE.Points | null = null;
  private sandBasePositions: Float32Array | null = null;
  private vegetationGroup: THREE.Group;

  constructor(private readonly scene: THREE.Scene) {
    this.vegetationGroup = new THREE.Group();
    this.vegetationGroup.name = 'TharVegetationAndOutcrops';
    this.scene.add(this.vegetationGroup);
  }

  /**
   * Displaces dune geometry vertices using continuous simplex-noise & lake depression carving,
   * computes crisp desert sand vertex colors, and seeds instanced Khejri trees, scrub, boulders, and dust.
   */
  public populateWorldTerrain(
    duneGeo: THREE.PlaneGeometry,
    desertMat: THREE.MeshStandardMaterial
  ): void {
    const pos = duneGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cCrest = new THREE.Color(0xebb876);
    const cTrough = new THREE.Color(0xbd814c);
    const cMoist = new THREE.Color(0x6d5843);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      let y = sampleTerrainHeight(vx, vz);
      // Inside city plateau where flat plinth sits above, keep underlying ground cleanly -0.18m so zero z-fighting
      if (y <= 0.013 && y > -1.0 && getTharDuneMask(vx, vz) <= 0.001) {
        y = -0.18;
      } else if (y < -1.0) {
        y = -4.2; // Below Soorsagar / Reservoir stone bed
      }
      pos.setY(i, y);

      if (y < -1.0) {
        tmpCol.copy(cMoist);
      } else {
        const crestT = Math.max(0, Math.min(1, y / 7.5));
        tmpCol.copy(cTrough).lerp(cCrest, crestT);
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    duneGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    duneGeo.computeVertexNormals();
    desertMat.vertexColors = true;
    desertMat.needsUpdate = true;

    this.buildDesertVegetationAndBoulders();
    this.buildBlowingSandParticles();
  }

  private buildDesertVegetationAndBoulders(): void {
    const rnd = createSeededPrng(90125);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4f3828,
      roughness: 0.92,
      envMapIntensity: 0.45,
    });
    const khejriLeafMat = makeWindSwayMaterial(0x4e7037, 0.85, 0.16, 1.9, this.sharedUniforms, true);
    const scrubMat = makeWindSwayMaterial(0x6e7b3d, 0.88, 0.22, 2.7, this.sharedUniforms, true);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xa66e4e,
      roughness: 0.89,
      flatShading: true,
      envMapIntensity: 0.5,
    });

    // Multi-branch Khejri/Babool tree geometry (trunk + 2 forked limbs -> 1 single merged draw call)
    const trunkMain = new THREE.CylinderGeometry(0.16, 0.34, 3.0, 6);
    trunkMain.translate(0, 1.5, 0);
    const limbL = new THREE.CylinderGeometry(0.08, 0.15, 2.0, 5);
    limbL.rotateZ(0.55);
    limbL.translate(-0.55, 2.9, 0.12);
    const limbR = new THREE.CylinderGeometry(0.08, 0.14, 1.9, 5);
    limbR.rotateZ(-0.48);
    limbR.rotateY(0.4);
    limbR.translate(0.52, 2.85, -0.15);
    const trunkGeo = createMergedGeometry([trunkMain, limbL, limbR]);

    // Layered umbrella desert canopy (flattened Acacia/Khejri crown)
    const capTop = new THREE.DodecahedronGeometry(1.75, 1);
    capTop.scale(1.35, 0.55, 1.35);
    capTop.translate(0, 4.15, 0);
    const capSideL = new THREE.DodecahedronGeometry(1.2, 1);
    capSideL.scale(1.15, 0.52, 1.1);
    capSideL.translate(-0.95, 3.55, 0.2);
    const capSideR = new THREE.DodecahedronGeometry(1.15, 1);
    capSideR.scale(1.15, 0.5, 1.15);
    capSideR.translate(0.88, 3.5, -0.22);
    const canopyGeo = createMergedGeometry([capTop, capSideL, capSideR]);

    const scrubGeo = new THREE.DodecahedronGeometry(0.72, 0);
    scrubGeo.scale(1.3, 0.72, 1.25);
    scrubGeo.translate(0, 0.38, 0);

    const boulderGeo = new THREE.DodecahedronGeometry(1.05, 0);
    boulderGeo.scale(1.35, 0.72, 1.15);
    boulderGeo.translate(0, 0.35, 0);

    const khejriMats: THREE.Matrix4[] = [];
    const scrubMats: THREE.Matrix4[] = [];
    const rockMats: THREE.Matrix4[] = [];

    const q = new THREE.Quaternion();
    const axisY = new THREE.Vector3(0, 1, 0);
    const sc = new THREE.Vector3();
    const m = new THREE.Matrix4();

    // Distribute authentic Thar Khejri trees, desert Aak shrubs, & sandstone outcrops outside roads/city
    for (let i = 0; i < 480; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 1858 + rnd() * 440;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.abs(rad - 1926) < 22) continue;
      if (distToGisRoads(x, z, BIKANER_GIS_ROADS) < 12) continue;

      const gy = sampleTerrainHeight(x, z);
      if (gy < -0.5) continue;

      const rotY = rnd() * Math.PI * 2;
      q.setFromAxisAngle(axisY, rotY);

      if (i % 3 === 0 && khejriMats.length < 150) {
        const s = 0.8 + rnd() * 0.65;
        sc.set(s, s, s);
        m.compose(TMP_POS.set(x, gy - 0.1, z), q, sc);
        khejriMats.push(m.clone());
      } else if (i % 4 === 1 && rockMats.length < 120) {
        const s = 0.65 + rnd() * 1.45;
        sc.set(s * (0.9 + rnd() * 0.4), s * 0.65, s * (0.85 + rnd() * 0.4));
        m.compose(TMP_POS.set(x, gy - 0.15, z), q, sc);
        rockMats.push(m.clone());
      } else if (scrubMats.length < 240) {
        const s = 0.6 + rnd() * 0.85;
        sc.set(s, s, s);
        m.compose(TMP_POS.set(x, gy - 0.05, z), q, sc);
        scrubMats.push(m.clone());
      }
    }

    const addInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      mats: THREE.Matrix4[],
      castShadow: boolean
    ) => {
      if (mats.length === 0) return;
      const mesh = new THREE.InstancedMesh(geo, mat, mats.length);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      for (let i = 0; i < mats.length; i++) {
        mesh.setMatrixAt(i, mats[i]);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.vegetationGroup.add(mesh);
    };

    addInstanced(trunkGeo, trunkMat, khejriMats, false);
    addInstanced(canopyGeo, khejriLeafMat, khejriMats, true);
    addInstanced(scrubGeo, scrubMat, scrubMats, false);
    addInstanced(boulderGeo, rockMat, rockMats, true);
  }

  private buildBlowingSandParticles(): void {
    const count = 420;
    const positions = new Float32Array(count * 3);
    const rnd = createSeededPrng(33180);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rnd() - 0.5) * 110;
      positions[i * 3 + 1] = 0.15 + rnd() * 4.5;
      positions[i * 3 + 2] = (rnd() - 0.5) * 110;
    }
    this.sandBasePositions = new Float32Array(positions);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xe6c18f,
      size: 0.24,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.sandParticles = new THREE.Points(geo, mat);
    this.sandParticles.frustumCulled = false;
    this.scene.add(this.sandParticles);
  }

  public sampleHeight(x: number, z: number): number {
    return sampleTerrainHeight(x, z);
  }

  public sampleSurface(x: number, z: number, curY = 0): TerrainSurfaceSample {
    return sampleTerrainSurface(x, z, curY);
  }

  public update(
    dt: number,
    windStrength: number,
    weather: 'clear' | 'dust' | 'rain' | 'thunderstorm',
    playerPos: THREE.Vector3
  ): void {
    this.sharedUniforms.uTime.value += dt;
    this.sharedUniforms.uWind.value += (windStrength - this.sharedUniforms.uWind.value) * Math.min(1, dt * 3);

    if (!this.sandParticles || !this.sandBasePositions) return;
    const mat = this.sandParticles.material as THREE.PointsMaterial;
    const isDusty = weather === 'dust' || weather === 'thunderstorm' || Math.hypot(playerPos.x, playerPos.z) > 1840;
    mat.opacity =
      weather === 'dust'
        ? 0.62
        : weather === 'thunderstorm'
        ? 0.45
        : isDusty
        ? 0.28
        : weather === 'rain'
        ? 0.05
        : 0.14;
    mat.size = weather === 'dust' ? 0.38 : 0.22;

    this.sandParticles.position.set(playerPos.x, Math.max(0, playerPos.y - 0.8), playerPos.z);
    const pos = this.sandParticles.geometry.attributes.position as THREE.BufferAttribute;
    const speedX = (3.5 + windStrength * 14.0) * dt;
    const speedZ = (1.2 + windStrength * 4.5) * dt;
    for (let i = 0; i < pos.count; i++) {
      let lx = pos.getX(i) + speedX;
      let lz = pos.getZ(i) + speedZ;
      if (lx > 55) lx -= 110;
      if (lz > 55) lz -= 110;
      pos.setX(i, lx);
      pos.setZ(i, lz);
    }
    pos.needsUpdate = true;
  }
}
