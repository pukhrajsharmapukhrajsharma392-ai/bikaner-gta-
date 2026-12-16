import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ArticulatedCharacter,
  attachCarriedVisualToCharacter,
  CharacterRoleStyle,
  createCharacter,
  createContactShadow,
  FacialExpression,
  updateCharacterAnimation,
} from './character';
import {
  DISH_RECIPES,
  NPC_PASSERBY_LINES,
  pickCustomerReactionClip,
  pickOrderDialogueClip,
  SNACK_NAMES,
  toMarwariDigits,
} from './marwari';
import {
  ActiveCustomerOrder,
  CustomerGenderAge,
  CustomerPersonality,
  PreparedItem,
  SaveState,
  ShopData,
  ShopOrderLine,
  SnackId,
  VoiceProfile,
} from './types';
import { ColliderBox, disposeObject3D, ShopVisuals, VehicleInstance } from './world';
import { SpatialBoxGrid } from './systems/spatial_grid';
import { NpcAiSystem, NpcBrainEntity, NpcRoleCategory } from './systems/npc_ai';

export interface CustomerSpeechEvent {
  profile: VoiceProfile;
  speaker: string;
  text: string;
  clip: string;
  priority: 'low' | 'normal' | 'high';
}

export interface OrderDeliveryResult {
  accepted: boolean;
  reason?: 'wrong' | 'burnt' | 'already_done';
  message: string;
  earned: number;
  satisfaction: number;
  repDelta: number;
}

interface PedestrianNPC {
  char: ArticulatedCharacter;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  speed: number;
  lineIdx: number;
  isEmployer?: boolean;
  role?: NpcRoleCategory;
  brain?: NpcBrainEntity;
  pauseTimer: number;
  idleAnim: 'idle' | 'phone';
  expr: FacialExpression;
  reactTimer: number;
}

export interface ShopCustomerAgent {
  id: string;
  char: ArticulatedCharacter;
  shopId: string;
  name: string;
  personality: CustomerPersonality;
  genderAge: CustomerGenderAge;
  state: 'walking_in' | 'queuing' | 'eating_seated' | 'leaving';
  pos: THREE.Vector3;
  waypointStage: number; // 0 = street->door, 1 = door->queue
  queueIndex: number;
  seatIndex: number; // -1 if not seated
  eatTimer: number;
  order: ActiveCustomerOrder;
  spokenArrival: boolean;
  spokenHalfway: boolean;
  pendingPay: number;
  pendingQuality: number;
  staffProcessTimer: number;
  reactTimer: number;
  reactAnim: 'react_happy' | 'react_angry' | 'collect_pay' | null;
  expr: FacialExpression;
  deliveredItems: PreparedItem[];
}

interface DeliveryWorkerAgent {
  char: ArticulatedCharacter;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  exitPos: THREE.Vector3;
  state: 'arriving' | 'leaving';
  pauseTimer: number;
}

interface TrafficVehicleAgent {
  mesh: THREE.Group;
  axis: 'ns' | 'ew';
  laneCoord: number;
  posCoord: number;
  dir: 1 | -1;
  speed: number;
  minRange: number;
  maxRange: number;
  halfLength: number;
}

const CUSTOMER_PROFILES: Array<{ name: string; ga: CustomerGenderAge }> = [
  { name: 'Govindji', ga: 'm' },
  { name: 'Kamla Devi', ga: 'f' },
  { name: 'Madanlal', ga: 'old' },
  { name: 'Ravi Pareek', ga: 'young' },
  { name: 'Sarita Ji', ga: 'f' },
  { name: 'Omprakash', ga: 'm' },
  { name: 'Hariram Kaka', ga: 'old' },
  { name: 'Pankaj Bhati', ga: 'young' },
];

const SHIRT_PALETTE = ['#e8dec8', '#c95c38', '#42708f', '#d99e32', '#648049', '#8f475e'];
const TURBAN_PALETTE = ['#d93d1f', '#e89d23', '#b8295c', '#e66c1c', '#2b6cb0'];

function profileFromGA(ga: CustomerGenderAge): VoiceProfile {
  if (ga === 'f') return 'cust_f';
  if (ga === 'old') return 'cust_old';
  if (ga === 'young') return 'cust_young';
  return 'cust_m';
}

function roleStyleFromGA(ga: CustomerGenderAge): CharacterRoleStyle {
  if (ga === 'f') return 'cust_f';
  if (ga === 'old') return 'cust_old';
  if (ga === 'young') return 'cust_young';
  return 'cust_m';
}

const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();

function hitsCollider(
  x: number,
  z: number,
  colliders: ColliderBox[],
  pad = 0.45,
  spatialGrid?: SpatialBoxGrid
): boolean {
  if (spatialGrid) {
    return spatialGrid.hitsPoint(x, z, pad, 1.8);
  }
  for (const c of colliders) {
    if (c.minY !== undefined && c.minY > 1.8) continue;
    if (c.maxY !== undefined && c.maxY < 0.2) continue;
    if (x >= c.minX - pad && x <= c.maxX + pad && z >= c.minZ - pad && z <= c.maxZ + pad) {
      return true;
    }
  }
  return false;
}

export function formatOrderSummary(order: ActiveCustomerOrder): string {
  return order.items
    .filter((l) => l.delivered < l.qty)
    .map((l) => `${toMarwariDigits(l.qty - l.delivered)} ${SNACK_NAMES[l.snack]}`)
    .join(', ');
}

export class CitySimulation {
  public pedestrians: PedestrianNPC[] = [];
  public shopCustomers: ShopCustomerAgent[] = [];
  public readonly npcAi = new NpcAiSystem();
  private navInitTriggered = false;
  private deliveries: DeliveryWorkerAgent[] = [];
  private traffic: TrafficVehicleAgent[] = [];
  private spawnTimer = 2.0;
  private simTickTimer = 0;
  private nextCustSeq = 1;
  private gltfLoader = new GLTFLoader();

