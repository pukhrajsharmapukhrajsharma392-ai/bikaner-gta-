import type { ColliderBox } from '../world';

/**
 * 2D spatial hash grid for fast O(1) nearby AABB collision queries across the 2 km Bikaner map.
 */
export class SpatialBoxGrid {
  private readonly cellSize: number;
  private cells = new Map<string, ColliderBox[]>();
  private seen = new Set<ColliderBox>();
  private scratchList: ColliderBox[] = [];

  constructor(cellSize = 16) {
    this.cellSize = cellSize;
  }

  public rebuild(boxes: ColliderBox[]): void {
    this.cells.clear();
    const inv = 1 / this.cellSize;
    for (const b of boxes) {
      const ix0 = Math.floor(b.minX * inv);
      const ix1 = Math.floor(b.maxX * inv);
      const iz0 = Math.floor(b.minZ * inv);
      const iz1 = Math.floor(b.maxZ * inv);
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          const key = `${ix},${iz}`;
          let arr = this.cells.get(key);
          if (!arr) {
            arr = [];
            this.cells.set(key, arr);
          }
          arr.push(b);
        }
      }
    }
  }

  public query(x: number, z: number, radius: number): ColliderBox[] {
    this.seen.clear();
    this.scratchList.length = 0;
    const inv = 1 / this.cellSize;
    const ix0 = Math.floor((x - radius) * inv);
    const ix1 = Math.floor((x + radius) * inv);
    const iz0 = Math.floor((z - radius) * inv);
    const iz1 = Math.floor((z + radius) * inv);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const arr = this.cells.get(`${ix},${iz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (!this.seen.has(b)) {
            this.seen.add(b);
            this.scratchList.push(b);
          }
        }
      }
    }
    return this.scratchList;
  }

  public hitsPoint(x: number, z: number, pad: number, maxFloorY = 1.8): boolean {
    const nearby = this.query(x, z, pad);
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (c.minY !== undefined && c.minY > maxFloorY) continue;
      if (c.maxY !== undefined && c.maxY < 0.2) continue;
      if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  public resolveCircle(
    x: number,
    z: number,
    radius: number,
    playerY = 0,
    stepHeight = 0.55
  ): { x: number; z: number; hit: boolean; normalX: number; normalZ: number } {
    let rx = x;
    let rz = z;
    let hit = false;
    let bestNx = 0;
    let bestNz = 0;
    const nearby = this.query(x, z, radius + 1.5);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < nearby.length; i++) {
        const b = nearby[i];
        if (b.minY !== undefined && b.minY > playerY + 1.85) continue;
        if (b.maxY !== undefined && b.maxY <= playerY + stepHeight) continue;
        const cx = Math.max(b.minX, Math.min(rx, b.maxX));
        const cz = Math.max(b.minZ, Math.min(rz, b.maxZ));
        const dx = rx - cx;
        const dz = rz - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          hit = true;
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const push = radius - dist;
            rx += nx * push;
            rz += nz * push;
            bestNx = nx;
            bestNz = nz;
          } else {
            const dl = Math.abs(rx - b.minX);
            const dr = Math.abs(b.maxX - rx);
            const dt = Math.abs(rz - b.minZ);
            const db = Math.abs(b.maxZ - rz);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) {
              rx = b.minX - radius;
              bestNx = -1;
              bestNz = 0;
            } else if (m === dr) {
              rx = b.maxX + radius;
              bestNx = 1;
              bestNz = 0;
            } else if (m === dt) {
              rz = b.minZ - radius;
              bestNx = 0;
              bestNz = -1;
            } else {
              rz = b.maxZ + radius;
              bestNx = 0;
              bestNz = 1;
            }
          }
        }
      }
    }
    return { x: rx, z: rz, hit, normalX: bestNx, normalZ: bestNz };
  }
}
