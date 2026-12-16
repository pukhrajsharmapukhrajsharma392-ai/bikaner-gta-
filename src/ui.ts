import {
  CHAPTERS,
  DISH_RECIPES,
  formatMarwariTime,
  getLocalityName,
  INGREDIENT_COSTS,
  INGREDIENT_NAMES,
  PERSONALITY_LABELS,
  SHIFT_PHASE_LABELS,
  SNACK_NAMES,
  toMarwariDigits,
  WEATHER_LABELS,
} from './marwari';
import { AudioEngine } from './audio';
import {
  MenuHostCallbacks,
  renderBusinessMenu,
  renderCharacterProfileMenu,
  renderDailyReportMenu,
  renderInventoryMenu,
  renderMissionJournalMenu,
  renderPauseMenu,
  renderSaveLoadMenu,
  renderSettingsMenu,
  renderShopHubMenu,
  renderTutorialMenu,
  renderVehicleMenu,
} from './systems/menus';
import { REFUEL_COST } from './systems/economy';
import { GtaSmartphone, SmartphoneAppId } from './systems/smartphone';
import {
  BIKANER_GIS_LANDMARKS,
  BIKANER_GIS_ROADS,
  GOAL_PARK_POLYGON,
  PUBLIC_PARK_RESERVOIR_POLYGON,
  SOORSAGAR_LAKE_POLYGON,
} from './systems/bikaner_gis';
import { formatOrderSummary, ShopCustomerAgent } from './traffic_customers';
import {
  CarriedItem,
  CookingSlot,
  GraphicsSettings,
  HouseData,
  IngredientId,
  SaveState,
  ShopData,
  SnackId,
  VehicleData,
} from './types';

export interface UiCallbacks {
  onSaveRequested: () => Promise<void>;
  onResetGame: () => Promise<void>;
  onImportSave: (save: SaveState) => Promise<void>;
  onReturnTitle: () => void;
  onToggleCamera: () => void;
  onJobAccept: () => void;
  onStartMorningShift: () => void;
  onCompleteShiftWithOwner: () => void;
  onEatSnack: (snack: SnackId) => void;
  onBuyShop: (shopId: string) => void;
  onOrderIngredient: (shopId: string, ing: IngredientId, qty: number, cost: number) => void;
  onPickIngredient: (shopId: string, ing: IngredientId) => void;
  onStartPrepDish: (shopId: string, snack: SnackId) => void;
  onDropInKadhai: (shopId: string) => void;
  onTakeFromKadhai: (shopId: string, slotId: string) => void;
  onTeaAction: (shopId: string, action: 'start' | 'add_all' | 'stir' | 'pour' | 'discard') => void;
  onCounterAction: (shopId: string, action: 'ack_order' | 'place_tray' | 'pickup_tray' | 'clean' | 'repair') => void;
  onDiscardCarried: () => void;
  onBuyUpgrade: (shopId: string, key: 'interiorLevel' | 'equipmentLevel' | 'marketingLevel' | 'cleanliness', cost: number) => void;
  onToggleStaff: (shopId: string, empId: string) => void;
  onUpdatePrice: (shopId: string, snackId: SnackId, price: number) => void;
  onBuyHouse: (houseId: string) => void;
  onSleep: () => void;
  onCustomizePlayer: (shirtColor: string, hasTurban: boolean, turbanColor: string) => void;
  onBuyVehicle: (vehicleId: string) => void;
  onTestDriveVehicle?: (vehicleId: string) => void;
  onRefuelVehicle: (vehicleId: string) => void;
  onRepairVehicle?: (vehicleId: string) => void;
  onSetNavTarget: (label: string, x: number, z: number) => void;
  onFastTravel?: (label: string, x: number, z: number, yaw?: number) => boolean;
  onAudioSettingsChanged: () => void;
  onGraphicsSettingsChanged: (next: GraphicsSettings) => void;
  onSelectQuest: (questId: string) => void;
  onToggleQuestTracker: () => void;
  onBankTransfer: (mode: 'deposit' | 'withdraw', amount: number) => boolean;
  onExchangeDiamonds?: (count: number) => boolean;
  onOpenShopLaptopById: (shopId: string) => void;
  onModalToggle: (open: boolean) => void;
  getTelemetry?: () => {
    gpuRenderer: string;
    hardwareRecommended: string;
    drawCalls: number;
    triangles: number;
    frameMs: number;
    p95FrameMs: number;
    recastActive: boolean;
  };
}

export class MarwariUI {
  private elMoney = document.getElementById('hud-money')!;
  private elDiamonds = document.getElementById('hud-diamonds');
  private elCustomers = document.getElementById('hud-customers');
  private elLocTop = document.getElementById('hud-location-top');
  private elWeatherIco = document.getElementById('hud-weather-ico');
  private elTriHealth = document.getElementById('tri-health') as HTMLElement | null;
  private elTriStamina = document.getElementById('tri-stamina') as HTMLElement | null;
  private elTriMood = document.getElementById('tri-mood') as HTMLElement | null;
  private elBank = document.getElementById('hud-bank')!;
  private elIncome = document.getElementById('hud-income')!;
  private elExpenses = document.getElementById('hud-expenses')!;
  private elRep = document.getElementById('hud-rep')!;
  private elEarnings = document.getElementById('hud-earnings')!;
  private elName = document.getElementById('hud-player-name')!;
  private elProf = document.getElementById('hud-profession')!;
  private elLevelRep = document.getElementById('hud-level-rep')!;
  private elBarXp = document.getElementById('bar-xp') as HTMLElement;
  private elTime = document.getElementById('hud-time')!;
  private elLoc = document.getElementById('hud-location')!;
  private elFps = document.getElementById('hud-fps')!;
  private lastWeatherKey = '';
  public smartphone: GtaSmartphone;

  private elQtProg = document.getElementById('qt-progress')!;
  private elQtBody = document.getElementById('qt-body') as HTMLElement;
  private elQtTitle = document.getElementById('qt-title')!;
  private elQtSteps = document.getElementById('qt-steps')!;
  private elQtHint = document.getElementById('qt-hint') as HTMLElement;
  private elQtReward = document.getElementById('qt-reward')!;
  private elQtCollapseBtn = document.getElementById('btn-qt-collapse')!;

  private elPrompt = document.getElementById('interaction-prompt')!;
  private elSubBox = document.getElementById('subtitle-box')!;
  private elSubSpeaker = document.getElementById('subtitle-speaker')!;
  private elSubText = document.getElementById('subtitle-text')!;
  private elToasts = document.getElementById('hud-center-top')!;
  private elModalBackdrop = document.getElementById('modal-backdrop')!;
  private elDefaultModalWrap = document.getElementById('default-modal-wrap') as HTMLElement;
  private elSimModalSlot = document.getElementById('sim-modal-slot') as HTMLElement;
  private elModalTitle = document.getElementById('modal-title')!;
  private elModalBody = document.getElementById('modal-body')!;
  private elWorkHud = document.getElementById('work-hud')!;
  private elKitchenTimers = document.getElementById('kitchen-timers')!;
  private elCarriedPill = document.getElementById('carried-pill')!;
  private elCamBtn = document.getElementById('btn-cam')!;
  private elCrosshair = document.getElementById('fp-crosshair')!;
  private minimap = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private minimapCtx = this.minimap.getContext('2d')!;

  private displayedMoney = 0;
  private displayedBank = 0;
  private subtitleTimer = 0;
  public isModalOpen = false;
  private laptopTab: 'supply' | 'stock' | 'accounts' | 'comp' | 'upgrades' | 'staff' | 'stats' = 'supply';
  private activePromptAction: (() => void) | null = null;
  private lastWorkHtml = '';
  private lastQuestHtml = '';
  private lastCarriedHtml = '';
  private lastTimersHtml = '';
  private latestSave: SaveState | null = null;
  private latestCarried: CarriedItem | null = null;
  private latestFps = 60;
  private minimapTimer = 0.1;

