import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ColliderBox } from '../world';
import { SpatialBoxGrid } from './spatial_grid';
export { SpatialBoxGrid } from './spatial_grid';

export interface PhysicalDoor {
  id: string;
  label: string;
  hingePos: THREE.Vector3;
  pivot: THREE.Group;
  closedAngle: number;
  openAngle: number;
  isOpen: boolean;
  currentAngle: number;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  width: number;
  height: number;
}

export interface DynamicProp {
  id: string;
  label: string;
  weightKg: number;
  mesh: THREE.Group;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  carried: boolean;
}

export class PhysicsSystem {
  public world!: RAPIER.World;
  public ready = false;
  private playerBody!: RAPIER.RigidBody;
  private playerCollider!: RAPIER.Collider;
  private controller!: RAPIER.KinematicCharacterController;
  public doors: PhysicalDoor[] = [];
  public props: DynamicProp[] = [];
  public spatialGrid = new SpatialBoxGrid(16);
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  private cameraRayExclude = new Set<number>();
  private camDirTmp = new THREE.Vector3();

  public async init(startX: number, startY: number, startZ: number): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -19.6, z: 0 });

    // Main ground slab (top at y = 0) covering full 2 km Bikaner radius
    const groundBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(2150, 0.5, 2150).setFriction(0.9).setRestitution(0.05),
      groundBody
    );

    // Outer 2 km boundary perimeter walls so nothing falls off the edge of Bikaner
    for (const [bx, bz, hx, hz] of [
      [0, -2035, 2050, 2],
      [0, 2035, 2050, 2],
      [-2035, 0, 2, 2050],
      [2035, 0, 2, 2050],
    ]) {
      const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(bx, 3, bz));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 3.5, hz), b);
    }

    // Player capsule rigid body & Kinematic Character Controller
    this.playerBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(startX, startY + 0.9, startZ)
    );
    this.playerCollider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.55, 0.34).setFriction(0.3),
      this.playerBody
    );
    this.cameraRayExclude.add(this.playerCollider.handle);

    this.controller = this.world.createCharacterController(0.03);
    this.controller.enableAutostep(0.36, 0.22, true);
    this.controller.enableSnapToGround(0.35);
    this.controller.setMaxSlopeClimbAngle(0.88);
    this.controller.setMinSlopeSlideAngle(0.65);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(72);

    this.ready = true;
  }

  public registerStaticBoxColliders(boxes: ColliderBox[]): void {
    this.spatialGrid.rebuild(boxes);
    if (!this.ready) return;
    for (const b of boxes) {
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const minY = b.minY ?? 0;
      const maxY = b.maxY ?? 4.4;
      const cy = (minY + maxY) * 0.5;
      const hx = Math.max(0.12, (b.maxX - b.minX) * 0.5);
      const hy = Math.max(0.08, (maxY - minY) * 0.5);
      const hz = Math.max(0.12, (b.maxZ - b.minZ) * 0.5);
      const rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.7), rb);
    }
  }

  public registerBoxCollider3D(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    rotY = 0,
    excludeFromCamRay = false
  ): void {
    if (!this.ready) return;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(cx, cy, cz)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(Math.max(0.05, sx * 0.5), Math.max(0.05, sy * 0.5), Math.max(0.05, sz * 0.5)).setFriction(0.82),
      rb
    );
    if (excludeFromCamRay) this.cameraRayExclude.add(col.handle);
  }

  public registerRampCollider(
    cx: number,
    cy: number,
    cz: number,
    width: number,
    thickness: number,
    length: number,
    yawY: number,
    pitchX: number
  ): void {
    if (!this.ready) return;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchX, yawY, 0, 'YXZ'));
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(cx, cy, cz)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(width * 0.5, thickness * 0.5, length * 0.5).setFriction(0.95),
      rb
    );
    this.cameraRayExclude.add(col.handle);
  }

  public registerShopPlatform(cx: number, cz: number, sx: number, sz: number, height: number, rotY: number): void {
    if (!this.ready) return;
    const halfY = height * 0.5;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(cx, halfY, cz)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(sx * 0.5, halfY, sz * 0.5).setFriction(0.85),
      rb
    );
    this.cameraRayExclude.add(col.handle);
  }

  public registerDoor(
    id: string,
    label: string,
    hingePos: THREE.Vector3,
    pivot: THREE.Group,
    closedAngle: number,
    openAngle: number,
    width = 1.35,
    height = 2.4,
    startOpen = false
  ): PhysicalDoor | null {
    if (!this.ready) return null;
    const rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(width * 0.5, height * 0.5, 0.06).setFriction(0.4),
      rb
    );
    const door: PhysicalDoor = {
      id,
      label,
      hingePos: hingePos.clone(),
      pivot,
      closedAngle,
      openAngle,
      isOpen: startOpen,
      currentAngle: startOpen ? openAngle : closedAngle,
      body: rb,
      collider: col,
      width,
      height,
    };
    this.syncDoorTransform(door, true);
    this.doors.push(door);
    return door;
  }

  public syncDoorTransform(door: PhysicalDoor, immediate = false): void {
    door.pivot.rotation.y = door.currentAngle;
    const halfW = door.width * 0.5;
    const cx = door.hingePos.x + Math.cos(-door.currentAngle) * halfW;
    const cz = door.hingePos.z + Math.sin(-door.currentAngle) * halfW;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), door.currentAngle);
    const pos = { x: cx, y: door.hingePos.y + door.height * 0.5, z: cz };
    const rot = { x: q.x, y: q.y, z: q.z, w: q.w };
    if (immediate) {
      door.body.setTranslation(pos, true);
      door.body.setRotation(rot, true);
    } else {
      door.body.setNextKinematicTranslation(pos);
      door.body.setNextKinematicRotation(rot);
    }
  }

  public toggleDoor(door: PhysicalDoor): boolean {
    door.isOpen = !door.isOpen;
    return door.isOpen;
  }

  public registerDynamicProp(
    id: string,
    label: string,
    weightKg: number,
    mesh: THREE.Group,
    halfExtents: { x: number; y: number; z: number },
    pos: { x: number; y: number; z: number }
  ): DynamicProp | null {
    if (!this.ready) return null;
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y + halfExtents.y, pos.z)
        .setLinearDamping(1.8)
        .setAngularDamping(2.6)
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
        .setDensity(Math.max(0.8, weightKg / (8 * halfExtents.x * halfExtents.y * halfExtents.z)))
        .setFriction(0.85)
        .setRestitution(0.08),
      rb
    );
    this.cameraRayExclude.add(col.handle);
    const prop: DynamicProp = { id, label, weightKg, mesh, body: rb, collider: col, carried: false };
    this.props.push(prop);
    return prop;
  }

  public pickUpProp(propId: string): DynamicProp | null {
    const p = this.props.find((pr) => pr.id === propId);
    if (!p || p.carried) return null;
    p.carried = true;
    p.mesh.visible = false;
    p.body.setEnabled(false);
    return p;
  }

  public dropProp(propId: string, dropPos: THREE.Vector3): void {
    const p = this.props.find((pr) => pr.id === propId);
    if (!p) return;
    p.carried = false;
    p.mesh.visible = true;
    p.body.setEnabled(true);
    p.body.setTranslation({ x: dropPos.x, y: Math.max(0.35, dropPos.y + 0.45), z: dropPos.z }, true);
    p.body.setLinvel({ x: 0, y: -0.5, z: 0 }, true);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  public teleportPlayer(x: number, y: number, z: number): void {
    if (!this.ready) return;
    this.playerBody.setNextKinematicTranslation({ x, y: y + 0.9, z });
    this.playerBody.setTranslation({ x, y: y + 0.9, z }, true);
  }

  public movePlayer(
    currentFeetPos: THREE.Vector3,
    desiredDelta: THREE.Vector3
  ): { nextPos: THREE.Vector3; grounded: boolean } {
    if (!this.ready) {
      return { nextPos: currentFeetPos.clone().add(desiredDelta), grounded: currentFeetPos.y <= 0.01 };
    }
    this.controller.computeColliderMovement(
      this.playerCollider,
      { x: desiredDelta.x, y: desiredDelta.y, z: desiredDelta.z },
      undefined,
      undefined,
      (col: RAPIER.Collider) => {
        // Allow walking smoothly over doors that are wide open? Actually door collider swings out of doorway!
        return col.handle !== this.playerCollider.handle;
      }
    );
    const moved = this.controller.computedMovement();
    const cur = this.playerBody.translation();
    const nx = cur.x + moved.x;
    const ny = Math.max(0.9, cur.y + moved.y);
    const nz = cur.z + moved.z;
    this.playerBody.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    return {
      nextPos: new THREE.Vector3(nx, ny - 0.9, nz),
      grounded: this.controller.computedGrounded(),
    };
  }

  public castCameraDistance(pivot: THREE.Vector3, desiredCamPos: THREE.Vector3): number {
    this.camDirTmp.copy(desiredCamPos).sub(pivot);
    const maxDist = this.camDirTmp.length();
    if (!this.ready || maxDist < 0.2) return maxDist;
    this.camDirTmp.divideScalar(maxDist);
    this.ray.origin = { x: pivot.x, y: pivot.y, z: pivot.z };
    this.ray.dir = { x: this.camDirTmp.x, y: this.camDirTmp.y, z: this.camDirTmp.z };
    const hit = this.world.castRay(
      this.ray,
      maxDist,
      true,
      undefined,
      undefined,
      this.playerCollider,
      undefined,
      (col: RAPIER.Collider) => !this.cameraRayExclude.has(col.handle)
    );
    if (hit && hit.timeOfImpact > 0.14) {
      return Math.max(0.32, hit.timeOfImpact - 0.22);
    }
    return maxDist;
  }

  public step(dt: number): void {
    if (!this.ready) return;

    // Animate physical hinged doors
    for (const d of this.doors) {
      const target = d.isOpen ? d.openAngle : d.closedAngle;
      if (Math.abs(target - d.currentAngle) > 0.002) {
        d.currentAngle += (target - d.currentAngle) * Math.min(1, dt * 8.5);
        this.syncDoorTransform(d);
      }
    }

    this.world.timestep = Math.min(0.033, Math.max(0.004, dt));
    this.world.step();

    // Sync dynamic physics props to Three.js meshes
    for (const p of this.props) {
      if (p.carried) continue;
      const t = p.body.translation();
      const r = p.body.rotation();
      p.mesh.position.set(t.x, t.y, t.z);
      p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }
}
