import { DailyLedger, IngredientInventory, SaveState, ShopData } from './types';
import { SNACK_BASE_PRICES } from './marwari';
import { createDefaultGraphicsSettings } from './systems/graphics_settings';
import { createDefaultQuestSaveState } from './systems/quests';

const SAVE_KEY = 'bikaneri_dhandha_save_v1';
const memoryFallback = new Map<string, string>();

export function createEmptyLedger(): DailyLedger {
  return {
    completedOrders: 0,
    incorrectOrders: 0,
    missedOrders: 0,
    satisfactionSum: 0,
    satisfactionCount: 0,
    revenue: 0,
    ingredientCost: 0,
    wastedCost: 0,
    electricityCost: 0,
    maintenanceCost: 0,
    rentCost: 0,
    staffCost: 0,
    refunds: 0,
    salaryEarned: 0,
  };
}

export function createStarterIngredients(fill: number): IngredientInventory {
  return {
    dough: fill,
    filling: fill,
    milk: fill,
    water: fill * 2,
    tea_leaves: fill,
    sugar: fill,
    bhujia_stock: Math.max(4, Math.floor(fill * 0.7)),
    packet: Math.max(4, Math.floor(fill * 0.7)),
    batter: Math.max(4, Math.floor(fill * 0.7)),
  };
}

