import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export interface WebGPUProbeReport {
  supported: boolean;
  activeBackend: 'webgl2' | 'webgpu-hybrid';
  adapterInfo: string;
}

export interface RoadPuddleUniforms {
  uRainWetness: { value: number };
  uTime: { value: number };
}

/**
 * Safely probes browser WebGPU availability while keeping WebGL2 HalfFloat MSAA
 * compatibility guaranteed across desktop & mobile GPUs.
 */
export async function probeWebGPUBackend(): Promise<WebGPUProbeReport> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
    return { supported: false, activeBackend: 'webgl2', adapterInfo: 'WebGL2 MSAA Active' };
  }
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter?: () => Promise<{ name?: string; info?: { architecture?: string; vendor?: string } } | null> } }).gpu;
    const adapter = await gpu?.requestAdapter?.();
    if (!adapter) {
      return { supported: false, activeBackend: 'webgl2', adapterInfo: 'WebGL2 MSAA (No WebGPU Adapter)' };
    }
    const vendor = adapter.info?.vendor || 'GPU Ready';
    const arch = adapter.info?.architecture || '';
    return {
      supported: true,
      activeBackend: 'webgl2',
      adapterInfo: `WebGL2 Post-FX (WebGPU Adapter Verified: ${vendor} ${arch})`.trim(),
    };
  } catch {
    return { supported: false, activeBackend: 'webgl2', adapterInfo: 'WebGL2 MSAA Fallback' };
  }
}

/**
 * Custom GLSL Filmic Color-Grading, Sandstone/Shadow Split-Toning & Crevice Micro-AO ShaderPass.
 */
export function createBikanerCinematicPass(): ShaderPass {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1280, 800) },
      uSaturation: { value: 1.08 },
      uContrast: { value: 1.05 },
      uWarmth: { value: 0.06 },
      uVignette: { value: 0.16 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uSaturation;
      uniform float uContrast;
      uniform float uWarmth;
      uniform float uVignette;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(tDiffuse, vUv);
        vec3 col = tex.rgb;

        // Subtle crevice micro-contrast from neighborhood luma differential (lightweight screen-space micro-AO feel)
        vec2 px = vec2(1.0) / max(uResolution, vec2(1.0));
        float cCenter = dot(col, vec3(0.299, 0.587, 0.114));
        float cAvg = (
          dot(texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114))
        ) * 0.25;
        float edgeDelta = clamp((cCenter - cAvg) * 0.55, -0.08, 0.12);
        col *= (1.0 + edgeDelta);

        // Warm Rajasthan sunlight highlight / cool twilight shadow split-toning
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shadowTint = vec3(0.92, 0.96, 1.05);
        vec3 highTint = vec3(1.0 + uWarmth, 1.0 + uWarmth * 0.35, 1.0 - uWarmth * 0.5);
        col *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, lum));

        // Saturation & filmic contrast polish
        col = mix(vec3(lum), col, uSaturation);
        col = (col - 0.5) * uContrast + 0.5;

        // Soft edge vignette
        vec2 dist = vUv - 0.5;
        float vig = 1.0 - dot(dist, dist) * uVignette;
        col *= clamp(vig, 0.72, 1.0);

        gl_FragColor = vec4(max(col, vec3(0.0)), tex.a);
      }
    `,
  });
}

/**
 * Injects world-space rain puddle masks & animated raindrop ripple sheen
 * cleanly into standard road MeshStandardMaterials via onBeforeCompile.
 */
export function upgradeRoadMaterialWithPuddles(
  mat: THREE.MeshStandardMaterial,
  sharedUniforms: RoadPuddleUniforms
): void {
  mat.customProgramCacheKey = () => 'bikaner_wet_puddle_asphalt_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRainWetness = sharedUniforms.uRainWetness;
    shader.uniforms.uTime = sharedUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRoadWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uRainWetness;
        uniform float uTime;
        varying vec3 vRoadWorldPos;
        float puddleHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float puddleNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(puddleHash(i), puddleHash(i + vec2(1.0, 0.0)), u.x),
            mix(puddleHash(i + vec2(0.0, 1.0)), puddleHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uRainWetness > 0.02) {
          float pNoise = puddleNoise(vRoadWorldPos.xz * 0.14) * 0.65 + puddleNoise(vRoadWorldPos.xz * 0.42) * 0.35;
          float puddleMask = smoothstep(0.48, 0.66, pNoise) * uRainWetness;
          float ripple = sin(length(fract(vRoadWorldPos.xz * 0.45) - 0.5) * 28.0 - uTime * 9.0) * 0.06 * puddleMask;
          roughnessFactor = mix(roughnessFactor, 0.07, clamp(puddleMask + abs(ripple), 0.0, 0.94));
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uRainWetness > 0.02) {
          diffuseColor.rgb *= mix(1.0, 0.62, uRainWetness * 0.78);
        }`
      );
  };
  mat.needsUpdate = true;
}
