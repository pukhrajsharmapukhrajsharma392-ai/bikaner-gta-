import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GisPointXZ } from './bikaner_gis';

export const LAKE_BASE_SURFACE_Y = -0.22;
export const LAKE_BED_Y = -3.4;

export interface GerstnerSample {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
}

interface GerstnerWaveParam {
  dx: number;
  dz: number;
  amp: number;
  freq: number;
  speed: number;
}

const GERSTNER_WAVES: readonly GerstnerWaveParam[] = [
  { dx: 0.84, dz: 0.54, amp: 0.036, freq: 0.42, speed: 1.55 },
  { dx: -0.62, dz: 0.78, amp: 0.026, freq: 0.68, speed: 1.92 },
  { dx: 0.35, dz: -0.94, amp: 0.017, freq: 1.18, speed: 2.38 },
  { dx: -0.91, dz: -0.41, amp: 0.011, freq: 1.85, speed: 3.05 },
];

/**
 * Shared 4-wave directional Gerstner height & normal evaluator synced with fragment shader ripples.
 */
export function sampleGerstnerWave(
  x: number,
  z: number,
  elapsedSec: number,
  windStrength: number
): GerstnerSample {
  const wScale = 0.65 + windStrength * 0.55;
  let height = 0;
  let dIdx = 0;
  let dIdz = 0;

  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const phase = (x * w.dx + z * w.dz) * w.freq + elapsedSec * w.speed;
    const amp = w.amp * wScale;
    height += Math.sin(phase) * amp;
    const slope = Math.cos(phase) * amp * w.freq;
    dIdx += w.dx * slope;
    dIdz += w.dz * slope;
  }

  const invLen = 1 / Math.hypot(-dIdx, 1, -dIdz);
  return {
    height,
    normalX: -dIdx * invLen,
    normalY: invLen,
    normalZ: -dIdz * invLen,
  };
}

export interface LakeWaterInstance {
  id: string;
  center: THREE.Vector3;
  polygon: GisPointXZ[];
  approxRadius: number;
  group: THREE.Group;
  waterMat: THREE.ShaderMaterial;
  reflector: Reflector | null;
  update: (
    elapsedSec: number,
    sunDir: THREE.Vector3,
    skyColor: THREE.Color,
    horizonColor: THREE.Color,
    sunColor: THREE.Color,
    windStrength: number,
    playerPos: THREE.Vector3,
    allowReflector: boolean,
    rainIntensity?: number
  ) => void;
}

function buildPolygonShapeXZ(points: GisPointXZ[]): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, -points[0].z);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i].x, -points[i].z);
  }
  shape.closePath();
  return shape;
}

function centroidOfPolygon(points: GisPointXZ[]): GisPointXZ {
  let sx = 0;
  let sz = 0;
  for (const p of points) {
    sx += p.x;
    sz += p.z;
  }
  return { x: sx / points.length, z: sz / points.length };
}

/**
 * Builds an actual polygon Bikaner lake/reservoir with sunken stone bed,
 * 5 stepped sandstone Ghats perimeter rings, Gerstner GLSL Voronoi caustics + shoreline foam + rain ripples,
 * and proximity-managed Three.js planar Reflector.
 */
