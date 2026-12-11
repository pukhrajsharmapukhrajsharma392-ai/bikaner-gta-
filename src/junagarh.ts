import * as THREE from 'three';
import { EnvironmentSystem } from './environment';
import { PhysicsSystem } from './systems/physics';
import { createJunagarhExteriorMaterials } from './systems/junagarh_materials';
import {
  buildJunagarhExterior,
  JunagarhColliderBox,
  JunagarhPOI,
} from './systems/junagarh_exterior';
import { buildJunagarhInteriorsAndStreaming } from './systems/junagarh_interiors';
import { evaluateJunagarhFloorY, WalkRampSpec } from './systems/junagarh_math';

export type FortCollider = JunagarhColliderBox;
export type { JunagarhPOI, WalkRampSpec };
export { evaluateJunagarhFloorY };

export interface JunagarhRefs {
  group: THREE.Group;
  surajPolPos: THREE.Vector3;
  flagMesh: THREE.Mesh;
  flagGeo: THREE.PlaneGeometry;
  baseFlagPositions: Float32Array;
  pois: JunagarhPOI[];
  ramps: WalkRampSpec[];
  sampleFloorY: (x: number, z: number, curY: number) => number;
  update: (
    dt: number,
    elapsedSec: number,
    playerPos: THREE.Vector3,
    timeOfDayMin: number
  ) => void;
  getStreamStats: () => {
    activeZones: string[];
    cachedZones: number;
    npcCount: number;
    drawCallTier: string;
  };
}

/** Smoothly animates wind ripple across Junagarh Fort's saffron flagpole pennant. */
export function animateJunagarhFlag(refs: JunagarhRefs | null, elapsedSec: number): void {
  if (!refs) return;
  const posAttr = refs.flagGeo.attributes.position as THREE.BufferAttribute;
  const base = refs.baseFlagPositions;
  for (let i = 0; i < posAttr.count; i++) {
    const ix = i * 3;
    const bx = base[ix];
    const by = base[ix + 1];
    const distFromPole = Math.max(0, bx + 2.1);
    const wave =
      Math.sin(distFromPole * 2.2 - elapsedSec * 4.4 + by * 0.7) * 0.16 * (distFromPole / 4.2);
    posAttr.setZ(i, base[ix + 2] + wave);
  }
  posAttr.needsUpdate = true;
}

/**
 * Reconstructs Junagarh Fort (Bikaner, Est. 1589 AD):
 * - Exterior fortified perimeter with 37 battered Burjs, Suraj/Karan/Daulat/Chand/Fateh/Tripolia/Har Mandir Pols
 * - Stepped 4-tier facade with Twin White Bangla Pavilions, Fluted Chhatris, Dark Carved Jharokhas
 * - Connected ground courtyards (Suraj Chowk, Holi Chowk, Anup Chowk) & 3D staircases
 * - Demand-driven streamed palace interiors & animated courtyard visitors/guards
 */
export async function buildJunagarhComplex(
  scene: THREE.Scene,
  env: EnvironmentSystem,
  _worldX: number,
  _worldZ: number,
  _stuccoMat: THREE.Material,
  colliders: FortCollider[],
  anisotropy = 4,
  physics?: PhysicsSystem
): Promise<JunagarhRefs> {
  const group = new THREE.Group();
  const mats = createJunagarhExteriorMaterials(anisotropy);

  const ext = await buildJunagarhExterior(env, mats, colliders, physics);
  const ints = await buildJunagarhInteriorsAndStreaming(
    env,
    mats,
    colliders,
    ext.cachedTemplates,
    physics
  );

  group.add(ext.exteriorGroup, ints.interiorsGroup);
  scene.add(group);

  const allRamps = [...ext.ramps, ...ints.ramps];
  const allPois = [...ext.pois, ...ints.pois];

  const refs: JunagarhRefs = {
    group,
    surajPolPos: ext.surajPolPos,
    flagMesh: ext.flagMesh,
    flagGeo: ext.flagGeo,
    baseFlagPositions: ext.baseFlagPositions,
    pois: allPois,
    ramps: allRamps,
    sampleFloorY: (x, z, curY) => evaluateJunagarhFloorY(x, z, curY, allRamps),
    update: (dt, elapsedSec, playerPos, timeOfDayMin) => {
      animateJunagarhFlag(refs, elapsedSec);

      // Distance culling on high-density exterior ornaments (bougainvillea, guy wires, jharokhas, archways)
      const dx = playerPos.x - 230;
      const dz = playerPos.z + 235;
      ext.exteriorLodGroup.visible = dx * dx + dz * dz <= 230 * 230;

      // Subtle shimmer along Holi Kund marble pool surface
      const fMat = ext.fountainWaterMesh.material as THREE.MeshStandardMaterial;
      fMat.roughness = 0.10 + Math.sin(elapsedSec * 2.1) * 0.03;

      ints.update(dt, elapsedSec, playerPos, timeOfDayMin);
    },
    getStreamStats: ints.getStreamStats,
  };

  return refs;
}
