export interface WalkRampSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  /** 'z_neg' means y increases as z becomes more negative (Northbound stair climbing) */
  axis: 'flat' | 'z_neg';
}

/** Pure multi-level floor & staircase height evaluator across Junagarh Fort. */
export function evaluateJunagarhFloorY(
  x: number,
  z: number,
  curY: number,
  ramps: WalkRampSpec[]
): number {
  for (const r of ramps) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      if (Math.abs(curY - (r.yStart + r.yEnd) * 0.5) <= 2.9) {
        if (r.axis === 'z_neg') {
          const rawT = (r.maxZ - z) / Math.max(0.1, r.maxZ - r.minZ);
          const t = Math.max(0, Math.min(1, rawT));
          return r.yStart + t * (r.yEnd - r.yStart);
        }
        return r.yStart;
      }
    }
  }
  // Level 2 & Perimeter Roof Terrace (Holi & Anup Chowks stay open to the sky!)
  if (
    curY >= 7.1 &&
    ((x >= 176 && x <= 268 && z >= -296 && z <= -272) || // North Level-2 Suites (Gaj / Chandra)
      (x >= 240 && x <= 268 && z >= -274 && z <= -248) || // Badal Mahal Wing
      (x >= 176 && x <= 190 && z >= -272 && z <= -224) || // West Perimeter Skybridge
      (x >= 176 && x <= 234 && z >= -232 && z <= -206)) // South Roof Promenade & Hawa Mahal Pavilion
  ) {
    return 8.16;
  }
  // Level 1 Terrace & Suites (y = 4.16m)
  if (
    curY >= 3.1 &&
    ((x >= 176 && x <= 268 && z >= -296 && z <= -266.5) ||
      (x >= 176.5 && x <= 201.5 && z >= -258.5 && z <= -237.5) ||
      (x >= 234 && x <= 268 && z >= -269 && z <= -243))
  ) {
    return 4.16;
  }
  // Ground Fort Courtyard Apron
  if (x >= 132 && x <= 326 && z >= -324 && z <= -171) {
    return 0.14;
  }
  return 0;
}