export function createDefaultSaveState(): SaveState {
  const mkStock = (fill: number) => ({
    kachori: fill,
    samosa: fill,
    bhujia: fill,
    mirchi_bada: fill,
    jalebi: fill,
    chai: fill * 2,
  });

  const shops: ShopData[] = [
    {
      id: 'job_bhanwar',
      name: 'Bhanwarji Ka Kachori Thela',
      businessType: 'Street Nashta Stall',
      locality: 'Kote Gate Chowk',
      price: 0,
      x: -11,
      z: 11,
      rotY: 0,
      avgCustomerFlow: 14,
      upgradePotential: 'Job Spot (Full Day: ₹500)',
      owned: false,
      discovered: true,
      isJobStall: true,
      reputation: 72,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 0,
      electricityPerDay: 60,
      equipmentHealth: 95,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(14),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 75 },
      staff: [],
    },
    {
      id: 'shop_kachori_1',
      name: 'Chhoti Kachori Dukaan',
      businessType: 'Nashta & Kachori',
      locality: 'Kote Gate Bazaar',
      price: 5000,
      x: 15,
      z: 14,
      rotY: -Math.PI * 0.5,
      avgCustomerFlow: 16,
      upgradePotential: 'Medium — 3 Level Upgrade',
      owned: false,
      discovered: true,
      reputation: 20,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 120,
      electricityPerDay: 80,
      equipmentHealth: 100,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(8),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 80 },
      staff: [
        { id: 'emp_1', name: 'Mahesh Kumawat', role: 'cook', dailyWage: 250, efficiency: 1.25, hired: false },
        { id: 'emp_2', name: 'Sunil Rathore', role: 'server', dailyWage: 200, efficiency: 1.2, hired: false },
      ],
    },
    {
      id: 'shop_samosa_2',
      name: 'Samosa Corner',
      businessType: 'Samosa & Mirchi Bada',
      locality: 'Mukhya Bazaar',
      price: 10000,
      x: -22,
      z: -18,
      rotY: 0,
      avgCustomerFlow: 22,
      upgradePotential: 'High — Fast Footfall',
      owned: false,
      discovered: false,
      reputation: 25,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 180,
      electricityPerDay: 100,
      equipmentHealth: 100,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(10),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 80 },
      staff: [
        { id: 'emp_3', name: 'Gopal Sharma', role: 'cook', dailyWage: 300, efficiency: 1.3, hired: false },
      ],
    },
    {
      id: 'shop_bhujia_3',
      name: 'Bikaneri Bhujia Bhandar',
      businessType: 'Namkeen & Bhujia',
      locality: 'Mukhya Bazaar',
      price: 15000,
      x: 24,
      z: -18,
      rotY: Math.PI,
      avgCustomerFlow: 26,
      upgradePotential: 'High — Tourist Crowd',
      owned: false,
      discovered: false,
      reputation: 30,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 240,
      electricityPerDay: 120,
      equipmentHealth: 100,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(12),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 85 },
      staff: [
        { id: 'emp_4', name: 'Raju Solanki', role: 'server', dailyWage: 260, efficiency: 1.25, hired: false },
      ],
    },
    {
      id: 'shop_chai_4',
      name: 'Kesariya Chai Thadi',
      businessType: 'Chai & Nashta',
      locality: 'Station Road',
      price: 20000,
      x: -44,
      z: 12,
      rotY: Math.PI * 0.5,
      avgCustomerFlow: 32,
      upgradePotential: 'Solid — Late Night Rush',
      owned: false,
      discovered: false,
      reputation: 35,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 280,
      electricityPerDay: 140,
      equipmentHealth: 100,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(14),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 80 },
      staff: [
        { id: 'emp_5', name: 'Kishan Mali', role: 'server', dailyWage: 280, efficiency: 1.3, hired: false },
      ],
    },
    {
      id: 'shop_sweet_5',
      name: 'Marwari Mithai Mahal',
      businessType: 'Mithai & Jalebi',
      locality: 'Mithai Mandi',
      price: 25000,
      x: 42,
      z: 14,
      rotY: -Math.PI * 0.5,
      avgCustomerFlow: 35,
      upgradePotential: 'Top — Festival Bonus',
      owned: false,
      discovered: false,
      reputation: 40,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 320,
      electricityPerDay: 160,
      equipmentHealth: 100,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(16),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 88 },
      staff: [
        { id: 'emp_6', name: 'Naresh Halwai', role: 'cook', dailyWage: 350, efficiency: 1.4, hired: false },
      ],
    },
    {
      id: 'shop_rest_6',
      name: 'Rajasthani Bhojnalaya',
      businessType: 'Family Restaurant',
      locality: 'Station Road',
      price: 50000,
      x: -48,
      z: -38,
      rotY: 0,
      avgCustomerFlow: 44,
      upgradePotential: 'Big Business — Thali & Nashta',
      owned: false,
      discovered: false,
      reputation: 45,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 500,
      electricityPerDay: 220,
      equipmentHealth: 100,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(20),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 90 },
      staff: [
        { id: 'emp_7', name: 'Vishnu Maharaj', role: 'cook', dailyWage: 400, efficiency: 1.45, hired: false },
      ],
    },
    {
      id: 'shop_rest_7',
      name: 'Shahi Bikaner Restaurant',
      businessType: 'Grand Heritage Dining',
      locality: 'Junagarh Road',
      price: 100000,
      x: 46,
      z: -38,
      rotY: Math.PI,
      avgCustomerFlow: 58,
      upgradePotential: 'Top Empire — Heavy Profit',
      owned: false,
      discovered: false,
      reputation: 55,
      dailyRevenue: 0,
      dailyExpenses: 0,
      totalRevenue: 0,
      rentPerDay: 850,
      electricityPerDay: 320,
      equipmentHealth: 100,
      prices: { ...SNACK_BASE_PRICES },
      stock: mkStock(0),
      ingredients: createStarterIngredients(25),
      trayItems: [],
      dailyLedger: createEmptyLedger(),
      upgrades: { interiorLevel: 1, equipmentLevel: 1, marketingLevel: 1, cleanliness: 92 },
      staff: [
        { id: 'emp_8', name: 'Bhupendra Chef', role: 'cook', dailyWage: 500, efficiency: 1.5, hired: false },
      ],
    },
  ];

  return {
    schemaVersion: 2,
    day: 1,
    timeOfDayMinutes: 480, // 08:00 AM
    weather: 'clear',
    chapterIndex: 0,
    cameraMode: 'third',
    playerPos: { x: 0, y: 0, z: 22, rotY: 0 },
    stats: {
      name: 'Ramesh Bissa',
      profession: 'Kaam Khoji',
      money: 0,
      bankMoney: 0,
      dailySalary: 500,
      level: 1,
      xp: 0,
      reputation: 0,
      health: 100,
      strength: 50,
      stamina: 100,
      hunger: 100,
      thirst: 100,
      energy: 100,
      mood: 85,
      shirtColor: '#dca95c',
      hasTurban: false,
      turbanColor: '#d93d1f',
    },
    job: {
      employed: false,
      shiftActive: false,
      phase: 'not_started',
      morningCleaned: false,
      morningStockChecked: false,
      closingCleaned: false,
      shiftTargetOrders: 4,
      shiftOrdersDone: 0,
      shiftWrongOrders: 0,
      shiftSatisfactionSum: 0,
      shiftSatisfactionCount: 0,
      daysWorked: 0,
    },
    audioSettings: {
      muted: false,
      voiceVolume: 0.9,
      sfxVolume: 0.55,
      bgmVolume: 0.2,
    },
    graphicsSettings: createDefaultGraphicsSettings(),
    questState: createDefaultQuestSaveState(),
    dailyHistory: [],
    shops,
    competitors: [
      { id: 'comp_1', name: 'Shankarlal Kachori Wala', locality: 'Kote Gate', x: -16, z: -14, rotY: 0, reputation: 48, customerActivity: 65, basePriceFactor: 1.0, dailyRevenue: 1400 },
      { id: 'comp_2', name: 'Hanuman Samosa Kendra', locality: 'Mukhya Bazaar', x: 12, z: -38, rotY: 0, reputation: 54, customerActivity: 72, basePriceFactor: 0.95, dailyRevenue: 2100 },
      { id: 'comp_3', name: 'Laxmi Bhujia Ghar', locality: 'Station Road', x: -42, z: -12, rotY: Math.PI * 0.5, reputation: 62, customerActivity: 78, basePriceFactor: 1.1, dailyRevenue: 3200 },
      { id: 'comp_4', name: 'Jodhpuriya Sweets', locality: 'Mithai Mandi', x: 42, z: -12, rotY: -Math.PI * 0.5, reputation: 68, customerActivity: 80, basePriceFactor: 1.15, dailyRevenue: 4100 },
    ],
    houses: [
      { id: 'house_1', name: 'Simple Room (Residential Colony)', locality: 'Residential Colony', price: 12000, x: -24, z: 54, owned: false, decorLevel: 1 },
      { id: 'house_2', name: 'Bikaneri Haveli Nivas', locality: 'Residential Colony', price: 45000, x: 24, z: 54, owned: false, decorLevel: 1 },
    ],
    vehicles: [
      { id: 'veh_rental_scooter', name: 'Mohalla Scooter (Rental)', type: 'scooter', price: 0, owned: true, isRental: true, x: 5.6, z: 18.5, rotY: Math.PI, fuel: 100, maxSpeed: 21, accel: 16 },
      { id: 'veh_scooter', name: 'Chetak Scooter', type: 'scooter', price: 3500, owned: false, x: -34, z: 16, rotY: Math.PI * 0.5, fuel: 100, maxSpeed: 25, accel: 19 },
      { id: 'veh_auto', name: 'Bikaneri Auto Rickshaw', type: 'auto', price: 12000, owned: false, x: -34, z: 4, rotY: Math.PI * 0.5, fuel: 100, maxSpeed: 28, accel: 18 },
      { id: 'veh_sedan', name: 'Rajasthani Sedan Car', type: 'sedan', price: 35000, owned: false, x: 34, z: 24, rotY: -Math.PI * 0.5, fuel: 100, maxSpeed: 38, accel: 22 },
    ],
    pendingOrders: [],
    navTarget: { label: 'Bhanwarji Ka Kachori Thela', x: -11, z: 11 },
  };
}

