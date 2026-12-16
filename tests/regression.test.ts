import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { SpatialBoxGrid } from '../src/systems/spatial_grid';
import { stepVehicleDynamics, VEHICLE_HULLS } from '../src/systems/vehicle_physics';
import type { VehicleInstance } from '../src/world';
import {
  classifySurfaceMaterial,
  getTharDuneMask,
  sampleTerrainHeight,
  sampleTerrainSurface,
} from '../src/systems/terrain_system';
import { buildGisWaterBasin, sampleGerstnerWave } from '../src/systems/soorsagar_water';
import { WaterManager } from '../src/systems/water_manager';
import { CameraController } from '../src/systems/camera_controller';
import { NpcAiSystem } from '../src/systems/npc_ai';
import { WEATHER_LABELS } from '../src/marwari';
import {
  BIKANER_GIS_LANDMARKS,
  BIKANER_GIS_ROADS,
  distToGisRoads,
  isPointInGisPolygon,
  JUNAGARH_GIS_ORIGIN,
  projectLatLonToWorld,
  PUBLIC_PARK_RESERVOIR_POLYGON,
  SOORSAGAR_LAKE_POLYGON,
} from '../src/systems/bikaner_gis';
import { evaluateJunagarhFloorY } from '../src/systems/junagarh_math';
import { getLocalityName } from '../src/marwari';
import {
  clearSavedGame,
  createDefaultSaveState,
  loadGameState,
  sanitizeSaveState,
  saveGameState,
} from '../src/platform';
import {
  calculateIngredientOrderCost,
  calculateUpgradeCost,
  DIAMOND_EXCHANGE_VALUE,
  EconomySystem,
  sanitizeSnackPrice,
} from '../src/systems/economy';
import { GameEventBus } from '../src/systems/event_bus';
import { settingsForPreset } from '../src/systems/graphics_settings';
import { QuestSystem } from '../src/systems/quests';

test('EconomySystem validates NaN, Infinity, and negative bank transfers cleanly', () => {
  const bus = new GameEventBus();
  const econ = new EconomySystem(bus);
  const save = createDefaultSaveState();
  save.stats.money = 1200;
  save.stats.bankMoney = 500;

  assert.equal(econ.depositToBank(save, Number.NaN), false);
  assert.equal(econ.depositToBank(save, Number.POSITIVE_INFINITY), false);
  assert.equal(econ.depositToBank(save, -200), false);
  assert.equal(econ.depositToBank(save, 0), false);
  assert.equal(save.stats.money, 1200);
  assert.equal(save.stats.bankMoney, 500);

  assert.equal(econ.depositToBank(save, 400.9), true);
  assert.equal(save.stats.money, 800);
  assert.equal(save.stats.bankMoney, 900);

  assert.equal(econ.withdrawFromBank(save, Number.NaN), false);
  assert.equal(econ.withdrawFromBank(save, -50), false);
  assert.equal(econ.withdrawFromBank(save, 99999), true);
  assert.equal(save.stats.bankMoney, 0);
  assert.equal(save.stats.money, 1700);
});

test('Authoritative pricing rejects tampered quantities, negative costs, and maxed upgrades', () => {
  const save = createDefaultSaveState();
  const jobShop = save.shops.find((s) => s.id === 'job_bhanwar')!;
  const ownedShop = save.shops.find((s) => s.id === 'shop_kachori_1')!;
  ownedShop.owned = true;

  assert.equal(calculateIngredientOrderCost(ownedShop, 'dough', -5).valid, false);
  assert.equal(calculateIngredientOrderCost(ownedShop, 'dough', Number.NaN).valid, false);
  assert.equal(calculateIngredientOrderCost(ownedShop, 'dough', 1.5).valid, false);
  assert.equal(calculateIngredientOrderCost(ownedShop, 'dough', 1000).valid, false);

  const validOwned = calculateIngredientOrderCost(ownedShop, 'dough', 10);
  assert.equal(validOwned.valid, true);
  assert.equal(validOwned.cost > 0, true);

  const validJob = calculateIngredientOrderCost(jobShop, 'dough', 10);
  assert.equal(validJob.valid, true);
  assert.equal(validJob.cost, 0);

  assert.equal(calculateUpgradeCost(ownedShop, 'interiorLevel').cost, 2000);
  ownedShop.upgrades.interiorLevel = 3;
  assert.equal(calculateUpgradeCost(ownedShop, 'interiorLevel').valid, false);

  ownedShop.upgrades.cleanliness = 100;
  assert.equal(calculateUpgradeCost(ownedShop, 'cleanliness').valid, false);

  assert.equal(sanitizeSnackPrice(Number.NaN, 20), 20);
  assert.equal(sanitizeSnackPrice(-50, 20), 5);
  assert.equal(sanitizeSnackPrice(9999, 20), 200);
  assert.equal(sanitizeSnackPrice(28.4, 20), 28);
});

