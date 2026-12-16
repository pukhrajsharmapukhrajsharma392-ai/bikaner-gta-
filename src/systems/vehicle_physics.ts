import type { VehicleType } from '../types';
import type { VehicleInstance } from '../world';

const clampNum = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export interface VehicleDynamicState {
  pitch: number;
  pitchVel: number;
  roll: number;
  rollVel: number;
  heave: number;
  heaveVel: number;
  wheelBumpPhase: number;
  lateralVel: number;
  impactCooldown: number;
}

export interface VehicleHullSpec {
  /** Longitudinal offset (m) from center to front/rear bounding circles */
  axleOffset: number;
  /** Radius (m) of each bounding circle */
  radius: number;
  /** Drag coefficient */
  aeroDrag: number;
  /** Top reverse speed (m/s, positive magnitude) */
  maxReverse: number;
}

export interface VehicleStepOptions {
  handbrake?: boolean;
  groundY?: number;
  surface?: 'asphalt' | 'sandstone' | 'wood_tile' | 'desert_sand';
  groundNormalX?: number;
  groundNormalZ?: number;
  onImpact?: (impactSpeed: number) => void;
}

export const VEHICLE_HULLS: Record<VehicleType, VehicleHullSpec> = {
  scooter: { axleOffset: 0.34, radius: 0.56, aeroDrag: 0.024, maxReverse: 5.2 },
  auto: { axleOffset: 0.62, radius: 0.78, aeroDrag: 0.022, maxReverse: 6.8 },
  sedan: { axleOffset: 1.05, radius: 0.96, aeroDrag: 0.014, maxReverse: 9.2 },
  thar: { axleOffset: 0.92, radius: 1.02, aeroDrag: 0.019, maxReverse: 9.5 },
  fortuner: { axleOffset: 1.22, radius: 1.04, aeroDrag: 0.013, maxReverse: 10.2 },
  camper: { axleOffset: 1.28, radius: 1.04, aeroDrag: 0.019, maxReverse: 9.5 },
};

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
      impactCooldown: 0,
    };
    stateMap.set(v, s);
  }
  return s;
}

/**
 * Integrates spring-damper 4-corner suspension, weather-sensitive tire traction,
 * handbrake drifting, twin-circle fore/aft hull collision sliding, and Ackermann steering.
 */