export async function saveGameState(state: SaveState): Promise<void> {
  const payload = structuredClone(state);
  try {
    if (window.pillowfort?.storage) {
      await window.pillowfort.storage.set(SAVE_KEY, payload);
      return;
    }
  } catch {
    // Fallback below
  }
  const serialized = JSON.stringify(payload);
  memoryFallback.set(SAVE_KEY, serialized);
  try {
    window.localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // Sandboxed iframe ignores direct localStorage safely
  }
}

export async function loadGameState(): Promise<SaveState | null> {
  let raw: unknown = null;
  try {
    if (window.pillowfort?.storage) {
      raw = await Promise.race([
        window.pillowfort.storage.get(SAVE_KEY, null),
        new Promise((res) => setTimeout(() => res(null), 600)),
      ]);
    }
  } catch {
    raw = null;
  }

  if (!raw) {
    try {
      const str = window.localStorage.getItem(SAVE_KEY) ?? memoryFallback.get(SAVE_KEY);
      if (str) raw = JSON.parse(str);
    } catch {
      const str = memoryFallback.get(SAVE_KEY);
      if (str) raw = JSON.parse(str);
    }
  }

  if (!raw || typeof raw !== 'object') return null;
  const def = createDefaultSaveState();
  const r = raw as Partial<SaveState>;
  const pos = r.playerPos && typeof r.playerPos === 'object' ? r.playerPos : def.playerPos;

  // Merge shops defensively & migrate any older Devanagari labels cleanly to Hinglish
  const hasDevanagari = (v?: string) => Boolean(v && /[\u0900-\u097F]/.test(v));
  const mergedShops = def.shops.map((defShop, idx) => {
    const savedShop = Array.isArray(r.shops) ? r.shops[idx] : undefined;
    if (!savedShop) return defShop;
    const savedStaff =
      Array.isArray(savedShop.staff) && savedShop.staff.length > 0
        ? savedShop.staff.map((st, sIdx) => ({
            ...(defShop.staff[sIdx] || st),
            ...st,
            name: defShop.staff[sIdx]?.name ?? st.name,
          }))
        : defShop.staff;
    return {
      ...defShop,
      ...savedShop,
      name: defShop.name,
      businessType: defShop.businessType,
      locality: defShop.locality,
      upgradePotential: defShop.upgradePotential,
      x: defShop.x,
      z: defShop.z,
      rotY: defShop.rotY,
      ingredients: { ...defShop.ingredients, ...(savedShop.ingredients || {}) },
      trayItems: Array.isArray(savedShop.trayItems) ? savedShop.trayItems : [],
      dailyLedger: { ...defShop.dailyLedger, ...(savedShop.dailyLedger || {}) },
      upgrades: { ...defShop.upgrades, ...(savedShop.upgrades || {}) },
      prices: { ...defShop.prices, ...(savedShop.prices || {}) },
      stock: { ...defShop.stock, ...(savedShop.stock || {}) },
      staff: savedStaff,
    };
  });

  const mergedStats = { ...def.stats, ...(r.stats || {}) };
  if (hasDevanagari(mergedStats.name)) mergedStats.name = def.stats.name;
  if (hasDevanagari(mergedStats.profession)) {
    const ownCnt = mergedShops.filter((s) => s.owned).length;
    mergedStats.profession = ownCnt > 1 ? 'Bikaneri Vyapar Seth' : ownCnt === 1 ? 'Dukaan Malik' : r.job?.employed ? 'Thela Sahayak (Bhanwarji)' : def.stats.profession;
  }

  return {
    ...def,
    ...r,
    schemaVersion: 2,
    day: Number.isFinite(r.day) ? (r.day as number) : def.day,
    timeOfDayMinutes: Number.isFinite(r.timeOfDayMinutes) ? (r.timeOfDayMinutes as number) : def.timeOfDayMinutes,
    chapterIndex: Number.isFinite(r.chapterIndex) ? (r.chapterIndex as number) : def.chapterIndex,
    cameraMode: r.cameraMode === 'first' ? 'first' : 'third',
    playerPos: {
      x: Number.isFinite(pos.x) ? pos.x : def.playerPos.x,
      y: Number.isFinite(pos.y) ? pos.y : def.playerPos.y,
      z: Number.isFinite(pos.z) ? pos.z : def.playerPos.z,
      rotY: Number.isFinite(pos.rotY) ? pos.rotY : def.playerPos.rotY,
    },
    stats: mergedStats,
    job: { ...def.job, ...(r.job || {}) },
    audioSettings: { ...def.audioSettings, ...(r.audioSettings || {}) },
    graphicsSettings: { ...def.graphicsSettings, ...(r.graphicsSettings || {}) },
    questState:
      r.questState && Array.isArray(r.questState.quests) && r.questState.quests.length > 0
        ? {
            ...def.questState,
            ...r.questState,
            quests: def.questState.quests.map((dq) => {
              const savedQ = r.questState?.quests?.find((sq) => sq.id === dq.id);
              if (!savedQ) return dq;
              return {
                ...dq,
                ...savedQ,
                title: dq.title,
                description: dq.description,
                rewardText: dq.rewardText,
                steps: dq.steps.map((ds) => {
                  const savedS = savedQ.steps?.find((ss) => ss.id === ds.id);
                  return savedS ? { ...ds, ...savedS, text: ds.text, hint: ds.hint } : ds;
                }),
              };
            }),
          }
        : def.questState,
    dailyHistory: Array.isArray(r.dailyHistory) ? r.dailyHistory : [],
    shops: mergedShops,
    competitors:
      Array.isArray(r.competitors) && r.competitors.length === def.competitors.length
        ? def.competitors.map((dc, i) => ({ ...r.competitors![i], name: dc.name, locality: dc.locality }))
        : def.competitors,
    houses:
      Array.isArray(r.houses) && r.houses.length === def.houses.length
        ? def.houses.map((dh, i) => ({ ...r.houses![i], name: dh.name, locality: dh.locality }))
        : def.houses,
    vehicles:
      Array.isArray(r.vehicles) && r.vehicles.length === def.vehicles.length
        ? def.vehicles.map((dv, i) => ({
            ...r.vehicles![i],
            name: dv.name,
            maxSpeed: dv.maxSpeed,
            accel: dv.accel,
          }))
        : def.vehicles,
    navTarget: r.navTarget && hasDevanagari(r.navTarget.label) ? def.navTarget : (r.navTarget ?? def.navTarget),
    pendingOrders: Array.isArray(r.pendingOrders) ? r.pendingOrders : [],
  };
}

