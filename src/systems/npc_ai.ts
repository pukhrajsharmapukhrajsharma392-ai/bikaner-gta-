import * as THREE from 'three';
import { EntityManager, GameEntity, State, StateMachine } from 'yuka';
import {
  Crowd,
  CrowdAgent,
  NavMesh,
  NavMeshQuery,
  init as initRecastWasm,
} from '@recast-navigation/core';
import { threeToSoloNavMesh } from '@recast-navigation/three';
import type { AnimState, WeatherType } from '../types';
import type { ColliderBox } from '../world';
import type { SpatialBoxGrid } from './spatial_grid';

export type NpcRoleCategory = 'pedestrian' | 'resident' | 'shopkeeper' | 'worker' | 'security';
export type NpcBehaviorMode = 'stroll' | 'work' | 'patrol' | 'chat' | 'shelter' | 'flee';
export type NpcLodTier = 'full' | 'medium' | 'low' | 'culled';

export interface NpcPerceptionContext {
  dt: number;
  hourOfDay: number;
  weather: WeatherType;
  playerPos: THREE.Vector3;
  hornPos: THREE.Vector3 | null;
  colliders: ColliderBox[];
  spatialGrid?: SpatialBoxGrid;
}

const SHELTER_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -16, z: -22 }, // Sethji Kote Gate colonnade
  { x: 24, z: -18 },
  { x: -32, z: 22 },
  { x: 14, z: 26 },
  { x: 162, z: -172 }, // Suraj Pol Gatehouse overhang
];

const PATROL_ROUTE: ReadonlyArray<{ x: number; z: number }> = [
  { x: 18, z: -14 },
  { x: 34, z: 12 },
  { x: 4, z: 32 },
  { x: -34, z: 12 },
  { x: -24, z: -20 },
  { x: 158, z: -164 }, // Suraj Pol Heritage patrol post
  { x: 196, z: -186 },
];

const WORK_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -10, z: -16 },
  { x: 26, z: -14 },
  { x: -28, z: 16 },
  { x: 12, z: 18 },
];

class StrollBehaviorState extends State<NpcBrainEntity> {
  enter(owner: NpcBrainEntity): void {
    owner.mode = 'stroll';
    owner.desiredAnim = 'walk';
    owner.desiredSpeed = owner.baseSpeed;
  }
  execute(owner: NpcBrainEntity): void {
    if (owner.pauseTimer > 0) {
      owner.desiredAnim = owner.preferredIdleAnim;
      owner.desiredSpeed = 0;
    } else {
      owner.desiredAnim = 'walk';
      owner.desiredSpeed = owner.baseSpeed;
    }
  }
  exit(): void {}
}

class WorkBehaviorState extends State<NpcBrainEntity> {
  enter(owner: NpcBrainEntity): void {
    owner.mode = 'work';
    owner.desiredSpeed = owner.baseSpeed * 0.92;
  }
  execute(owner: NpcBrainEntity): void {
    if (owner.pauseTimer > 0) {
      owner.desiredAnim = owner.role === 'shopkeeper' ? 'clean' : 'work';
      owner.desiredSpeed = 0;
    } else {
      owner.desiredAnim = 'walk';
      owner.desiredSpeed = owner.baseSpeed * 0.92;
    }
  }
  exit(): void {}
}

class PatrolBehaviorState extends State<NpcBrainEntity> {
  enter(owner: NpcBrainEntity): void {
    owner.mode = 'patrol';
    owner.desiredAnim = 'walk';
    owner.desiredSpeed = owner.baseSpeed * 1.05;
  }
  execute(owner: NpcBrainEntity): void {
    if (owner.pauseTimer > 0) {
      owner.desiredAnim = 'idle';
      owner.desiredSpeed = 0;
    } else {
      owner.desiredAnim = 'walk';
      owner.desiredSpeed = owner.baseSpeed * 1.05;
    }
  }
  exit(): void {}
}

class ChatBehaviorState extends State<NpcBrainEntity> {
  enter(owner: NpcBrainEntity): void {
    owner.mode = 'chat';
    owner.desiredAnim = 'idle';
    owner.desiredSpeed = 0;
  }
  execute(owner: NpcBrainEntity): void {
    owner.desiredAnim = 'idle';
    owner.desiredSpeed = 0;
  }
  exit(): void {}
}

