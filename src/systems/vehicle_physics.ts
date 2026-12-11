import * as THREE from 'three';
import { VehicleInstance } from '../world';

export interface VehicleDynamicState {
  pitch: number;
  pitchVel: number;
  roll: number;
  rollVel: number;
  heave: number;
  heaveVel: number;
  wheelBumpPhase: number;
  lateralVel: number;
}

const stateMap = new WeakMap<VehicleInstance, VehicleDynamicState>();

function getDynState(v: VehicleInstance): VehicleDynamicState {
  let s = stateMap.get(v);
  if (!s) {
    s = {
      pitch: 0,
      pitchVel: 0,
      roll: 0,
      rollVel: 0,
      heave: 0,
      heaveVel: 0,
      wheelBumpPhase: 0,
      lateralVel: 0,
    };
    stateMap.set(v, s);
  }
  return s;
}

/**
 * Integrates spring-damper 4-corner suspension, weather-sensitive tire traction,
 * and speed-dependent Ackermann steering for Bikaner vehicles.
 */
export function stepVehicleDynamics(
  v: VehicleInstance,
  throttle: number,
  steer: number,
  isRain: boolean,
  dt: number,
  resolveCollisions: (nx: number, nz: number, radius: number, py?: number) => { x: number; z: number },
  clampRadius: (x: number, z: number, maxR?: number) => { x: number; z: number; clamped: boolean }
): void {
  const dyn = getDynState(v);
  const prevSpeed = v.speed;

  // Tire longitudinal traction (wet asphalt reduces braking/launch grip realistically)
  const gripFactor = isRain ? 0.74 : 1.0;
  const aeroDrag =
    v.data.type === 'fortuner'
      ? 0.013
      : v.data.type === 'sedan'
      ? 0.014
      : v.data.type === 'thar' || v.data.type === 'camper'
      ? 0.019
      : 0.022;

  if (throttle > 0) {
    v.speed = Math.min(v.data.maxSpeed, v.speed + v.data.accel * gripFactor * dt);
  } else if (throttle < 0) {
    // Foot brake / reverse torque
    const brakeForce = v.speed > 0.5 ? v.data.accel * 1.9 * gripFactor : v.data.accel * 1.15 * gripFactor;
    v.speed = Math.max(-7.5, v.speed - brakeForce * dt);
  } else {
    const rollResist = isRain ? 0.14 : 0.20;
    v.speed *= Math.pow(rollResist, dt);
    if (Math.abs(v.speed) < 0.08) v.speed = 0;
  }
  // Aerodynamic drag proportional to v^2
  v.speed -= Math.sign(v.speed) * (v.speed * v.speed) * aeroDrag * dt;

  // Speed-sensitive Ackermann steering with slight understeer at high speed in rain
  if (Math.abs(v.speed) > 0.18) {
    const lowSpeedAuthority = Math.min(1, Math.abs(v.speed) / 4.8);
    const highSpeedStability = 1 - Math.min(0.42, (Math.abs(v.speed) / Math.max(12, v.data.maxSpeed)) * 0.42);
    const steerGrip = isRain ? 0.86 : 1.0;
    const turnRate =
      2.25 * (v.speed >= 0 ? 1 : -1) * lowSpeedAuthority * highSpeedStability * steerGrip;
    v.data.rotY += steer * turnRate * dt;
    v.data.fuel = Math.max(0, v.data.fuel - dt * (0.28 + Math.abs(throttle) * 0.25));
  }

  // Forward velocity & slight lateral cornering tire slip on sharp turns
  const fwdX = Math.sin(v.data.rotY);
  const fwdZ = Math.cos(v.data.rotY);
  const rightX = Math.cos(v.data.rotY);
  const rightZ = -Math.sin(v.data.rotY);

  const targetSlip = steer * v.speed * (isRain ? 0.14 : 0.055);
  dyn.lateralVel += (targetSlip - dyn.lateralVel) * Math.min(1, dt * (isRain ? 4.5 : 8.5));

  const nx = v.root.position.x + (fwdX * v.speed + rightX * dyn.lateralVel) * dt;
  const nz = v.root.position.z + (fwdZ * v.speed + rightZ * dyn.lateralVel) * dt;

  const res = resolveCollisions(
    nx,
    nz,
    v.data.type === 'scooter' ? 0.82 : v.data.type === 'fortuner' || v.data.type === 'camper' ? 1.25 : 1.12,
    0
  );
  if (Math.hypot(res.x - nx, res.z - nz) > 0.04) {
    // Soft bumper rebound + shock compression
    v.speed *= -0.28;
    dyn.pitchVel += 1.4;
  }
  const clamped = clampRadius(res.x, res.z, 1990);
  v.root.position.set(clamped.x, 0, clamped.z);
  v.data.x = clamped.x;
  v.data.z = clamped.z;

  // Compute longitudinal acceleration & centripetal turn g-force for spring-damper suspension!
  const longAccel = (v.speed - prevSpeed) / Math.max(0.008, dt);
  const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.0042, -0.065, 0.065);
  const latAccel = steer * Math.min(1, Math.abs(v.speed) / 8) * Math.abs(v.speed) * 0.14;
  const targetRoll = THREE.MathUtils.clamp(latAccel * (v.data.type === 'scooter' ? -0.11 : 0.032), -0.24, 0.24);

  // Damped spring integration (k = 46, c = 9.5)
  const k = 46;
  const c = 9.5;
  dyn.pitchVel += ((targetPitch - dyn.pitch) * k - dyn.pitchVel * c) * dt;
  dyn.pitch += dyn.pitchVel * dt;

  dyn.rollVel += ((targetRoll - dyn.roll) * k - dyn.rollVel * c) * dt;
  dyn.roll += dyn.rollVel * dt;

  // Micro suspension bump heave proportional to road travel speed
  dyn.wheelBumpPhase += Math.abs(v.speed) * dt * 2.4;
  const roadRipple = Math.abs(v.speed) > 1.2 ? Math.sin(dyn.wheelBumpPhase) * 0.011 : 0;
  dyn.heaveVel += ((roadRipple - dyn.heave) * 60 - dyn.heaveVel * 11) * dt;
  dyn.heave += dyn.heaveVel * dt;

  v.root.rotation.order = 'YXZ';
  v.root.rotation.y = v.data.rotY;
  v.root.rotation.x = dyn.pitch;
  v.root.rotation.z = dyn.roll;
  v.root.position.y = Math.max(-0.02, dyn.heave);

  for (const w of v.wheels) {
    w.rotation.x += v.speed * dt * 2.85;
  }
  if (v.steerPivot) {
    v.steerPivot.rotation.z = steer * 0.34;
  }
}