  constructor(private scene: THREE.Scene) {}

  public async init(employerPos: THREE.Vector3): Promise<void> {
    const emp = await createCharacter(
      'assets/models/npc_local.glb',
      '#f0e2c8',
      '#d94526',
      true,
      'owner'
    );
    emp.root.position.copy(employerPos);
    emp.root.rotation.y = Math.PI * 0.2;
    this.scene.add(emp.root);
    this.pedestrians.push({
      char: emp,
      pos: employerPos.clone(),
      target: employerPos.clone(),
      speed: 0,
      lineIdx: 0,
      isEmployer: true,
      pauseTimer: 0,
      idleAnim: 'idle',
      expr: 'neutral',
      reactTimer: 0,
    });

    const waypoints = [
      new THREE.Vector3(-4, 0, 18),
      new THREE.Vector3(4, 0, -18),
      new THREE.Vector3(-24, 0, -4),
      new THREE.Vector3(24, 0, -4),
      new THREE.Vector3(-44, 0, 4),
      new THREE.Vector3(44, 0, 4),
      new THREE.Vector3(160, 0, -162),
    ];
    const styles: CharacterRoleStyle[] = ['cust_m', 'cust_f', 'cust_old', 'cust_young', 'delivery', 'cust_m'];
    const roles: NpcRoleCategory[] = ['pedestrian', 'resident', 'worker', 'security', 'pedestrian', 'worker'];
    for (let i = 0; i < 12; i++) {
      const role = roles[i % roles.length];
      const style = role === 'security' ? 'cust_m' : styles[i % styles.length];
      const hasTurban = role === 'security' || (style !== 'cust_f' && i % 2 === 0);
      const shirtColor =
        role === 'security'
          ? '#6e6244'
          : role === 'worker'
          ? '#4b6584'
          : SHIRT_PALETTE[i % SHIRT_PALETTE.length];
      const turbanColor = role === 'security' ? '#8c3322' : TURBAN_PALETTE[i % TURBAN_PALETTE.length];
      const npc = await createCharacter(
        'assets/models/npc_local.glb',
        shirtColor,
        turbanColor,
        hasTurban,
        style
      );
      const start = waypoints[i % waypoints.length].clone().add(new THREE.Vector3((i - 5) * 1.8, 0, 0));
      const nextTarget = waypoints[(i + 2) % waypoints.length].clone();
      const baseSpeed = role === 'worker' ? 1.38 : role === 'security' ? 1.52 : 1.45 + (i % 3) * 0.25;
      const prefIdle = i % 3 === 0 && role !== 'security' ? 'phone' : 'idle';
      npc.root.position.copy(start);
      this.scene.add(npc.root);
      const brain = this.npcAi.registerNpc(
        `npc_${i}`,
        role,
        start,
        nextTarget,
        baseSpeed,
        prefIdle
      );
      this.pedestrians.push({
        char: npc,
        pos: start,
        target: nextTarget,
        speed: baseSpeed,
        lineIdx: i % NPC_PASSERBY_LINES.length,
        role,
        brain,
        pauseTimer: 0,
        idleAnim: prefIdle,
        expr: 'neutral',
        reactTimer: 0,
      });
    }

    const [autoGltf, sedanGltf, fortunerGltf, tharGltf, camperGltf] = await Promise.all([
      this.gltfLoader.loadAsync('assets/models/auto_rickshaw.glb'),
      this.gltfLoader.loadAsync('assets/models/sedan.glb'),
      this.gltfLoader.loadAsync('assets/models/vehicles/fortuner.glb'),
      this.gltfLoader.loadAsync('assets/models/vehicles/thar_og.glb'),
      this.gltfLoader.loadAsync('assets/models/vehicles/bolero_camper.glb'),
    ]);
    const prepModel = (src: THREE.Group, isSedan: boolean, tintHex?: number, rotateFlip = false) => {
      const c = src.clone(true);
      const b = new THREE.Box3().setFromObject(c);
      if (Number.isFinite(b.min.y)) c.position.y -= b.min.y;
      if (rotateFlip) c.rotation.y = Math.PI;
      c.traverse((o: THREE.Object3D) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.material instanceof THREE.MeshStandardMaterial) {
            const clonedMat = m.material.clone();
            m.material = clonedMat;
            clonedMat.envMapIntensity = 1.25;
            const matName = clonedMat.name.toLowerCase();
            if (tintHex && matName.includes('carpaint')) {
              clonedMat.color.setHex(tintHex);
            } else if (matName.includes('glass') || matName.includes('windshield')) {
              clonedMat.roughness = 0.06;
              clonedMat.envMapIntensity = 1.6;
            }
          }
        }
      });
      const wrap = new THREE.Group();
      wrap.add(c);
      wrap.add(createContactShadow(isSedan ? 2.25 : 1.7, isSedan ? 4.6 : 2.8, 0.52));
      return wrap;
    };

    const addTraffic = (
      axis: 'ns' | 'ew',
      lane: number,
      start: number,
      dir: 1 | -1,
      tpl: THREE.Group,
      isSedan: boolean,
      tintHex?: number,
      minRange = -1600,
      maxRange = 1600,
      speed = 7.5,
      rotateFlip = false
    ) => {
      const g = prepModel(tpl, isSedan, tintHex, rotateFlip);
      this.scene.add(g);
      this.traffic.push({
        mesh: g,
        axis,
        laneCoord: lane,
        posCoord: start,
        dir,
        speed,
        minRange,
        maxRange,
        halfLength: isSedan ? 2.45 : 1.55,
      });
    };

    // Main 2 km E-W & N-S Arteries (NS central lanes ±1.55 clear Kote Gate piers ±2.7 cleanly!)
    addTraffic('ew', -2.2, -75, 1, autoGltf.scene, false, undefined, -1600, 1600, 7.2, true);
    addTraffic('ew', -6.0, 58, -1, fortunerGltf.scene, true, 0xe8ecef, -1600, 1600, 9.2);
    addTraffic('ew', -2.2, -520, 1, tharGltf.scene, true, 0xa88f68, -1600, 1600, 8.6);
    addTraffic('ew', -6.0, 680, -1, autoGltf.scene, false, undefined, -1600, 1600, 7.2, true);
    addTraffic('ns', 1.55, -70, 1, camperGltf.scene, true, 0xe8e4da, -1600, 1600, 8.2);
    addTraffic('ns', -1.55, 85, -1, sedanGltf.scene, true, 0x385e7a, -1600, 1600, 7.5, true);
    addTraffic('ns', 1.55, -820, 1, fortunerGltf.scene, true, 0x1e2226, -1600, 1600, 9.5);
    addTraffic('ns', -1.55, 850, -1, autoGltf.scene, false, undefined, -1600, 1600, 7.0, true);
    // Junagarh Heritage Boulevard traffic
    addTraffic('ew', -158.6, 120, 1, autoGltf.scene, false, undefined, -280, 880, 6.8, true);
    addTraffic('ew', -163.4, 340, -1, tharGltf.scene, true, 0x8f2822, -280, 880, 8.4);
    addTraffic('ew', -158.6, 510, 1, camperGltf.scene, true, 0xe8e4da, -280, 880, 8.0);
  }

  public getNearbyPasserbyLine(playerPos: THREE.Vector3): (typeof NPC_PASSERBY_LINES)[number] | null {
    for (const p of this.pedestrians) {
      if (p.isEmployer) continue;
      if (p.pos.distanceTo(playerPos) < 3.4) {
        const line = NPC_PASSERBY_LINES[p.lineIdx % NPC_PASSERBY_LINES.length];
        p.lineIdx = (p.lineIdx + 1) % NPC_PASSERBY_LINES.length;
        return line;
      }
    }
    return null;
  }

  public getActiveOrdersForShop(shopId: string): ShopCustomerAgent[] {
    return this.shopCustomers.filter(
      (c) => c.shopId === shopId && (c.state === 'queuing' || c.state === 'walking_in')
    );
  }

  public async spawnDeliveryWorker(shopVis: ShopVisuals): Promise<void> {
    const start = shopVis.stations.streetSpawnPos.clone();
    const door = shopVis.stations.doorEntryPos.clone();
    const char = await createCharacter('assets/models/npc_local.glb', '#3b739c', '#e66c1c', true, 'delivery');
    char.root.position.copy(start);
    this.scene.add(char.root);
    this.deliveries.push({
      char,
      pos: start,
      target: door,
      exitPos: shopVis.stations.streetSpawnPos.clone().add(new THREE.Vector3(6, 0, 4)),
      state: 'arriving',
      pauseTimer: 2.0,
    });
  }

  public getTrafficWorldPositions(): Array<{ x: number; z: number; halfLen: number; halfWidth: number; axis: 'ns' | 'ew' }> {
    return this.traffic.map((t) => ({
      x: t.axis === 'ew' ? t.posCoord : t.laneCoord,
      z: t.axis === 'ew' ? t.laneCoord : t.posCoord,
      halfLen: t.halfLength,
      halfWidth: t.halfLength > 2.0 ? 1.02 : 0.82,
      axis: t.axis,
    }));
  }

  public clearCustomersForShop(shopId: string, shopVis?: ShopVisuals): void {
    for (let i = this.shopCustomers.length - 1; i >= 0; i--) {
      if (this.shopCustomers[i].shopId === shopId) {
        const root = this.shopCustomers[i].char.root;
        this.scene.remove(root);
        disposeObject3D(root);
        this.shopCustomers.splice(i, 1);
      }
    }
    if (shopVis) {
      for (const s of shopVis.stations.seatSlots) s.occupiedBy = null;
    }
  }

  public deliverItemsToCustomer(
    cust: ShopCustomerAgent,
    shop: ShopData,
    shopVis: ShopVisuals,
    items: PreparedItem[],
    onSpeech: (ev: CustomerSpeechEvent) => void
  ): { remainingItems: PreparedItem[]; result: OrderDeliveryResult } {
    if (cust.state !== 'queuing') {
      return {
        remainingItems: items,
        result: { accepted: false, reason: 'already_done', message: 'Yeh gahak pehle hi nipat gaya.', earned: 0, satisfaction: 50, repDelta: 0 },
      };
    }

    // Check if any item is burnt!
    const burntItem = items.find((it) => it.burnt);
    if (burntItem) {
      const react = pickCustomerReactionClip(cust.genderAge, 'burnt');
      onSpeech({
        profile: profileFromGA(cust.genderAge),
        speaker: cust.name,
        text: react.text,
        clip: react.clip,
        priority: 'high',
      });
      shop.dailyLedger.incorrectOrders += 1;
      shop.dailyLedger.wastedCost += 10;
      cust.order.wrongAttempts += 1;
      cust.reactAnim = 'react_angry';
      cust.reactTimer = 1.4;
      cust.expr = 'angry';
      shop.reputation = Math.max(0, shop.reputation - 3);
      return {
        remainingItems: items.filter((x) => x.id !== burntItem.id),
        result: {
          accepted: false,
          reason: 'burnt',
          message: 'Jali hui cheez gahak ko nahi bhati! Dubara sahi se banao.',
          earned: 0,
          satisfaction: 15,
          repDelta: -3,
        },
      };
    }

    // Match carried items against remaining needed lines
    const remaining: PreparedItem[] = [];
    let matchedCount = 0;
    let qualityAccum = 0;

    for (const carried of items) {
      const line = cust.order.items.find((l) => l.snack === carried.snack && l.delivered < l.qty);
      if (line) {
        line.delivered += 1;
        matchedCount += 1;
        qualityAccum += carried.quality;
        cust.deliveredItems.push(carried);
      } else {
        remaining.push(carried);
      }
    }

    if (matchedCount === 0) {
      const react = pickCustomerReactionClip(cust.genderAge, 'wrong');
      onSpeech({
        profile: profileFromGA(cust.genderAge),
        speaker: cust.name,
        text: react.text,
        clip: react.clip,
        priority: 'high',
      });
      shop.dailyLedger.incorrectOrders += 1;
      cust.order.wrongAttempts += 1;
      cust.reactAnim = 'react_angry';
      cust.reactTimer = 1.3;
      cust.expr = 'angry';
      shop.reputation = Math.max(0, shop.reputation - 2);
      return {
        remainingItems: items,
        result: {
          accepted: false,
          reason: 'wrong',
          message: 'Galat order! Gahak ka order dhyan se dekho.',
          earned: 0,
          satisfaction: 20,
          repDelta: -2,
        },
      };
    }

    // Partial or full match!
    const allComplete = cust.order.items.every((l) => l.delivered >= l.qty);
    if (!allComplete) {
      const stillNeeded = formatOrderSummary(cust.order);
      cust.pendingQuality = qualityAccum / matchedCount;
      return {
        remainingItems: remaining,
        result: {
          accepted: true,
          message: `Aadha order de diya! Baaki hai: ${stillNeeded}`,
          earned: 0,
          satisfaction: 75,
          repDelta: 0,
        },
      };
    }

    // Full Order Delivered! Evaluate Quality, Speed, Cleanliness, & Personality
    const avgFoodQuality = qualityAccum / matchedCount;
    const waitRatio = cust.order.patience / cust.order.maxPatience;
    const cleanFactor = shop.upgrades.cleanliness / 100;
    let satisfaction = Math.round(
      avgFoodQuality * 0.52 + waitRatio * 28 + cleanFactor * 20 - cust.order.wrongAttempts * 15
    );
    if (cust.personality === 'gourmet' && (avgFoodQuality < 82 || shop.upgrades.cleanliness < 70)) {
      satisfaction -= 18;
    }
    satisfaction = Math.max(10, Math.min(100, satisfaction));

    let earned = cust.order.totalPrice;
    let tip = 0;
    if (satisfaction >= 85) {
      tip = cust.personality === 'regular' ? 10 : 5;
    } else if (satisfaction < 40) {
      // Unhappy refund penalty
      const refund = Math.round(earned * 0.4);
      earned -= refund;
      shop.dailyLedger.refunds += refund;
    }
    const finalPay = earned + tip;

    cust.pendingPay = finalPay;
    cust.pendingQuality = satisfaction;

    // Try assigning a seat so customer sits & eats before paying and leaving!
    const freeSeatIdx = shopVis.stations.seatSlots.findIndex((s) => !s.occupiedBy);
    if (freeSeatIdx >= 0) {
      shopVis.stations.seatSlots[freeSeatIdx].occupiedBy = cust.id;
      cust.seatIndex = freeSeatIdx;
      cust.state = 'eating_seated';
      cust.eatTimer = 3.6;
      cust.expr = satisfaction >= 70 ? 'happy' : 'neutral';
      if (cust.deliveredItems.length > 0) {
        attachCarriedVisualToCharacter(cust.char, { kind: 'prepared', items: cust.deliveredItems });
      }
      return {
        remainingItems: remaining,
        result: {
          accepted: true,
          message: `${cust.name} baith ke nashta kar raha hai...`,
          earned: 0, // recorded once customer finishes & pays!
          satisfaction,
          repDelta: 0,
        },
      };
    } else {
      // No seat available -> pay immediately at counter and leave
      const outcome = this.finalizeCustomerPayment(cust, shop, onSpeech);
      cust.state = 'leaving';
      cust.reactAnim = satisfaction >= 70 ? 'react_happy' : 'collect_pay';
      cust.reactTimer = 1.0;
      return {
        remainingItems: remaining,
        result: outcome,
      };
    }
  }

  private finalizeCustomerPayment(
    cust: ShopCustomerAgent,
    shop: ShopData,
    onSpeech: (ev: CustomerSpeechEvent) => void
  ): OrderDeliveryResult {
    attachCarriedVisualToCharacter(cust.char, null);
    const sat = cust.pendingQuality;
    const earned = cust.pendingPay;
    let repDelta = sat >= 78 ? 2 : sat >= 50 ? 1 : -2;
    cust.expr = sat >= 68 ? 'happy' : 'angry';
    cust.reactAnim = sat >= 68 ? 'react_happy' : 'react_angry';
    cust.reactTimer = 1.1;

    shop.dailyRevenue += earned;
    shop.totalRevenue += earned;
    shop.reputation = Math.max(0, Math.min(100, shop.reputation + repDelta));

    shop.dailyLedger.completedOrders += 1;
    shop.dailyLedger.revenue += earned;
    shop.dailyLedger.satisfactionSum += sat;
    shop.dailyLedger.satisfactionCount += 1;

    // Slight cleanliness & equipment wear from real cooking/serving
    shop.upgrades.cleanliness = Math.max(15, shop.upgrades.cleanliness - 5);
    shop.equipmentHealth = Math.max(20, shop.equipmentHealth - 2);

    let outcome: 'happy' | 'unhappy' | 'price' = sat >= 72 ? 'happy' : 'unhappy';
    if (
      cust.personality === 'frugal' &&
      sat >= 55 &&
      cust.order.items.some((l) => shop.prices[l.snack] > 22)
    ) {
      outcome = 'price';
    }
    const react = pickCustomerReactionClip(cust.genderAge, outcome);
    onSpeech({
      profile: profileFromGA(cust.genderAge),
      speaker: cust.name,
      text: react.text,
      clip: react.clip,
      priority: 'normal',
    });

    return {
      accepted: true,
      message: `${cust.name} se ₹${earned} mile!`,
      earned,
      satisfaction: sat,
      repDelta,
    };
  }

  public update(
    dt: number,
    save: SaveState,
    playerPos: THREE.Vector3,
    shopVisuals: Map<string, ShopVisuals>,
    onSpeech: (ev: CustomerSpeechEvent) => void,
    onTransaction: (shopId: string, earned: number, satisfaction: number, repDelta: number, missed?: boolean) => void,
    colliders: ColliderBox[] = [],
    hornPos: THREE.Vector3 | null = null,
    shouldYieldSignal?: (axis: 'ns' | 'ew', posCoord: number, laneCoord: number, dir: 1 | -1) => boolean,
    spatialGrid?: SpatialBoxGrid,
    parkedVehicles?: Iterable<VehicleInstance>
  ): void {
    const hour = save.timeOfDayMinutes / 60;
    const marketOpen = hour >= 6.5 && hour <= 22.0;

    if (!this.navInitTriggered && colliders.length > 0) {
      this.navInitTriggered = true;
      void this.npcAi.initRecastNavigation(colliders);
    }

    // Step modular Yuka FSM + C++ Recast Crowd steering once per frame
    this.npcAi.step(
      {
        dt,
        hourOfDay: hour,
        weather: save.weather,
        playerPos,
        hornPos,
        colliders,
        spatialGrid,
      },
      (x, z, pad) => hitsCollider(x, z, colliders, pad, spatialGrid),
      (brain) => {
        for (let attempt = 0; attempt < 5; attempt++) {
          const nx = (Math.random() - 0.5) * 92;
          const nz = (Math.random() - 0.5) * 68;
          if (!hitsCollider(nx, nz, colliders, 0.8, spatialGrid)) {
            brain.target.set(nx, 0, nz);
            break;
          }
        }
      }
    );

    // 1. Ambient pedestrians & Employer
    for (const p of this.pedestrians) {
      if (p.isEmployer) {
        _v0.copy(playerPos).sub(p.pos);
        const nearP = _v0.length() < 6;
        if (nearP) {
          p.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
        }
        updateCharacterAnimation(
          p.char,
          save.job.shiftActive ? 'work' : 'idle',
          dt,
          undefined,
          false,
          nearP ? 'speaking' : 'neutral'
        );
        continue;
      }

      if (p.brain) {
        const b = p.brain;
        p.pos.copy(b.worldPos);
        p.char.root.position.copy(p.pos);
        p.char.root.visible = b.lodTier !== 'culled';

        if (!p.char.root.visible) continue;

        const nearPlayer = p.pos.distanceTo(playerPos) < 3.4;
        if (b.mode === 'flee') {
          p.expr = 'angry';
        } else if (b.mode === 'chat' || nearPlayer) {
          p.expr = nearPlayer ? 'happy' : 'speaking';
        } else {
          p.expr = 'neutral';
        }

        if (b.desiredSpeed > 0.05 && b.steerVel.lengthSq() > 0.01) {
          p.char.root.rotation.y = Math.atan2(-b.steerVel.x, -b.steerVel.z);
        } else if (nearPlayer) {
          _v0.copy(playerPos).sub(p.pos);
          p.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
        }

        if (b.lodTier !== 'low') {
          updateCharacterAnimation(
            p.char,
            nearPlayer && b.desiredSpeed < 0.1 ? 'idle' : b.desiredAnim,
            dt,
            undefined,
            false,
            p.expr
          );
        }
        continue;
      }

      if (hornPos && p.pos.distanceTo(hornPos) < 9.5) {
        p.pauseTimer = 0;
        p.reactTimer = 1.6;
        p.expr = 'angry';
        _v0.copy(p.pos).sub(hornPos).setY(0);
        if (_v0.lengthSq() > 0.1) {
          _v0.normalize();
          p.target.copy(p.pos).addScaledVector(_v0, 8);
        }
      }
      if (p.reactTimer > 0) {
        p.reactTimer = Math.max(0, p.reactTimer - dt);
        if (p.reactTimer === 0) p.expr = 'neutral';
      }

      if (p.pauseTimer > 0) {
        p.pauseTimer -= dt;
        const nearPlayer = p.pos.distanceTo(playerPos) < 3.4;
        if (nearPlayer) {
          _v0.copy(playerPos).sub(p.pos);
          p.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
        }
        updateCharacterAnimation(
          p.char,
          nearPlayer ? 'idle' : p.idleAnim,
          dt,
          undefined,
          false,
          nearPlayer ? 'happy' : p.expr
        );
        continue;
      }

      _v0.copy(p.target).sub(p.pos);
      const dist = _v0.length();
      if (dist < 1.2) {
        p.pauseTimer = 1.8 + Math.random() * 2.8;
        p.idleAnim = Math.random() > 0.45 ? 'phone' : 'idle';
        for (let attempt = 0; attempt < 5; attempt++) {
          const nx = (Math.random() - 0.5) * 92;
          const nz = (Math.random() - 0.5) * 68;
          if (!hitsCollider(nx, nz, colliders, 0.8, spatialGrid)) {
            p.target.set(nx, 0, nz);
            break;
          }
        }
      } else {
        _v0.divideScalar(dist);
        const moveSpd = p.reactTimer > 0 ? p.speed * 1.45 : p.speed;
        const candX = p.pos.x + _v0.x * moveSpd * dt;
        const candZ = p.pos.z + _v0.z * moveSpd * dt;
        if ((colliders.length > 0 || spatialGrid) && hitsCollider(candX, candZ, colliders, 0.48, spatialGrid)) {
          // Steer tangentially around walls/pillars instead of walking through
          const altX = p.pos.x - _v0.z * moveSpd * dt;
          const altZ = p.pos.z + _v0.x * moveSpd * dt;
          if (!hitsCollider(altX, altZ, colliders, 0.48, spatialGrid)) {
            p.pos.set(altX, 0, altZ);
            p.char.root.rotation.y = Math.atan2(_v0.z, -_v0.x);
          } else {
            p.target.set((Math.random() - 0.5) * 86, 0, (Math.random() - 0.5) * 62);
          }
        } else {
          p.pos.set(candX, 0, candZ);
          p.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
        }
        p.char.root.position.copy(p.pos);
        updateCharacterAnimation(p.char, p.reactTimer > 0 ? 'run' : 'walk', dt, undefined, false, p.expr);
      }
    }

    // 2. Delivery workers
    for (let i = this.deliveries.length - 1; i >= 0; i--) {
      const d = this.deliveries[i];
      const goal = d.state === 'arriving' ? d.target : d.exitPos;
      _v0.copy(goal).sub(d.pos);
      const len = _v0.length();
      if (len < 0.7) {
        if (d.state === 'arriving') {
          updateCharacterAnimation(d.char, 'handover', dt);
          d.pauseTimer -= dt;
          if (d.pauseTimer <= 0) {
            d.state = 'leaving';
          }
        } else {
          this.scene.remove(d.char.root);
          disposeObject3D(d.char.root);
          this.deliveries.splice(i, 1);
        }
      } else {
        _v0.divideScalar(len);
        d.pos.addScaledVector(_v0, 2.5 * dt);
        d.char.root.position.copy(d.pos);
        d.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
        updateCharacterAnimation(d.char, 'carry', dt);
      }
    }

    // 3. Road traffic (yields to pedestrians, traffic signals, parked cars, and ahead traffic!)
    for (let ti = 0; ti < this.traffic.length; ti++) {
      const t = this.traffic[ti];
      const tx = t.axis === 'ew' ? t.posCoord : t.laneCoord;
      const tz = t.axis === 'ew' ? t.laneCoord : t.posCoord;

      const distPlayer = Math.hypot(playerPos.x - tx, playerPos.z - tz);
      let blocked = distPlayer < 4.5;

      if (!blocked && shouldYieldSignal && shouldYieldSignal(t.axis, t.posCoord, t.laneCoord, t.dir)) {
        blocked = true;
      }

      if (!blocked) {
        for (let oi = 0; oi < this.traffic.length; oi++) {
          if (oi === ti) continue;
          const o = this.traffic[oi];
          if (o.axis !== t.axis || o.dir !== t.dir) continue;
          if (Math.abs(o.laneCoord - t.laneCoord) > 1.6) continue;
          const gap = (o.posCoord - t.posCoord) * t.dir;
          if (gap > 0.2 && gap < t.halfLength + o.halfLength + 3.2) {
            blocked = true;
            break;
          }
        }
      }

      if (!blocked && parkedVehicles) {
        for (const pv of parkedVehicles) {
          const forwardDiff =
            t.axis === 'ew' ? (pv.root.position.x - tx) * t.dir : (pv.root.position.z - tz) * t.dir;
          const lateralDiff =
            t.axis === 'ew' ? Math.abs(pv.root.position.z - tz) : Math.abs(pv.root.position.x - tx);
          if (forwardDiff > -0.5 && forwardDiff < t.halfLength + 4.4 && lateralDiff < 2.25) {
            blocked = true;
            break;
          }
        }
      }

      const moveSpeed = blocked ? 0 : t.speed;
      t.posCoord += t.dir * moveSpeed * dt;
      if (t.posCoord > t.maxRange) t.posCoord = t.minRange;
      if (t.posCoord < t.minRange) t.posCoord = t.maxRange;

      if (t.axis === 'ew') {
        t.mesh.position.set(t.posCoord, 0, t.laneCoord);
        t.mesh.rotation.y = t.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        t.mesh.position.set(t.laneCoord, 0, t.posCoord);
        t.mesh.rotation.y = t.dir > 0 ? 0 : Math.PI;
      }
    }

    // 4. Spawn customers for active shift stall OR player-owned shops
    this.spawnTimer += dt;
    const jobServiceActive =
      save.job.employed &&
      save.job.shiftActive &&
      (save.job.phase === 'afternoon_service' || save.job.phase === 'evening_rush');

    if (marketOpen && this.spawnTimer > 5.0) {
      this.spawnTimer = 0;
      const eligibleShops = save.shops.filter(
        (s) => (s.isJobStall && jobServiceActive) || s.owned
      );
      for (const shop of eligibleShops) {
        const curAtShop = this.shopCustomers.filter((c) => c.shopId === shop.id && c.state !== 'leaving');
        const maxAtShop = save.job.phase === 'evening_rush' && shop.isJobStall ? 3 : 2;
        if (curAtShop.length < maxAtShop) {
          const vis = shopVisuals.get(shop.id);
          if (vis) {
            void this.spawnCustomerForShop(shop, vis, curAtShop.length);
            break; // stagger 1 spawn per cycle
          }
        }
      }
    }

    // 5. Update active shop customers
    for (let i = this.shopCustomers.length - 1; i >= 0; i--) {
      const c = this.shopCustomers[i];
      const shop = save.shops.find((s) => s.id === c.shopId);
      const vis = shopVisuals.get(c.shopId);
      if (!shop || !vis) {
        this.scene.remove(c.char.root);
        disposeObject3D(c.char.root);
        this.shopCustomers.splice(i, 1);
        continue;
      }

      if (c.state === 'walking_in') {
        const wp =
          c.waypointStage === 0
            ? vis.stations.doorEntryPos
            : vis.stations.queueSlots[Math.min(c.queueIndex, vis.stations.queueSlots.length - 1)];
        _v0.copy(wp).sub(c.pos);
        const wLen = _v0.length();
        if (wLen < 0.45) {
          if (c.waypointStage === 0) {
            c.waypointStage = 1;
          } else {
            c.state = 'queuing';
            // Face the counter/player
            _v1.copy(vis.stations.counterPos).sub(c.pos);
            c.char.root.rotation.y = Math.atan2(-_v1.x, -_v1.z);

            if (!c.spokenArrival) {
              c.spokenArrival = true;
              const orderSummary = formatOrderSummary(c.order);
              const clip = pickOrderDialogueClip(c.genderAge);
              onSpeech({
                profile: profileFromGA(c.genderAge),
                speaker: `${c.name}`,
                text: `Bhaya, mujhe ${orderSummary} de do sa.`,
                clip,
                priority: 'normal',
              });
            }
          }
        } else {
          _v0.divideScalar(wLen);
          c.pos.addScaledVector(_v0, 2.0 * dt);
          c.char.root.position.copy(c.pos);
          c.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
          updateCharacterAnimation(c.char, 'walk', dt);
        }
      } else if (c.state === 'queuing') {
        // Reassign queue slot dynamically if front slot opened
        const queuingAtShop = this.shopCustomers.filter(
          (other) => other.shopId === c.shopId && other.state === 'queuing'
        );
        const mySlot = Math.max(0, queuingAtShop.indexOf(c));
        c.queueIndex = mySlot;
        const slotPos = vis.stations.queueSlots[Math.min(mySlot, vis.stations.queueSlots.length - 1)];
        _v0.copy(slotPos).sub(c.pos);
        const sLen = _v0.length();
        if (sLen > 0.2) {
          _v0.divideScalar(sLen);
          c.pos.addScaledVector(_v0, 1.8 * dt);
          c.char.root.position.copy(c.pos);
          c.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
          updateCharacterAnimation(c.char, 'walk', dt);
        } else {
          // Look toward player if nearby, else counter
          const lookTarget = c.pos.distanceTo(playerPos) < 5.5 ? playerPos : vis.stations.counterPos;
          _v1.copy(lookTarget).sub(c.pos);
          c.char.root.rotation.y = Math.atan2(-_v1.x, -_v1.z);
          if (c.reactTimer > 0 && c.reactAnim) {
            c.reactTimer -= dt;
            updateCharacterAnimation(c.char, c.reactAnim, dt, undefined, false, c.expr);
          } else {
            const idleExpr: FacialExpression = c.order.patience < c.order.maxPatience * 0.35 ? 'angry' : 'neutral';
            updateCharacterAnimation(c.char, 'idle', dt, undefined, false, idleExpr);
          }
        }

        // Hired staff automation ONLY on owned shops when player has actually hired staff & is away & ingredients exist
        const hiredStaff = shop.staff.filter((st) => st.hired);
        const playerAtShop = playerPos.distanceTo(vis.stations.counterPos) < 11;
        if (shop.owned && hiredStaff.length > 0 && !playerAtShop) {
          c.staffProcessTimer += dt * hiredStaff.reduce((acc, s) => acc + s.efficiency, 0);
          if (c.staffProcessTimer > 6.5) {
            c.staffProcessTimer = 0;
            // Verify ingredients exist before staff can fulfill!
            const canMakeAll = c.order.items.every((line) => {
              const rec = DISH_RECIPES[line.snack];
              return Object.entries(rec.ingredients).every(
                ([ing, need]) => (shop.ingredients[ing as keyof typeof shop.ingredients] ?? 0) >= (need ?? 1) * line.qty
              );
            });
            if (canMakeAll) {
              for (const line of c.order.items) {
                const rec = DISH_RECIPES[line.snack];
                for (const [ing, need] of Object.entries(rec.ingredients)) {
                  shop.ingredients[ing as keyof typeof shop.ingredients] -= (need ?? 1) * line.qty;
                }
                line.delivered = line.qty;
              }
              c.pendingPay = c.order.totalPrice;
              c.pendingQuality = 78;
              const outcome = this.finalizeCustomerPayment(c, shop, onSpeech);
              onTransaction(shop.id, outcome.earned, outcome.satisfaction, outcome.repDelta, false);
              c.state = 'leaving';
              continue;
            }
          }
        }

        // Patience countdown
        const drainRate = c.personality === 'impatient' ? 1.35 : c.personality === 'patient' ? 0.72 : 1.0;
        c.order.patience -= dt * drainRate;

        if (!c.spokenHalfway && c.order.patience < c.order.maxPatience * 0.35) {
          c.spokenHalfway = true;
          onSpeech({
            profile: profileFromGA(c.genderAge),
            speaker: c.name,
            text: 'Bhaya, thodi furti rakho sa, ghani der ho gayi!',
            clip: 'assets/audio/vo_cust_m_impatient.mp3',
            priority: 'low',
          });
        }

        if (c.order.patience <= 0) {
          const react = pickCustomerReactionClip(c.genderAge, 'impatient');
          onSpeech({
            profile: profileFromGA(c.genderAge),
            speaker: c.name,
            text: react.text,
            clip: react.clip,
            priority: 'normal',
          });
          shop.dailyLedger.missedOrders += 1;
          shop.reputation = Math.max(0, shop.reputation - 2);
          onTransaction(shop.id, 0, 10, -2, true);
          c.reactAnim = 'react_angry';
          c.reactTimer = 1.0;
          c.expr = 'angry';
          c.state = 'leaving';
          c.waypointStage = 0;
        }
      } else if (c.state === 'eating_seated') {
        const seat = vis.stations.seatSlots[c.seatIndex];
        if (!seat) {
          const outcome = this.finalizeCustomerPayment(c, shop, onSpeech);
          onTransaction(shop.id, outcome.earned, outcome.satisfaction, outcome.repDelta, false);
          c.state = 'leaving';
          continue;
        }
        _v0.copy(seat.pos).sub(c.pos);
        const sDist = _v0.length();
        if (sDist > 0.3) {
          _v0.divideScalar(sDist);
          c.pos.addScaledVector(_v0, 1.9 * dt);
          c.char.root.position.copy(c.pos);
          c.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
          updateCharacterAnimation(c.char, 'walk', dt, undefined, true, c.expr);
        } else {
          _v1.copy(seat.lookAt).sub(c.pos);
          c.char.root.rotation.y = Math.atan2(-_v1.x, -_v1.z);
          updateCharacterAnimation(c.char, 'sit', dt, undefined, false, c.expr);
          c.eatTimer -= dt;
          if (c.eatTimer <= 0) {
            seat.occupiedBy = null;
            const outcome = this.finalizeCustomerPayment(c, shop, onSpeech);
            onTransaction(shop.id, outcome.earned, outcome.satisfaction, outcome.repDelta, false);
            c.state = 'leaving';
            c.waypointStage = 0;
          }
        }
      } else {
        if (c.reactTimer > 0 && c.reactAnim) {
          c.reactTimer -= dt;
          updateCharacterAnimation(c.char, c.reactAnim, dt, undefined, false, c.expr);
          continue;
        }
        // Leaving through door -> street
        const exitWp = c.waypointStage === 0 ? vis.stations.doorEntryPos : vis.stations.streetSpawnPos;
        _v0.copy(exitWp).sub(c.pos);
        const eLen = _v0.length();
        if (eLen < 0.7) {
          if (c.waypointStage === 0) {
            c.waypointStage = 1;
          } else {
            this.scene.remove(c.char.root);
            disposeObject3D(c.char.root);
            this.shopCustomers.splice(i, 1);
          }
        } else {
          _v0.divideScalar(eLen);
          c.pos.addScaledVector(_v0, 2.2 * dt);
          c.char.root.position.copy(c.pos);
          c.char.root.rotation.y = Math.atan2(-_v0.x, -_v0.z);
          updateCharacterAnimation(c.char, 'walk', dt, undefined, false, c.expr);
        }
      }
    }

    // 6. Competitor daily activity simulation
    this.simTickTimer += dt;
    if (this.simTickTimer >= 5.0) {
      this.simTickTimer = 0;
      if (marketOpen) {
        for (const comp of save.competitors) {
          const drift = (Math.random() - 0.45) * 4;
          comp.customerActivity = Math.max(25, Math.min(98, Math.round(comp.customerActivity + drift)));
          comp.dailyRevenue += Math.round(comp.customerActivity * 1.4);
          comp.reputation = Math.max(20, Math.min(95, comp.reputation + (Math.random() > 0.7 ? 1 : 0)));
        }
      }
    }
  }

  private async spawnCustomerForShop(
    shop: ShopData,
    vis: ShopVisuals,
    queueIndex: number
  ): Promise<void> {
    const prof = CUSTOMER_PROFILES[Math.floor(Math.random() * CUSTOMER_PROFILES.length)];
    const personalities: CustomerPersonality[] = ['patient', 'impatient', 'regular', 'frugal', 'gourmet'];
    const personality = personalities[Math.floor(Math.random() * personalities.length)];

    const spawnPos = vis.stations.streetSpawnPos.clone();
    const char = await createCharacter(
      'assets/models/npc_local.glb',
      SHIRT_PALETTE[Math.floor(Math.random() * SHIRT_PALETTE.length)],
      TURBAN_PALETTE[Math.floor(Math.random() * TURBAN_PALETTE.length)],
      prof.ga !== 'f' && Math.random() > 0.35,
      roleStyleFromGA(prof.ga)
    );
    char.root.position.copy(spawnPos);
    this.scene.add(char.root);

    // Build realistic multi-item or single-item street food order
    const allSnacks: SnackId[] = ['kachori', 'samosa', 'chai', 'bhujia', 'mirchi_bada', 'jalebi'];
    const s1 = allSnacks[Math.floor(Math.random() * allSnacks.length)];
    const lines: ShopOrderLine[] = [{ snack: s1, qty: Math.random() > 0.65 ? 2 : 1, delivered: 0 }];
    if (Math.random() > 0.45) {
      const s2: SnackId = s1 === 'chai' ? 'kachori' : 'chai';
      lines.push({ snack: s2, qty: 1, delivered: 0 });
    }

    const totalPrice = lines.reduce((sum, l) => sum + shop.prices[l.snack] * l.qty, 0);
    const maxPatience = personality === 'patient' ? 68 : personality === 'impatient' ? 42 : 54;
    const custId = `cust_${this.nextCustSeq++}`;

    this.shopCustomers.push({
      id: custId,
      char,
      shopId: shop.id,
      name: prof.name,
      personality,
      genderAge: prof.ga,
      state: 'walking_in',
      pos: spawnPos,
      waypointStage: 0,
      queueIndex,
      seatIndex: -1,
      eatTimer: 0,
      spokenArrival: false,
      spokenHalfway: false,
      pendingPay: 0,
      pendingQuality: 0,
      staffProcessTimer: 0,
      reactTimer: 0,
      reactAnim: null,
      expr: 'neutral',
      deliveredItems: [],
      order: {
        id: `ord_${custId}`,
        customerId: custId,
        customerName: prof.name,
        personality,
        genderAge: prof.ga,
        items: lines,
        acknowledged: false,
        patience: maxPatience,
        maxPatience,
        totalPrice,
        wrongAttempts: 0,
      },
    });
  }
}