class ShelterBehaviorState extends State<NpcBrainEntity> {
  enter(owner: NpcBrainEntity): void {
    owner.mode = 'shelter';
    owner.desiredAnim = 'run';
    owner.desiredSpeed = owner.baseSpeed * 1.38;
    // Pick nearest awning/overhang shelter
    let bestD = Infinity;
    for (const s of SHELTER_SPOTS) {
      const d = Math.hypot(s.x - owner.worldPos.x, s.z - owner.worldPos.z);
      if (d < bestD) {
        bestD = d;
        owner.target.set(s.x, 0, s.z);
      }
    }
    owner.crowdAgent?.requestMoveTarget({ x: owner.target.x, y: 0, z: owner.target.z });
  }
  execute(owner: NpcBrainEntity): void {
    const d = Math.hypot(owner.target.x - owner.worldPos.x, owner.target.z - owner.worldPos.z);
    if (d < 1.6) {
      owner.desiredAnim = 'idle';
      owner.desiredSpeed = 0;
    } else {
      owner.desiredAnim = 'run';
      owner.desiredSpeed = owner.baseSpeed * 1.38;
    }
  }
  exit(): void {}
}

class FleeBehaviorState extends State<NpcBrainEntity> {
  enter(owner: NpcBrainEntity): void {
    owner.mode = 'flee';
    owner.desiredAnim = 'run';
    owner.desiredSpeed = owner.baseSpeed * 1.55;
  }
  execute(owner: NpcBrainEntity): void {
    owner.desiredAnim = 'run';
    owner.desiredSpeed = owner.baseSpeed * 1.55;
  }
  exit(): void {}
}

const STATE_STROLL = new StrollBehaviorState();
const STATE_WORK = new WorkBehaviorState();
const STATE_PATROL = new PatrolBehaviorState();
const STATE_CHAT = new ChatBehaviorState();
const STATE_SHELTER = new ShelterBehaviorState();
const STATE_FLEE = new FleeBehaviorState();

export class NpcBrainEntity extends GameEntity {
  public readonly fsm: StateMachine<NpcBrainEntity>;
  public readonly role: NpcRoleCategory;
  public readonly worldPos = new THREE.Vector3();
  public readonly target = new THREE.Vector3();
  public readonly steerVel = new THREE.Vector3();

  public mode: NpcBehaviorMode = 'stroll';
  public desiredAnim: AnimState = 'walk';
  public desiredSpeed = 1.5;
  public baseSpeed = 1.55;
  public pauseTimer = 0;
  public fleeTimer = 0;
  public chatCooldown = 0;
  public preferredIdleAnim: 'idle' | 'phone' = 'idle';
  public lodTier: NpcLodTier = 'full';
  public lodAccum = 0;
  public patrolIndex = 0;
  public crowdAgent: CrowdAgent | null = null;

  constructor(id: string, role: NpcRoleCategory, startPos: THREE.Vector3, baseSpeed: number) {
    super();
    this.name = id;
    this.role = role;
    this.baseSpeed = baseSpeed;
    this.worldPos.copy(startPos);
    this.position.set(startPos.x, startPos.y, startPos.z);
    this.fsm = new StateMachine(this);
    this.fsm
      .add('stroll', STATE_STROLL)
      .add('work', STATE_WORK)
      .add('patrol', STATE_PATROL)
      .add('chat', STATE_CHAT)
      .add('shelter', STATE_SHELTER)
      .add('flee', STATE_FLEE);

    if (role === 'security') {
      this.fsm.changeTo('patrol');
    } else if (role === 'worker' || role === 'shopkeeper') {
      this.fsm.changeTo('work');
    } else {
      this.fsm.changeTo('stroll');
    }
  }
}

/**
 * Modular Bikaner NPC & Crowd Intelligence engine powered by:
 * - Yuka EntityManager + Hierarchical StateMachine with hysteresis
 * - Async C++ Recast/Detour WASM NavMesh & Crowd local avoidance (when meshes provided)
 * - Distance-tiered AI update LOD & spatial crowd separation fallback
 */