  constructor(private audio: AudioEngine, private cb: UiCallbacks) {
    document.getElementById('modal-close')!.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.closeModal();
    });
    this.elModalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.elModalBackdrop) {
        this.audio.playSfx('click');
        this.closeModal();
      }
    });
    this.elPrompt.addEventListener('click', () => {
      if (this.activePromptAction) {
        this.audio.playSfx('click');
        this.activePromptAction();
      }
    });
    document.getElementById('btn-save')!.addEventListener('click', () => {
      this.audio.playSfx('click');
      void this.cb.onSaveRequested();
    });
    document.getElementById('btn-cam')!.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.cb.onToggleCamera();
    });
    document.getElementById('btn-pause')!.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.openSubMenu('pause');
    });
    document.getElementById('btn-journal')!.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.openSubMenu('journal');
    });
    document.getElementById('qt-toggle')!.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.cb.onToggleQuestTracker();
    });

    this.smartphone = new GtaSmartphone({
      onOpenApp: (app: SmartphoneAppId) => {
        this.openSubMenu(app);
      },
      onQuickSave: () => {
        void this.cb.onSaveRequested();
      },
      onToggleCam: () => {
        this.cb.onToggleCamera();
      },
      onToggle: (open: boolean) => {
        if (open) {
          this.setPrompt(null, null);
          if (this.latestSave) this.smartphone.syncState(this.latestSave);
        }
      },
      onPlayClick: () => this.audio.playSfx('click'),
    });

    document.getElementById('btn-phone')?.addEventListener('click', () => {
      this.audio.playSfx('click');
      if (this.isModalOpen) this.closeModal();
      this.toggleSmartphone();
    });
    document.getElementById('btn-settings')?.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.smartphone.setOpen(false);
      this.openSubMenu('settings');
    });
    document.getElementById('btn-exit-game')?.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.smartphone.setOpen(false);
      this.openSubMenu('pause');
    });
    document.getElementById('hud-top-left')?.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.smartphone.setOpen(false);
      this.openSubMenu('profile');
    });
    document.getElementById('btn-top-cash-plus')?.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.smartphone.setOpen(false);
      this.openSubMenu('business');
    });
    document.getElementById('btn-top-diamond-plus')?.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.smartphone.setOpen(false);
      this.openSubMenu('business');
    });
    document.getElementById('btn-dismiss-rotate')?.addEventListener('click', () => {
      this.audio.playSfx('click');
      document.body.classList.add('rotate-dismissed');
    });
  }

  public toggleSmartphone(): boolean {
    const next = this.smartphone.toggle();
    if (next && this.latestSave) this.smartphone.syncState(this.latestSave);
    return next;
  }

  public showToast(msg: string): void {
    while (this.elToasts.children.length >= 2) {
      this.elToasts.firstElementChild?.remove();
    }
    const div = document.createElement('div');
    div.className = 'toast-banner';
    div.textContent = msg;
    this.elToasts.appendChild(div);
    setTimeout(() => {
      div.remove();
    }, 3200);
  }

  public showSubtitle(speaker: string, text: string, duration = 4.2): void {
    this.elSubSpeaker.textContent = speaker;
    this.elSubText.textContent = text;
    this.elSubBox.style.display = 'block';
    this.subtitleTimer = duration;
  }

  public showSaveIndicator(): void {
    const el = document.getElementById('save-indicator')!;
    el.style.display = 'block';
    setTimeout(() => {
      el.style.display = 'none';
    }, 1800);
  }

  public setPrompt(label: string | null, action: (() => void) | null): void {
    if (!label || this.isModalOpen) {
      this.elPrompt.style.display = 'none';
      this.activePromptAction = null;
    } else {
      this.elPrompt.textContent = label;
      this.elPrompt.style.display = 'inline-flex';
      this.activePromptAction = action;
    }
  }

  public formatCarriedLabel(carried: CarriedItem | null): string {
    if (!carried) return 'Haath Khaali';
    if (carried.kind === 'cloth') return 'Safai Ro Kapdo';
    if (carried.kind === 'ingredient') return `${INGREDIENT_NAMES[carried.ingredient]} x${toMarwariDigits(carried.qty)}`;
    if (carried.kind === 'raw_shaped') return `Kachho ${SNACK_NAMES[carried.snack]} x${toMarwariDigits(carried.qty)}`;
    if (carried.kind === 'prop') return `${carried.label} (${carried.weightKg} kg)`;
    return (
      'Thaali: ' +
      carried.items
        .map((it) => `${SNACK_NAMES[it.snack]}${it.burnt ? ' (Jalyo)' : ''}`)
        .join(', ')
    );
  }

  public updateHUD(
    save: SaveState,
    dt: number,
    activeShop: ShopData | null,
    shopCustomers: ShopCustomerAgent[],
    cookingSlots: CookingSlot[],
    carried: CarriedItem | null,
    inVehicle: boolean,
    extras?: {
      questHint?: string | null;
      fps?: number;
      frameMs?: number;
      todayRevenue?: number;
      todayExpenses?: number;
      totalBizEarnings?: number;
    }
  ): void {
    this.latestSave = save;
    this.latestCarried = carried;
    if (extras?.fps !== undefined) this.latestFps = extras.fps;

    if (Math.abs(this.displayedMoney - save.stats.money) > 0.5) {
      this.displayedMoney += (save.stats.money - this.displayedMoney) * Math.min(1, dt * 9);
    } else {
      this.displayedMoney = save.stats.money;
    }
    if (Math.abs(this.displayedBank - save.stats.bankMoney) > 0.5) {
      this.displayedBank += (save.stats.bankMoney - this.displayedBank) * Math.min(1, dt * 9);
    } else {
      this.displayedBank = save.stats.bankMoney;
    }

    const locName = getLocalityName(save.playerPos.x, save.playerPos.z);
    const needXp = Math.max(100, save.stats.level * 100);
    const xpPct = Math.min(100, Math.round((save.stats.xp / needXp) * 100));

    const isNightWeather = save.timeOfDayMinutes >= 19 * 60 || save.timeOfDayMinutes < 5 * 60;
    const weatherKey = `${save.weather}_${isNightWeather ? 'n' : 'd'}`;
    if (this.elWeatherIco && weatherKey !== this.lastWeatherKey) {
      this.lastWeatherKey = weatherKey;
      this.elWeatherIco.innerHTML =
        save.weather === 'rain' || save.weather === 'thunderstorm'
          ? '<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="M5 13a3.5 3.5 0 0 1-.2-7A4.8 4.8 0 0 1 14 7.2 3 3 0 0 1 14.5 13H5zm1.5 2-.8 2.5m4.3-2.5-.8 2.5m4.3-2.5-.8 2.5" stroke="currentColor" stroke-width="1.3"/></svg>'
          : isNightWeather
          ? '<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="M14.5 13.5A6.5 6.5 0 0 1 7.5 3a6.5 6.5 0 1 0 9.5 8.5 6.2 6.2 0 0 1-2.5 2z"/></svg>'
          : '<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><circle cx="10" cy="10" r="4"/><path d="M10 1.5v2.2M10 16.3v2.2M1.5 10h2.2M16.3 10h2.2M4 4l1.6 1.6M14.4 14.4L16 16M16 4l-1.6 1.6M5.6 14.4L4 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    }
    this.elName.textContent = save.stats.name;
    this.elProf.textContent = save.stats.profession;
    this.elTime.textContent = `Day: ${toMarwariDigits(save.day)} | ${formatMarwariTime(save.timeOfDayMinutes)}`;
    this.elLevelRep.textContent = `Level ${toMarwariDigits(save.stats.level)}`;
    if (this.elLocTop) this.elLocTop.textContent = locName;
    this.elBarXp.style.width = `${xpPct}%`;
    this.elLoc.textContent = locName;

    this.elMoney.textContent = `₹${Math.round(this.displayedMoney).toLocaleString('en-IN')}`;
    if (this.elDiamonds) this.elDiamonds.textContent = toMarwariDigits(save.stats.diamonds ?? 0);
    if (this.elCustomers) this.elCustomers.textContent = toMarwariDigits(save.stats.customersServed ?? 0);
    this.elBank.textContent = `₹${Math.round(this.displayedBank).toLocaleString('en-IN')}`;
    this.elIncome.textContent = `₹${(extras?.todayRevenue ?? 0).toLocaleString('en-IN')}`;
    this.elExpenses.textContent = `₹${(extras?.todayExpenses ?? 0).toLocaleString('en-IN')}`;
    const starRating = (save.stats.reputation / 20).toFixed(1);
    this.elRep.textContent = `★ ${starRating}`;
    this.elEarnings.textContent = `₹${(extras?.totalBizEarnings ?? 0).toLocaleString('en-IN')}`;
    if (this.elTriHealth) this.elTriHealth.style.width = `${Math.max(0, Math.min(100, save.stats.health))}%`;
    if (this.elTriStamina) this.elTriStamina.style.width = `${Math.max(0, Math.min(100, save.stats.stamina))}%`;
    if (this.elTriMood) this.elTriMood.style.width = `${Math.max(0, Math.min(100, save.stats.mood))}%`;
    this.smartphone.syncState(save);

    if (save.graphicsSettings.showFps) {
      this.elFps.style.display = 'block';
      this.elFps.textContent = `${extras?.fps ?? this.latestFps} FPS • ${extras?.frameMs ?? 16.6}ms`;
    } else {
      this.elFps.style.display = 'none';
    }

    this.elCamBtn.textContent = save.cameraMode === 'first' ? '1st Cam' : '3rd Cam';
    this.elCrosshair.style.display = save.cameraMode === 'first' && !inVehicle && !this.isModalOpen ? 'block' : 'none';

    const setBar = (key: string, val: number) => {
      const cl = Math.max(0, Math.min(100, Math.round(val)));
      const bar = document.getElementById(`bar-${key}`) as HTMLElement | null;
      const valEl = document.getElementById(`val-${key}`);
      const rowEl = document.getElementById(`sr-${key}`);
      if (bar) bar.style.width = `${cl}%`;
      if (valEl) valEl.textContent = `${cl}%`;
      if (rowEl) rowEl.classList.toggle('stat-critical', cl < 22);
    };
    setBar('health', save.stats.health);
    setBar('stamina', save.stats.stamina);
    setBar('hunger', save.stats.hunger);
    setBar('thirst', save.stats.thirst);
    setBar('energy', save.stats.energy);
    setBar('strength', save.stats.strength);
    setBar('mood', save.stats.mood);

    // Live Left Quest Tracker
    const qs = save.questState;
    const activeQ = qs.quests.find((q) => q.id === qs.activeQuestId) ?? qs.quests[0];
    this.elQtBody.style.display = qs.trackerCollapsed ? 'none' : 'block';
    this.elQtCollapseBtn.textContent = qs.trackerCollapsed ? '+' : '−';
    if (activeQ) {
      const doneCnt = activeQ.steps.filter((st) => st.completed).length;
      const currentIdx = activeQ.steps.findIndex((st) => !st.completed);
      const qHtml =
        `${activeQ.id}|${doneCnt}|${activeQ.steps.length}|${extras?.questHint ?? ''}|` +
        activeQ.steps.map((st) => `${st.completed ? 1 : 0}:${st.currentCount}`).join(',');
      if (qHtml !== this.lastQuestHtml) {
        this.lastQuestHtml = qHtml;
        this.elQtProg.textContent = `${toMarwariDigits(doneCnt)}/${toMarwariDigits(activeQ.steps.length)}`;
        this.elQtTitle.textContent = activeQ.title;
        this.elQtReward.textContent = `Reward: ${activeQ.rewardText} • +5 Gems`;
        if (extras?.questHint) {
          this.elQtHint.style.display = 'block';
          this.elQtHint.textContent = `Tip: ${extras.questHint}`;
        } else {
          this.elQtHint.style.display = 'none';
        }
        this.elQtSteps.innerHTML = activeQ.steps
          .map((st, idx) => {
            const isCur = idx === currentIdx;
            const cls = st.completed ? 'done' : isCur ? 'active' : '';
            const prefix = st.completed ? '✓' : isCur ? '▶' : '○';
            const cntTxt =
              st.targetCount > 1
                ? `${toMarwariDigits(st.currentCount)}/${toMarwariDigits(st.targetCount)}`
                : '';
            return `<div class="qt-step ${cls}"><span class="qt-step-txt">${prefix} ${st.text}</span><span>${cntTxt}</span></div>`;
          })
          .join('');
      }
    }

    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) {
        this.elSubBox.style.display = 'none';
      }
    }

    // Carried item pill (cached to avoid per-frame DOM thrash & onclick churn)
    if (carried) {
      this.elCarriedPill.classList.add('visible');
      const carriedHtml = `<span>Haath Mein: <strong>${this.formatCarriedLabel(carried)}</strong></span><button id="btn-drop-carried" class="btn-sm">Chhodo [Q]</button>`;
      if (carriedHtml !== this.lastCarriedHtml) {
        this.lastCarriedHtml = carriedHtml;
        this.elCarriedPill.innerHTML = carriedHtml;
        const dropBtn = document.getElementById('btn-drop-carried');
        if (dropBtn) {
          dropBtn.onclick = () => {
            this.audio.playSfx('click');
            this.cb.onDiscardCarried();
          };
        }
      }
    } else {
      this.lastCarriedHtml = '';
      this.elCarriedPill.classList.remove('visible');
    }

    // Shop Work & Order Board when near/inside active shop
    if (activeShop && (activeShop.isJobStall || activeShop.owned)) {
      this.elWorkHud.classList.add('visible');
      const lines: string[] = [];
      lines.push(`<div style="font-weight:700;color:#f0b95b;font-size:13px">${activeShop.name}</div>`);
      if (activeShop.isJobStall) {
        lines.push(
          `<div style="font-size:11px;color:#d4b998">Duty: ${SHIFT_PHASE_LABELS[save.job.phase]}</div>` +
            `<div style="font-size:11px;color:#6ce892">Orders Poore: ${toMarwariDigits(save.job.shiftOrdersDone)} / ${toMarwariDigits(save.job.shiftTargetOrders)} • Safai: ${Math.round(activeShop.upgrades.cleanliness)}%</div>`
        );
      } else {
        lines.push(
          `<div style="font-size:11px;color:#6ce892">Aaj Kamai: ₹${activeShop.dailyRevenue} • Safai: ${Math.round(activeShop.upgrades.cleanliness)}% • Bhatti: ${Math.round(activeShop.equipmentHealth)}%</div>`
        );
      }

      if (activeShop.trayItems.length > 0) {
        lines.push(
          `<div style="font-size:11px;color:#fdf3e3;background:rgba(90,52,25,0.65);padding:3px 6px;border-radius:4px">Thaali Mein Taiyaar: ${activeShop.trayItems.map((x) => SNACK_NAMES[x.snack]).join(', ')}</div>`
        );
      }

      if (shopCustomers.length === 0) {
        lines.push(`<div style="font-size:11px;color:#b89c7e">Koi Gahak Kataar Mein Koni...</div>`);
      } else {
        for (const c of shopCustomers) {
          const pct = Math.max(0, Math.min(100, Math.round((c.order.patience / c.order.maxPatience) * 100)));
          const barCol = pct > 55 ? '#6ce892' : pct > 28 ? '#f0b95b' : '#e05252';
          const summary = formatOrderSummary(c.order);
          lines.push(`
            <div class="order-ticket ${c.order.acknowledged ? 'ack' : ''}">
              <div style="display:flex;justify-content:space-between;font-weight:700;color:#f0b95b">
                <span>${c.name}</span>
                <span style="font-size:10px;color:#d4b998">${PERSONALITY_LABELS[c.personality]}</span>
              </div>
              <div style="color:#fdf3e3;margin-top:2px">${summary}</div>
              <div style="font-size:10px;color:${c.order.acknowledged ? '#6ce892' : '#f0b95b'}">${c.order.acknowledged ? '✓ Order Liyo — Paroso' : 'Counter Par Order Lo [E]'}</div>
              <div class="mini-bar"><div style="width:${pct}%;background:${barCol}"></div></div>
            </div>
          `);
        }
      }

      const html = lines.join('');
      if (html !== this.lastWorkHtml) {
        this.lastWorkHtml = html;
        this.elWorkHud.innerHTML = html;
      }
    } else {
      this.elWorkHud.classList.remove('visible');
    }

    // Live Cooking Timers (Kadhai & Tea Stove, cached to skip unchanged DOM writes)
    if (cookingSlots.length > 0 && activeShop) {
      this.elKitchenTimers.classList.add('visible');
      const timersHtml = cookingSlots
        .map((slot) => {
          const pct = Math.min(100, Math.round((slot.progress / slot.burnTime) * 100));
          let label = 'Pak Rahyo Hai...';
          let col = '#f0b95b';
          if (slot.state === 'ready') {
            label = 'Sunehari Taiyaar! [E] Soon Kaadho';
            col = '#6ce892';
          } else if (slot.state === 'overcooked') {
            label = 'Zyada Sik Gi! Jaldi Kaadho!';
            col = '#ff9824';
          } else if (slot.state === 'burnt') {
            label = 'Jal Gayo! [E] Soon Phenko';
            col = '#e05252';
          }
          return `
            <div style="font-size:12px">
              <div style="display:flex;justify-content:space-between">
                <strong style="color:#fdf3e3">${slot.station === 'tea_stove' ? 'Chai Bhatti' : 'Kadhai'}: ${SNACK_NAMES[slot.snack]}</strong>
              </div>
              <div style="font-size:11px;color:${col}">${label}</div>
              <div class="mini-bar"><div style="width:${pct}%;background:${col}"></div></div>
            </div>
          `;
        })
        .join('');
      if (timersHtml !== this.lastTimersHtml) {
        this.lastTimersHtml = timersHtml;
        this.elKitchenTimers.innerHTML = timersHtml;
      }
    } else {
      this.lastTimersHtml = '';
      this.elKitchenTimers.classList.remove('visible');
    }

    this.minimapTimer += dt;
    if (this.minimapTimer >= 0.066) {
      this.minimapTimer = 0;
      this.drawMinimap(save);
    }
  }

  private drawMinimap(save: SaveState): void {
    const ctx = this.minimapCtx;
    const w = this.minimap.width;
    const h = this.minimap.height;
    ctx.fillStyle = '#181a20';
    ctx.fillRect(0, 0, w, h);

    const scale = 0.72;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const toMap = (wx: number, wz: number) => ({
      x: cx + (wx - save.playerPos.x) * scale,
      y: cy + (wz - save.playerPos.z) * scale,
    });

    // Urban block fill grid around Bikaner roads
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    const outerOrigin = toMap(0, 0);
    ctx.beginPath();
    ctx.arc(outerOrigin.x, outerOrigin.y, 2000 * scale, 0, Math.PI * 2);
    ctx.stroke();

    const ringTopLeft = toMap(-56, -52);
    ctx.strokeRect(ringTopLeft.x, ringTopLeft.y, 112 * scale, 94 * scale);
    const innerRing = toMap(-340, -340);
    ctx.strokeRect(innerRing.x, innerRing.y, 680 * scale, 680 * scale);
    const midRing = toMap(-880, -880);
    ctx.strokeRect(midRing.x, midRing.y, 1760 * scale, 1760 * scale);

    // Major Bikaner arterial roads + Junagarh Boulevard (high-contrast GTA radar style)
    const rNS = toMap(0, 0);
    const rEW = toMap(0, -4);
    const rJB = toMap(-280, -161);
    const rJBEnd = toMap(900, -161);

    ctx.strokeStyle = '#4e5464';
    ctx.lineWidth = 8.2;
    ctx.beginPath();
    ctx.moveTo(rNS.x, 0);
    ctx.lineTo(rNS.x, h);
    ctx.moveTo(0, rEW.y);
    ctx.lineTo(w, rEW.y);
    ctx.moveTo(rJB.x, rJB.y);
    ctx.lineTo(rJBEnd.x, rJBEnd.y);
    ctx.stroke();

    ctx.strokeStyle = '#2d313b';
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(rNS.x, 0);
    ctx.lineTo(rNS.x, h);
    ctx.moveTo(0, rEW.y);
    ctx.lineTo(w, rEW.y);
    ctx.moveTo(rJB.x, rJB.y);
    ctx.lineTo(rJBEnd.x, rJBEnd.y);
    ctx.stroke();

    // Kote Gate Square
    const kg = toMap(0, 0);
    ctx.fillStyle = '#f0c048';
    ctx.fillRect(kg.x - 4.5, kg.y - 4.5, 9, 9);

    // Junagarh Fort footprint
    const jf = toMap(132, -324);
    ctx.fillStyle = 'rgba(218, 128, 70, 0.78)';
    ctx.fillRect(jf.x, jf.y, 194 * scale, 153 * scale);

    const drawMiniPoly = (pts: ReadonlyArray<{ x: number; z: number }>, fillCol: string) => {
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      const p0 = toMap(pts[0].x, pts[0].z);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = toMap(pts[i].x, pts[i].z);
        ctx.lineTo(pi.x, pi.y);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawMiniPoly(SOORSAGAR_LAKE_POLYGON, 'rgba(44, 150, 212, 0.88)');
    drawMiniPoly(PUBLIC_PARK_RESERVOIR_POLYGON, 'rgba(44, 150, 212, 0.82)');
    drawMiniPoly(GOAL_PARK_POLYGON, 'rgba(66, 156, 86, 0.78)');

    // GTA Square Store / Landmark markers with clean crisp frames
    for (const s of save.shops) {
      const p = toMap(s.x, s.z);
      if (p.x < -8 || p.x > w + 8 || p.y < -8 || p.y > h + 8) continue;
      ctx.fillStyle = s.isJobStall ? '#f0a830' : s.owned ? '#4ce37d' : s.discovered ? '#896be8' : '#73798a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
      ctx.strokeRect(p.x - 3.5, p.y - 3.5, 7, 7);
    }

    for (const c of save.competitors) {
      const p = toMap(c.x, c.z);
      if (p.x < -8 || p.x > w + 8 || p.y < -8 || p.y > h + 8) continue;
      ctx.fillStyle = '#e05858';
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }

    if (save.navTarget) {
      const np = toMap(save.navTarget.x, save.navTarget.z);
      // Golden route line toward mission target
      ctx.strokeStyle = 'rgba(240, 192, 72, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(np.x, np.y);
      ctx.stroke();

      const pulse = 5.5 + Math.sin(performance.now() * 0.006) * 2.0;
      ctx.strokeStyle = 'rgba(240, 192, 72, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(np.x, np.y, pulse + 2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#f0c048';
      ctx.beginPath();
      ctx.arc(np.x, np.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player heading cone & crisp GTA arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-save.playerPos.rotY);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -21);
    ctx.lineTo(10, -21);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5.5);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Subtle North ('N') compass badge
    ctx.fillStyle = '#f0c048';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', w * 0.5, 11);
  }

  public openModal(title: string, renderFn: (body: HTMLElement) => void): void {
    this.smartphone.setOpen(false);
    this.isModalOpen = true;
    this.elSimModalSlot.style.display = 'none';
    this.elSimModalSlot.innerHTML = '';
    this.elDefaultModalWrap.style.display = 'flex';
    this.elModalTitle.textContent = title;
    this.elModalBody.innerHTML = '';
    const bar1 = document.createElement('div');
    bar1.style.fontSize = '12px';
    bar1.style.color = '#d4b998';
    bar1.textContent = `Apno Rokdo: ${this.elMoney.textContent} • ${this.elTime.textContent}`;
    const bar2 = document.createElement('div');
    bar2.style.height = '1px';
    bar2.style.background = 'rgba(201,138,75,0.25)';
    this.elModalBody.append(bar1, bar2);
    renderFn(this.elModalBody);
    this.elModalBackdrop.classList.add('open');
    this.setPrompt(null, null);
    this.cb.onModalToggle(true);
  }

  public openRawModal(html: string): void {
    this.smartphone.setOpen(false);
    this.isModalOpen = true;
    this.elDefaultModalWrap.style.display = 'none';
    this.elSimModalSlot.style.display = 'flex';
    this.elSimModalSlot.innerHTML = html;
    this.elModalBackdrop.classList.add('open');
    this.setPrompt(null, null);
    this.cb.onModalToggle(true);
  }

  public closeModal(): void {
    if (!this.isModalOpen) return;
    this.isModalOpen = false;
    this.elModalBackdrop.classList.remove('open');
    this.elSimModalSlot.innerHTML = '';
    this.cb.onModalToggle(false);
  }

  private getMenuHost(): MenuHostCallbacks {
    const save = this.latestSave;
    return {
      getSave: () => this.latestSave!,
      getCarried: () => this.latestCarried,
      getFps: () => this.latestFps,
      getLocality: () => (save ? getLocalityName(save.playerPos.x, save.playerPos.z) : 'Bikaner'),
      getTelemetry: this.cb.getTelemetry,
      closeModal: () => this.closeModal(),
      openModal: (html) => this.openRawModal(html),
      setModalHtml: (html) => {
        this.elSimModalSlot.innerHTML = html;
      },
      showToast: (t) => this.showToast(t),
      onResume: () => this.closeModal(),
      onReturnTitle: () => this.cb.onReturnTitle(),
      onManualSave: () => this.cb.onSaveRequested(),
      onResetGame: () => this.cb.onResetGame(),
      onImportSave: (s) => this.cb.onImportSave(s),
      onUpdateAudio: (patch) => {
        Object.assign(this.audio.settings, patch);
        this.audio.applySettings(this.audio.settings);
        this.cb.onAudioSettingsChanged();
      },
      onUpdateGraphics: (next) => this.cb.onGraphicsSettingsChanged(next),
      onSelectQuest: (qid) => {
        this.lastQuestHtml = '';
        this.cb.onSelectQuest(qid);
      },
      onToggleTrackerCollapsed: () => this.cb.onToggleQuestTracker(),
      onNavigateTo: (label, x, z) => this.cb.onSetNavTarget(label, x, z),
      onDropCarried: () => this.cb.onDiscardCarried(),
      onBankTransfer: (mode, amount) => this.cb.onBankTransfer(mode, amount),
      onExchangeDiamonds: this.cb.onExchangeDiamonds ? (c) => this.cb.onExchangeDiamonds!(c) : undefined,
      onBuyShopFromMenu: (shopId) => this.cb.onBuyShop(shopId),
      onOpenShopLaptop: (shopId) => this.cb.onOpenShopLaptopById(shopId),
      onBuyVehicleFromMenu: (vid) => this.cb.onBuyVehicle(vid),
      onTestDriveVehicle: this.cb.onTestDriveVehicle ? (vid) => this.cb.onTestDriveVehicle?.(vid) : undefined,
      onRefuelVehicle: (vid) => this.cb.onRefuelVehicle(vid),
      onRepairVehicle: this.cb.onRepairVehicle ? (vid) => this.cb.onRepairVehicle?.(vid) : undefined,
      onOpenSubMenu: (which) => this.openSubMenu(which),
    };
  }

  public openSubMenu(
    which:
      | 'pause'
      | 'settings'
      | 'journal'
      | 'inventory'
      | 'map'
      | 'profile'
      | 'business'
      | 'shops'
      | 'vehicles'
      | 'daily'
      | 'saveload'
      | 'controls'
  ): void {
    if (!this.latestSave) return;
    const host = this.getMenuHost();
    if (which === 'pause') renderPauseMenu(host);
    else if (which === 'settings') renderSettingsMenu(host);
    else if (which === 'journal') renderMissionJournalMenu(host);
    else if (which === 'inventory') renderInventoryMenu(host);
    else if (which === 'map') this.openFullMapModal(this.latestSave);
    else if (which === 'profile') renderCharacterProfileMenu(host);
    else if (which === 'business') renderBusinessMenu(host);
    else if (which === 'shops') renderShopHubMenu(host);
    else if (which === 'vehicles') renderVehicleMenu(host);
    else if (which === 'daily') renderDailyReportMenu(host);
    else if (which === 'saveload') renderSaveLoadMenu(host);
    else if (which === 'controls') renderTutorialMenu(host);
  }

  public openAudioSettingsModal(): void {
    if (this.latestSave) {
      this.openSubMenu('settings');
      return;
    }
    this.openModal('Awaz aur Boli Settings', (body) => {
      const s = this.audio.settings;
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <h4>Awaz Control</h4>
        <p>Marwari boli, rasoi sound aur sangeet ro level set karo.</p>
      `;

      const addSlider = (label: string, val: number, onChange: (v: number) => void) => {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.gap = '10px';
        const lbl = document.createElement('span');
        lbl.style.width = '148px';
        lbl.style.fontSize = '13px';
        lbl.textContent = label;
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.min = '0';
        inp.max = '100';
        inp.value = String(Math.round(val * 100));
        inp.style.flex = '1';
        const vSpan = document.createElement('span');
        vSpan.style.width = '38px';
        vSpan.style.fontSize = '12px';
        vSpan.textContent = `${inp.value}%`;
        inp.oninput = () => {
          vSpan.textContent = `${inp.value}%`;
          onChange(Number(inp.value) / 100);
        };
        row.append(lbl, inp, vSpan);
        card.appendChild(row);
      };

      addSlider('Patra Boli (Voice)', s.voiceVolume, (v) => {
        s.voiceVolume = v;
        this.audio.applySettings(s);
        this.cb.onAudioSettingsChanged();
      });
      addSlider('Rasoi & Sound (SFX)', s.sfxVolume, (v) => {
        s.sfxVolume = v;
        this.audio.applySettings(s);
        this.cb.onAudioSettingsChanged();
      });
      addSlider('Sangeet (BGM)', s.bgmVolume, (v) => {
        s.bgmVolume = v;
        this.audio.applySettings(s);
        this.cb.onAudioSettingsChanged();
      });

      const muteBtn = document.createElement('button');
      muteBtn.className = 'btn-raj';
      muteBtn.style.alignSelf = 'flex-start';
      muteBtn.textContent = s.muted ? 'Awaz Chalu Karo' : 'Poori Awaz Band Karo';
      muteBtn.onclick = () => {
        this.audio.toggleMute();
        this.cb.onAudioSettingsChanged();
        this.openAudioSettingsModal();
      };
      card.appendChild(muteBtn);
      body.appendChild(card);
    });
  }

  public openJobModal(save: SaveState, jobShop: ShopData): void {
    this.openModal('Bhanwarji Ro Kachori Thela — Duty', (body) => {
      const j = save.job;
      if (!j.employed) {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <h4>Bhanwarlalji (Dukaan Maalik)</h4>
          <p style="font-size:15px;color:#fdf3e3">"Ram Ram Bhaya! Ab click soon ni, asli kaam karke kamavano padsi. Pooro din duty nibhavsi to ₹500 dihaadi milsi!"</p>
          <p>• Subah: Counter safai aur bhandar jaanch</p>
          <p>• Dupahar &amp; Shaam: Gahakan ro order lo -&gt; saamaan laao -&gt; banao aur talo -&gt; paroso</p>
          <p>• Shaam: Aakhri safai aur hisaab mila ke ₹500 lo</p>
        `;
        const btn = document.createElement('button');
        btn.className = 'btn-raj';
        btn.style.alignSelf = 'flex-start';
        btn.textContent = 'Naukri Sweekar Karo (₹500/Din)';
        btn.onclick = () => {
          this.audio.playSfx('success');
          this.cb.onJobAccept();
          this.openJobModal(save, jobShop);
        };
        card.appendChild(btn);
        body.appendChild(card);
        return;
      }

      if (!j.shiftActive) {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <h4>Aaj Ri Duty</h4>
          <p>${j.phase === 'completed' ? 'Aaj ro kaam pooro ho chukyo hai! Agli subah pher kaam shuru karo ya khud ri dukaan kharido.' : 'Aaj ri duty shuru kar ke subah ri safai aur bhandar jaanch karo.'}</p>
        `;
        if (j.phase !== 'completed') {
          const btn = document.createElement('button');
          btn.className = 'btn-raj';
          btn.style.alignSelf = 'flex-start';
          btn.textContent = 'Aaj Ri Duty Shuru Karo';
          btn.onclick = () => {
            this.cb.onStartMorningShift();
            this.closeModal();
          };
          card.appendChild(btn);
        }
        body.appendChild(card);
      } else {
        const info = document.createElement('div');
        info.className = 'item-card';
        info.innerHTML = `
          <h4>Duty Chalu Hai — ${SHIFT_PHASE_LABELS[j.phase]}</h4>
          <p>1. Subah ri Safai: ${j.morningCleaned ? '✓ Poori' : '✗ Baaki (Counter par [E])'}</p>
          <p>2. Bhandar Jaanch: ${j.morningStockChecked ? '✓ Poori' : '✗ Baaki (Bhandar par [E])'}</p>
          <p>3. Gahak Seva: ${toMarwariDigits(j.shiftOrdersDone)} / ${toMarwariDigits(j.shiftTargetOrders)} Orders Poore</p>
          <p>4. Shaam ri Safai: ${j.closingCleaned ? '✓ Poori' : 'Counter saaf raakho'}</p>
        `;

        if (j.shiftOrdersDone >= j.shiftTargetOrders) {
          const finishBtn = document.createElement('button');
          finishBtn.className = 'btn-raj';
          finishBtn.style.alignSelf = 'flex-start';
          finishBtn.textContent = 'Duty Poori Karo aur ₹500 Dihaadi Lo';
          finishBtn.onclick = () => {
            this.cb.onCompleteShiftWithOwner();
          };
          info.appendChild(finishBtn);
        }
        body.appendChild(info);
      }

      // Eat hot snack at shop
      const eatSection = document.createElement('div');
      eatSection.className = 'item-card';
      eatSection.innerHTML = '<h4>Nashto Khao (Bhookh &amp; Urja Khaatar)</h4>';
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '8px';
      row.style.flexWrap = 'wrap';
      for (const sn of ['kachori', 'samosa', 'chai'] as SnackId[]) {
        const b = document.createElement('button');
        b.className = 'btn-sm';
        b.textContent = `${SNACK_NAMES[sn]} (₹${sn === 'chai' ? 10 : 15})`;
        b.onclick = () => this.cb.onEatSnack(sn);
        row.appendChild(b);
      }
      eatSection.appendChild(row);
      body.appendChild(eatSection);
    });
  }

  public openStorageModal(save: SaveState, shop: ShopData, activeOrders: ShopCustomerAgent[]): void {
    this.openModal(`Bhandar Rack — ${shop.name}`, (body) => {
      const neededIngs = new Set<IngredientId>();
      for (const c of activeOrders) {
        for (const l of c.order.items) {
          if (l.delivered < l.qty) {
            const rec = DISH_RECIPES[l.snack];
            for (const k of Object.keys(rec.ingredients) as IngredientId[]) {
              neededIngs.add(k);
            }
          }
        }
      }

      const topNote = document.createElement('p');
      topNote.style.fontSize = '13px';
      topNote.style.color = '#d4b998';
      topNote.textContent = 'Kachho saamaan utha ke taiyaari patiya ya chai bhatti par jaao. Khatam hovan par supplier soon mangwao!';
      body.appendChild(topNote);

      const grid = document.createElement('div');
      grid.className = 'grid-2';
      for (const ing of Object.keys(INGREDIENT_NAMES) as IngredientId[]) {
        const count = shop.ingredients[ing] ?? 0;
        const needed = neededIngs.has(ing);
        const card = document.createElement('div');
        card.className = 'item-card';
        if (needed) card.style.borderColor = '#6ce892';
        card.innerHTML = `
          <h4>${INGREDIENT_NAMES[ing]} ${needed ? '★ (Order Mein Chaave)' : ''}</h4>
          <p>Bhandar Mein Stock: <strong style="color:${count <= 2 ? '#ff7c7c' : '#fdf3e3'}">${toMarwariDigits(count)}</strong> • Thok Daam: ₹${INGREDIENT_COSTS[ing]}/unit</p>
        `;
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.gap = '6px';
        row.style.flexWrap = 'wrap';

        const bPick = document.createElement('button');
        bPick.className = 'btn-sm';
        bPick.disabled = count <= 0;
        bPick.textContent = 'Haath Mein Uthao';
        bPick.onclick = () => {
          this.cb.onPickIngredient(shop.id, ing);
          this.closeModal();
        };

        const restockQty = 10;
        const restockCost = shop.isJobStall ? 0 : INGREDIENT_COSTS[ing] * restockQty;
        const bOrder = document.createElement('button');
        bOrder.className = 'btn-sm';
        bOrder.textContent = shop.isJobStall
          ? `Sethji Soon Mangwao (+${restockQty})`
          : `Supply Order (₹${restockCost})`;
        bOrder.onclick = () => {
          this.cb.onOrderIngredient(shop.id, ing, restockQty, restockCost);
          this.openStorageModal(save, shop, activeOrders);
        };

        row.append(bPick, bOrder);
        card.appendChild(row);
        grid.appendChild(card);
      }
      body.appendChild(grid);

      if (save.pendingOrders.length > 0) {
        const pend = document.createElement('div');
        pend.className = 'item-card';
        pend.innerHTML =
          `<h4>Delivery Aa Rahi Hai (${save.pendingOrders.length})</h4>` +
          save.pendingOrders.map((o) => `<p>• ${o.label} — Delivery waalo raste mein hai...</p>`).join('');
        body.appendChild(pend);
      }
    });
  }

  public openPrepModal(shop: ShopData, carried: CarriedItem | null): void {
    this.openModal(`Taiyaari Patiyo — ${shop.name}`, (body) => {
      const info = document.createElement('p');
      info.style.fontSize = '13px';
      info.style.color = '#d4b998';
      info.textContent = 'Bhandar soon laayode kachhe maal soon Kachori, Samosa, Mirchi Bada, Jalebi gholo ya Bhujia pack karo!';
      body.appendChild(info);

      const grid = document.createElement('div');
      grid.className = 'grid-2';

      const prepSnacks: SnackId[] = ['kachori', 'samosa', 'mirchi_bada', 'jalebi', 'bhujia'];
      for (const sn of prepSnacks) {
        const rec = DISH_RECIPES[sn];
        const reqList = Object.entries(rec.ingredients)
          .map(([k, v]) => {
            const ing = k as IngredientId;
            const haveInShop = shop.ingredients[ing] ?? 0;
            const carryingThis = carried?.kind === 'ingredient' && carried.ingredient === ing ? carried.qty : 0;
            return `${INGREDIENT_NAMES[ing]} x${v} (Bhandar: ${haveInShop}${carryingThis > 0 ? ` + Haath: ${carryingThis}` : ''})`;
          })
          .join(' • ');

        const hasIngredients = Object.entries(rec.ingredients).every(([k, v]) => {
          const ing = k as IngredientId;
          const carryingThis = carried?.kind === 'ingredient' && carried.ingredient === ing ? carried.qty : 0;
          return (shop.ingredients[ing] ?? 0) + carryingThis >= (v ?? 1);
        });

        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <h4>${SNACK_NAMES[sn]}</h4>
          <p>${rec.stepsLabel}</p>
          <p style="font-size:11px;color:${hasIngredients ? '#6ce892' : '#ff8c8c'}">${reqList}</p>
        `;
        const b = document.createElement('button');
        b.className = 'btn-sm';
        b.disabled = !hasIngredients;
        b.textContent = sn === 'bhujia' ? 'Tol Ke Packet Baandho' : 'Loi / Aakaar Taiyaar Karo';
        b.onclick = () => {
          this.cb.onStartPrepDish(shop.id, sn);
          this.closeModal();
        };
        card.appendChild(b);
        grid.appendChild(card);
      }
      body.appendChild(grid);
    });
  }

  public openKadhaiModal(shop: ShopData, slots: CookingSlot[], carried: CarriedItem | null): void {
    this.openModal(`Garam Kadhai — ${shop.name}`, (body) => {
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <h4>Talan Ri Kadhai (Kadhai Health: ${Math.round(shop.equipmentHealth)}%)</h4>
        <p>Kachho aakaar de ke kadhai mein daalo, sunehari hovan par turant kaadho — zyada der chhodi to jal jaasi!</p>
      `;

      if (carried?.kind === 'raw_shaped' && DISH_RECIPES[carried.snack].station === 'kadhai') {
        const dropBtn = document.createElement('button');
        dropBtn.className = 'btn-raj';
        dropBtn.textContent = `Kadhai Mein ${SNACK_NAMES[carried.snack]} Talo`;
        dropBtn.onclick = () => {
          this.cb.onDropInKadhai(shop.id);
          this.closeModal();
        };
        card.appendChild(dropBtn);
      }
      body.appendChild(card);

      const activeGrid = document.createElement('div');
      activeGrid.className = 'grid-2';
      if (slots.length === 0) {
        const empty = document.createElement('p');
        empty.textContent = 'Kadhai abhi khaali hai. Taiyaari patiya soon kachhi Kachori/Samosa laao!';
        body.appendChild(empty);
      } else {
        for (const s of slots) {
          const c = document.createElement('div');
          c.className = 'item-card';
          const status =
            s.state === 'ready'
              ? 'Sunehari aur Taiyaar!'
              : s.state === 'overcooked'
              ? 'Zyada Sik Rahyo Hai!'
              : s.state === 'burnt'
              ? 'Jal Gayo!'
              : 'Tal Rahyo Hai...';
          c.innerHTML = `<h4>${SNACK_NAMES[s.snack]}</h4><p>${status}</p>`;
          const b = document.createElement('button');
          b.className = 'btn-sm';
          b.textContent = s.state === 'burnt' ? 'Jalyo Maal Phenko' : 'Jhaara Soon Baahar Kaadho';
          b.onclick = () => {
            this.cb.onTakeFromKadhai(shop.id, s.id);
            this.closeModal();
          };
          c.appendChild(b);
          activeGrid.appendChild(c);
        }
        body.appendChild(activeGrid);
      }
    });
  }

  public openTeaStoveModal(shop: ShopData, teaSlot: CookingSlot | null, carried: CarriedItem | null): void {
    this.openModal(`Chai Ri Bhatti — ${shop.name}`, (body) => {
      const card = document.createElement('div');
      card.className = 'item-card';

      if (!teaSlot) {
        const need = ['milk', 'water', 'tea_leaves', 'sugar'] as IngredientId[];
        const hasAll = need.every((ing) => {
          const carry = carried?.kind === 'ingredient' && carried.ingredient === ing ? carried.qty : 0;
          return (shop.ingredients[ing] ?? 0) + carry >= 1;
        });
        card.innerHTML = `
          <h4>Masala Chai Banao</h4>
          <p>Chaahiye: Doodh (1), Paani (1), Chai Patti (1), Cheeni (1)</p>
          <p style="color:${hasAll ? '#6ce892' : '#ff8c8c'}">${hasAll ? 'Saara Saamaan Maujood Hai!' : 'Saamaan Kam Hai — Bhandar Mein Jaao!'}</p>
        `;
        const bStart = document.createElement('button');
        bStart.className = 'btn-raj';
        bStart.disabled = !hasAll;
        bStart.textContent = 'Doodh, Paani, Patti aur Cheeni Daal Ke Ubaalo';
        bStart.onclick = () => {
          this.cb.onTeaAction(shop.id, 'add_all');
          this.closeModal();
        };
        card.appendChild(bStart);
      } else {
        const status =
          teaSlot.state === 'ready'
            ? 'Kadak Chai Ubal Gi! Cup Mein Chhaano!'
            : teaSlot.state === 'burnt'
            ? 'Chai Ufan Ke Jal Gi!'
            : 'Chai Ubal Rahi Hai... Hilaao!';
        card.innerHTML = `<h4>Masala Chai Patila</h4><p>${status}</p>`;
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.gap = '8px';
        row.style.flexWrap = 'wrap';

        const bStir = document.createElement('button');
        bStir.className = 'btn-sm';
        bStir.textContent = 'Chammach Soon Hilaao (+Swaad)';
        bStir.onclick = () => {
          this.cb.onTeaAction(shop.id, 'stir');
          this.closeModal();
        };

        const bPour = document.createElement('button');
        bPour.className = 'btn-raj';
        bPour.textContent = teaSlot.state === 'burnt' ? 'Jali Chai Phenko' : 'Kulhad Mein Chhaano';
        bPour.onclick = () => {
          this.cb.onTeaAction(shop.id, teaSlot.state === 'burnt' ? 'discard' : 'pour');
          this.closeModal();
        };
        row.append(bStir, bPour);
        card.appendChild(row);
      }
      body.appendChild(card);
    });
  }

  public openCounterModal(
    shop: ShopData,
    orders: ShopCustomerAgent[],
    carried: CarriedItem | null
  ): void {
    this.openModal(`Parosan Counter — ${shop.name}`, (body) => {
      // 1. Pending Customer Orders to Acknowledge
      const unack = orders.filter((c) => !c.order.acknowledged);
      if (unack.length > 0) {
        const ordCard = document.createElement('div');
        ordCard.className = 'item-card';
        ordCard.innerHTML = `<h4>Naya Gahak Order (${unack.length})</h4>` +
          unack.map((c) => `<p>• ${c.name}: <strong>${formatOrderSummary(c.order)}</strong></p>`).join('');
        const bAck = document.createElement('button');
        bAck.className = 'btn-raj';
        bAck.textContent = 'Order Likho aur Bolo ("Haan Sa, Abhi Banay Dyoon")';
        bAck.onclick = () => {
          this.cb.onCounterAction(shop.id, 'ack_order');
          this.closeModal();
        };
        ordCard.appendChild(bAck);
        body.appendChild(ordCard);
      }

      // 2. Serving Tray Operations
      const trayCard = document.createElement('div');
      trayCard.className = 'item-card';
      trayCard.innerHTML = `
        <h4>Parosan Ri Thaali</h4>
        <p>Thaali Par Maujood: ${shop.trayItems.length === 0 ? 'Khaali' : shop.trayItems.map((x) => SNACK_NAMES[x.snack]).join(', ')}</p>
        <p>Thaara Haath Mein: ${this.formatCarriedLabel(carried)}</p>
      `;
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '8px';
      row.style.flexWrap = 'wrap';

      if (carried?.kind === 'prepared') {
        const bPlace = document.createElement('button');
        bPlace.className = 'btn-sm';
        bPlace.textContent = 'Taiyaar Maal Thaali Par Raakho';
        bPlace.onclick = () => {
          this.cb.onCounterAction(shop.id, 'place_tray');
          this.closeModal();
        };
        row.appendChild(bPlace);
      }

      if (shop.trayItems.length > 0) {
        const bPickup = document.createElement('button');
        bPickup.className = 'btn-raj';
        bPickup.textContent = 'Thaali Haath Mein Uthao (Parosan Khaatar)';
        bPickup.onclick = () => {
          this.cb.onCounterAction(shop.id, 'pickup_tray');
          this.closeModal();
        };
        row.appendChild(bPickup);
      }
      trayCard.appendChild(row);
      body.appendChild(trayCard);

      // 3. Clean & Maintain
      const cleanCard = document.createElement('div');
      cleanCard.className = 'item-card';
      cleanCard.innerHTML = `
        <h4>Counter Safai aur Bhatti Marammat</h4>
        <p>Safai Level: ${Math.round(shop.upgrades.cleanliness)}% • Bhatti/Kadhai Haalat: ${Math.round(shop.equipmentHealth)}%</p>
      `;
      const crow = document.createElement('div');
      crow.style.display = 'flex';
      crow.style.gap = '8px';
      crow.style.flexWrap = 'wrap';

      const bClean = document.createElement('button');
      bClean.className = 'btn-sm';
      bClean.textContent = 'Kapda Soon Counter Ponchho';
      bClean.onclick = () => {
        this.cb.onCounterAction(shop.id, 'clean');
        this.closeModal();
      };
      crow.appendChild(bClean);

      if (shop.equipmentHealth < 95) {
        const bRep = document.createElement('button');
        bRep.className = 'btn-sm';
        bRep.textContent = shop.isJobStall ? 'Bhatti Saaf aur Theek Karo' : 'Bhatti Marammat (₹40)';
        bRep.onclick = () => {
          this.cb.onCounterAction(shop.id, 'repair');
          this.closeModal();
        };
        crow.appendChild(bRep);
      }
      cleanCard.appendChild(crow);
      body.appendChild(cleanCard);
    });
  }

  public openDaySummaryModal(
    title: string,
    summary: {
      completedOrders: number;
      incorrectOrders: number;
      missedOrders: number;
      avgSatisfaction: number;
      revenue: number;
      expenses: number;
      netProfit: number;
      salaryAwarded: number;
    }
  ): void {
    this.openModal(title, (body) => {
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <h4>Aaj Ra Kaam Ro Pooro Lekha-Jokha</h4>
        <p>Poore Orders: <strong style="color:#6ce892">${toMarwariDigits(summary.completedOrders)}</strong></p>
        <p>Galat / Jalya Orders: <strong style="color:#ff8c8c">${toMarwariDigits(summary.incorrectOrders)}</strong></p>
        <p>Chhooteda Gahak: <strong style="color:#ff8c8c">${toMarwariDigits(summary.missedOrders)}</strong></p>
        <p>Gahak Santushti: <strong>${summary.avgSatisfaction}%</strong></p>
        <hr style="border-color:rgba(201,138,75,0.3);width:100%">
        <p>Kul Bikri: ₹${summary.revenue.toLocaleString('en-IN')}</p>
        <p>Dukaan Kharch (Saamaan/Bijli/Marammat/Kirayo): ₹${summary.expenses.toLocaleString('en-IN')}</p>
        <p>Shuddh Vyapar Munafa: <strong style="color:${summary.netProfit >= 0 ? '#6ce892' : '#ff8c8c'}">₹${summary.netProfit.toLocaleString('en-IN')}</strong></p>
        ${summary.salaryAwarded > 0 ? `<p style="font-size:17px;color:#6ce892;font-weight:700">✓ Aaj Ri Dihaadi Mili: ₹${summary.salaryAwarded}</p>` : ''}
      `;
      const ok = document.createElement('button');
      ok.className = 'btn-raj';
      ok.style.alignSelf = 'flex-start';
      ok.textContent = 'Bahut Badhiya!';
      ok.onclick = () => this.closeModal();
      card.appendChild(ok);
      body.appendChild(card);
    });
  }

  public openPropertyModal(save: SaveState, shop: ShopData): void {
    this.openModal(shop.name, (body) => {
      const shortage = Math.max(0, shop.price - save.stats.money);
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <h4>${shop.name}</h4>
        <p><strong>Kharid Mulya:</strong> ₹${shop.price.toLocaleString('en-IN')}</p>
        <p><strong>Ausat Gahak Aavak:</strong> ${shop.avgCustomerFlow} Gahak/Din</p>
        <p><strong>Vyapar Prakar:</strong> ${shop.businessType}</p>
        <p><strong>Dainik Kirayo &amp; Bijli:</strong> ₹${shop.rentPerDay + shop.electricityPerDay}/Din</p>
        <p><strong>Thaara Kanai Paisa:</strong> ₹${save.stats.money.toLocaleString('en-IN')}</p>
        ${shortage > 0 ? `<p style="color:#ff8f8f;font-weight:700">Kami: ₹${shortage.toLocaleString('en-IN')} aur chaahije sa!</p>` : ''}
      `;
      body.appendChild(card);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.gap = '10px';
      btnRow.style.flexWrap = 'wrap';

      const bBuy = document.createElement('button');
      bBuy.className = 'btn-raj';
      bBuy.textContent = 'Dukaan Kharido';
      bBuy.onclick = () => {
        this.cb.onBuyShop(shop.id);
        this.closeModal();
      };

      const bInspect = document.createElement('button');
      bInspect.className = 'btn-raj secondary';
      bInspect.textContent = 'Dukaan Dekho';
      bInspect.onclick = () => {
        this.audio.playSfx('click');
        this.showSubtitle(shop.name, 'Andar soon counter, kadhai, bhandar aur baithan ri jagah badhiya hai sa. Andar ja ke dekh sako!');
        this.closeModal();
      };

      btnRow.append(bBuy, bInspect);
      body.appendChild(btnRow);
    });
  }

  public openLaptopModal(save: SaveState, shop: ShopData): void {
    this.openModal(`Laptop — ${shop.name}`, (body) => {
      const tabs = document.createElement('div');
      tabs.className = 'tabs-bar';
      const tabDefs: Array<{
        id: 'supply' | 'stock' | 'accounts' | 'comp' | 'upgrades' | 'staff' | 'stats';
        label: string;
      }> = [
        { id: 'supply', label: 'Kachho Maal Supply' },
        { id: 'stock', label: 'Bhandar & Daam' },
        { id: 'accounts', label: 'Khaato-Bahi' },
        { id: 'comp', label: 'Muqablo' },
        { id: 'upgrades', label: 'Upgrade' },
        { id: 'staff', label: 'Karigar' },
        { id: 'stats', label: 'Adhyay & Aankda' },
      ];
      for (const td of tabDefs) {
        const b = document.createElement('button');
        b.className = 'btn-sm' + (this.laptopTab === td.id ? ' active' : '');
        b.textContent = td.label;
        b.onclick = () => {
          this.audio.playSfx('click');
          this.laptopTab = td.id;
          this.openLaptopModal(save, shop);
        };
        tabs.appendChild(b);
      }
      body.appendChild(tabs);

      if (this.laptopTab === 'supply') {
        const sub = document.createElement('p');
        sub.textContent = `Thaara Paisa: ₹${save.stats.money.toLocaleString('en-IN')} • Order kiyodo kachho maal delivery waalo le ke aavsi.`;
        body.appendChild(sub);

        const grid = document.createElement('div');
        grid.className = 'grid-2';
        for (const ing of Object.keys(INGREDIENT_NAMES) as IngredientId[]) {
          const packQty = 15;
          const packCost = INGREDIENT_COSTS[ing] * packQty;
          const c = document.createElement('div');
          c.className = 'item-card';
          c.innerHTML = `
            <h4>${INGREDIENT_NAMES[ing]} (x${packQty})</h4>
            <p>Maujooda Stock: ${shop.ingredients[ing] ?? 0} • Thok Daam: ₹${packCost}</p>
          `;
          const btn = document.createElement('button');
          btn.className = 'btn-sm';
          btn.textContent = `Order Karo (₹${packCost})`;
          btn.onclick = () => {
            this.cb.onOrderIngredient(shop.id, ing, packQty, packCost);
            this.openLaptopModal(save, shop);
          };
          c.appendChild(btn);
          grid.appendChild(c);
        }
        body.appendChild(grid);
      } else if (this.laptopTab === 'stock') {
        const grid = document.createElement('div');
        grid.className = 'grid-2';
        for (const sn of Object.keys(SNACK_NAMES) as SnackId[]) {
          const c = document.createElement('div');
          c.className = 'item-card';
          c.innerHTML = `<h4>${SNACK_NAMES[sn]}</h4><p>Bikri Daam: ₹${shop.prices[sn]}</p>`;
          const row = document.createElement('div');
          row.style.display = 'flex';
          row.style.gap = '8px';
          const bm = document.createElement('button');
          bm.className = 'btn-sm';
          bm.textContent = '- ₹2';
          bm.onclick = () => {
            this.cb.onUpdatePrice(shop.id, sn, Math.max(5, shop.prices[sn] - 2));
            this.openLaptopModal(save, shop);
          };
          const bp = document.createElement('button');
          bp.className = 'btn-sm';
          bp.textContent = '+ ₹2';
          bp.onclick = () => {
            this.cb.onUpdatePrice(shop.id, sn, Math.min(120, shop.prices[sn] + 2));
            this.openLaptopModal(save, shop);
          };
          row.append(bm, bp);
          c.appendChild(row);
          grid.appendChild(c);
        }
        body.appendChild(grid);
      } else if (this.laptopTab === 'accounts') {
        const l = shop.dailyLedger;
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <h4>Dukaan Khaato-Bahi (Asli Hisaab)</h4>
          <p>Poore Orders: ${l.completedOrders} • Galat/Jalya: ${l.incorrectOrders} • Chhoote: ${l.missedOrders}</p>
          <p>Aaj Ri Kamai: ₹${shop.dailyRevenue.toLocaleString('en-IN')}</p>
          <p>Saamaan/Bijli/Marammat Kharch: ₹${shop.dailyExpenses.toLocaleString('en-IN')}</p>
          <p>Kirayo (Shaam ne katsi): ₹${shop.rentPerDay + shop.electricityPerDay}</p>
          <p>Kul Kamai (Ab Tak): ₹${shop.totalRevenue.toLocaleString('en-IN')}</p>
          <p>Dukaan Ri Saakh: ${shop.reputation}/100 • Safai: ${Math.round(shop.upgrades.cleanliness)}%</p>
        `;
        body.appendChild(card);
      } else if (this.laptopTab === 'comp') {
        const grid = document.createElement('div');
        grid.className = 'grid-2';
        for (const comp of save.competitors) {
          const dist = Math.round(Math.hypot(comp.x - shop.x, comp.z - shop.z));
          const c = document.createElement('div');
          c.className = 'item-card';
          c.innerHTML = `
            <h4>${comp.name}</h4>
            <p>Ilako: ${comp.locality} (${dist} Meter Door)</p>
            <p>Saakh: ${comp.reputation}/100 • Gahak Halchal: ${comp.customerActivity}%</p>
            <p>Daam Level: ${Math.round(comp.basePriceFactor * 100)}% • Aaj Ri Bikri: ₹${comp.dailyRevenue}</p>
          `;
          grid.appendChild(c);
        }
        body.appendChild(grid);
      } else if (this.laptopTab === 'upgrades') {
        const upgList: Array<{ key: 'interiorLevel' | 'equipmentLevel' | 'marketingLevel' | 'cleanliness'; title: string; desc: string; cost: number; levelText: string }> = [
          {
            key: 'interiorLevel',
            title: 'Dukaan Sajawat aur Mej-Kursi',
            desc: 'Badhiya farsh, roshni aur gahakan baithan ri vyavastha.',
            cost: 2000 * shop.upgrades.interiorLevel,
            levelText: `Level ${shop.upgrades.interiorLevel}/3`,
          },
          {
            key: 'equipmentLevel',
            title: 'Kadhai, Fridge aur Rasoi Upkaran',
            desc: 'Tez seva aur garmagaram badhiya swaad khaatar aadhunik upkaran.',
            cost: 2500 * shop.upgrades.equipmentLevel,
            levelText: `Level ${shop.upgrades.equipmentLevel}/3`,
          },
          {
            key: 'marketingLevel',
            title: 'Banner, Signboard aur Prachar',
            desc: 'Bazaar mein prachar soon zyada gahak dukaan par aave.',
            cost: 1500 * shop.upgrades.marketingLevel,
            levelText: `Level ${shop.upgrades.marketingLevel}/3`,
          },
          {
            key: 'cleanliness',
            title: 'Poori Safai aur Rang-Rogan',
            desc: 'Dukaan ri chamak badhao aur gahakan ro bharoso jeeto.',
            cost: 400,
            levelText: `${Math.round(shop.upgrades.cleanliness)}%`,
          },
        ];
        const grid = document.createElement('div');
        grid.className = 'grid-2';
        for (const u of upgList) {
          const c = document.createElement('div');
          c.className = 'item-card';
          c.innerHTML = `<h4>${u.title} (${u.levelText})</h4><p>${u.desc}</p>`;
          const maxed = u.key !== 'cleanliness' && shop.upgrades[u.key] >= 3;
          const b = document.createElement('button');
          b.className = 'btn-sm';
          b.disabled = maxed;
          b.textContent = maxed ? 'Pooro Upgrade Ho Chukyo' : `Upgrade Karo (₹${u.cost})`;
          b.onclick = () => {
            this.cb.onBuyUpgrade(shop.id, u.key, u.cost);
            this.openLaptopModal(save, shop);
          };
          c.appendChild(b);
          grid.appendChild(c);
        }
        body.appendChild(grid);
      } else if (this.laptopTab === 'staff') {
        const note = document.createElement('p');
        note.style.fontSize = '12px';
        note.style.color = '#d4b998';
        note.textContent = 'Karigar raakheda hosi to dukaan par maal hovan par ve gahakan ne sambhal sake. Bina karigar thaanai khud kaam karno padsi!';
        body.appendChild(note);
        const grid = document.createElement('div');
        grid.className = 'grid-2';
        for (const st of shop.staff) {
          const c = document.createElement('div');
          c.className = 'item-card';
          c.innerHTML = `
            <h4>${st.name}</h4>
            <p>Kaam: ${st.role === 'cook' ? 'Halwai (Rasoi)' : 'Sevak (Counter)'} • Dihaadi: ₹${st.dailyWage}/Din</p>
            <p>Furti Laabh: +${Math.round((st.efficiency - 1) * 100)}%</p>
          `;
          const b = document.createElement('button');
          b.className = 'btn-sm';
          b.textContent = st.hired ? 'Kaam Soon Hatao' : 'Naukri Par Raakho';
          b.onclick = () => {
            this.cb.onToggleStaff(shop.id, st.id);
            this.openLaptopModal(save, shop);
          };
          c.appendChild(b);
          grid.appendChild(c);
        }
        body.appendChild(grid);
      } else {
        const list = document.createElement('div');
        list.className = 'item-card';
        list.innerHTML =
          `<h4>Vyapar Safar (Adhyay 1-10)</h4>` +
          CHAPTERS.map((ch, idx) => {
            const done = idx < save.chapterIndex;
            const cur = idx === save.chapterIndex;
            return `<p style="color:${done ? '#6ce892' : cur ? '#f0b95b' : '#9c8672'}">${done ? '✓' : cur ? '▶' : '•'} ${ch.title} — ${ch.objective}</p>`;
          }).join('');
        body.appendChild(list);
      }
    });
  }

  public openHouseModal(save: SaveState, house: HouseData): void {
    this.openModal(house.name, (body) => {
      if (!house.owned) {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <h4>${house.name}</h4>
          <p>Ilako: ${house.locality} • Keemat: ₹${house.price.toLocaleString('en-IN')}</p>
          <p>Ghar mein palang (So Jaao), almaari (Kapda Badlo) aur aaram ri poori suvidha hai sa.</p>
        `;
        const b = document.createElement('button');
        b.className = 'btn-raj';
        b.textContent = 'Ghar Kharido';
        b.onclick = () => {
          this.cb.onBuyHouse(house.id);
          this.closeModal();
        };
        card.appendChild(b);
        body.appendChild(card);
        return;
      }

      const sleepCard = document.createElement('div');
      sleepCard.className = 'item-card';
      sleepCard.innerHTML = '<h4>Aaram aur Neend</h4><p>Sovan soon thakaan mite, urja 100% hove aur agli subah vyapar ro hisaab jud jaave.</p>';
      const bSleep = document.createElement('button');
      bSleep.className = 'btn-raj';
      bSleep.textContent = 'So Jaao';
      bSleep.onclick = () => {
        this.closeModal();
        this.cb.onSleep();
      };
      sleepCard.appendChild(bSleep);
      body.appendChild(sleepCard);

      const wardCard = document.createElement('div');
      wardCard.className = 'item-card';
      wardCard.innerHTML = '<h4>Almaari — Pehnava Badlo</h4>';
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '8px';
      row.style.flexWrap = 'wrap';
      for (const opt of [
        { label: 'Asli Tactical Jacket (Hero)', shirt: '#525d5f', turban: false, tCol: '#d93d1f' },
        { label: 'Kesariya Kurta', shirt: '#d98c3f', turban: false, tCol: '#d93d1f' },
        { label: 'Safed Kurta + Laal Safa', shirt: '#f2eadc', turban: true, tCol: '#d93d1f' },
        { label: 'Neelo Kurta + Kesariya Safa', shirt: '#3c6e91', turban: true, tCol: '#e89d23' },
      ]) {
        const b = document.createElement('button');
        b.className = 'btn-sm';
        b.textContent = opt.label;
        b.onclick = () => {
          this.cb.onCustomizePlayer(opt.shirt, opt.turban, opt.tCol);
          this.audio.playSfx('click');
        };
        row.appendChild(b);
      }
      wardCard.appendChild(row);
      body.appendChild(wardCard);
    });
  }

  public openVehicleModal(save: SaveState, veh: VehicleData): void {
    this.openModal(veh.name, (body) => {
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <h4>${veh.name}</h4>
        <p>Keemat: ₹${veh.price.toLocaleString('en-IN')} • Fuel: ${Math.round(veh.fuel)}%</p>
        <p>Tez raftaar soon Bikaner ra bazaar, Station Road aur Junagarh ghoomo!</p>
      `;
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '10px';
      if (!veh.owned) {
        const bBuy = document.createElement('button');
        bBuy.className = 'btn-raj';
        bBuy.textContent = `Vahan Kharido (₹${veh.price.toLocaleString('en-IN')})`;
        bBuy.onclick = () => {
          this.cb.onBuyVehicle(veh.id);
          this.closeModal();
        };
        row.appendChild(bBuy);
        if (this.cb.onTestDriveVehicle) {
          const bTest = document.createElement('button');
          bTest.className = 'btn-sm';
          bTest.textContent = 'Test Drive (Chala ke Dekho)';
          bTest.onclick = () => {
            this.closeModal();
            this.cb.onTestDriveVehicle?.(veh.id);
          };
          row.appendChild(bTest);
        }
      }
      const bFuel = document.createElement('button');
      bFuel.className = 'btn-sm';
      bFuel.disabled = veh.fuel >= 99;
      bFuel.textContent = veh.fuel >= 99 ? 'Tanki Full Hai' : `Petrol Bharao (₹${REFUEL_COST})`;
      bFuel.onclick = () => {
        this.cb.onRefuelVehicle(veh.id);
        this.openVehicleModal(save, veh);
      };
      row.appendChild(bFuel);
      card.appendChild(row);
      body.appendChild(card);
    });
  }

  public openFullMapModal(save: SaveState): void {
    this.openModal('Bikaner 2 km Shehar Ro Naksho', (body) => {
      const controls = document.createElement('div');
      controls.style.display = 'flex';
      controls.style.justifyContent = 'space-between';
      controls.style.alignItems = 'center';
      controls.style.flexWrap = 'wrap';
      controls.style.gap = '8px';
      controls.innerHTML = `<span style="font-size:12.5px;color:#d4b998">Click soon GPS manzil lagao • Drag soon ghoomao • Wheel soon zoom (Radius: 2.0 km)</span>`;
      let zoom = 0.22;
      let panX = 0;
      let panZ = 0;

      const zBtns = document.createElement('div');
      zBtns.style.display = 'flex';
      zBtns.style.gap = '6px';
      const bIn = document.createElement('button');
      bIn.className = 'btn-sm';
      bIn.textContent = '+ Zoom';
      const bOut = document.createElement('button');
      bOut.className = 'btn-sm';
      bOut.textContent = '- Zoom';
      const bCity = document.createElement('button');
      bCity.className = 'btn-sm';
      bCity.textContent = '2 km View';
      const bFocus = document.createElement('button');
      bFocus.className = 'btn-sm';
      bFocus.textContent = 'Kote Gate';
      let selectedTravel = { name: 'Junagarh Qila (Suraj Pol)', x: 256, z: -156, yaw: 0 };
      const bTravel = document.createElement('button');
      bTravel.className = 'btn-sm btn-pri';
      bTravel.textContent = '🚕 Safar: Junagarh';
      bTravel.onclick = () => {
        if (this.cb.onFastTravel?.(selectedTravel.name, selectedTravel.x, selectedTravel.z, selectedTravel.yaw)) {
          this.closeModal();
        }
      };
      zBtns.append(bIn, bOut, bCity, bFocus, bTravel);
      controls.appendChild(zBtns);
      body.appendChild(controls);

      const quickBar = document.createElement('div');
      quickBar.style.display = 'flex';
      quickBar.style.flexWrap = 'wrap';
      quickBar.style.gap = '6px';
      for (const lm of [
        { name: 'Kote Gate', x: 0, z: 0, fx: 0, fz: 22, fyaw: 0 },
        { name: 'Junagarh Qila (Suraj Pol)', x: 256, z: -174.5, fx: 256, fz: -163.5, fyaw: 0 },
        { name: 'Junagarh Interior (Holi Chowk)', x: 204, z: -252, fx: 204, fz: -242, fyaw: 0 },
        { name: 'Soorsagar Lake', x: 400, z: -396, fx: 393.5, fz: -396, fyaw: -Math.PI * 0.52 },
        { name: 'Goal Park', x: 349, z: -501, fx: 349, fz: -475, fyaw: 0 },
        { name: 'Indira Fountain', x: 299, z: -4, fx: 299, fz: -21, fyaw: Math.PI },
        { name: 'Collectorate', x: 606.5, z: -134.7, fx: 606.5, fz: -145, fyaw: Math.PI },
        { name: 'Minerva Cinema', x: -74, z: -52, fx: -74, fz: -42, fyaw: 0 },
        { name: 'Kuchilpura', x: 36.5, z: -902.7, fx: 36.5, fz: -896, fyaw: 0 },
        { name: 'Hanuman Hatha', x: 858, z: -577, fx: 858, fz: -572, fyaw: 0 },
        { name: 'Rathkhana Colony', x: 858, z: -101, fx: 858, fz: -96, fyaw: 0 },
        { name: 'Public Park Reservoir', x: 780, z: 64, fx: 778, fz: 64, fyaw: -Math.PI * 0.5 },
        { name: 'Ganga Museum', x: 1265, z: 339, fx: 1265, fz: 316, fyaw: Math.PI },
        { name: 'Bikaner Junction', x: -760, z: -4, fx: -732, fz: -12, fyaw: Math.PI * 0.5 },
        { name: 'Karni Nagar Mandi', x: 920, z: 920, fx: 916, fz: 920, fyaw: 0 },
        { name: 'Ganga Shahar Gate', x: 0, z: 1450, fx: 0, fz: 1446, fyaw: 0 },
        { name: 'Thar Desert Dunes', x: 1962, z: 420, fx: 1956, fz: 420, fyaw: -Math.PI * 0.5 },
      ]) {
        const qb = document.createElement('button');
        qb.className = 'small-btn btn-sec';
        qb.textContent = `📍 ${lm.name}`;
        qb.onclick = () => {
          this.cb.onSetNavTarget(lm.name, lm.x, lm.z);
          selectedTravel = { name: lm.name, x: lm.fx, z: lm.fz, yaw: lm.fyaw };
          bTravel.textContent = `🚕 Safar: ${lm.name.length > 18 ? `${lm.name.slice(0, 16)}..` : lm.name}`;
          panX = lm.x;
          panZ = lm.z;
          zoom = Math.max(zoom, 0.35);
          renderMap();
        };
        quickBar.appendChild(qb);
      }
      body.appendChild(quickBar);

      const canvas = document.createElement('canvas');
      canvas.width = 780;
      canvas.height = 410;
      canvas.style.width = '100%';
      canvas.style.height = 'auto';
      canvas.style.touchAction = 'none';
      canvas.style.borderRadius = '8px';
      canvas.style.border = '1.5px solid #c98a4b';
      canvas.style.cursor = 'crosshair';
      body.appendChild(canvas);

      const legend = document.createElement('div');
      legend.style.fontSize = '12px';
      legend.style.color = '#d4b998';
      legend.textContent = '● Safed: Aap  |  ● Santari: Rozgar Thela  |  ● Haro: Apni Dukaan  |  ● Peelo: Bikau Dukaan  |  ■ Laal: Pratidwandi  |  ◆ Neelo: Ghar / Vahan  |  ★ Junagarh Qila';
      body.appendChild(legend);

      const ctx = canvas.getContext('2d')!;
      const renderMap = () => {
        ctx.fillStyle = '#362418';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const toPx = (wx: number, wz: number) => ({
          x: canvas.width * 0.5 + (wx - panX) * zoom,
          y: canvas.height * 0.5 + (wz - panZ) * zoom,
        });

        // 2 km Radius Bikaner Boundary Circle
        const o = toPx(0, 0);
        ctx.strokeStyle = 'rgba(240, 185, 91, 0.42)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(o.x, o.y, 2000 * zoom, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Major 2 km arterial roads
        ctx.strokeStyle = '#574e47';
        ctx.lineWidth = Math.max(2, 11 * zoom);
        ctx.beginPath(); ctx.moveTo(o.x, toPx(0, -1980).y); ctx.lineTo(o.x, toPx(0, 1980).y); ctx.stroke();
        const ewY = toPx(0, -4).y;
        ctx.beginPath(); ctx.moveTo(toPx(-1980, -4).x, ewY); ctx.lineTo(toPx(1980, -4).x, ewY); ctx.stroke();
        // Junagarh Fort Boulevard
        ctx.lineWidth = Math.max(2, 10 * zoom);
        ctx.beginPath(); ctx.moveTo(toPx(-300, -161).x, toPx(-300, -161).y); ctx.lineTo(toPx(910, -161).x, toPx(910, -161).y); ctx.stroke();
        // Ring roads & 2 km Bikaner Outer Parikrama Ring
        ctx.lineWidth = Math.max(1.5, 8 * zoom);
        ctx.strokeRect(toPx(-340, -340).x, toPx(-340, -340).y, 680 * zoom, 680 * zoom);
        ctx.strokeRect(toPx(-880, -880).x, toPx(-880, -880).y, 1760 * zoom, 1760 * zoom);
        ctx.strokeRect(toPx(-1350, -1350).x, toPx(-1350, -1350).y, 2700 * zoom, 2700 * zoom);
        const parikramaCenter = toPx(0, 0);
        ctx.beginPath();
        ctx.arc(parikramaCenter.x, parikramaCenter.y, 1926 * zoom, 0, Math.PI * 2);
        ctx.stroke();

        // Connecting GIS Road Links (Soorsagar, Collectorate, Kuchilpura, Hanuman Hatha, Rathkhana, Public Park)
        ctx.strokeStyle = '#6b6057';
        ctx.lineWidth = Math.max(1.5, 8 * zoom);
        for (const rd of BIKANER_GIS_ROADS) {
          ctx.beginPath();
          const p0 = toPx(rd.points[0].x, rd.points[0].z);
          ctx.moveTo(p0.x, p0.y);
          for (let i = 1; i < rd.points.length; i++) {
            const pi = toPx(rd.points[i].x, rd.points[i].z);
            ctx.lineTo(pi.x, pi.y);
          }
          ctx.stroke();
        }

        // Real OSM Water Polygons (Soorsagar Lake & Public Park Lake) + Goal Park
        const drawMapPoly = (pts: ReadonlyArray<{ x: number; z: number }>, fillCol: string, strokeCol: string) => {
          ctx.fillStyle = fillCol;
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          const p0 = toPx(pts[0].x, pts[0].z);
          ctx.moveTo(p0.x, p0.y);
          for (let i = 1; i < pts.length; i++) {
            const pi = toPx(pts[i].x, pts[i].z);
            ctx.lineTo(pi.x, pi.y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        };
        drawMapPoly(SOORSAGAR_LAKE_POLYGON, 'rgba(54, 156, 204, 0.88)', '#8fe0ff');
        drawMapPoly(PUBLIC_PARK_RESERVOIR_POLYGON, 'rgba(54, 156, 204, 0.82)', '#8fe0ff');
        drawMapPoly(GOAL_PARK_POLYGON, 'rgba(72, 148, 74, 0.78)', '#9be69d');

        // Junagarh Fort Citadel Footprint at (x: 132..326, z: -324..-171)
        const jf = toPx(132, -324);
        ctx.fillStyle = 'rgba(218, 128, 66, 0.86)';
        ctx.strokeStyle = '#f5cc7b';
        ctx.lineWidth = 1.5;
        ctx.fillRect(jf.x, jf.y, Math.max(12, 194 * zoom), Math.max(10, 153 * zoom));
        ctx.strokeRect(jf.x, jf.y, Math.max(12, 194 * zoom), Math.max(10, 153 * zoom));

        const drawLabel = (wx: number, wz: number, text: string, col: string) => {
          const p = toPx(wx, wz);
          ctx.fillStyle = col;
          ctx.font = 'bold 11.5px Spectral, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(text, p.x, p.y - 8);
        };
        drawLabel(0, 0, 'Kote Gate', '#f0b95b');
        drawLabel(240, -210, '★ Junagarh Qila', '#ffd682');
        for (const lm of BIKANER_GIS_LANDMARKS) {
          if (lm.id === 'lm_junagarh_anchor') continue;
          drawLabel(lm.x, lm.z, lm.name, lm.category === 'water' ? '#8fe0ff' : '#d8c2a6');
        }
        drawLabel(-760, -28, 'Bikaner Junction', '#d4b998');
        drawLabel(-280, -906, 'Laxminath Mandir', '#d4b998');
        drawLabel(940, 930, 'Karni Nagar Mandi', '#d4b998');
        drawLabel(0, 1450, 'Ganga Shahar Gate', '#d4b998');
        drawLabel(-1450, -4, 'Gajner Gate', '#d4b998');

        for (const s of save.shops) {
          const p = toPx(s.x, s.z);
          ctx.fillStyle = s.isJobStall ? '#ff9824' : s.owned ? '#4ce37d' : '#f2d379';
          ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
          if ((s.discovered || s.owned || s.isJobStall) && zoom >= 0.45) {
            ctx.fillStyle = '#fdf3e3';
            ctx.font = '11px Spectral, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(s.name, p.x, p.y + 14);
          }
        }

        for (const c of save.competitors) {
          const p = toPx(c.x, c.z);
          ctx.fillStyle = '#e05858';
          ctx.fillRect(p.x - 4.5, p.y - 4.5, 9, 9);
        }

        for (const h of save.houses) {
          const p = toPx(h.x, h.z);
          ctx.fillStyle = h.owned ? '#4ce37d' : '#6cb6ff';
          ctx.fillRect(p.x - 4.5, p.y - 4.5, 9, 9);
        }
        for (const v of save.vehicles) {
          const p = toPx(v.x, v.z);
          ctx.fillStyle = '#8ce8ff';
          ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
        }

        if (save.navTarget) {
          const np = toPx(save.navTarget.x, save.navTarget.z);
          ctx.strokeStyle = '#6cf2ff';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(np.x, np.y, 10, 0, Math.PI * 2); ctx.stroke();
        }

        const pl = toPx(save.playerPos.x, save.playerPos.z);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(pl.x, pl.y, 6, 0, Math.PI * 2); ctx.fill();
      };

      bIn.onclick = () => { zoom = Math.min(5.5, zoom * 1.45); renderMap(); };
      bOut.onclick = () => { zoom = Math.max(0.09, zoom * 0.7); renderMap(); };
      bCity.onclick = () => { zoom = 0.095; panX = 0; panZ = 0; renderMap(); };
      bFocus.onclick = () => { zoom = 2.2; panX = 0; panZ = 0; renderMap(); };

      let dragging = false;
      let moved = false;
      let lx = 0;
      let ly = 0;
      canvas.onpointerdown = (e) => {
        dragging = true;
        moved = false;
        lx = e.clientX;
        ly = e.clientY;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {}
      };
      canvas.onpointermove = (e) => {
        if (!dragging) return;
        const dx = e.clientX - lx;
        const dy = e.clientY - ly;
        if (Math.hypot(dx, dy) > 4) moved = true;
        panX -= dx / zoom;
        panZ -= dy / zoom;
        lx = e.clientX;
        ly = e.clientY;
        renderMap();
      };
      canvas.onpointercancel = () => {
        dragging = false;
      };
      canvas.onpointerup = (e) => {
        if (!dragging) return;
        dragging = false;
        if (!moved) {
          const rect = canvas.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
          const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
          const wx = panX + (px - canvas.width * 0.5) / zoom;
          const wz = panZ + (py - canvas.height * 0.5) / zoom;
          this.cb.onSetNavTarget('Naksha Manzil', wx, wz);
          renderMap();
        }
      };
      canvas.onwheel = (e) => {
        e.preventDefault();
        zoom = Math.max(0.09, Math.min(5.5, zoom * (e.deltaY < 0 ? 1.15 : 0.87)));
        renderMap();
      };

      renderMap();
    });
  }
}