export async function clearSavedGame(): Promise<void> {
  try {
    if (window.pillowfort?.storage) {
      await window.pillowfort.storage.delete(SAVE_KEY);
    }
  } catch {}
  memoryFallback.delete(SAVE_KEY);
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {}
}

export function registerAutoSave(getState: () => SaveState): () => void {
  try {
    if (window.pillowfort?.storage?.onAutoSave) {
      return window.pillowfort.storage.onAutoSave(
        () => ({ [SAVE_KEY]: structuredClone(getState()) }),
        { intervalMs: 12000 }
      );
    }
  } catch {}
  return () => {};
}

export function setTouchControls(mode: 'none' | 'play' | 'drive', lookCb?: (dx: number, dy: number) => void): void {
  if (mode === 'none') {
    window.pillowfort?.gamepad?.setControls(null);
  } else if (mode === 'drive') {
    window.pillowfort?.gamepad?.setControls({
      dpad: 'wasd',
      a: { label: 'Horn', key: 'KeyH' },
      b: { label: 'Utro', key: 'KeyE' },
      look: lookCb,
    });
  } else {
    window.pillowfort?.gamepad?.setControls({
      dpad: 'wasd',
      a: { label: 'Kaam', key: 'KeyE' },
      b: { label: 'Jump', key: 'Space' },
      x: { label: 'Camera', key: 'KeyV' },
      y: { label: 'Map', key: 'KeyM' },
      look: lookCb,
    });
  }
}
