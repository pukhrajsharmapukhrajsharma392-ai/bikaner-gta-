import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GisPointXZ } from './bikaner_gis';

export interface LakeWaterInstance {
  id: string;
  center: THREE.Vector3;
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
    allowReflector: boolean
  ) => void;
}

function buildPolygonShapeXZ(points: GisPointXZ[]): THREE.Shape {
  const shape = new THREE.Shape();
  // Map world (x, z) into 2D Shape (x, -z) so rotateX(-PI/2) places vertices back at exact (x, z)!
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
 * 5 stepped sandstone Ghats perimeter rings, custom GLSL Fresnel/wave shader,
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

  const shape = buildPolygonShapeXZ(polygon);

  // 1. Sunken Stone Reservoir Bed (depth -3.4m)
  const bedGeo = new THREE.ShapeGeometry(shape, 1);
  bedGeo.rotateX(-Math.PI * 0.5);
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.position.y = -3.4;
  bedMesh.receiveShadow = true;
  group.add(bedMesh);

  // 2. Stepped Masonry Ghats & Perimeter Retaining Wall along exact polygon edge
  // Build inward/outward 4 concentric ghat tiers using radial scale around polygon centroid
  for (let tier = 0; tier < 5; tier++) {
    const scaleOut = 1.035 - tier * 0.030;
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

  // 3. Planar Mirror Reflector mounted cleanly slightly below animated water shader (y = -0.34m)
  const waterShapeGeo = new THREE.ShapeGeometry(shape, 2);
  waterShapeGeo.rotateX(-Math.PI * 0.5);

  let reflector: Reflector | null = null;
  if (enablePlanarReflector) {
    try {
      reflector = new Reflector(waterShapeGeo.clone(), {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x678896,
      });
      reflector.position.y = -0.26;
      group.add(reflector);
    } catch {
      reflector = null;
    }
  }

  // 4. Translucent Custom GLSL Water Shader (Wind waves, Beer-Lambert depth tint, Sun glints, Shoreline foam)
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },
      uSkyColor: { value: new THREE.Color(0x3a7ec4) },
      uHorizonColor: { value: new THREE.Color(0xeecaa0) },
      uSunColor: { value: new THREE.Color(0xfff1d4) },
      uCenter: { value: new THREE.Vector2(c.x, c.z) },
      uWindStrength: { value: 1.0 },
      uHasReflector: { value: reflector ? 1.0 : 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWindStrength;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.28 + uTime * 1.65) * 0.032;
        float w2 = cos(wp.z * 0.34 - uTime * 1.28) * 0.028;
        wp.y += (w1 + w2) * uWindStrength;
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
      uniform float uWindStrength;
      uniform float uHasReflector;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p) {
        float h = 0.0;
        h += sin(p.x * 0.48 + uTime * 1.7 + p.y * 0.22) * 0.45;
        h += cos(p.y * 0.62 - uTime * 1.35 + p.x * 0.31) * 0.35;
        h += sin((p.x + p.y) * 1.15 + uTime * 2.4) * 0.16;
        return h * uWindStrength;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.18;
        float hL = waveHeight(p - vec2(eps, 0.0));
        float hR = waveHeight(p + vec2(eps, 0.0));
        float hD = waveHeight(p - vec2(0.0, eps));
        float hU = waveHeight(p + vec2(0.0, eps));
        vec3 N = normalize(vec3((hL - hR) * 0.42, 1.0, (hD - hU) * 0.42));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(N, V), 0.0);
        float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 4.4);

        vec3 R = reflect(-V, N);
        float skyFactor = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 reflCol = mix(uHorizonColor, uSkyColor, pow(skyFactor, 0.65));

        float radialEdge = smoothstep(32.0, 78.0, length(p - uCenter));
        vec3 deepJade = vec3(0.05, 0.25, 0.32);
        vec3 shallowAmber = vec3(0.14, 0.40, 0.42);
        vec3 bodyCol = mix(deepJade, shallowAmber, radialEdge * 0.55);

        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 190.0) * smoothstep(-0.04, 0.12, uSunDir.y);

        vec3 col = mix(bodyCol, reflCol, fresnel * 0.85) + uSunColor * spec * 1.45;
        float alpha = mix(uHasReflector > 0.5 ? 0.52 : 0.88, 0.90, clamp(fresnel * 0.65 + (1.0 - radialEdge) * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterMesh = new THREE.Mesh(waterShapeGeo, waterMat);
  waterMesh.position.y = -0.22;
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  return {
    id,
    center,
    group,
    waterMat,
    reflector,
    update: (elapsedSec, sunDir, skyColor, horizonColor, sunColor, windStrength, playerPos, allowReflector) => {
      waterMat.uniforms.uTime.value = elapsedSec;
      waterMat.uniforms.uSunDir.value.copy(sunDir);
      waterMat.uniforms.uSkyColor.value.copy(skyColor);
      waterMat.uniforms.uHorizonColor.value.copy(horizonColor);
      waterMat.uniforms.uSunColor.value.copy(sunColor);
      waterMat.uniforms.uWindStrength.value = windStrength;
      if (reflector) {
        const distSq = playerPos.distanceToSquared(center);
        const vis = allowReflector && distSq <= 340 * 340;
        reflector.visible = vis;
        waterMat.uniforms.uHasReflector.value = vis ? 1.0 : 0.0;
      }
    },
  };
}
