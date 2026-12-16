import { INGREDIENT_COSTS } from '../marwari';
import { DailyHistoryEntry, IngredientId, SaveState, ShopData } from '../types';
import { GameEventBus } from './event_bus';

export const REFUEL_COST = 60;
export const DIAMOND_EXCHANGE_VALUE = 250;
export const SNACK_MIN_PRICE = 5;
export const SNACK_MAX_PRICE = 200;
export const MAX_ORDER_QTY = 50;

/** Clamp an untrusted number to a finite non-negative integer. */
export function sanitizeFiniteNonNegInt(value: unknown, fallback = 0, max = 1_000_000_000): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(max, Math.floor(num)));
}

/** Clamp an untrusted number into a finite bounded range. */
export function sanitizeFiniteClamp(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

/** Compute authoritative ingredient restock cost from canonical domain pricing. */
export function calculateIngredientOrderCost(
  shop: ShopData,
  ing: IngredientId,
  qty: number
): { valid: boolean; qty: number; cost: number } {
  const unitPrice = INGREDIENT_COSTS[ing];
  if (unitPrice === undefined || !Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0 || qty > MAX_ORDER_QTY) {
    return { valid: false, qty: 0, cost: 0 };
  }
  const cost = shop.isJobStall ? 0 : unitPrice * qty;
  return { valid: true, qty, cost };
}

/** Compute authoritative shop upgrade cost and reject invalid/maxed upgrades. */
export function calculateUpgradeCost(
  shop: ShopData,
  key: 'interiorLevel' | 'equipmentLevel' | 'marketingLevel' | 'cleanliness'
): { valid: boolean; cost: number } {
  if (key === 'cleanliness') {
    if (shop.upgrades.cleanliness >= 100) return { valid: false, cost: 0 };
    return { valid: true, cost: 400 };
  }
  const currentLevel = shop.upgrades[key];
  if (!Number.isInteger(currentLevel) || currentLevel < 1 || currentLevel >= 3) {
    return { valid: false, cost: 0 };
  }
  const base = key === 'interiorLevel' ? 2000 : key === 'equipmentLevel' ? 2500 : 1500;
  return { valid: true, cost: base * currentLevel };
}

/** Validate and clamp user-configured snack prices cleanly. */
export function sanitizeSnackPrice(price: unknown, fallback: number): number {
  const num = typeof price === 'number' ? price : Number(price);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(SNACK_MIN_PRICE, Math.min(SNACK_MAX_PRICE, Math.round(num)));
}

export class EconomySystem {
  constructor(private bus: GameEventBus) {}

  public depositToBank(save: SaveState, amount: number): boolean {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    save.stats.money = sanitizeFiniteNonNegInt(save.stats.money);
    save.stats.bankMoney = sanitizeFiniteNonNegInt(save.stats.bankMoney);
    const requested = Math.floor(amount);
    const val = Math.min(save.stats.money, requested);
    if (!Number.isFinite(val) || val <= 0) return false;
    save.stats.money -= val;
    save.stats.bankMoney += val;
    this.bus.emit('bank_transfer', { delta: val });
    return true;
  }

  public withdrawFromBank(save: SaveState, amount: number): boolean {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    save.stats.money = sanitizeFiniteNonNegInt(save.stats.money);
    save.stats.bankMoney = sanitizeFiniteNonNegInt(save.stats.bankMoney);
    const requested = Math.floor(amount);
    const val = Math.min(save.stats.bankMoney, requested);
    if (!Number.isFinite(val) || val <= 0) return false;
    save.stats.bankMoney -= val;
    save.stats.money += val;
    this.bus.emit('bank_transfer', { delta: -val });
    return true;
  }

  public exchangeDiamonds(save: SaveState, count: number): boolean {
    if (!Number.isFinite(count) || !Number.isInteger(count) || count <= 0) return false;
    const avail = sanitizeFiniteNonNegInt(save.stats.diamonds, 0, 999999);
    if (avail < count) return false;
    save.stats.diamonds = avail - count;
    const added = count * DIAMOND_EXCHANGE_VALUE;
    save.stats.money = sanitizeFiniteNonNegInt(save.stats.money) + added;
    this.bus.emit('payment_received', { shopId: 'diamond_exchange', amount: added, source: 'diamond_exchange' });
    return true;
  }

  public getTodayTotals(save: SaveState): {
    revenue: number;
    expenses: number;
    netProfit: number;
    totalBusinessEarnings: number;
  } {
    let revenue = 0;
    let expenses = 0;
    let totalBusinessEarnings = 0;
    for (const s of save.shops) {
      if (s.owned) {
        revenue += sanitizeFiniteNonNegInt(s.dailyRevenue);
        expenses += sanitizeFiniteNonNegInt(s.dailyExpenses);
        totalBusinessEarnings += sanitizeFiniteNonNegInt(s.totalRevenue);
      } else if (s.isJobStall) {
        revenue += sanitizeFiniteNonNegInt(s.dailyLedger.salaryEarned);
      }
    }
    return {
      revenue,
      expenses,
      netProfit: revenue - expenses,
      totalBusinessEarnings,
    };
  }

  public recordDailySnapshot(save: SaveState, fixedDeductions: number): DailyHistoryEntry {
    const safeDeductions = sanitizeFiniteNonNegInt(fixedDeductions);
    let revenue = 0;
    let expenses = safeDeductions;
    let orders = 0;
    let salary = 0;
    for (const s of save.shops) {
      if (s.owned) {
        revenue += sanitizeFiniteNonNegInt(s.dailyRevenue);
        expenses += sanitizeFiniteNonNegInt(s.dailyExpenses);
        orders += sanitizeFiniteNonNegInt(s.dailyLedger.completedOrders);
      } else if (s.isJobStall) {
        orders += sanitizeFiniteNonNegInt(s.dailyLedger.completedOrders);
        salary += sanitizeFiniteNonNegInt(s.dailyLedger.salaryEarned);
      }
    }
    // 2% daily savings interest on bank balance
    save.stats.bankMoney = sanitizeFiniteNonNegInt(save.stats.bankMoney);
    if (save.stats.bankMoney > 0) {
      const interest = Math.round(save.stats.bankMoney * 0.02);
      save.stats.bankMoney += interest;
    }

    const entry: DailyHistoryEntry = {
      day: sanitizeFiniteNonNegInt(save.day, 1),
      revenue,
      expenses,
      netProfit: revenue - expenses,
      orders,
      salary,
    };
    save.dailyHistory.unshift(entry);
    if (save.dailyHistory.length > 14) {
      save.dailyHistory.length = 14;
    }
    return entry;
  }
}
