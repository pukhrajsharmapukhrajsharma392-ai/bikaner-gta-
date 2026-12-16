export type ScreenMode = 'title' | 'intro' | 'playing' | 'gameover';

export type WeatherType = 'clear' | 'cloudy' | 'dusty' | 'rain' | 'thunderstorm';

export type CameraMode = 'third' | 'first';

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsSettings {
  preset: GraphicsPreset;
  resolutionScale: number; // 0.65 | 0.85 | 1.0 | 1.25
  targetFps: 30 | 60 | 0; // 0 = VSync/uncapped
  shadows: 'off' | 'low' | 'medium' | 'high';
  textures: 'low' | 'medium' | 'high';
  antialiasing: 'off' | 'fxaa' | 'msaa4';
  viewDistance: 'near' | 'medium' | 'far';
  effects: boolean; // bloom, AO & atmospheric particles
  motionBlur: boolean;
  vsync: boolean;
  showFps: boolean;
  touchMode?: 'auto' | 'on' | 'off';
  cameraSensitivity?: number;
  cameraInvertY?: boolean;
  cameraFov?: number;
}

export type SnackId = 'kachori' | 'samosa' | 'bhujia' | 'mirchi_bada' | 'jalebi' | 'chai';

export type IngredientId =
  | 'dough'
  | 'filling'
  | 'milk'
  | 'water'
  | 'tea_leaves'
  | 'sugar'
  | 'bhujia_stock'
  | 'packet'
  | 'batter';

export type InventoryMap = Record<SnackId, number>;
export type IngredientInventory = Record<IngredientId, number>;

export type RawDishState = 'raw' | 'cooking' | 'ready' | 'overcooked' | 'burnt';

export type CustomerPersonality = 'patient' | 'impatient' | 'regular' | 'frugal' | 'gourmet';

export type CustomerGenderAge = 'm' | 'f' | 'old' | 'young';

export type VoiceProfile =
  | 'player'
  | 'owner'
  | 'cust_m'
  | 'cust_f'
  | 'cust_old'
  | 'cust_young'
  | 'competitor'
  | 'delivery';

export type AnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'crouch'
  | 'crouch_walk'
  | 'wade'
  | 'jump'
  | 'work'
  | 'sit'
  | 'pickup'
  | 'carry'
  | 'open_storage'
  | 'fry'
  | 'stir_tea'
  | 'pour_tea'
  | 'pack_bhujia'
  | 'handover'
  | 'clean'
  | 'collect_pay'
  | 'eat'
  | 'phone'
  | 'open_door'
  | 'punch'
  | 'react_happy'
  | 'react_angry';

export interface PreparedItem {
  id: string;
  snack: SnackId;
  quality: number; // 0..100
  burnt: boolean;
  overcooked: boolean;
  madeAtMinutes: number;
}

export type CarriedItem =
  | { kind: 'ingredient'; ingredient: IngredientId; qty: number }
  | { kind: 'raw_shaped'; snack: SnackId; qty: number }
  | { kind: 'prepared'; items: PreparedItem[] }
  | { kind: 'cloth' }
  | { kind: 'prop'; propId: string; label: string; weightKg: number };

export interface CookingSlot {
  id: string;
  shopId: string;
  station: 'kadhai' | 'tea_stove';
  snack: SnackId;
  progress: number;
  cookTime: number;
  burnTime: number;
  state: RawDishState;
  teaSteps?: {
    milk: boolean;
    water: boolean;
    leaves: boolean;
    sugar: boolean;
    stirred: boolean;
  };
}

export interface ShopOrderLine {
  snack: SnackId;
  qty: number;
  delivered: number;
}

export interface ActiveCustomerOrder {
  id: string;
  customerId: string;
  customerName: string;
  personality: CustomerPersonality;
  genderAge: CustomerGenderAge;
  items: ShopOrderLine[];
  acknowledged: boolean;
  patience: number;
  maxPatience: number;
  totalPrice: number;
  wrongAttempts: number;
}

export interface DailyLedger {
  completedOrders: number;
  incorrectOrders: number;
  missedOrders: number;
  satisfactionSum: number;
  satisfactionCount: number;
  revenue: number;
  ingredientCost: number;
  wastedCost: number;
  electricityCost: number;
  maintenanceCost: number;
  rentCost: number;
  staffCost: number;
  refunds: number;
  salaryEarned: number;
}

export interface DailyHistoryEntry {
  day: number;
  revenue: number;
  expenses: number;
  netProfit: number;
  orders: number;
  salary: number;
}

export interface PlayerStats {
  name: string;
  profession: string;
  money: number;
  bankMoney: number;
  diamonds: number;
  customersServed: number;
  dailySalary: number;
  level: number;
  xp: number;
  reputation: number;
  health: number;
  strength: number;
  stamina: number;
  hunger: number;
  thirst: number;
  energy: number;
  mood: number;
  shirtColor: string;
  hasTurban: boolean;
  turbanColor: string;
}

export interface ShopUpgrades {
  interiorLevel: number;
  equipmentLevel: number;
  marketingLevel: number;
  cleanliness: number;
}

export interface Employee {
  id: string;
  name: string;
  role: 'cook' | 'server' | 'cleaner';
  dailyWage: number;
  efficiency: number;
  hired: boolean;
}

