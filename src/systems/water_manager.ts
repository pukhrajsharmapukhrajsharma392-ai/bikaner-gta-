import * as THREE from 'three';
import { GisPointXZ, isPointInGisPolygon } from './bikaner_gis';
import {
  LAKE_BASE_SURFACE_Y,
  LAKE_BED_Y,
  LakeWaterInstance,
  sampleGerstnerWave,
} from './soorsagar_water';

export interface BuoyantCraft {
  id: string;
  mesh: THREE.Group;
  anchorX: number;
  anchorZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  pitchVel: number;
  rollVel: number;
  halfLength: number;
  halfWidth: number;
  draft: number;
  floatGain: number;
  tetherRadius: number;
}

export interface WaterPointQuery {
  inWater: boolean;
  waterSurfaceY: number;
  bedY: number;
  depth: number;
  lakeId: string | null;
}

function createHeritageRowboatMesh(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x6b3a1f,
    roughness: 0.72,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd9a145,
    roughness: 0.45,
    metalness: 0.35,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c,
    emissive: 0xff8b1f,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.52, 4.4), hullMat);
  hull.position.y = 0.06;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.15, 4), hullMat);
  bow.rotation.x = Math.PI * 0.5;
  bow.rotation.y = Math.PI * 0.25;
  bow.position.set(0, 0.14, 2.58);
  g.add(bow);

  const gunwale = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 4.45), trimMat);
  gunwale.position.y = 0.34;
  g.add(gunwale);

  for (const bz of [-1.0, 0.1, 1.2]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.09, 0.38), trimMat);
    bench.position.set(0, 0.24, bz);
    g.add(bench);
  }

  const prowPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.72, 6), hullMat);
  prowPost.position.set(0, 0.55, 2.35);
  g.add(prowPost);

  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), lanternMat);
  lantern.position.set(0, 0.92, 2.35);
  g.add(lantern);

  return g;
}

function createDiyaRaftMesh(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.22, 0.08, 7),
    new THREE.MeshStandardMaterial({ color: 0xb56628, roughness: 0.75 })
  );
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshStandardMaterial({
      color: 0xffe48a,
      emissive: 0xff7718,
      emissiveIntensity: 2.2,
    })
  );
  flame.position.y = 0.09;
  g.add(base, flame);
  return g;
}

/**
 * Central manager orchestrating lake water queries, 4-point Archimedes hull buoyancy physics,
 * underwater depth sensing, and weather-coupled water shaders across Soorsagar and city basins.
 */
export class WaterManager {
  public readonly lakes: LakeWaterInstance[] = [];
  public readonly crafts: BuoyantCraft[] = [];
  private readonly propsGroup = new THREE.Group();

  constructor(private readonly scene?: THREE.Scene) {
    this.propsGroup.name = 'BikanerBuoyantWatercraft';
    if (scene) {
      scene.add(this.propsGroup);
    }
  }

  public registerLakes(lakes: LakeWaterInstance[]): void {
    for (const lake of lakes) {
      if (!this.lakes.includes(lake)) {
        this.lakes.push(lake);
      }
    }
    if (this.crafts.length === 0 && lakes.length > 0 && this.scene) {
      this.spawnDefaultWatercraft();
    }
  }

  public spawnDefaultWatercraft(): void {
    const soorsagar = this.lakes.find((l) => l.id === 'soorsagar_lake');
    if (soorsagar) {
      this.addRowboat('soorsagar_boat_west', soorsagar.center.x - 24, soorsagar.center.z + 18, 0.45);
      this.addRowboat('soorsagar_boat_east', soorsagar.center.x + 28, soorsagar.center.z - 16, 2.35);

      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const dx = soorsagar.center.x - 36 + Math.cos(ang) * 11;
        const dz = soorsagar.center.z + 24 + Math.sin(ang) * 11;
        this.addDiyaRaft(`soorsagar_diya_${i}`, dx, dz, ang);
      }
    }

