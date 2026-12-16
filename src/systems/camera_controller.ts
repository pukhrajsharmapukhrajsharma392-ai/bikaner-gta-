import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export interface CameraSettingsState {
  sensitivity: number;
  invertY: boolean;
  baseFov: number;
  dynamicFov: boolean;
}

export interface CameraFrameInput {
  dt: number;
  playerPos: THREE.Vector3;
  playerVelX: number;
  playerVelZ: number;
  isFirstPerson: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  inShop: boolean;
  vehicleSpeed: number;
  vehicleMaxSpeed: number;
  inVehicle: boolean;
  vehicleType?: string;
  /** Optional Rapier static collider distance ray query (returns safe hit distance in [0.65, idealLen]) */
  castRapierDistance?: (origin: THREE.Vector3, target: THREE.Vector3) => number;
  /** Optional ground/Junagarh floor height beneath camera */
  sampleFloorY?: (x: number, z: number, refY: number) => number;
}

export interface CameraCinematicShot {
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
  timer: number;
  duration: number;
}

function expBlend(rate: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0.01, rate) * Math.max(0.0001, dt));
}

/**
 * Dedicated AAA Third-Person & First-Person CameraController:
 * - Over-the-right-shoulder framing with smooth crouch & indoor compression
 * - Velocity look-ahead & decoupled XZ/Y exponential follow lag
 * - Dual Rapier + ThreeMeshBVH camera collision push-in with smooth damped recovery
 * - Speed-responsive FOV, trauma-based shake (crashes/thunder/impacts), and non-blocking cutscenes
 */
export class CameraController {
  public yaw = 0;
  public pitch = 0.24;
  public firstPersonBlend = 0;

  private smoothTarget = new THREE.Vector3(0, 1.55, 22);
  private lookAhead = new THREE.Vector2(0, 0);
  private currentDistance = 5.2;
  private currentShoulderRight = 0.44;
  private trauma = 0;
  private shakeClock = 0;
  private cinematicShot: CameraCinematicShot | null = null;

  private bvhMeshes: Array<{ mesh: THREE.Mesh; bvh: MeshBVH }> = [];

  private readonly _ray = new THREE.Ray();
  private readonly _invMat = new THREE.Matrix4();
  private readonly _localRay = new THREE.Ray();
  private readonly _focusVec = new THREE.Vector3();
  private readonly _idealPos = new THREE.Vector3();
  private readonly _tpPos = new THREE.Vector3();
  private readonly _tpDir = new THREE.Vector3();
  private readonly _fpPos = new THREE.Vector3();
  private readonly _fpLook = new THREE.Vector3();
  private readonly _outPos = new THREE.Vector3();
  private readonly _outLook = new THREE.Vector3();

  private settings: CameraSettingsState = {
    sensitivity: 1.0,
    invertY: false,
    baseFov: 58,
    dynamicFov: true,
  };

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  public setSettings(partial: Partial<CameraSettingsState>): void {
    if (partial.sensitivity !== undefined && Number.isFinite(partial.sensitivity)) {
      this.settings.sensitivity = THREE.MathUtils.clamp(partial.sensitivity, 0.25, 2.5);
    }
    if (partial.invertY !== undefined) {
      this.settings.invertY = Boolean(partial.invertY);
    }
    if (partial.baseFov !== undefined && Number.isFinite(partial.baseFov)) {
      this.settings.baseFov = THREE.MathUtils.clamp(partial.baseFov, 48, 82);
    }
    if (partial.dynamicFov !== undefined) {
      this.settings.dynamicFov = Boolean(partial.dynamicFov);
    }
  }

  public getSettings(): CameraSettingsState {
    return { ...this.settings };
  }

  /** Registers complex non-box geometry (e.g., arches/domes/hills) for BVH ray collision. */
  public registerBvhObstacle(mesh: THREE.Mesh): void {
    if (!mesh.geometry) return;
    const bvh = new MeshBVH(mesh.geometry);
    this.bvhMeshes.push({ mesh, bvh });
  }

  public resetTarget(pos: THREE.Vector3, yaw = this.yaw): void {
    this.yaw = yaw;
    this.smoothTarget.set(pos.x, pos.y + 1.58, pos.z);
    this.lookAhead.set(0, 0);
    this.currentDistance = 5.2;
  }

