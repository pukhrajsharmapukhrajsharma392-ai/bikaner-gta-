import { DailyHistoryEntry, SaveState } from '../types';
import { GameEventBus } from './event_bus';

export class EconomySystem {
  constructor(private bus: GameEventBus) {}

  public depositToBank(save: SaveState, amount: number): boolean {
    const val = Math.min(save.stats.money, Math.max(0, Math.floor(amount)));
    if (val <= 0) return false;
    save.stats.money -= val;
    save.stats.bankMoney += val;
    this.bus.emit('bank_transfer', { delta: val });
    return true;
  }

  public withdrawFromBank(save: SaveState, amount: number): boolean {
    const val = Math.min(save.stats.bankMoney, Math.max(0, Math.floor(amount)));
    if (val <= 0) return false;
    save.stats.bankMoney -= val;
    save.stats.money += val;
    this.bus.emit('bank_transfer', { delta: -val });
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
        revenue += s.dailyRevenue;
        expenses += s.dailyExpenses;
        totalBusinessEarnings += s.totalRevenue;
      } else if (s.isJobStall) {
        revenue += s.dailyLedger.salaryEarned;
        expenses += 0;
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
    let revenue = 0;
    let expenses = fixedDeductions;
    let orders = 0;
    let salary = 0;
    for (const s of save.shops) {
      if (s.owned) {
        revenue += s.dailyRevenue;
        expenses += s.dailyExpenses;
        orders += s.dailyLedger.completedOrders;
      } else if (s.isJobStall) {
        orders += s.dailyLedger.completedOrders;
        salary += s.dailyLedger.salaryEarned;
      }
    }
    // 2% daily savings interest on bank balance
    if (save.stats.bankMoney > 0) {
      const interest = Math.round(save.stats.bankMoney * 0.02);
      save.stats.bankMoney += interest;
    }

    const entry: DailyHistoryEntry = {
      day: save.day,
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