export class NpcAiSystem {
  public readonly entityManager = new EntityManager();
  public readonly brains: NpcBrainEntity[] = [];

  private navMesh: NavMesh | null = null;
  private navQuery: NavMeshQuery | null = null;
  private crowd: Crowd | null = null;
  private recastReady = false;
  private initStarted = false;

  public isRecastWasmReady(): boolean {
    return this.recastReady && this.crowd !== null;
  }

  public registerNpc(
    id: string,
    role: NpcRoleCategory,
    startPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    baseSpeed: number,
    preferredIdleAnim: 'idle' | 'phone' = 'idle'
  ): NpcBrainEntity {
    const brain = new NpcBrainEntity(id, role, startPos, baseSpeed);
    brain.target.copy(targetPos);
    brain.preferredIdleAnim = preferredIdleAnim;
    this.entityManager.add(brain);
    this.brains.push(brain);
    if (this.crowd) {
      this.attachRecastAgent(brain);
    }
    return brain;
  }

  private attachRecastAgent(brain: NpcBrainEntity): void {
    if (!this.crowd || brain.crowdAgent) return;
    try {
      const snapped = this.navQuery?.findClosestPoint({
        x: brain.worldPos.x,
        y: 0,
        z: brain.worldPos.z,
      });
      const spawn = snapped?.success ? snapped.point : { x: brain.worldPos.x, y: 0, z: brain.worldPos.z };
      const agent = this.crowd.addAgent(spawn, {
        radius: 0.42,
        height: 1.75,
        maxAcceleration: 8.5,
        maxSpeed: brain.baseSpeed * 1.45,
        collisionQueryRange: 3.5,
        pathOptimizationRange: 14,
        separationWeight: 2.2,
      });
      agent.requestMoveTarget({ x: brain.target.x, y: 0, z: brain.target.z });
      brain.crowdAgent = agent;
    } catch {
      brain.crowdAgent = null;
    }
  }