  public rotateInput(dx: number, dy: number, isFirstPerson: boolean): void {
    const sens = this.settings.sensitivity;
    const ySign = this.settings.invertY ? -1 : 1;
    this.yaw -= dx * 0.0052 * sens;
    const rawPitch = this.pitch + dy * 0.0044 * sens * ySign;
    this.pitch = isFirstPerson
      ? THREE.MathUtils.clamp(rawPitch, -0.72, 0.72)
      : THREE.MathUtils.clamp(rawPitch, -0.18, 0.86);
  }

  public clampPitchForMode(isFirstPerson: boolean): void {
    this.pitch = isFirstPerson
      ? THREE.MathUtils.clamp(this.pitch, -0.55, 0.55)
      : THREE.MathUtils.clamp(this.pitch, -0.12, 0.85);
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  public getTrauma(): number {
    return this.trauma;
  }

  public startCinematicShot(pos: THREE.Vector3, lookAt: THREE.Vector3, durationSec = 2.6): void {
    this.cinematicShot = {
      pos: pos.clone(),
      lookAt: lookAt.clone(),
      timer: durationSec,
      duration: Math.max(0.2, durationSec),
    };
  }

  public clearCinematicShot(): void {
    this.cinematicShot = null;
  }

  public isInCinematic(): boolean {
    return this.cinematicShot !== null;
  }

  private castBvhDistance(origin: THREE.Vector3, target: THREE.Vector3): number {
    this._tpDir.copy(target).sub(origin);
    const maxDist = this._tpDir.length();
    if (maxDist <= 0.01 || this.bvhMeshes.length === 0) return maxDist;

    this._tpDir.divideScalar(maxDist);
    this._ray.set(origin, this._tpDir);
    let best = maxDist;

    for (let i = 0; i < this.bvhMeshes.length; i++) {
      const entry = this.bvhMeshes[i];
      if (!entry.mesh.visible) continue;
      entry.mesh.updateWorldMatrix(true, false);
      this._invMat.copy(entry.mesh.matrixWorld).invert();
      this._localRay.copy(this._ray).applyMatrix4(this._invMat);
      const hit = entry.bvh.raycastFirst(this._localRay, THREE.DoubleSide);
      if (hit) {
        const hitWorldDist = hit.distance - 0.34;
        if (hitWorldDist < best) {
          best = Math.max(0.65, hitWorldDist);
        }
      }
    }
    return best;
  }

  public update(input: CameraFrameInput): void {
    const dt = Math.min(0.05, Math.max(0.001, input.dt));
    this.shakeClock += dt * 34;
    this.trauma = Math.max(0, this.trauma - dt * 1.85);

    if (this.cinematicShot) {
      this.cinematicShot.timer -= dt;
      this.camera.position.lerp(this.cinematicShot.pos, expBlend(4.2, dt));
      this.camera.lookAt(this.cinematicShot.lookAt);
      if (this.cinematicShot.timer <= 0) {
        this.cinematicShot = null;
      }
      return;
    }

    const wantFP = input.isFirstPerson && !input.inVehicle;
    this.firstPersonBlend += ((wantFP ? 1 : 0) - this.firstPersonBlend) * expBlend(10, dt);

    // Dynamic speed-responsive FOV
    const speedRatio = input.inVehicle
      ? Math.min(1, Math.abs(input.vehicleSpeed) / Math.max(12, input.vehicleMaxSpeed))
      : input.isSprinting
      ? 0.65
      : 0;
    const fovBoost = this.settings.dynamicFov ? speedRatio * 7.5 : speedRatio * 2.5;
    const targetFov = this.settings.baseFov + fovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * expBlend(6.5, dt);
      this.camera.updateProjectionMatrix();
    }

    // Subtle velocity look-ahead on XZ + decoupled horizontal/vertical smoothing
    const targetLeadX = THREE.MathUtils.clamp(input.playerVelX * 0.08, -0.75, 0.75);
    const targetLeadZ = THREE.MathUtils.clamp(input.playerVelZ * 0.08, -0.75, 0.75);
    this.lookAhead.x += (targetLeadX - this.lookAhead.x) * expBlend(5.5, dt);
    this.lookAhead.y += (targetLeadZ - this.lookAhead.y) * expBlend(5.5, dt);

    const heightOff = input.inVehicle ? 1.88 : input.isCrouching ? 1.15 : 1.58;
    const targetX = input.playerPos.x + this.lookAhead.x;
    const targetY = input.playerPos.y + heightOff;
    const targetZ = input.playerPos.z + this.lookAhead.y;

    const xzAlpha = expBlend(14.5, dt);
    const yAlpha = expBlend(10.5, dt);
    this.smoothTarget.x += (targetX - this.smoothTarget.x) * xzAlpha;
    this.smoothTarget.y += (targetY - this.smoothTarget.y) * yAlpha;
    this.smoothTarget.z += (targetZ - this.smoothTarget.z) * xzAlpha;

    // Right-shoulder offset on foot (cinematic GTA/TPS framing) -> centered inside cars
    const targetShoulder = input.inVehicle ? 0.0 : input.inShop ? 0.34 : 0.44;
    this.currentShoulderRight += (targetShoulder - this.currentShoulderRight) * expBlend(8.5, dt);
    const rightVecX = Math.cos(this.yaw) * this.currentShoulderRight;
    const rightVecZ = -Math.sin(this.yaw) * this.currentShoulderRight;

    const targetDist = input.inVehicle ? 7.35 : input.inShop ? 3.55 : input.isCrouching ? 4.35 : 5.15;
    this._focusVec.set(
      this.smoothTarget.x + rightVecX,
      this.smoothTarget.y,
      this.smoothTarget.z + rightVecZ
    );

    const pitchSafe = THREE.MathUtils.clamp(this.pitch, -0.14, 0.85);
    this._idealPos.set(
      this._focusVec.x + Math.sin(this.yaw) * Math.cos(pitchSafe) * targetDist,
      this._focusVec.y + Math.sin(pitchSafe) * targetDist,
      this._focusVec.z + Math.cos(this.yaw) * Math.cos(pitchSafe) * targetDist
    );

    // Collision push-in (instant prevent clip) + damped spring recovery
    const rapierDist = input.castRapierDistance
      ? input.castRapierDistance(this._focusVec, this._idealPos)
      : targetDist;
    const bvhDist = this.castBvhDistance(this._focusVec, this._idealPos);
    const safeHitDist = Math.max(0.72, Math.min(targetDist, rapierDist, bvhDist));

    if (safeHitDist < this.currentDistance) {
      this.currentDistance = safeHitDist;
    } else {
      this.currentDistance += (safeHitDist - this.currentDistance) * expBlend(5.4, dt);
    }

    this._tpDir.copy(this._idealPos).sub(this._focusVec);
    const len = this._tpDir.length();
    if (len > 0.0001) this._tpDir.divideScalar(len);
    this._tpPos.copy(this._focusVec).addScaledVector(this._tpDir, this.currentDistance);

    const floorY = input.sampleFloorY
      ? input.sampleFloorY(this._tpPos.x, this._tpPos.z, input.playerPos.y)
      : 0;
    this._tpPos.y = Math.max(floorY + 0.4, this._tpPos.y);

    // First-person camera with subtle head height matching crouch
    const fpEyeY = input.isCrouching ? 1.14 : 1.64;
    this._fpPos.set(input.playerPos.x, input.playerPos.y + fpEyeY, input.playerPos.z);
    const fpLookPitch = THREE.MathUtils.clamp(this.pitch, -0.75, 0.75);
    this._fpLook.set(
      this._fpPos.x - Math.sin(this.yaw) * Math.cos(fpLookPitch) * 4,
      this._fpPos.y - Math.sin(fpLookPitch) * 4,
      this._fpPos.z - Math.cos(this.yaw) * Math.cos(fpLookPitch) * 4
    );

    this._outPos.lerpVectors(this._tpPos, this._fpPos, this.firstPersonBlend);
    this._outLook.lerpVectors(this._focusVec, this._fpLook, this.firstPersonBlend);

    // Quadratic trauma screen shake (crashes, heavy land, thunder)
    if (this.trauma > 0.005) {
      const shake = this.trauma * this.trauma * 0.24;
      this._outPos.x += Math.sin(this.shakeClock * 1.3) * shake;
      this._outPos.y += Math.cos(this.shakeClock * 1.9) * shake * 0.7;
      this._outLook.x += Math.cos(this.shakeClock * 1.6) * shake * 0.6;
      this._outLook.y += Math.sin(this.shakeClock * 2.1) * shake * 0.5;
    }

    this.camera.position.copy(this._outPos);
    this.camera.lookAt(this._outLook);
  }
}
