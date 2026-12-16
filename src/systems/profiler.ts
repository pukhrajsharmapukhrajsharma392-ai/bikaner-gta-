import * as THREE from 'three';
import Stats from 'stats.js';
import type { GraphicsPreset } from '../types';
import type { WebGPUProbeReport } from './bikaner_renderer';

export interface HardwareProfile {
  cpuCores: number;
  memoryGb: number | null;
  gpuRenderer: string;
  graphicsApi: string;
  maxAnisotropy: number;
  maxSamples: number;
  maxTextureSize: number;
  screenResolution: string;
  recommendedPreset: GraphicsPreset;
}

export interface FrameTelemetrySnapshot {
  fps: number;
  frameMs: number;
  p95FrameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  usedHeapMb: number | null;
}

export function detectHardwareProfile(
  renderer: THREE.WebGLRenderer,
  gpuProbe?: WebGPUProbeReport
): HardwareProfile {
  const cpuCores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const memRaw =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { deviceMemory?: number }).deviceMemory
      : undefined;
  const memoryGb = typeof memRaw === 'number' && Number.isFinite(memRaw) ? memRaw : null;

  let gpuRenderer = 'WebGL2 Hardware GPU';
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const val = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
      if (typeof val === 'string' && val.trim()) gpuRenderer = val.trim();
    }
  } catch {}

  const maxAnisotropy = Math.max(1, renderer.capabilities.getMaxAnisotropy?.() ?? 4);
  const maxSamples = Math.max(0, renderer.capabilities.maxSamples ?? 0);
  const maxTextureSize = Math.max(2048, renderer.capabilities.maxTextureSize ?? 4096);

  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 720;
  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

  const isLowGpu = /swiftshader|llvmpipe|software|adreno\s*[345]|mali-?4|mali-?t[678]/i.test(gpuRenderer);
  const isDedicated = /nvidia|rtx|gtx|radeon rx|apple m[1-9]|arc /i.test(gpuRenderer);

  let recommendedPreset: GraphicsPreset = 'high';
  if (isLowGpu || cpuCores <= 2 || (memoryGb !== null && memoryGb <= 2)) {
    recommendedPreset = 'low';
  } else if (isDedicated && cpuCores >= 8 && (memoryGb === null || memoryGb >= 8)) {
    recommendedPreset = 'ultra';
  } else if (cpuCores <= 4 || (memoryGb !== null && memoryGb <= 4)) {
    recommendedPreset = 'medium';
  }

  return {
    cpuCores,
    memoryGb,
    gpuRenderer,
    graphicsApi: gpuProbe?.adapterInfo ?? 'WebGL2',
    maxAnisotropy,
    maxSamples,
    maxTextureSize,
    screenResolution: `${Math.round(w * dpr)}x${Math.round(h * dpr)}`,
    recommendedPreset,
  };
}

/**
 * Lightweight frame-time, p95 percentile, WebGL draw-call, and stats.js profiler.
 */
export class EngineProfiler {
  private stats: Stats | null = null;
  private samplesMs = new Float32Array(64);
  private sampleIdx = 0;
  private filled = 0;
  private visible = false;

  public snapshot: FrameTelemetrySnapshot = {
    fps: 60,
    frameMs: 16.6,
    p95FrameMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    programs: 0,
    usedHeapMb: null,
  };

  public attachStatsOverlay(container?: HTMLElement | null): void {
    if (typeof document === 'undefined' || this.stats) return;
    try {
      const s = new Stats();
      s.showPanel(0);
      s.dom.id = 'engine-stats-panel';
      s.dom.style.position = 'fixed';
      s.dom.style.removeProperty('left');
      s.dom.style.removeProperty('top');
      s.dom.style.zIndex = '22';
      s.dom.style.pointerEvents = 'none';
      s.dom.style.opacity = '0.88';
      s.dom.style.display = this.visible ? 'block' : 'none';
      (container ?? document.body).appendChild(s.dom);
      this.stats = s;
    } catch {}
  }

  public setOverlayVisible(show: boolean): void {
    this.visible = show;
    if (this.stats) {
      this.stats.dom.style.display = show ? 'block' : 'none';
    }
  }

  public beginFrame(): void {
    if (this.visible && this.stats) this.stats.begin();
  }

  public endFrame(dtSec: number, renderer: THREE.WebGLRenderer): void {
    if (this.visible && this.stats) this.stats.end();
    const ms = Math.min(250, Math.max(0.5, dtSec * 1000));
    this.samplesMs[this.sampleIdx] = ms;
    this.sampleIdx = (this.sampleIdx + 1) % this.samplesMs.length;
    if (this.filled < this.samplesMs.length) this.filled++;

    if (this.sampleIdx % 12 === 0 && this.filled > 0) {
      const arr = Array.from(this.samplesMs.subarray(0, this.filled)).sort((a, b) => a - b);
      const sum = arr.reduce((acc, v) => acc + v, 0);
      const avg = sum / arr.length;
      const p95 = arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))];
      const perfMem = (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory;
      this.snapshot = {
        fps: Math.max(1, Math.round(1000 / avg)),
        frameMs: Math.round(avg * 10) / 10,
        p95FrameMs: Math.round(p95 * 10) / 10,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length ?? 0,
        usedHeapMb: perfMem?.usedJSHeapSize ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024)) : null,
      };
    }
  }
}