test('EconomySystem includes job stall salary in today totals and compounds daily snapshot cleanly', () => {
  const bus = new GameEventBus();
  const econ = new EconomySystem(bus);
  const save = createDefaultSaveState();
  save.stats.bankMoney = 1000;
  const job = save.shops.find((s) => s.id === 'job_bhanwar')!;
  job.dailyLedger.salaryEarned = 500;
  job.dailyLedger.completedOrders = 4;

  const totals = econ.getTodayTotals(save);
  assert.equal(totals.revenue, 500);
  assert.equal(totals.expenses, 0);

  const snap = econ.recordDailySnapshot(save, 50);
  assert.equal(snap.salary, 500);
  assert.equal(snap.orders, 4);
  assert.equal(save.stats.bankMoney, 1020);
});

test('Save/load round-trips via localStorage and sanitizes tampered save JSON safely', async () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };

  try {
    const save = createDefaultSaveState();
    save.stats.money = 3450;
    save.day = 4;
    await saveGameState(save);
    const loaded = await loadGameState();
    assert.ok(loaded);
    assert.equal(loaded.stats.money, 3450);
    assert.equal(loaded.day, 4);

    const poisoned = structuredClone(save) as unknown as Record<string, unknown>;
    (poisoned.stats as Record<string, unknown>).money = Number.NaN;
    (poisoned.stats as Record<string, unknown>).bankMoney = -9000;
    (poisoned.stats as Record<string, unknown>).name = 'रामेश्वर';
    ((poisoned.vehicles as Array<Record<string, unknown>>)[0]).fuel = 999;
    ((poisoned.shops as Array<Record<string, unknown>>)[0].prices as Record<string, unknown>).kachori = -99;
    (poisoned.pendingOrders as Array<Record<string, unknown>>) = [
      { id: 'bad', shopId: 'job_bhanwar', qty: -5, cost: -500, deliverAtMinutes: 0, label: 'x' },
    ];

    const sanitized = sanitizeSaveState(poisoned);
    assert.ok(sanitized);
    assert.equal(Number.isFinite(sanitized.stats.money), true);
    assert.equal(sanitized.stats.bankMoney, 0);
    assert.equal(/[\u0900-\u097F]/.test(sanitized.stats.name), false);
    assert.equal(sanitized.vehicles[0].fuel, 100);
    assert.equal(sanitized.shops[0].prices.kachori, 5);
    assert.equal(sanitized.pendingOrders.length, 0);

    await clearSavedGame();
    const afterClear = await loadGameState();
    assert.equal(afterClear, null);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('QuestSystem enforces real sequential steps and prevents order_delivered soft-lock after owner talk', () => {
  const bus = new GameEventBus();
  const save = createDefaultSaveState();
  new QuestSystem(bus, () => save, () => {});
  const daily = () => save.questState.quests.find((q) => q.id === 'q_daily_job')!;

  // Cannot skip owner conversation via direct delivery
  bus.emit('order_delivered', { shopId: 'job_bhanwar', customerId: 'c1', earned: 20 });
  assert.equal(daily().steps.find((s) => s.id === 's_deliver')!.completed, false);

  bus.emit('arrived_shop', { shopId: 'job_bhanwar', isJobStall: true });
  bus.emit('talked_owner', { employed: true });
  assert.equal(daily().steps.find((s) => s.id === 's_owner')!.completed, true);

  // Even if food was prepped & plated before order ack, delivering advances through s_deliver cleanly
  bus.emit('order_delivered', { shopId: 'job_bhanwar', customerId: 'c1', earned: 20 });
  assert.equal(daily().steps.find((s) => s.id === 's_order')!.completed, true);
  assert.equal(daily().steps.find((s) => s.id === 's_deliver')!.completed, true);

  // Customer payments progress s_payment and s_more (3 remaining orders)
  bus.emit('payment_received', { shopId: 'job_bhanwar', amount: 20, source: 'customer' });
  assert.equal(daily().steps.find((s) => s.id === 's_payment')!.completed, true);
  bus.emit('payment_received', { shopId: 'job_bhanwar', amount: 20, source: 'customer' });
  bus.emit('payment_received', { shopId: 'job_bhanwar', amount: 20, source: 'customer' });
  bus.emit('payment_received', { shopId: 'job_bhanwar', amount: 20, source: 'customer' });
  assert.equal(daily().steps.find((s) => s.id === 's_more')!.completed, true);

  bus.emit('shift_completed', { salary: 500, ordersDone: 4 });

  assert.equal(daily().completed, true);
});

test('Graphics presets and 2 km Bikaner locality lookup return valid expected metadata', () => {
  const low = settingsForPreset('low');
  const med = settingsForPreset('medium');
  assert.equal(low.shadows, 'off');
  assert.equal(low.effects, false);
  assert.equal(med.shadows, 'medium');
  assert.equal(med.effects, true);

  assert.equal(getLocalityName(0, 0), 'Kote Gate Chowk');
  assert.equal(getLocalityName(240, -180), 'Junagarh Qila Parisar');
});

test('Junagarh Fort multi-level floor & stair ramp evaluator and Blender GLB bundle are valid', () => {
  const ramps = [
    { minX: 177.8, maxX: 181.2, minZ: -266.8, maxZ: -260.2, yStart: 0.16, yEnd: 4.16, axis: 'z_neg' as const },
    { minX: 246.3, maxX: 249.7, minZ: -283.8, maxZ: -277.2, yStart: 4.16, yEnd: 8.16, axis: 'z_neg' as const },
  ];

  // Outside fort vs Ground Courtyard vs Open Sky Courtyards vs Upper Palace Floors
  assert.equal(evaluateJunagarhFloorY(0, 0, 0, ramps), 0);
  assert.equal(evaluateJunagarhFloorY(204, -252, 0.2, ramps), 0.14);
  // Holi Chowk center stays open-to-sky (no Level 2 slab over central marble courtyard!)
  assert.equal(evaluateJunagarhFloorY(204, -252, 8.16, ramps), 0.14);
  assert.ok(Math.abs(evaluateJunagarhFloorY(179.5, -263.5, 2.1, ramps) - 2.16) < 0.06);
  assert.equal(evaluateJunagarhFloorY(199, -285, 4.16, ramps), 4.16);
  assert.ok(Math.abs(evaluateJunagarhFloorY(248, -280.5, 6.2, ramps) - 6.16) < 0.06);
  // South Hawa Mahal Roof Promenade & Badal Mahal Wing on Level 2
  assert.equal(evaluateJunagarhFloorY(205, -220, 8.16, ramps), 8.16);
  assert.equal(evaluateJunagarhFloorY(254, -261, 8.16, ramps), 8.16);

  // Verify all 8 Blender-exported binary glTF (.glb) architectural & exhibit assets
  const expectedGlbs = [
    'suraj_pol_elephant.glb',
    'spiked_pol_door.glb',
    'jharokha_carved.glb',
    'chhatri_dome.glb',
    'cusped_arch_pillar.glb',
    'sandstone_stair_flight.glb',
    'ww1_biplane_exhibit.glb',
    'royal_swing_jhoola.glb',
  ];
  for (const name of expectedGlbs) {
    const p = resolve(process.cwd(), 'assets/models/junagarh', name);
    assert.equal(existsSync(p), true, `Missing GLB asset: ${name}`);
    const header = readFileSync(p).subarray(0, 4).toString('ascii');
    assert.equal(header, 'glTF', `Invalid glTF magic header in ${name}`);
  }
});

test('Bikaner GIS projection, Soorsagar OSM polygon, locality names, and city GLB landmarks validate', () => {
  // Exact anchor projection at Junagarh Fort (28.02222 N, 73.31800 E) -> (229, -247)
  const junaProj = projectLatLonToWorld(JUNAGARH_GIS_ORIGIN.lat, JUNAGARH_GIS_ORIGIN.lon);
  assert.equal(junaProj.x, 229);
  assert.equal(junaProj.z, -247);

  // Soorsagar Lake polygon centroid (459, -439) inside lake & Junagarh outside lake
  assert.equal(isPointInGisPolygon(459, -439, SOORSAGAR_LAKE_POLYGON), true);
  assert.equal(isPointInGisPolygon(229, -247, SOORSAGAR_LAKE_POLYGON), false);
  assert.equal(isPointInGisPolygon(852, 64, PUBLIC_PARK_RESERVOIR_POLYGON), true);

  // Road distance check cleanly identifies Soorsagar promenade
  assert.equal(distToGisRoads(386, -250, BIKANER_GIS_ROADS) < 1, true);
  assert.equal(BIKANER_GIS_LANDMARKS.length >= 12, true);

  // Locality mapping for newly added real Bikaner places
  assert.equal(getLocalityName(459, -439), 'Soorsagar Lake (Sur Sagar)');
  assert.equal(getLocalityName(606.5, -134.7), 'District Collectorate Parisar');
  assert.equal(getLocalityName(36.5, -902.7), 'Kuchilpura Mohalla');
  assert.equal(getLocalityName(858, -577), 'Hanuman Hatha, Bikaner');
  assert.equal(getLocalityName(858, -101), 'Rathkhana Colony');

  // Verify all 6 Blender-exported city landmark GLBs + 3 Indian SUV/pickup GLBs + hero player.glb exist with valid headers
  for (const rel of [
    'assets/models/player.glb',
    'assets/models/bikaner/fountain_circle.glb',
    'assets/models/bikaner/collectorate_portico.glb',
    'assets/models/bikaner/minerva_facade.glb',
    'assets/models/bikaner/soorsagar_ghat_pavilion.glb',
    'assets/models/bikaner/traffic_signal_gantry.glb',
    'assets/models/bikaner/bikaner_haveli_detailed.glb',
    'assets/models/vehicles/fortuner.glb',
    'assets/models/vehicles/thar_og.glb',
    'assets/models/vehicles/bolero_camper.glb',
  ]) {
    const p = resolve(process.cwd(), rel);
    assert.equal(existsSync(p), true, `Missing GLB: ${rel}`);
    const raw = readFileSync(p);
    assert.equal(raw.subarray(0, 4).toString('ascii'), 'glTF', `Bad header: ${rel}`);
    if (rel === 'assets/models/player.glb') {
      const jsonLen = raw.readUInt32LE(12);
      const gltfJson = JSON.parse(raw.subarray(20, 20 + jsonLen).toString('utf8')) as {
        materials?: Array<{ normalTexture?: unknown }>;
        images?: Array<unknown>;
      };
      assert.equal((gltfJson.images ?? []).length >= 5, true, 'Expected packed PNG textures in hero player.glb');
      assert.equal(
        (gltfJson.materials ?? []).some((m) => Boolean(m.normalTexture)),
        false,
        'player.glb must not emit broken normalTexture'
      );
    }
  }
});

function makeMockObj3D() {
  return {
    rotation: { x: 0, y: 0, z: 0, order: 'XYZ' },
    position: {
      x: 0,
      y: 0,
      z: 0,
      set(x: number, y: number, z: number) {
        this.x = x;
        this.y = y;
        this.z = z;
      },
    },
  } as unknown as THREE.Group;
}

test('Vehicle dynamics: acceleration, progressive brake/reverse, handbrake, wall slide & non-sinking suspension', () => {
  const wFront = makeMockObj3D();
  const wRear = makeMockObj3D();
  const root = makeMockObj3D();
  const v: VehicleInstance = {
    data: {
      id: 'veh_fortuner',
      name: 'Toyota Fortuner 4x4 Legender',
      type: 'fortuner' as const,
      price: 85000,
      owned: true,
      x: 0,
      z: 0,
      rotY: 0,
      fuel: 100,
      maxSpeed: 48,
      accel: 29,
      health: 100,
    },
    root,
    wheels: [wFront, wRear],
    frontWheels: [wFront],
    steerPivot: null,
    speed: 0,
    steerAngle: 0,
    wheelSpinSign: 1,
  };

  const openResolve = (nx: number, nz: number) => ({ x: nx, z: nz });
  const clamp = (x: number, z: number, maxR = 1990) => {
    const d = Math.hypot(x, z);
    return d <= maxR ? { x, z, clamped: false } : { x: (x / d) * maxR, z: (z / d) * maxR, clamped: true };
  };

  // 1. Accelerate forward smoothly with left steer on an elevated 4.16m terrace
  for (let i = 0; i < 40; i++) {
    stepVehicleDynamics(v, 1, 0.7, false, 0.02, openResolve, clamp, { groundY: 4.16 });
  }
  assert.ok(v.speed > 12, `Expected Fortuner speed > 12 m/s, got ${v.speed}`);
  assert.ok(v.root.position.y >= 4.14, `Vehicle sank below 4.16m groundY: ${v.root.position.y}`);
  assert.ok(wFront.rotation.y > 0.1, 'Front wheel should visibly steer left');
  assert.ok(wFront.rotation.x > 0, 'Wheels should roll forward along +Z');

  // 2. Foot brake slows to zero before engaging reverse gear
  let passedThroughBrake = false;
  for (let i = 0; i < 60; i++) {
    stepVehicleDynamics(v, -1, 0, false, 0.02, openResolve, clamp, { groundY: 4.16 });
    if (v.speed >= 0 && v.speed < 2) passedThroughBrake = true;
  }
  assert.equal(passedThroughBrake, true);
  assert.ok(v.speed < 0 && v.speed >= -VEHICLE_HULLS.fortuner.maxReverse, `Unexpected reverse speed: ${v.speed}`);

  // 3. Handbrake stops forward motion cleanly instead of oscillating
  v.speed = 18;
  for (let i = 0; i < 120; i++) {
    stepVehicleDynamics(v, 0, 0.5, false, 0.02, openResolve, clamp, { handbrake: true, groundY: 0 });
  }
  assert.equal(v.speed, 0);

  // 4. Diagonal impact against wall slides tangentially and reports impact without pinball sign flip
  v.speed = 14;
  v.data.rotY = Math.PI * 0.25; // heading toward +X, +Z
  v.root.position.set(8.5, 0, 0);
  let impacts = 0;
  const grid = new SpatialBoxGrid(16);
  grid.rebuild([{ minX: 10, maxX: 14, minZ: -20, maxZ: 20 }]);
  for (let i = 0; i < 25; i++) {
    stepVehicleDynamics(
      v,
      1,
      0,
      false,
      0.02,
      (nx, nz, r, py) => grid.resolveCircle(nx, nz, r, py ?? 0),
      clamp,
      {
        onImpact: () => {
          impacts += 1;
        },
      }
    );
  }
  assert.ok(impacts >= 1, 'Expected impact callback on high-speed wall hit');
  assert.ok(v.speed >= 0, `Expected forward tangent slide, not negative bounce: ${v.speed}`);
  assert.ok(v.root.position.x <= 10 - VEHICLE_HULLS.fortuner.radius + 0.05, 'Vehicle clipped inside wall AABB');
});

test('SpatialBoxGrid height filtering, Kote Gate lane clearance, save health clamp, and UI/GLB integrity', () => {
  const grid = new SpatialBoxGrid(16);
  grid.rebuild([
    { minX: -6.3, maxX: -2.7, minZ: -2.1, maxZ: 2.1, minY: 0, maxY: 8 }, // Left Kote Gate pier
    { minX: 2.7, maxX: 6.3, minZ: -2.1, maxZ: 2.1, minY: 0, maxY: 8 }, // Right Kote Gate pier
    { minX: 50, maxX: 55, minZ: 50, maxZ: 55, minY: 4.0, maxY: 8.0 }, // Upper balcony collider
    { minX: 26.6, maxX: 27.4, minZ: 24.6, maxZ: 25.4 }, // Moved plaza tree [27, 25]
  ]);

  // Central NS traffic lanes ±1.55 with 1.04m wide SUVs remain clear of both Kote Gate piers (±2.7)
  const lanePos = grid.resolveCircle(1.55, 0, 1.04, 0);
  assert.equal(lanePos.hit, false);
  const laneNeg = grid.resolveCircle(-1.55, 0, 1.04, 0);
  assert.equal(laneNeg.hit, false);

  // Ground pedestrians ignore upper-floor balcony colliders (minY = 4.0 > 1.8)
  assert.equal(grid.hitsPoint(52, 52, 0.5, 1.8), false);
  assert.equal(grid.hitsPoint(-4.5, 0, 0.4, 1.8), true);

  // Moved tree at [27, 25] leaves parked Fortuner (18.5, 28.5) completely unobstructed
  const fortunerRes = grid.resolveCircle(18.5, 28.5, VEHICLE_HULLS.fortuner.radius, 0);
  assert.equal(fortunerRes.hit, false);

  // sanitizeSaveState clamps vehicle health and keeps valid damage state
  const def = createDefaultSaveState();
  const f = def.vehicles.find((vh) => vh.id === 'veh_fortuner')!;
  f.health = 62;
  const clean = sanitizeSaveState(def)!;
  assert.equal(clean.vehicles.find((vh) => vh.id === 'veh_fortuner')!.health, 62);
  (clean.vehicles[0] as { health?: number }).health = -999;
  const reClean = sanitizeSaveState(clean)!;
  assert.equal(reClean.vehicles[0].health, 0);

  // Verify index.html has no duplicate #game-canvas block, has brand logo, and has handbrake + touch pads
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(html.match(/#game-canvas\s*\{/g)?.length ?? 0, 1, 'Expected single deduplicated #game-canvas CSS rule');
  assert.equal(existsSync(resolve(process.cwd(), 'assets/branding/bhujiya-world-logo.jpg')), true, 'Missing game brand logo asset');
  assert.equal(html.includes('assets/branding/bhujiya-world-logo.jpg'), true, 'index.html should reference game brand logo');
  for (const id of ['tc-joystick', 'tc-interact', 'tc-gas', 'tc-brake', 'tc-handbrake', 'tc-exit']) {
    assert.equal(html.includes(`id="${id}"`), true, `Missing touch control button: ${id}`);
  }

  // Verify all 6 drivable vehicle GLBs parse cleanly with expected wheel pivots
  for (const [rel, expectedWheel] of [
    ['assets/models/scooter.glb', 'WheelFrontPivot'],
    ['assets/models/auto_rickshaw.glb', 'WheelFrontPivot'],
    ['assets/models/sedan.glb', 'WheelFLPivot'],
    ['assets/models/vehicles/fortuner.glb', 'WheelFLPivot'],
    ['assets/models/vehicles/thar_og.glb', 'WheelFLPivot'],
    ['assets/models/vehicles/bolero_camper.glb', 'WheelFLPivot'],
  ] as const) {
    const raw = readFileSync(resolve(process.cwd(), rel));
    const jsonLen = raw.readUInt32LE(12);
    const gltf = JSON.parse(raw.subarray(20, 20 + jsonLen).toString('utf8')) as { nodes?: Array<{ name?: string }> };
    assert.equal(
      (gltf.nodes ?? []).some((n) => n.name === expectedWheel),
      true,
      `Missing wheel pivot ${expectedWheel} in ${rel}`
    );
  }
});

test('BikanerTerrainSystem preserves city/roads/lakes flat while sculpting outer Thar dunes & normals', () => {
  // Paved city plateau & main highways remain strictly flush (0.012m)
  assert.equal(getTharDuneMask(0, 0), 0);
  assert.equal(sampleTerrainHeight(0, 0), 0.012);
  assert.equal(sampleTerrainHeight(120, -161), 0.012);
  assert.equal(classifySurfaceMaterial(0, -161, 0), 'asphalt');
  assert.equal(classifySurfaceMaterial(240, -210, 0), 'sandstone');
  assert.equal(classifySurfaceMaterial(240, -210, 4.1), 'wood_tile');

  // Soorsagar Lake bed cleanly excavated (-3.4m)
  assert.equal(sampleTerrainHeight(459, -439), -3.4);

  // Outer Thar Desert perimeter raises undulating sand dunes with valid surface normals
  let maxDune = 0;
  for (let x = 2050; x <= 2350; x += 40) {
    const h = sampleTerrainHeight(x, 420);
    if (h > maxDune) maxDune = h;
  }
  assert.ok(maxDune > 1.0, `Expected rising Thar Desert dunes beyond 2km ring road, got max ${maxDune}`);
  const desertSample = sampleTerrainSurface(2160, 420, maxDune);
  assert.equal(desertSample.surface, 'desert_sand');
  assert.ok(desertSample.normalY > 0.7 && desertSample.normalY <= 1.0001);
});

test('WaterManager 4-point Archimedes buoyancy & Gerstner waves keep craft afloat without sinking', () => {
  const matStone = new THREE.MeshBasicMaterial();
  const soorsagar = buildGisWaterBasin(
    'soorsagar_lake',
    SOORSAGAR_LAKE_POLYGON,
    matStone,
    matStone,
    matStone,
    false
  );
  const wm = new WaterManager();
  wm.registerLakes([soorsagar]);
  const craft = wm.addRowboat('test_boat', 459, -439, 0.3);

  for (let i = 0; i < 60; i++) {
    wm.stepBuoyancy(0.02, i * 0.02, 1.5);
  }
  const wave = sampleGerstnerWave(459, -439, 1.2, 1.5);
  assert.ok(Math.abs(wave.height) > 0, 'Expected active Gerstner wave height');
  assert.ok(craft.y > -0.6 && craft.y < 0.2, `Expected buoyant craft afloat near -0.22, got ${craft.y}`);
  assert.ok(wm.getCameraSubmergence(new THREE.Vector3(459, -1.1, -439), 1.2, 1.5) > 0.6);
  assert.equal(wm.getCameraSubmergence(new THREE.Vector3(459, 1.8, -439), 1.2, 1.5), 0);
});

test('CameraController handles obstacle push-in, damped recovery, invertY sensitivity, and trauma decay', () => {
  const cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2000);
  const ctrl = new CameraController(cam);
  ctrl.setSettings({ sensitivity: 1.5, invertY: true, baseFov: 60, dynamicFov: true });

  const startPitch = ctrl.pitch;
  ctrl.rotateInput(0, 20, false);
  assert.ok(ctrl.pitch < startPitch, 'invertY should tilt pitch opposite positive deltaY');

  // Push camera inward sharply when an obstacle blocks at 1.6m
  const p = new THREE.Vector3(0, 0, 22);
  ctrl.update({
    dt: 0.02,
    playerPos: p,
    playerVelX: 0,
    playerVelZ: 0,
    isFirstPerson: false,
    isCrouching: false,
    isSprinting: false,
    inShop: false,
    vehicleSpeed: 0,
    vehicleMaxSpeed: 30,
    inVehicle: false,
    castRapierDistance: () => 1.6,
  });
  const obstructedDist = cam.position.distanceTo(new THREE.Vector3(0, 1.58, 22));
  assert.ok(obstructedDist < 2.6, `Expected camera push-in < 2.6m, got ${obstructedDist}`);

  // Recover smoothly outward once obstruction leaves
  for (let i = 0; i < 45; i++) {
    ctrl.update({
      dt: 0.02,
      playerPos: p,
      playerVelX: 0,
      playerVelZ: 0,
      isFirstPerson: false,
      isCrouching: false,
      isSprinting: false,
      inShop: false,
      vehicleSpeed: 0,
      vehicleMaxSpeed: 30,
      inVehicle: false,
      castRapierDistance: () => 12,
    });
  }
  const recoveredDist = cam.position.distanceTo(new THREE.Vector3(0, 1.58, 22));
  assert.ok(recoveredDist > 4.2, `Expected damped recovery > 4.2m, got ${recoveredDist}`);

  ctrl.addTrauma(0.9);
  assert.ok(ctrl.getTrauma() > 0.8);
  for (let i = 0; i < 30; i++) {
    ctrl.update({
      dt: 0.02,
      playerPos: p,
      playerVelX: 0,
      playerVelZ: 0,
      isFirstPerson: false,
      isCrouching: false,
      isSprinting: false,
      inShop: false,
      vehicleSpeed: 0,
      vehicleMaxSpeed: 30,
      inVehicle: false,
    });
  }
  assert.equal(ctrl.getTrauma(), 0);
});

test('NpcAiSystem Yuka FSM transitions, AI LOD tiers, weather shelter, and Recast/Detour C++ WASM init', async () => {
  const ai = new NpcAiSystem();
  const walkBrain = ai.registerNpc('npc_0', 'pedestrian', new THREE.Vector3(2, 0, 10), new THREE.Vector3(20, 0, 10), 1.5);
  const secBrain = ai.registerNpc('npc_sec', 'security', new THREE.Vector3(10, 0, 10), new THREE.Vector3(18, 0, 12), 1.5);

  const okWasm = await ai.initRecastNavigation([
    { minX: -6, maxX: -2, minZ: -2, maxZ: 2 },
    { minX: 12, maxX: 18, minZ: -12, maxZ: -6 },
  ]);
  assert.equal(okWasm, true, 'Expected C++ Recast/Detour WASM NavMesh & Crowd to initialize');
  assert.equal(ai.isRecastWasmReady(), true);

  // Clear day stroll vs security patrol
  ai.step(
    {
      dt: 0.02,
      hourOfDay: 11,
      weather: 'clear',
      playerPos: new THREE.Vector3(0, 0, 0),
      hornPos: null,
      colliders: [],
    },
    () => false
  );
  assert.equal(walkBrain.mode, 'stroll');
  assert.equal(secBrain.mode, 'patrol');

  // Thunderstorm causes regular pedestrian to run for covered shelter while security stays on duty
  assert.ok(WEATHER_LABELS.thunderstorm.length > 0);
  ai.step(
    {
      dt: 0.02,
      hourOfDay: 16,
      weather: 'thunderstorm',
      playerPos: new THREE.Vector3(0, 0, 0),
      hornPos: null,
      colliders: [],
    },
    () => false
  );
  assert.equal(walkBrain.mode, 'shelter');
  assert.equal(walkBrain.desiredAnim, 'run');
  assert.equal(secBrain.mode, 'patrol');

  // Horn triggers panic flee mode with cooldown hysteresis
  ai.step(
    {
      dt: 0.02,
      hourOfDay: 16,
      weather: 'clear',
      playerPos: new THREE.Vector3(0, 0, 0),
      hornPos: new THREE.Vector3(walkBrain.worldPos.x + 1, 0, walkBrain.worldPos.z),
      colliders: [],
    },
    () => false
  );
  assert.equal(walkBrain.mode, 'flee');
  assert.equal(ai.computeLodTier(20 * 20), 'full');
  assert.equal(ai.computeLodTier(60 * 60), 'medium');
  assert.equal(ai.computeLodTier(120 * 120), 'low');
  assert.equal(ai.computeLodTier(200 * 200), 'culled');

  // Camera sensitivity & FOV sanitization persistence check
  const tampered = createDefaultSaveState();
  tampered.graphicsSettings.cameraSensitivity = 99;
  tampered.graphicsSettings.cameraFov = 12;
  const clean = sanitizeSaveState(tampered)!;
  assert.equal(clean.graphicsSettings.cameraSensitivity, 2.5);
  assert.equal(clean.graphicsSettings.cameraFov, 48);
});

test('GTA HUD, Diamond Economy Exchange, Smartphone Drawer & Mobile Landscape Touch IDs exist cleanly', () => {
  const bus = new GameEventBus();
  const econ = new EconomySystem(bus);
  const save = createDefaultSaveState();
  assert.equal(save.stats.diamonds, 10);
  assert.equal(save.stats.customersServed, 0);

  // Reject invalid diamond exchanges
  assert.equal(econ.exchangeDiamonds(save, 0), false);
  assert.equal(econ.exchangeDiamonds(save, -2), false);
  assert.equal(econ.exchangeDiamonds(save, 1.5), false);
  assert.equal(econ.exchangeDiamonds(save, Number.NaN), false);
  assert.equal(econ.exchangeDiamonds(save, 999), false);
  assert.equal(save.stats.diamonds, 10);

  // Valid exchange adds exact capital
  assert.equal(econ.exchangeDiamonds(save, 2), true);
  assert.equal(save.stats.diamonds, 8);
  assert.equal(save.stats.money, 2 * DIAMOND_EXCHANGE_VALUE);

  // Completing a quest grants +5 Diamonds cleanly
  new QuestSystem(bus, () => save, () => {});
  bus.emit('drank_water', { thirst: 100 });
  bus.emit('exercised', { strength: 52 });
  bus.emit('exercised', { strength: 54 });
  assert.equal(save.stats.diamonds, 13);

  // Sanitize tampered negative diamonds/customersServed
  const rawPoison = structuredClone(save) as unknown as Record<string, unknown>;
  (rawPoison.stats as Record<string, unknown>).diamonds = -50;
  (rawPoison.stats as Record<string, unknown>).customersServed = Number.NaN;
  const sanitized = sanitizeSaveState(rawPoison)!;
  assert.equal(sanitized.stats.diamonds, 0);
  assert.equal(sanitized.stats.customersServed, 0);

  // Verify index.html contains every redesigned GTA HUD, Smartphone & Mobile Touch DOM anchor
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
  const requiredIds = [
    'hud-top-bar',
    'hud-top-left',
    'hud-money',
    'hud-diamonds',
    'hud-customers',
    'hud-weather-ico',
    'btn-phone',
    'btn-settings',
    'btn-pause',
    'btn-exit-game',
    'btn-map',
    'btn-cam',
    'btn-save',
    'btn-journal',
    'quest-tracker',
    'minimap-canvas',
    'tri-health',
    'tri-stamina',
    'tri-mood',
    'hud-bottom-right',
    'gta-phone-drawer',
    'portrait-rotate-hint',
    'tc-joystick',
    'tc-punch',
    'tc-vehicle',
    'tc-crouch',
    'tc-jump',
    'tc-interact',
    'tc-gas',
    'tc-brake',
  ];
  for (const id of requiredIds) {
    assert.ok(html.includes(`id="${id}"`), `Expected index.html to define element #${id}`);
  }
});