  /**
   * Asynchronously initializes @recast-navigation/core C++ WASM and builds a walkable NavMesh
   * from static bazaar/fort ground slabs & building colliders cleanly in the background.
   */
  public async initRecastNavigation(colliders: ColliderBox[]): Promise<boolean> {
    if (this.initStarted) return this.recastReady;
    this.initStarted = true;
    try {
      await initRecastWasm();
      const navMeshes: THREE.Mesh[] = [];
      const baseFloor = new THREE.Mesh(
        new THREE.BoxGeometry(240, 0.2, 240),
        new THREE.MeshBasicMaterial()
      );
      baseFloor.position.set(60, -0.1, -60);
      baseFloor.updateMatrixWorld(true);
      navMeshes.push(baseFloor);

      // Stamp downtown & Junagarh approach obstacle cutouts into NavMesh geometry
      const boxGeo = new THREE.BoxGeometry(1, 3.0, 1);
      for (const c of colliders) {
        if (Math.abs(c.minX) > 220 && Math.abs(c.maxZ + 60) > 220) continue;
        if (c.minY !== undefined && c.minY > 1.8) continue;
        const w = Math.max(0.4, c.maxX - c.minX);
        const d = Math.max(0.4, c.maxZ - c.minZ);
        if (w > 45 || d > 45) continue;
        const obs = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial());
        obs.scale.set(w, 1, d);
        obs.position.set((c.minX + c.maxX) * 0.5, 1.5, (c.minZ + c.maxZ) * 0.5);
        obs.updateMatrixWorld(true);
        navMeshes.push(obs);
      }

      const result = threeToSoloNavMesh(navMeshes, {
        cs: 0.45,
        ch: 0.25,
        walkableSlopeAngle: 42,
        walkableHeight: 8,
        walkableClimb: 2,
        walkableRadius: 1,
      });

      baseFloor.geometry.dispose();
      boxGeo.dispose();

      if (result.success && result.navMesh) {
        this.navMesh = result.navMesh;
        this.navQuery = new NavMeshQuery(this.navMesh);
        this.crowd = new Crowd(this.navMesh, { maxAgents: 40, maxAgentRadius: 0.65 });
        for (const b of this.brains) {
          this.attachRecastAgent(b);
        }
        this.recastReady = true;
        return true;
      }
    } catch {
      this.recastReady = false;
    }
    return false;
  }

  public computeLodTier(distSq: number): NpcLodTier {
    if (distSq <= 38 * 38) return 'full';
    if (distSq <= 95 * 95) return 'medium';
    if (distSq <= 170 * 170) return 'low';
    return 'culled';
  }

  /**
   * Runs Yuka FSM transitions, C++ Recast Crowd stepping (when active), and distance-based AI LOD.
   */
  public step(
    ctx: NpcPerceptionContext,
    hitsObstacle: (x: number, z: number, pad: number) => boolean,
    onPickNextTarget?: (brain: NpcBrainEntity) => void
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, ctx.dt));
    const isWet = ctx.weather === 'rain' || ctx.weather === 'thunderstorm';

    if (this.crowd) {
      this.crowd.update(safeDt);
    }

    for (let i = 0; i < this.brains.length; i++) {
      const b = this.brains[i];
      const dxp = b.worldPos.x - ctx.playerPos.x;
      const dzp = b.worldPos.z - ctx.playerPos.z;
      const distSq = dxp * dxp + dzp * dzp;
      b.lodTier = this.computeLodTier(distSq);

      // AI Tick Rate Throttling by Distance Tier
      b.lodAccum += safeDt;
      const minStep = b.lodTier === 'full' ? 0 : b.lodTier === 'medium' ? 0.045 : 0.11;
      if (b.lodAccum < minStep) continue;
      const stepDt = b.lodAccum;
      b.lodAccum = 0;

      // 1. Perceive Threats (Horn startle -> hysteresis 1.8s flee cooldown)
      if (ctx.hornPos && b.worldPos.distanceTo(ctx.hornPos) < 9.8) {
        b.fleeTimer = 1.85;
        b.pauseTimer = 0;
        const awayX = b.worldPos.x - ctx.hornPos.x;
        const awayZ = b.worldPos.z - ctx.hornPos.z;
        const len = Math.max(0.01, Math.hypot(awayX, awayZ));
        b.target.set(b.worldPos.x + (awayX / len) * 9.5, 0, b.worldPos.z + (awayZ / len) * 9.5);
        b.crowdAgent?.requestMoveTarget({ x: b.target.x, y: 0, z: b.target.z });
      }
      if (b.fleeTimer > 0) {
        b.fleeTimer = Math.max(0, b.fleeTimer - stepDt);
      }
      b.chatCooldown = Math.max(0, b.chatCooldown - stepDt);

      // 2. Decide (Yuka StateMachine transitions with hysteresis guards)
      const desiredState: NpcBehaviorMode =
        b.fleeTimer > 0
          ? 'flee'
          : isWet && b.role !== 'security'
          ? 'shelter'
          : b.role === 'security'
          ? 'patrol'
          : b.role === 'worker' || b.role === 'shopkeeper'
          ? 'work'
          : 'stroll';

      if (!b.fsm.in(desiredState) && (!b.fsm.in('chat') || desiredState === 'flee' || desiredState === 'shelter')) {
        b.fsm.changeTo(desiredState);
      }

      if (b.pauseTimer > 0) {
        b.pauseTimer = Math.max(0, b.pauseTimer - stepDt);
        if (b.pauseTimer === 0 && b.fsm.in('chat')) {
          b.fsm.changeTo(desiredState);
        }
      }

      // Opportunistic pedestrian social chat interaction
      if (
        b.lodTier === 'full' &&
        b.mode === 'stroll' &&
        b.pauseTimer <= 0 &&
        b.chatCooldown <= 0 &&
        i + 1 < this.brains.length
      ) {
        const peer = this.brains[i + 1];
        if (peer.mode === 'stroll' && peer.worldPos.distanceToSquared(b.worldPos) < 4.2) {
          b.pauseTimer = 2.6;
          peer.pauseTimer = 2.6;
          b.chatCooldown = 14;
          peer.chatCooldown = 14;
          b.fsm.changeTo('chat');
          peer.fsm.changeTo('chat');
        }
      }

      b.fsm.update();

      // 3. Path & Steer (Recast WASM Crowd ORCA if inside mesh, otherwise tangential + separation steering)
      if (b.desiredSpeed <= 0.01) {
        b.steerVel.set(0, 0, 0);
        continue;
      }

      if (b.crowdAgent && Math.abs(b.worldPos.x - 60) < 110 && Math.abs(b.worldPos.z + 60) < 110) {
        const agentPos = b.crowdAgent.position();
        const agentVel = b.crowdAgent.velocity();
        const speedMag = Math.hypot(agentVel.x, agentVel.z);
        if (speedMag > 0.08 && !hitsObstacle(agentPos.x, agentPos.z, 0.35)) {
          b.worldPos.set(agentPos.x, b.worldPos.y, agentPos.z);
          b.steerVel.set(agentVel.x, 0, agentVel.z);
          b.position.set(b.worldPos.x, b.worldPos.y, b.worldPos.z);
        }
      }

      const tx = b.target.x - b.worldPos.x;
      const tz = b.target.z - b.worldPos.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 1.25) {
        if (b.mode === 'shelter') continue;
        b.pauseTimer = 1.6 + Math.random() * 2.5;
        if (b.role === 'security') {
          b.patrolIndex = (b.patrolIndex + 1) % PATROL_ROUTE.length;
          const pt = PATROL_ROUTE[b.patrolIndex];
          b.target.set(pt.x, 0, pt.z);
        } else if (b.role === 'worker') {
          b.patrolIndex = (b.patrolIndex + 1) % WORK_SPOTS.length;
          const pt = WORK_SPOTS[b.patrolIndex];
          b.target.set(pt.x, 0, pt.z);
        } else if (onPickNextTarget) {
          onPickNextTarget(b);
        }
        b.crowdAgent?.requestMoveTarget({ x: b.target.x, y: 0, z: b.target.z });
      } else {
        let dirX = tx / dist;
        let dirZ = tz / dist;

        // Lightweight spatial crowd separation force (prevents stacking inside bazaar alleys)
        let sepX = 0;
        let sepZ = 0;
        for (let j = 0; j < this.brains.length; j++) {
          if (i === j) continue;
          const other = this.brains[j];
          const ox = b.worldPos.x - other.worldPos.x;
          const oz = b.worldPos.z - other.worldPos.z;
          const dSq = ox * ox + oz * oz;
          if (dSq > 0.001 && dSq < 2.2) {
            const inv = 1 / dSq;
            sepX += ox * inv;
            sepZ += oz * inv;
          }
        }
        dirX += sepX * 0.45;
        dirZ += sepZ * 0.45;
        const dNorm = Math.max(0.01, Math.hypot(dirX, dirZ));
        dirX /= dNorm;
        dirZ /= dNorm;

        const candX = b.worldPos.x + dirX * b.desiredSpeed * stepDt;
        const candZ = b.worldPos.z + dirZ * b.desiredSpeed * stepDt;
        if (!hitsObstacle(candX, candZ, 0.46)) {
          b.worldPos.set(candX, b.worldPos.y, candZ);
          b.steerVel.set(dirX * b.desiredSpeed, 0, dirZ * b.desiredSpeed);
        } else {
          const tanX = b.worldPos.x - dirZ * b.desiredSpeed * stepDt;
          const tanZ = b.worldPos.z + dirX * b.desiredSpeed * stepDt;
          if (!hitsObstacle(tanX, tanZ, 0.46)) {
            b.worldPos.set(tanX, b.worldPos.y, tanZ);
            b.steerVel.set(-dirZ * b.desiredSpeed, 0, dirX * b.desiredSpeed);
          } else {
            b.target.set(
              b.worldPos.x - dirX * 8,
              0,
              b.worldPos.z - dirZ * 8
            );
            b.steerVel.set(0, 0, 0);
          }
        }
        b.position.set(b.worldPos.x, b.worldPos.y, b.worldPos.z);
      }
    }

    this.entityManager.update(safeDt);
  }
}