    const pubLake = this.lakes.find((l) => l.id === 'public_park_reservoir');
    if (pubLake) {
      this.addRowboat('park_boat_1', pubLake.center.x, pubLake.center.z, 1.15);
    }
  }

  public addRowboat(id: string, x: number, z: number, yaw = 0): BuoyantCraft {
    const mesh = createHeritageRowboatMesh();
    mesh.position.set(x, LAKE_BASE_SURFACE_Y, z);
    mesh.rotation.y = yaw;
    this.propsGroup.add(mesh);

    const craft: BuoyantCraft = {
      id,
      mesh,
      anchorX: x,
      anchorZ: z,
      x,
      y: LAKE_BASE_SURFACE_Y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      pitch: 0,
      roll: 0,
      pitchVel: 0,
      rollVel: 0,
      halfLength: 1.9,
      halfWidth: 0.72,
      draft: 0.08,
      floatGain: 28,
      tetherRadius: 4.5,
    };
    this.crafts.push(craft);
    return craft;
  }

  public addDiyaRaft(id: string, x: number, z: number, yaw = 0): BuoyantCraft {
    const mesh = createDiyaRaftMesh();
    mesh.position.set(x, LAKE_BASE_SURFACE_Y, z);
    this.propsGroup.add(mesh);

    const craft: BuoyantCraft = {
      id,
      mesh,
      anchorX: x,
      anchorZ: z,
      x,
      y: LAKE_BASE_SURFACE_Y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      pitch: 0,
      roll: 0,
      pitchVel: 0,
      rollVel: 0,
      halfLength: 0.25,
      halfWidth: 0.25,
      draft: 0.02,
      floatGain: 38,
      tetherRadius: 2.8,
    };
    this.crafts.push(craft);
    return craft;
  }

  public queryWaterAt(x: number, z: number, elapsedSec: number, windStrength: number): WaterPointQuery {
    for (const lake of this.lakes) {
      if (isPointInGisPolygon(x, z, lake.polygon, 0)) {
        const wave = sampleGerstnerWave(x, z, elapsedSec, windStrength);
        const surfY = LAKE_BASE_SURFACE_Y + wave.height;
        return {
          inWater: true,
          waterSurfaceY: surfY,
          bedY: LAKE_BED_Y,
          depth: Math.max(0, surfY - LAKE_BED_Y),
          lakeId: lake.id,
        };
      }
    }
    return { inWater: false, waterSurfaceY: -999, bedY: -999, depth: 0, lakeId: null };
  }

  /** Returns camera submergence depth in meters (> 0 when camera is underwater). */
  public getCameraSubmergence(camPos: THREE.Vector3, elapsedSec: number, windStrength: number): number {
    const q = this.queryWaterAt(camPos.x, camPos.z, elapsedSec, windStrength);
    if (!q.inWater) return 0;
    return Math.max(0, q.waterSurfaceY - camPos.y);
  }

  /** Steps 4-point Archimedes hull buoyancy + wind drift for all registered crafts. */
  public stepBuoyancy(dt: number, elapsedSec: number, windStrength: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    for (const c of this.crafts) {
      const sinY = Math.sin(c.yaw);
      const cosY = Math.cos(c.yaw);

      // 4 Hull sample points (Fore, Aft, Port, Starboard) in world space
      const wFore = sampleGerstnerWave(
        c.x + sinY * c.halfLength,
        c.z + cosY * c.halfLength,
        elapsedSec,
        windStrength
      ).height;
      const wAft = sampleGerstnerWave(
        c.x - sinY * c.halfLength,
        c.z - cosY * c.halfLength,
        elapsedSec,
        windStrength
      ).height;
      const wPort = sampleGerstnerWave(
        c.x - cosY * c.halfWidth,
        c.z + sinY * c.halfWidth,
        elapsedSec,
        windStrength
      ).height;
      const wStbd = sampleGerstnerWave(
        c.x + cosY * c.halfWidth,
        c.z - sinY * c.halfWidth,
        elapsedSec,
        windStrength
      ).height;

      const avgWaveY = LAKE_BASE_SURFACE_Y + (wFore + wAft + wPort + wStbd) * 0.25 - c.draft;
      const heaveSubmergence = avgWaveY - c.y;
      c.vy += (heaveSubmergence * c.floatGain - c.vy * 6.8) * safeDt;
      c.y += c.vy * safeDt;

      // Pitch & roll from fore/aft and port/starboard water level differential
      const targetPitch = Math.atan2(wAft - wFore, Math.max(0.4, c.halfLength * 2));
      const targetRoll = Math.atan2(wPort - wStbd, Math.max(0.4, c.halfWidth * 2));

      c.pitchVel += ((targetPitch - c.pitch) * 24 - c.pitchVel * 5.2) * safeDt;
      c.pitch += c.pitchVel * safeDt;
      c.rollVel += ((targetRoll - c.roll) * 24 - c.rollVel * 5.2) * safeDt;
      c.roll += c.rollVel * safeDt;

      // Gentle wind drift + radial anchor mooring spring so boats bob naturally without escaping dock
      const driftFx = windStrength * 0.14 + (c.anchorX - c.x) * 0.28;
      const driftFz = windStrength * 0.08 + (c.anchorZ - c.z) * 0.28;
      c.vx = (c.vx + driftFx * safeDt) * Math.exp(-safeDt * 1.4);
      c.vz = (c.vz + driftFz * safeDt) * Math.exp(-safeDt * 1.4);
      c.x += c.vx * safeDt;
      c.z += c.vz * safeDt;

      const offDist = Math.hypot(c.x - c.anchorX, c.z - c.anchorZ);
      if (offDist > c.tetherRadius) {
        const pull = c.tetherRadius / offDist;
        c.x = c.anchorX + (c.x - c.anchorX) * pull;
        c.z = c.anchorZ + (c.z - c.anchorZ) * pull;
      }

      c.mesh.rotation.order = 'YXZ';
      c.mesh.rotation.y = c.yaw + Math.sin(elapsedSec * 0.35 + c.anchorX) * 0.06;
      c.mesh.rotation.x = c.pitch;
      c.mesh.rotation.z = c.roll;
      c.mesh.position.set(c.x, c.y, c.z);
    }
  }

  public update(
    dt: number,
    elapsedSec: number,
    sunDir: THREE.Vector3,
    skyColor: THREE.Color,
    horizonColor: THREE.Color,
    sunColor: THREE.Color,
    windStrength: number,
    rainIntensity: number,
    playerPos: THREE.Vector3,
    allowReflector: boolean
  ): void {
    for (const lake of this.lakes) {
      lake.update(
        elapsedSec,
        sunDir,
        skyColor,
        horizonColor,
        sunColor,
        windStrength,
        playerPos,
        allowReflector,
        rainIntensity
      );
    }
    this.stepBuoyancy(dt, elapsedSec, windStrength);
  }
}

export function isPointInAnyLake(x: number, z: number, polygons: GisPointXZ[][]): boolean {
  for (const poly of polygons) {
    if (isPointInGisPolygon(x, z, poly, 0)) return true;
  }
  return false;
}