export function buildGisWaterBasin(
  id: string,
  polygon: GisPointXZ[],
  stoneMat: THREE.Material,
  ghatMat: THREE.Material,
  bedMat: THREE.Material,
  enablePlanarReflector = true
): LakeWaterInstance {
  const group = new THREE.Group();
  const c = centroidOfPolygon(polygon);
  const center = new THREE.Vector3(c.x, 0, c.z);

  let avgRadius = 0;
  for (const p of polygon) {
    avgRadius += Math.hypot(p.x - c.x, p.z - c.z);
  }
  const approxRadius = Math.max(25, avgRadius / Math.max(1, polygon.length));

  const shape = buildPolygonShapeXZ(polygon);

  // 1. Sunken Stone Reservoir Bed (depth -3.4m)
  const bedGeo = new THREE.ShapeGeometry(shape, 1);
  bedGeo.rotateX(-Math.PI * 0.5);
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.position.y = LAKE_BED_Y;
  bedMesh.receiveShadow = true;
  group.add(bedMesh);

  // 2. Stepped Masonry Ghats & Perimeter Retaining Wall along exact polygon edge
  for (let tier = 0; tier < 5; tier++) {
    const scaleOut = 1.035 - tier * 0.03;
    const stepY = 0.14 - tier * 0.48;
    const tierPts = polygon.map((p) => ({
      x: c.x + (p.x - c.x) * scaleOut,
      z: c.z + (p.z - c.z) * scaleOut,
    }));
    for (let i = 0; i < tierPts.length; i++) {
      const a = tierPts[i];
      const b = tierPts[(i + 1) % tierPts.length];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 0.2) continue;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(tier === 0 ? 4.2 : 2.6, 0.56, segLen + 0.8),
        tier === 0 ? stoneMat : ghatMat
      );
      tread.position.set((a.x + b.x) * 0.5, stepY, (a.z + b.z) * 0.5);
      tread.rotation.y = yaw;
      tread.castShadow = tier === 0;
      tread.receiveShadow = true;
      group.add(tread);
    }
  }

  // 3. Planar Mirror Reflector mounted cleanly slightly below animated water shader (y = -0.26m)
  const waterShapeGeo = new THREE.ShapeGeometry(shape, 3);
  waterShapeGeo.rotateX(-Math.PI * 0.5);

  let reflector: Reflector | null = null;
  if (enablePlanarReflector) {
    try {
      reflector = new Reflector(waterShapeGeo.clone(), {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x84aebf,
      });
      reflector.position.y = -0.26;
      group.add(reflector);
    } catch {
      reflector = null;
    }
  }

  // 4. Translucent Custom GLSL Gerstner Water Shader (Caustics, Beer-Lambert depth tint, Sun glints, Shoreline foam, Rain ripples)
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },
      uSkyColor: { value: new THREE.Color(0x3a7ec4) },
      uHorizonColor: { value: new THREE.Color(0xeecaa0) },
      uSunColor: { value: new THREE.Color(0xfff1d4) },
      uCenter: { value: new THREE.Vector2(c.x, c.z) },
      uApproxRadius: { value: approxRadius },
      uWindStrength: { value: 1.0 },
      uRainIntensity: { value: 0.0 },
      uHasReflector: { value: reflector ? 1.0 : 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWindStrength;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float wScale = 0.65 + uWindStrength * 0.55;
        float w1 = sin((wp.x * 0.84 + wp.z * 0.54) * 0.42 + uTime * 1.55) * 0.036;
        float w2 = sin((-wp.x * 0.62 + wp.z * 0.78) * 0.68 + uTime * 1.92) * 0.026;
        wp.y += (w1 + w2) * wScale;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec2 uCenter;
      uniform float uApproxRadius;
      uniform float uWindStrength;
      uniform float uRainIntensity;
      uniform float uHasReflector;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p) {
        float wScale = 0.65 + uWindStrength * 0.55;
        float h = 0.0;
        h += sin((p.x * 0.84 + p.y * 0.54) * 0.42 + uTime * 1.55) * 0.036;
        h += sin((-p.x * 0.62 + p.y * 0.78) * 0.68 + uTime * 1.92) * 0.026;
        h += sin((p.x * 0.35 - p.y * 0.94) * 1.18 + uTime * 2.38) * 0.017;
        h += sin((-p.x * 0.91 - p.y * 0.41) * 1.85 + uTime * 3.05) * 0.011;
        return h * wScale;
      }

      float rainRipples(vec2 p) {
        if (uRainIntensity <= 0.01) return 0.0;
        vec2 cell = floor(p * 0.95);
        vec2 f = fract(p * 0.95) - 0.5;
        float rnd = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
        float t = fract(uTime * 1.45 + rnd);
        float dist = length(f);
        float ring = sin((dist - t * 0.45) * 32.0) * smoothstep(0.45, 0.0, dist) * (1.0 - t);
        return ring * 0.018 * uRainIntensity;
      }

      float causticPattern(vec2 p) {
        vec2 q = p * 0.42;
        float c1 = abs(sin(q.x * 2.1 + uTime * 0.85) + cos(q.y * 2.4 - uTime * 0.7));
        float c2 = abs(sin((q.x + q.y) * 1.9 - uTime * 0.65) + cos((q.x - q.y) * 2.1 + uTime * 0.9));
        float ridge = 1.0 - smoothstep(0.05, 0.48, min(c1, c2));
        return ridge * ridge;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.16;
        float hL = waveHeight(p - vec2(eps, 0.0)) + rainRipples(p - vec2(eps, 0.0));
        float hR = waveHeight(p + vec2(eps, 0.0)) + rainRipples(p + vec2(eps, 0.0));
        float hD = waveHeight(p - vec2(0.0, eps)) + rainRipples(p - vec2(0.0, eps));
        float hU = waveHeight(p + vec2(0.0, eps)) + rainRipples(p + vec2(0.0, eps));
        vec3 N = normalize(vec3((hL - hR) * 1.35, 1.0, (hD - hU) * 1.35));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(N, V), 0.0);
        float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 4.3);

        vec3 R = reflect(-V, N);
        float skyFactor = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 reflCol = max(
          mix(uHorizonColor, uSkyColor, pow(skyFactor, 0.65)),
          vec3(0.08, 0.20, 0.26)
        );

        float radialFrac = clamp(length(p - uCenter) / max(10.0, uApproxRadius), 0.0, 1.0);
        float shallowMask = smoothstep(0.45, 0.98, radialFrac);
        vec3 deepJade = vec3(0.06, 0.26, 0.34);
        vec3 shallowAmber = vec3(0.18, 0.45, 0.44);
        vec3 bodyCol = mix(deepJade, shallowAmber, shallowMask * 0.68);

        // Dual-layer sunlit stone bed caustics near shallow stepped ghats
        float daySun = smoothstep(-0.02, 0.18, uSunDir.y);
        float caustics = causticPattern(p) * (0.28 + 0.72 * shallowMask) * daySun;
        bodyCol += uSunColor * caustics * 0.18;

        // Animated lacy shoreline wash foam against ghat masonry steps
        float foamNoise = sin(p.x * 2.3 + uTime * 1.4) * cos(p.y * 2.1 - uTime * 1.2);
        float foamBand = smoothstep(0.90, 0.99, radialFrac + foamNoise * 0.025) * 0.45;
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 195.0) * smoothstep(-0.04, 0.12, uSunDir.y);

        vec3 col = mix(bodyCol, reflCol, fresnel * 0.85) + uSunColor * spec * 1.45 + vec3(0.92, 0.89, 0.82) * foamBand;
        float alpha = mix(uHasReflector > 0.5 ? 0.68 : 0.88, 0.94, clamp(fresnel * 0.62 + (1.0 - shallowMask) * 0.35 + foamBand * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterMesh = new THREE.Mesh(waterShapeGeo, waterMat);
  waterMesh.position.y = LAKE_BASE_SURFACE_Y;
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  return {
    id,
    center,
    polygon,
    approxRadius,
    group,
    waterMat,
    reflector,
    update: (
      elapsedSec,
      sunDir,
      skyColor,
      horizonColor,
      sunColor,
      windStrength,
      playerPos,
      allowReflector,
      rainIntensity = 0
    ) => {
      waterMat.uniforms.uTime.value = elapsedSec;
      waterMat.uniforms.uSunDir.value.copy(sunDir);
      waterMat.uniforms.uSkyColor.value.copy(skyColor);
      waterMat.uniforms.uHorizonColor.value.copy(horizonColor);
      waterMat.uniforms.uSunColor.value.copy(sunColor);
      waterMat.uniforms.uWindStrength.value = windStrength;
      waterMat.uniforms.uRainIntensity.value = rainIntensity;
      if (reflector) {
        const distSq = playerPos.distanceToSquared(center);
        const vis = allowReflector && distSq <= 340 * 340;
        reflector.visible = vis;
        waterMat.uniforms.uHasReflector.value = vis ? 1.0 : 0.0;
      }
    },
  };
}
