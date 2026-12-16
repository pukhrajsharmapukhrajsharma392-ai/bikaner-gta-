import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';
import type { GraphicsPreset } from '../types';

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
 * Safely probes browser WebGPU availability while keeping WebGL2 HalfFloat + N8AO
 * compatibility guaranteed across desktop & mobile GPUs.
 */
export async function probeWebGPUBackend(): Promise<WebGPUProbeReport> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
    return { supported: false, activeBackend: 'webgl2', adapterInfo: 'WebGL2 N8AO + SMAA Active' };
  }
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter?: () => Promise<{ name?: string; info?: { architecture?: string; vendor?: string } } | null> } }).gpu;
    const adapter = await gpu?.requestAdapter?.();
    if (!adapter) {
      return { supported: false, activeBackend: 'webgl2', adapterInfo: 'WebGL2 N8AO (No WebGPU Adapter)' };
    }
    const vendor = adapter.info?.vendor || 'GPU Ready';
    const arch = adapter.info?.architecture || '';
    return {
      supported: true,
      activeBackend: 'webgl2',
      adapterInfo: `WebGL2 N8AO + SMAA (WebGPU Verified: ${vendor} ${arch})`.trim(),
    };
  } catch {
    return { supported: false, activeBackend: 'webgl2', adapterInfo: 'WebGL2 Post-FX Fallback' };
  }
}

/**
 * Builds and tunes temporally stable N8AO Screen-Space Ambient Occlusion pass.
 */
export function createConfiguredN8AOPass(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  preset: GraphicsPreset
): N8AOPass {
  const pass = new N8AOPass(scene, camera, Math.max(1, width), Math.max(1, height));
  pass.configuration.gammaCorrection = false; // Handled once downstream in OutputPass
  pass.configuration.aoRadius = 2.8;
  pass.configuration.distanceFalloff = 1.05;
  pass.configuration.intensity = 2.4;
  pass.configuration.color.setHex(0x1b0f08); // Subtle warm sandstone crevice tint
  applyPresetToN8AOPass(pass, preset);
  return pass;
}

export function applyPresetToN8AOPass(pass: N8AOPass, preset: GraphicsPreset): void {
  if (preset === 'low') {
    pass.enabled = false;
    return;
  }
  pass.enabled = true;
  if (preset === 'ultra') {
    pass.setQualityMode('High');
    pass.configuration.halfRes = false;
    pass.configuration.intensity = 2.55;
  } else if (preset === 'high') {
    pass.setQualityMode('Medium');
    pass.configuration.halfRes = true;
    pass.configuration.intensity = 2.4;
  } else {
    pass.setQualityMode('Performance');
    pass.configuration.halfRes = true;
    pass.configuration.intensity = 2.0;
  }
}

/**
 * Custom GLSL Filmic Color-Grading, Split-Toning, Underwater Absorption & Thunderstorm Flash Pass.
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
      uUnderwater: { value: 0.0 },
      uLightningFlash: { value: 0.0 },
      uTime: { value: 0.0 },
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
      uniform float uUnderwater;
      uniform float uLightningFlash;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec2 uvSample = vUv;
        if (uUnderwater > 0.01) {
          uvSample += vec2(
            sin(vUv.y * 28.0 + uTime * 3.2) * 0.003 * uUnderwater,
            cos(vUv.x * 24.0 + uTime * 2.7) * 0.002 * uUnderwater
          );
        }
        vec4 tex = texture2D(tDiffuse, clamp(uvSample, vec2(0.001), vec2(0.999)));
        vec3 col = tex.rgb;

        // Subtle crevice micro-contrast from neighborhood luma differential
        vec2 px = vec2(1.0) / max(uResolution, vec2(1.0));
        float cCenter = dot(col, vec3(0.299, 0.587, 0.114));
        float cAvg = (
          dot(texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114))
        ) * 0.25;
        float edgeDelta = clamp((cCenter - cAvg) * 0.42, -0.06, 0.09);
        col *= (1.0 + edgeDelta);

        // Warm Rajasthan sunlight highlight / cool twilight shadow split-toning
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shadowTint = vec3(0.92, 0.96, 1.05);
        vec3 highTint = vec3(1.0 + uWarmth, 1.0 + uWarmth * 0.35, 1.0 - uWarmth * 0.5);
        col *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, lum));

        // Saturation & filmic contrast polish
        col = mix(vec3(lum), col, uSaturation);
        col = (col - 0.5) * uContrast + 0.5;

        // Brief lightning flash exposure lift during thunderstorms
        if (uLightningFlash > 0.005) {
          col += vec3(0.45, 0.52, 0.72) * uLightningFlash;
        }

        // Soorsagar underwater jade scattering tint when submerged
        if (uUnderwater > 0.01) {
          col = mix(col, vec3(0.07, 0.28, 0.31), uUnderwater * 0.52);
        }

        // Soft edge vignette
        vec2 dist = vUv - 0.5;
        float vig = 1.0 - dot(dist, dist) * (uVignette + uUnderwater * 0.24);
        col *= clamp(vig, 0.68, 1.0);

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
