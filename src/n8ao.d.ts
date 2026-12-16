declare module 'n8ao' {
  import type * as THREE from 'three';
  import type { Pass } from 'three/addons/postprocessing/Pass.js';

  export interface N8AOConfiguration {
    aoSamples: number;
    denoiseSamples: number;
    aoRadius: number;
    distanceFalloff: number;
    intensity: number;
    color: THREE.Color;
    halfRes: boolean;
    gammaCorrection: boolean;
    screenSpaceRadius: boolean;
  }

  export class N8AOPass extends Pass {
    configuration: N8AOConfiguration;
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number
    );
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
    setDisplayMode(mode: 'Combined' | 'AO' | 'No AO' | 'Split' | 'Split AO'): void;
  }
}
