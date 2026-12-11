import * as THREE from 'three';
import { GraphicsPreset, GraphicsSettings } from '../types';

export function createDefaultGraphicsSettings(): GraphicsSettings {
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
  };
}

export function settingsForPreset(preset: GraphicsPreset, currentShowFps = false): GraphicsSettings {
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
    };
  }
  return {
    ...createDefaultGraphicsSettings(),
    showFps: currentShowFps,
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
  sunLight: THREE.DirectionalLight
): void {
  const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelRatio = Math.max(0.5, Math.min(2, baseDpr * settings.resolutionScale));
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

  camera.far =
    settings.viewDistance === 'near' ? 1150 : settings.viewDistance === 'medium' ? 1950 : 2950;
  camera.updateProjectionMatrix();
}