export function stepVehicleDynamics(
  v: VehicleInstance,
  throttle: number,
  steer: number,
  isRain: boolean,
  dt: number,
  resolveCollisions: (nx: number, nz: number, radius: number, py?: number) => { x: number; z: number },
  clampRadius: (x: number, z: number, maxR?: number) => { x: number; z: number; clamped: boolean },
  opts?: VehicleStepOptions
): void {
  const dyn = getDynState(v);
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  dyn.impactCooldown = Math.max(0, dyn.impactCooldown - safeDt);

  const hull = VEHICLE_HULLS[v.data.type] ?? VEHICLE_HULLS.sedan;
  const prevSpeed = v.speed;
  const handbrake = Boolean(opts?.handbrake);
  const groundY = opts?.groundY ?? 0;
  const isBroken = (v.data.health ?? 100) <= 0;
  const outOfFuel = v.data.fuel <= 0;
  const driveThrottle = isBroken || outOfFuel ? (throttle < 0 && v.speed > 0.2 ? throttle : 0) : throttle;

  // Tire longitudinal traction (wet asphalt, desert sand & handbrake modulate grip realistically)
  const surface = opts?.surface ?? 'asphalt';
  const surfaceAccel = surface === 'desert_sand' ? 0.78 : surface === 'sandstone' ? 0.94 : 1.0;
  const rainGrip = (isRain ? 0.74 : 1.0) * surfaceAccel;

  if (handbrake) {
    const brakeDecel = Math.max(11.5, v.data.accel * 1.45) * rainGrip;
    if (Math.abs(v.speed) <= brakeDecel * safeDt) {
      v.speed = 0;
    } else {
      v.speed -= Math.sign(v.speed) * brakeDecel * safeDt;
    }
  } else if (driveThrottle > 0) {
    const torqueCurve = 1.08 - 0.22 * Math.min(1, Math.max(0, v.speed) / Math.max(10, v.data.maxSpeed));
    v.speed = Math.min(v.data.maxSpeed, v.speed + v.data.accel * rainGrip * torqueCurve * safeDt);
  } else if (driveThrottle < 0) {
    if (v.speed > 0.4) {
      // Progressive foot brake from forward motion
      const brakeForce = v.data.accel * 2.15 * rainGrip;
      v.speed = Math.max(0, v.speed - brakeForce * safeDt);
    } else {
      // Smooth reverse gear acceleration
      const revAccel = v.data.accel * 1.15 * rainGrip;
      v.speed = Math.max(-hull.maxReverse, v.speed - revAccel * safeDt);
    }
  } else {
    const rollResist = surface === 'desert_sand' ? 0.08 : isRain ? 0.14 : 0.20;
    v.speed *= Math.pow(rollResist, safeDt);
    if (Math.abs(v.speed) < 0.08) v.speed = 0;
  }

  // Aerodynamic drag proportional to v^2
  v.speed -= Math.sign(v.speed) * (v.speed * v.speed) * hull.aeroDrag * safeDt;

  // Speed-sensitive Ackermann steering with handbrake whip & rain understeer
  const absSpeed = Math.abs(v.speed);
  if (absSpeed > 0.18) {
    const lowSpeedAuthority = Math.min(1, absSpeed / 4.4);
    const highSpeedStability = 1 - Math.min(0.42, (absSpeed / Math.max(12, v.data.maxSpeed)) * 0.42);
    const steerGrip = (isRain ? 0.86 : 1.0) * (handbrake ? 1.28 : 1.0);
    const turnRate =
      2.28 * (v.speed >= 0 ? 1 : -1) * lowSpeedAuthority * highSpeedStability * steerGrip;
    v.data.rotY += steer * turnRate * safeDt;
    if (!isBroken && v.data.fuel > 0) {
      v.data.fuel = Math.max(0, v.data.fuel - safeDt * (0.24 + Math.abs(driveThrottle) * 0.22));
    }
  }

  // Forward velocity & realistic lateral slip (accentuated during rain or handbrake J-turns)
  const fwdX = Math.sin(v.data.rotY);
  const fwdZ = Math.cos(v.data.rotY);
  const rightX = Math.cos(v.data.rotY);
  const rightZ = -Math.sin(v.data.rotY);

  const slipCoeff = handbrake
    ? isRain || surface === 'desert_sand'
      ? 0.36
      : 0.26
    : surface === 'desert_sand'
    ? 0.19
    : isRain
    ? 0.14
    : 0.055;
  const targetSlip = steer * v.speed * slipCoeff;
  dyn.lateralVel += (targetSlip - dyn.lateralVel) * Math.min(1, safeDt * (handbrake || isRain ? 4.2 : 8.5));

  const vx = fwdX * v.speed + rightX * dyn.lateralVel;
  const vz = fwdZ * v.speed + rightZ * dyn.lateralVel;
  const nx = v.root.position.x + vx * safeDt;
  const nz = v.root.position.z + vz * safeDt;

  // Fore & aft twin-circle hull collision resolution (prevents SUV nose/tail clipping & pinball jitter)
  let resolvedX = nx;
  let resolvedZ = nz;
  let pushX = 0;
  let pushZ = 0;
  let frontHit = false;
  let rearHit = false;

  const frontPredX = resolvedX + fwdX * hull.axleOffset;
  const frontPredZ = resolvedZ + fwdZ * hull.axleOffset;
  const frontRes = resolveCollisions(frontPredX, frontPredZ, hull.radius, groundY);
  const fdx = frontRes.x - frontPredX;
  const fdz = frontRes.z - frontPredZ;
  if (fdx * fdx + fdz * fdz > 0.0001) {
    resolvedX += fdx;
    resolvedZ += fdz;
    pushX += fdx;
    pushZ += fdz;
    frontHit = true;
  }

  const rearPredX = resolvedX - fwdX * hull.axleOffset;
  const rearPredZ = resolvedZ - fwdZ * hull.axleOffset;
  const rearRes = resolveCollisions(rearPredX, rearPredZ, hull.radius, groundY);
  const rdx = rearRes.x - rearPredX;
  const rdz = rearRes.z - rearPredZ;
  if (rdx * rdx + rdz * rdz > 0.0001) {
    resolvedX += rdx;
    resolvedZ += rdz;
    pushX += rdx;
    pushZ += rdz;
    rearHit = true;
  }

  const pushLen = Math.hypot(pushX, pushZ);
  if (pushLen > 0.006) {
    const colNx = pushX / pushLen;
    const colNz = pushZ / pushLen;
    const vn = vx * colNx + vz * colNz;
    if (vn < -0.05) {
      const impactSpeed = -vn;
      // Project velocity smoothly onto wall tangent (only mild elastic kick at high crash speed)
      const restitution = impactSpeed > 7.5 ? 0.14 : 0.0;
      const bounceVx = vx - (1 + restitution) * vn * colNx;
      const bounceVz = vz - (1 + restitution) * vn * colNz;
      // Friction scrubs a bit of forward speed while preserving wall sliding
      const scrub = impactSpeed > 4.0 ? 0.88 : 0.96;
      v.speed = (bounceVx * fwdX + bounceVz * fwdZ) * scrub;
      dyn.lateralVel = (bounceVx * rightX + bounceVz * rightZ) * 0.55;

      // Subtle deflective yaw when only one bumper clips at an angle
      if (frontHit !== rearHit && impactSpeed > 1.8) {
        const cross = fwdX * colNz - fwdZ * colNx;
        v.data.rotY += clampNum(cross * (frontHit ? -0.35 : 0.35), -0.05, 0.05);
      }
      if (impactSpeed > 4.2 && dyn.impactCooldown <= 0) {
        dyn.impactCooldown = 0.45;
        dyn.pitchVel += Math.min(3.5, impactSpeed * 0.22);
        opts?.onImpact?.(impactSpeed);
      }
    }
  }

  const clamped = clampRadius(resolvedX, resolvedZ, 1990);
  if (clamped.clamped) {
    v.speed *= 0.25;
  }
  v.data.x = clamped.x;
  v.data.z = clamped.z;

  // Compute longitudinal acceleration & centripetal turn g-force for spring-damper suspension
  const longAccel = (v.speed - prevSpeed) / safeDt;
  const targetPitch = clampNum(-longAccel * 0.0042, -0.068, 0.068);
  const latAccel = steer * Math.min(1, Math.abs(v.speed) / 8) * Math.abs(v.speed) * 0.14;
  const targetRoll = clampNum(
    latAccel * (v.data.type === 'scooter' ? -0.11 : 0.034),
    -0.24,
    0.24
  );

  // Damped spring integration (k = 46, c = 9.5)
  const k = 46;
  const c = 9.5;
  dyn.pitchVel += ((targetPitch - dyn.pitch) * k - dyn.pitchVel * c) * safeDt;
  dyn.pitch += dyn.pitchVel * safeDt;

  dyn.rollVel += ((targetRoll - dyn.roll) * k - dyn.rollVel * c) * safeDt;
  dyn.roll += dyn.rollVel * safeDt;

  // Micro suspension bump heave proportional to road travel speed (kept >= 0 above groundY so tires never sink)
  dyn.wheelBumpPhase += Math.abs(v.speed) * safeDt * 2.4;
  const bumpAmp = surface === 'desert_sand' ? 0.022 : 0.011;
  const roadRipple = Math.abs(v.speed) > 1.2 ? Math.sin(dyn.wheelBumpPhase) * bumpAmp : 0;
  dyn.heaveVel += ((roadRipple - dyn.heave) * 60 - dyn.heaveVel * 11) * safeDt;
  dyn.heave += dyn.heaveVel * safeDt;

  // Align chassis pitch/roll accurately to dune/terrain slopes while preserving suspension weight transfer
  const gnx = opts?.groundNormalX ?? 0;
  const gnz = opts?.groundNormalZ ?? 0;
  const slopeFwd = fwdX * gnx + fwdZ * gnz;
  const slopeRight = rightX * gnx + rightZ * gnz;
  const slopePitch = Math.asin(clampNum(slopeFwd, -0.42, 0.42));
  const slopeRoll = Math.asin(clampNum(-slopeRight, -0.42, 0.42));

  v.root.rotation.order = 'YXZ';
  v.root.rotation.y = v.data.rotY;
  v.root.rotation.x = dyn.pitch + slopePitch;
  v.root.rotation.z = dyn.roll + slopeRoll;
  v.root.position.set(clamped.x, groundY + Math.max(-0.012, dyn.heave), clamped.z);

  // Smooth steering visual & accurate wheel rotation matching travel direction
  v.steerAngle += (steer * 0.42 - v.steerAngle) * Math.min(1, safeDt * 11);
  const spinSign = v.wheelSpinSign ?? 1;
  const wheelRollDelta = v.speed * safeDt * 2.85 * spinSign;

  for (const w of v.wheels) {
    w.rotation.x += wheelRollDelta;
  }
  if (v.frontWheels) {
    for (const fw of v.frontWheels) {
      fw.rotation.order = 'YXZ';
      fw.rotation.y = v.steerAngle;
    }
  }
  if (v.steerPivot) {
    v.steerPivot.rotation.z = v.steerAngle * 0.82;
  }
}
