import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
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