export interface ShopData {
  id: string;
  name: string;
  businessType: string;
  locality: string;
  price: number;
  x: number;
  z: number;
  rotY: number;
  avgCustomerFlow: number;
  upgradePotential: string;
  owned: boolean;
  discovered: boolean;
  isJobStall?: boolean;
  reputation: number;
  dailyRevenue: number;
  dailyExpenses: number;
  totalRevenue: number;
  rentPerDay: number;
  electricityPerDay: number;
  equipmentHealth: number;
  prices: Record<SnackId, number>;
  stock: InventoryMap;
  ingredients: IngredientInventory;
  trayItems: PreparedItem[];
  dailyLedger: DailyLedger;
  upgrades: ShopUpgrades;
  staff: Employee[];
}

export interface CompetitorData {
  id: string;
  name: string;
  locality: string;
  x: number;
  z: number;
  rotY: number;
  reputation: number;
  customerActivity: number;
  basePriceFactor: number;
  dailyRevenue: number;
}

export interface HouseData {
  id: string;
  name: string;
  locality: string;
  price: number;
  x: number;
  z: number;
  owned: boolean;
  decorLevel: number;
}

export type VehicleType = 'scooter' | 'auto' | 'sedan' | 'fortuner' | 'thar' | 'camper';

export interface VehicleData {
  id: string;
  name: string;
  type: VehicleType;
  price: number;
  owned: boolean;
  isRental?: boolean;
  x: number;
  z: number;
  rotY: number;
  fuel: number;
  maxSpeed: number;
  accel: number;
  health?: number;
}

export interface PendingSupplyOrder {
  id: string;
  shopId: string;
  label: string;
  ingredientId?: IngredientId;
  snackId?: SnackId;
  qty: number;
  cost: number;
  deliverAtMinutes: number;
}

export type ShiftPhase =
  | 'not_started'
  | 'morning_prep'
  | 'afternoon_service'
  | 'evening_rush'
  | 'closing_clean'
  | 'completed';

export interface JobProgress {
  employed: boolean;
  shiftActive: boolean;
  phase: ShiftPhase;
  morningCleaned: boolean;
  morningStockChecked: boolean;
  closingCleaned: boolean;
  shiftTargetOrders: number;
  shiftOrdersDone: number;
  shiftWrongOrders: number;
  shiftSatisfactionSum: number;
  shiftSatisfactionCount: number;
  daysWorked: number;
}

export interface AudioSettings {
  muted: boolean;
  voiceVolume: number;
  sfxVolume: number;
  bgmVolume: number;
}

export type QuestCategory =
  | 'story'
  | 'daily'
  | 'shop'
  | 'expansion'
  | 'side'
  | 'event'
  | 'competitor'
  | 'delivery';

export interface QuestStep {
  id: string;
  text: string;
  hint: string;
  targetCount: number;
  currentCount: number;
  completed: boolean;
}

export interface QuestData {
  id: string;
  title: string;
  category: QuestCategory;
  description: string;
  rewardText: string;
  rewardMoney: number;
  rewardRep: number;
  rewardXp: number;
  steps: QuestStep[];
  active: boolean;
  completed: boolean;
}

export interface QuestSaveState {
  activeQuestId: string;
  quests: QuestData[];
  trackerCollapsed: boolean;
  lastProgressAtMs: number;
}

export interface SaveState {
  schemaVersion: number;
  day: number;
  timeOfDayMinutes: number;
  weather: WeatherType;
  chapterIndex: number;
  cameraMode: CameraMode;
  playerPos: { x: number; y: number; z: number; rotY: number };
  stats: PlayerStats;
  job: JobProgress;
  audioSettings: AudioSettings;
  graphicsSettings: GraphicsSettings;
  questState: QuestSaveState;
  dailyHistory: DailyHistoryEntry[];
  shops: ShopData[];
  competitors: CompetitorData[];
  houses: HouseData[];
  vehicles: VehicleData[];
  pendingOrders: PendingSupplyOrder[];
  navTarget: { label: string; x: number; z: number } | null;
}

export interface InteractableTarget {
  id: string;
  kind:
    | 'employer'
    | 'shop'
    | 'laptop'
    | 'house_door'
    | 'bed'
    | 'wardrobe'
    | 'vehicle'
    | 'npc'
    | 'exercise'
    | 'shop_storage'
    | 'shop_prep'
    | 'shop_kadhai'
    | 'shop_tea'
    | 'shop_counter'
    | 'shop_clean'
    | 'shop_customer'
    | 'door'
    | 'matka'
    | 'physics_prop'
    | 'landmark';
  label: string;
  x: number;
  z: number;
  refId: string;
  subId?: string;
}

export interface GameHandle {
  state: {
    screen: ScreenMode;
    score: number;
    lives: number;
    money: number;
    bankMoney: number;
    day: number;
    chapter: number;
    ownedShops: number;
    ownedHouses: number;
    inVehicle: boolean;
    cameraMode: CameraMode;
    shiftPhase: ShiftPhase;
    shiftOrdersDone: number;
    activeOrdersCount: number;
    activeQuestId: string;
    activeQuestStep: string;
    fps: number;
    carriedSummary: string;
    player: { x: number; y: number; z: number };
    [key: string]: unknown;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  teleport(x: number, z: number, y?: number): void;
  toggleCamera(): CameraMode;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        clear(): Promise<void>;
        keys(): Promise<string[]>;
        onAutoSave?(
          cb: (reason: string) => Record<string, unknown> | void,
          options?: { intervalMs?: number; key?: string }
        ): () => void;
      };
      gamepad?: {
        setControls(controls: {
          dpad?: true | 'arrows' | 'wasd';
          a?: true | string | { label: string; key: string };
          b?: true | string | { label: string; key: string };
          x?: true | string | { label: string; key: string };
          y?: true | string | { label: string; key: string };
          look?: (dx: number, dy: number) => void;
          zoom?: true;
        } | null): void;
      };
    };
  }
}
