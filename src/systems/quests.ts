import { QuestData, QuestSaveState, SaveState } from '../types';
import { GameEventBus } from './event_bus';

export function createDefaultQuests(): QuestData[] {
  return [
    {
      id: 'q_daily_job',
      title: 'Aaj Ro Kaam Pooro Karno Hai',
      category: 'daily',
      description: 'Bhanwarlalji ki dukaan par imaandari se poora kaam karke ₹500 dihadi kamao.',
      rewardText: '₹500 Dihadi • +3 Saakh • +60 XP',
      rewardMoney: 0, // paid by employer salary system directly
      rewardRep: 0,
      rewardXp: 60,
      active: true,
      completed: false,
      steps: [
        { id: 's_arrive', text: 'Dukaan par pahuncho', hint: 'Kote Gate ke paas Bhanwarji Ka Kachori Thela par jao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_owner', text: 'Malik se baat karo', hint: 'Bhanwarlalji ke paas jaa ke [E] se naukri & duty shuru karo', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_order', text: 'Counter par order lo', hint: 'Counter ponchho, bhandar check karo aur gahak ka order lo [E]', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_kitchen', text: 'Rasoi mein jao', hint: 'Thele ke peeche taiyari patiya aur kadhai ke paas jao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_cook', text: 'Kachori / nashta taiyar karo', hint: 'Patiya par shape deke kadhai ya chai bhatti mein pakao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_plate', text: 'Plate mein khana rakho', hint: 'Paka hua nashta jhara se nikal ke haath ya counter thali par rakho', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_deliver', text: 'Gahak tak order pahunchao', hint: 'Thali leke line mein khade gahak ke paas [E] dabao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_payment', text: 'Payment prapt karo', hint: 'Gahak nashta karke counter par payment dega', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_more', text: 'Agle orders poore karo', hint: 'Aaj ke baaki gahak orders poore karo', targetCount: 3, currentCount: 0, completed: false },
        { id: 's_close', text: 'Dukaan band karke malik se dihadi lo', hint: 'Counter ponchho aur Bhanwarlalji se ₹500 lo [E]', targetCount: 1, currentCount: 0, completed: false },
      ],
    },
    {
      id: 'q_akhara_health',
      title: 'Sehat Aur Akhara Ki Kasrat',
      category: 'side',
      description: 'Bikaner ki dhoop mein matke se thanda paani piyo aur Akhara mein kasrat karke taaqat badhao.',
      rewardText: '₹150 • +2 Saakh • +40 XP',
      rewardMoney: 150,
      rewardRep: 2,
      rewardXp: 40,
      active: false,
      completed: false,
      steps: [
        { id: 's_water', text: 'Matka se paani piyo', hint: 'Dukaan ke paas mitti ke Matka par [E] dabao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_gym', text: 'Akhara mein kasrat karo', hint: 'Kote Gate East mein Akhara par jaa ke kasrat karo [E]', targetCount: 2, currentCount: 0, completed: false },
      ],
    },
    {
      id: 'q_first_shop',
      title: 'Pehli Khud Ki Dukaan Kharido',
      category: 'story',
      description: 'Mehnat se ₹5,000 jodo aur Chhoti Kachori Dukaan kharid kar apna dhandha jamao.',
      rewardText: '+10 Saakh • +150 XP',
      rewardMoney: 250,
      rewardRep: 10,
      rewardXp: 150,
      active: false,
      completed: false,
      steps: [
        { id: 's_buy_shop', text: 'Chhoti Kachori Dukaan kharido (₹5,000)', hint: 'Map [M] mein peeli dukaan dekho aur kharidne ke liye [E] dabao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_own_prep', text: 'Khud ki dukaan mein nashta pakao', hint: 'Apni dukaan ki rasoi mein nashta banao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_own_pay', text: 'Apni dukaan se kamai karo', hint: 'Gahakon ko nashta paros ke paise kamao', targetCount: 2, currentCount: 0, completed: false },
      ],
    },
    {
      id: 'q_supply_delivery',
      title: 'Thok Mandi Supply Order',
      category: 'delivery',
      description: 'Laptop ya bhandar se thok kachha maal mangwao aur delivery receive karo.',
      rewardText: '₹200 Bonus • +3 Saakh',
      rewardMoney: 200,
      rewardRep: 3,
      rewardXp: 50,
      active: false,
      completed: false,
      steps: [
        { id: 's_ord', text: 'Thok kachha maal order karo', hint: 'Bhandar rack ya Laptop se supply mangwao', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_deliv', text: 'Delivery aane par maal sambhalo', hint: 'Thoda wait karo, saamaan aane par ghanti bajegi', targetCount: 1, currentCount: 0, completed: false },
      ],
    },
    {
      id: 'q_shop_upgrade',
      title: 'Dukaan Ki Chamak Aur Upgrade',
      category: 'shop',
      description: 'Dukaan ke equipment/interior upgrade karo aur counter saaf rakho.',
      rewardText: '₹400 Bonus • +5 Saakh',
      rewardMoney: 400,
      rewardRep: 5,
      rewardXp: 80,
      active: false,
      completed: false,
      steps: [
        { id: 's_upg', text: 'Laptop se dukaan upgrade kharido', hint: 'Apni dukaan ke Laptop par jaa ke Upgrade tab kholo', targetCount: 1, currentCount: 0, completed: false },
        { id: 's_clean2', text: 'Dukaan ki poori safai karo', hint: 'Counter ponchh ke cleanliness 100% karo', targetCount: 1, currentCount: 0, completed: false },
      ],
    },
    {
      id: 'q_buy_vehicle',
      title: 'Bikaneri Sawari Kharido',
      category: 'expansion',
      description: 'Tez vyapar yatra ke liye khud ka Chetak Scooter, Auto ya Sedan kharido.',
      rewardText: '+4 Saakh • +90 XP',
      rewardMoney: 300,
      rewardRep: 4,
      rewardXp: 90,
      active: false,
      completed: false,
      steps: [
        { id: 's_veh', text: 'Naya vehicle kharido', hint: 'Station Road ya Bazaar mein khade vehicle ke paas [E] dabao', targetCount: 1, currentCount: 0, completed: false },
      ],
    },
    {
      id: 'q_competitor_beat',
      title: 'Bazaar Mein Naam Aur Muqabala',
      category: 'competitor',
      description: 'Shehar ke competitors se aage niklo — 2 dukaan kharido aur badhiya seva do.',
      rewardText: '₹1,500 Inaam • +12 Saakh',
      rewardMoney: 1500,
      rewardRep: 12,
      rewardXp: 200,
      active: false,
      completed: false,
      steps: [
        { id: 's_two_shops', text: '2 ya zyada dukaan kharido', hint: 'Map [M] se bikau dukaan chun ke kharido', targetCount: 2, currentCount: 0, completed: false },
        { id: 's_comp_orders', text: 'Gahak khush karke payment lo', hint: 'Taaza aur sunahri nashta paros ke Saakh badhao', targetCount: 6, currentCount: 0, completed: false },
      ],
    },
    {
      id: 'q_haveli_home',
      title: 'Mhara Ghar Aur Bikaner Ka Seth',
      category: 'story',
      description: 'Residential Colony mein khud ka ghar kharido aur Bikaner ke naami Seth bano.',
      rewardText: '₹2,500 • +15 Saakh • +300 XP',
      rewardMoney: 2500,
      rewardRep: 15,
      rewardXp: 300,
      active: false,
      completed: false,
      steps: [
        { id: 's_house', text: 'Khud ka ghar kharido', hint: 'South mein Residential Colony jaa ke ghar ke door par [E] dabao', targetCount: 1, currentCount: 0, completed: false },
      ],
    },
  ];
}

export function createDefaultQuestSaveState(): QuestSaveState {
  return {
    activeQuestId: 'q_daily_job',
    quests: createDefaultQuests(),
    trackerCollapsed: false,
    lastProgressAtMs: Date.now(),
  };
}

export function resetDailyJobQuest(state: QuestSaveState): void {
  const fresh = createDefaultQuests().find((q) => q.id === 'q_daily_job')!;
  const idx = state.quests.findIndex((q) => q.id === 'q_daily_job');
  if (idx >= 0) {
    state.quests[idx] = fresh;
  } else {
    state.quests.unshift(fresh);
  }
  state.activeQuestId = 'q_daily_job';
  state.lastProgressAtMs = Date.now();
}

export class QuestSystem {
  private unsubscribers: Array<() => void> = [];

  constructor(
    private bus: GameEventBus,
    private getSave: () => SaveState,
    private onQuestEvent: (kind: 'step' | 'complete', title: string, rewardText?: string) => void
  ) {
    this.bindEvents();
  }

  public dispose(): void {
    for (const u of this.unsubscribers) u();
    this.unsubscribers = [];
  }

  public getActiveQuest(): QuestData {
    const qs = this.getSave().questState;
    return qs.quests.find((q) => q.id === qs.activeQuestId) ?? qs.quests[0];
  }

  public setActiveQuest(questId: string): void {
    const qs = this.getSave().questState;
    const target = qs.quests.find((q) => q.id === questId);
    if (!target) return;
    for (const q of qs.quests) q.active = q.id === questId;
    qs.activeQuestId = questId;
    qs.lastProgressAtMs = Date.now();
  }

  public getCurrentStep(quest: QuestData) {
    return quest.steps.find((s) => !s.completed) ?? quest.steps[quest.steps.length - 1];
  }

  public getContextualHint(): string | null {
    const save = this.getSave();
    const qs = save.questState;
    const active = this.getActiveQuest();
    if (active.completed) return null;
    const step = this.getCurrentStep(active);
    if (!step) return null;

    if (active.id === 'q_daily_job' && step.id === 's_order' && save.job.shiftActive && save.job.phase === 'morning_prep') {
      return 'Subah ki safai aur bhandar check poora karo, phir gahak ka order lo [E]';
    }
    const idleSec = (Date.now() - qs.lastProgressAtMs) / 1000;
    if (idleSec > 18) {
      return step.hint;
    }
    return null;
  }

  private advanceStep(questId: string, stepId: string, amount = 1, requirePrev = true): void {
    const save = this.getSave();
    const q = save.questState.quests.find((x) => x.id === questId);
    if (!q || q.completed) return;

    const idx = q.steps.findIndex((s) => s.id === stepId);
    if (idx < 0) return;
    const step = q.steps[idx];
    if (step.completed) return;

    if (requirePrev && idx > 0 && !q.steps[idx - 1].completed) {
      return;
    }

    step.currentCount = Math.min(step.targetCount, step.currentCount + amount);
    save.questState.lastProgressAtMs = Date.now();

    if (step.currentCount >= step.targetCount) {
      step.completed = true;
      const allDone = q.steps.every((s) => s.completed);
      if (allDone) {
        q.completed = true;
        if (q.rewardMoney > 0) save.stats.money += q.rewardMoney;
        if (q.rewardRep > 0) save.stats.reputation = Math.min(100, save.stats.reputation + q.rewardRep);
        if (q.rewardXp > 0) save.stats.xp += q.rewardXp;
        save.stats.diamonds = (save.stats.diamonds ?? 0) + 5;
        this.onQuestEvent('complete', q.title, q.rewardText);
        // Auto-select next incomplete quest
        const next = save.questState.quests.find((x) => !x.completed);
        if (next) this.setActiveQuest(next.id);
      } else {
        this.onQuestEvent('step', step.text);
      }
    }
  }

  private bindEvents(): void {
    this.unsubscribers.push(
      this.bus.on('arrived_shop', ({ isJobStall }) => {
        if (isJobStall) this.advanceStep('q_daily_job', 's_arrive');
      }),
      this.bus.on('talked_owner', ({ employed }) => {
        if (employed) this.advanceStep('q_daily_job', 's_owner', 1, false);
      }),
      this.bus.on('shift_started', () => {
        this.advanceStep('q_daily_job', 's_arrive', 1, false);
        this.advanceStep('q_daily_job', 's_owner', 1, false);
      }),
      this.bus.on('order_acknowledged', ({ shopId }) => {
        if (shopId === 'job_bhanwar') {
          this.advanceStep('q_daily_job', 's_order', 1, true);
        }
      }),
      this.bus.on('entered_kitchen', ({ shopId }) => {
        if (shopId === 'job_bhanwar') {
          this.advanceStep('q_daily_job', 's_kitchen', 1, true);
        }
      }),
      this.bus.on('dish_prepped', ({ shopId, snack }) => {
        if (shopId === 'job_bhanwar') {
          this.advanceStep('q_daily_job', 's_kitchen', 1, true);
          if (snack === 'bhujia') {
            this.advanceStep('q_daily_job', 's_cook', 1, true);
          }
        }
      }),
      this.bus.on('dish_cooked', ({ shopId }) => {
        if (shopId === 'job_bhanwar') {
          this.advanceStep('q_daily_job', 's_cook', 1, true);
        } else {
          this.advanceStep('q_first_shop', 's_own_prep', 1, false);
        }
      }),
      this.bus.on('food_plated', ({ shopId }) => {
        if (shopId === 'job_bhanwar') {
          this.advanceStep('q_daily_job', 's_plate', 1, true);
        }
      }),
      this.bus.on('order_delivered', ({ shopId }) => {
        if (shopId === 'job_bhanwar') {
          this.advanceStep('q_daily_job', 's_order', 1, true);
          this.advanceStep('q_daily_job', 's_kitchen', 1, true);
          this.advanceStep('q_daily_job', 's_cook', 1, true);
          this.advanceStep('q_daily_job', 's_plate', 1, true);
          this.advanceStep('q_daily_job', 's_deliver', 1, true);
        }
      }),
      this.bus.on('payment_received', ({ shopId, source }) => {
        if (source === 'customer') {
          if (shopId === 'job_bhanwar') {
            const q = this.getSave().questState.quests.find((x) => x.id === 'q_daily_job');
            const payStep = q?.steps.find((s) => s.id === 's_payment');
            if (payStep && !payStep.completed) {
              this.advanceStep('q_daily_job', 's_payment', 1, true);
            } else {
              this.advanceStep('q_daily_job', 's_more', 1, true);
            }
          } else {
            this.advanceStep('q_first_shop', 's_own_pay', 1, true);
            this.advanceStep('q_competitor_beat', 's_comp_orders', 1, false);
          }
        }
      }),
      this.bus.on('shift_completed', () => {
        this.advanceStep('q_daily_job', 's_close', 1, false);
      }),
      this.bus.on('drank_water', () => {
        this.advanceStep('q_akhara_health', 's_water', 1, false);
      }),
      this.bus.on('exercised', () => {
        this.advanceStep('q_akhara_health', 's_gym', 1, false);
      }),
      this.bus.on('shop_bought', () => {
        this.advanceStep('q_first_shop', 's_buy_shop', 1, false);
        this.advanceStep('q_competitor_beat', 's_two_shops', 1, false);
      }),
      this.bus.on('supply_ordered', () => {
        this.advanceStep('q_supply_delivery', 's_ord', 1, false);
      }),
      this.bus.on('delivery_arrived', () => {
        this.advanceStep('q_supply_delivery', 's_deliv', 1, false);
      }),
      this.bus.on('upgrade_bought', () => {
        this.advanceStep('q_shop_upgrade', 's_upg', 1, false);
      }),
      this.bus.on('shop_cleaned', ({ shopId }) => {
        if (shopId !== 'job_bhanwar') {
          this.advanceStep('q_shop_upgrade', 's_clean2', 1, false);
        }
      }),
      this.bus.on('vehicle_bought', () => {
        this.advanceStep('q_buy_vehicle', 's_veh', 1, false);
      }),
      this.bus.on('house_bought', () => {
        this.advanceStep('q_haveli_home', 's_house', 1, false);
      })
    );
  }
}
