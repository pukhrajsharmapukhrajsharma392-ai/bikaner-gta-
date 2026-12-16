import * as THREE from 'three';
import { GraphicsPreset, GraphicsSettings } from '../types';

/** Detect coarse-pointer or phone/tablet viewports safely (Node-safe). */
export function isLikelyMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPts = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return coarse || (touchPts && window.innerWidth <= 1024);
}

export function createDefaultGraphicsSettings(): GraphicsSettings {
  if (isLikelyMobileDevice()) {
    return settingsForPreset('medium', false);
  }
  return {
    preset: 'high',
    resolutionScale: 1.0,
    targetFps: 60,
    shadows: 'high',
    textures: 'high',
    antialiasing: 'msaa4',
    viewDistance: 'far',
    effects: true,
    motionBlur: false,
    vsync: true,
    showFps: false,
    cameraSensitivity: 1.0,
    cameraInvertY: false,
    cameraFov: 58,
  };
}

export function settingsForPreset(
  preset: GraphicsPreset,
  currentShowFps = false,
  currentTouchMode: GraphicsSettings['touchMode'] = 'auto',
  camera?: Pick<GraphicsSettings, 'cameraSensitivity' | 'cameraInvertY' | 'cameraFov'>
): GraphicsSettings {
  const camOpts = {
    cameraSensitivity: camera?.cameraSensitivity ?? 1.0,
    cameraInvertY: camera?.cameraInvertY ?? false,
    cameraFov: camera?.cameraFov ?? 58,
  };
  if (preset === 'low') {
    return {
      preset,
      resolutionScale: 0.75,
      targetFps: 30,
      shadows: 'off',
      textures: 'low',
      antialiasing: 'off',
      viewDistance: 'near',
      effects: false,
      motionBlur: false,
      vsync: true,
      showFps: currentShowFps,
      touchMode: currentTouchMode,
      ...camOpts,
    };
  }
  if (preset === 'medium') {
    return {
      preset,
      resolutionScale: 0.9,
      targetFps: 60,
      shadows: 'medium',
      textures: 'medium',
      antialiasing: 'fxaa',
      viewDistance: 'medium',
      effects: true,
      motionBlur: false,
      vsync: true,
      showFps: currentShowFps,
      touchMode: currentTouchMode,
      ...camOpts,
    };
  }
  if (preset === 'ultra') {
    return {
      preset,
      resolutionScale: 1.15,
      targetFps: 0,
      shadows: 'high',
      textures: 'high',
      antialiasing: 'msaa4',
      viewDistance: 'far',
      effects: true,
      motionBlur: true,
      vsync: true,
      showFps: currentShowFps,
      touchMode: currentTouchMode,
      ...camOpts,
    };
  }
  return {
    preset: 'high',
    resolutionScale: 1.0,
    targetFps: 60,
    shadows: 'high',
    textures: 'high',
    antialiasing: 'msaa4',
    viewDistance: 'far',
    effects: true,
    motionBlur: false,
    vsync: true,
    showFps: currentShowFps,
    touchMode: currentTouchMode,
    ...camOpts,
  };
}

export class PerformanceMonitor {
  private frames = 0;
  private accumTime = 0;
  public fps = 60;
  public frameMs = 16.6;

  public sample(dt: number): boolean {
    this.frames += 1;
    this.accumTime += dt;
    if (this.accumTime >= 0.5) {
      this.fps = Math.round(this.frames / this.accumTime);
      this.frameMs = Math.round((this.accumTime / this.frames) * 1000 * 10) / 10;
      this.frames = 0;
      this.accumTime = 0;
      return true;
    }
    return false;
  }
}

export function applyGraphicsToRenderer(
  settings: GraphicsSettings,
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  sunLight: THREE.DirectionalLight,
  scene?: THREE.Scene
): void {
  const maxDpr = isLikelyMobileDevice() ? 1.75 : 2.0;
  const baseDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const pixelRatio = Math.max(0.5, Math.min(maxDpr, baseDpr * settings.resolutionScale));
  renderer.setPixelRatio(pixelRatio);

  const shadowEnabled = settings.shadows !== 'off';
  renderer.shadowMap.enabled = shadowEnabled;
  sunLight.castShadow = shadowEnabled;

  const mapSize =
    settings.shadows === 'high' ? 2048 : settings.shadows === 'medium' ? 1024 : 512;
  if (sunLight.shadow.mapSize.width !== mapSize) {
    sunLight.shadow.mapSize.set(mapSize, mapSize);
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
  }

  if (scene) {
    const maxCap = Math.max(1, renderer.capabilities.getMaxAnisotropy());
    const targetAniso =
      settings.textures === 'low' ? 1 : settings.textures === 'medium' ? Math.min(4, maxCap) : Math.min(8, maxCap);
    const seen = new Set<THREE.Texture>();
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        for (const tex of [std.map, std.normalMap, std.roughnessMap, std.bumpMap, std.emissiveMap]) {
          if (tex && !seen.has(tex)) {
            seen.add(tex);
            if (tex.anisotropy !== targetAniso) {
              tex.anisotropy = targetAniso;
              tex.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  camera.far =
    settings.viewDistance === 'near' ? 1150 : settings.viewDistance === 'medium' ? 1950 : 2950;
  camera.updateProjectionMatrix();
}
