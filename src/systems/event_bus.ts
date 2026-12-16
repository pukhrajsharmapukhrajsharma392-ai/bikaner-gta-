import { IngredientId, SnackId } from '../types';

export interface GameEventMap {
  arrived_shop: { shopId: string; isJobStall: boolean };
  talked_owner: { employed: boolean };
  shift_started: { shopId: string };
  shop_cleaned: { shopId: string };
  storage_checked: { shopId: string };
  ingredient_collected: { shopId: string; ingredient: IngredientId };
  entered_kitchen: { shopId: string };
  order_acknowledged: { shopId: string; customerId: string };
  dish_prepped: { shopId: string; snack: SnackId };
  dish_cooked: { shopId: string; snack: SnackId; quality: number };
  food_plated: { shopId: string; snack: SnackId };
  order_delivered: { shopId: string; customerId: string; earned: number };
  payment_received: { shopId: string; amount: number; source: 'customer' | 'salary' | 'diamond_exchange' };
  shift_completed: { salary: number; ordersDone: number };
  supply_ordered: { shopId: string; ingredient: IngredientId };
  delivery_arrived: { shopId: string };
  shop_bought: { shopId: string; price: number };
  upgrade_bought: { shopId: string; key: string };
  house_bought: { houseId: string };
  vehicle_bought: { vehicleId: string };
  exercised: { strength: number };
  drank_water: { thirst: number };
  ate_snack: { snack: SnackId };
  door_toggled: { doorId: string; open: boolean };
  prop_moved: { propId: string };
  bank_transfer: { delta: number };
}

type Listener<K extends keyof GameEventMap> = (payload: GameEventMap[K]) => void;

export class GameEventBus {
  private listeners = new Map<keyof GameEventMap, Set<Listener<never>>>();

  public on<K extends keyof GameEventMap>(event: K, fn: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<never>);
    return () => {
      set?.delete(fn as Listener<never>);
    };
  }

  public emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        (fn as Listener<K>)(payload);
      } catch (err) {
        console.error(`[EventBus] listener error for ${String(event)}:`, err);
      }
    }
  }
}
