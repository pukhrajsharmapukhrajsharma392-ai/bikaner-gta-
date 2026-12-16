import { formatMarwariTime, getLocalityName, toMarwariDigits } from '../marwari';
import type { SaveState } from '../types';

export type SmartphoneAppId =
  | 'map'
  | 'journal'
  | 'business'
  | 'shops'
  | 'vehicles'
  | 'inventory'
  | 'profile'
  | 'settings'
  | 'daily'
  | 'controls'
  | 'saveload';

export interface SmartphoneCallbacks {
  onOpenApp: (app: SmartphoneAppId) => void;
  onQuickSave: () => void;
  onToggleCam: () => void;
  onToggle: (open: boolean) => void;
  onPlayClick: () => void;
}

interface PhoneAppDef {
  id: SmartphoneAppId;
  label: string;
  accent: string;
  svg: string;
}

const PHONE_APPS: PhoneAppDef[] = [
  {
    id: 'map',
    label: 'Map',
    accent: '#2c7a5b',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z"/><path d="M9 3v15M15 6v15"/></svg>',
  },
  {
    id: 'journal',
    label: 'Jobs',
    accent: '#c87d28',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/></svg>',
  },
  {
    id: 'business',
    label: 'Business',
    accent: '#b48723',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/></svg>',
  },
  {
    id: 'shops',
    label: 'Shop',
    accent: '#b5542c',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/></svg>',
  },
  {
    id: 'vehicles',
    label: 'Vehicles',
    accent: '#346da8',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M9 17h6"/></svg>',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    accent: '#7a589c',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5M12 13v9"/></svg>',
  },
  {
    id: 'profile',
    label: 'Profile',
    accent: '#3e849c',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/></svg>',
  },
  {
    id: 'settings',
    label: 'Settings',
    accent: '#4d535c',
    svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  },
];

/**
 * In-game GTA-inspired animated Smartphone drawer wired to live game state & real menus.
 */
export class GtaSmartphone {
  private drawer: HTMLElement | null = null;
  private statusClockEl: HTMLElement | null = null;
  private missionBannerEl: HTMLElement | null = null;
  private balanceLineEl: HTMLElement | null = null;
  public isOpen = false;

  constructor(private cb: SmartphoneCallbacks) {
    this.mountDom();
  }

  private mountDom(): void {
    if (typeof document === 'undefined') return;
    this.drawer = document.getElementById('gta-phone-drawer');
    if (!this.drawer) return;

    this.drawer.innerHTML = `
      <div class="phone-chassis" role="dialog" aria-label="Bhujiya OS Smartphone Menu">
        <div class="phone-notch-bar">
          <span id="phone-clock">08:00</span>
          <span class="phone-carrier">Bikaner 5G</span>
          <button type="button" class="phone-close-btn" id="btn-phone-close" aria-label="Phone Band Karo">✕</button>
        </div>
        <div class="phone-hero-card">
          <div class="phone-os-title">BHUJIYA OS • SMARTPHONE</div>
          <div class="phone-bal-line" id="phone-balance-line">Cash ₹0 • 10 Gems • Kote Gate</div>
          <div class="phone-mission-chip" id="phone-mission-chip">Mission: Aaj Ro Kaam Pooro Karno Hai</div>
        </div>
        <div class="phone-apps-grid">
          ${PHONE_APPS.map(
            (app) => `
            <button type="button" class="phone-app-tile" data-phone-app="${app.id}">
              <span class="phone-app-ico" style="--app-bg:${app.accent}">${app.svg}</span>
              <span class="phone-app-lbl">${app.label}</span>
            </button>`
          ).join('')}
        </div>
        <div class="phone-quick-dock">
          <button type="button" class="phone-dock-btn" id="phone-act-save">Save</button>
          <button type="button" class="phone-dock-btn" id="phone-act-daily">Report</button>
          <button type="button" class="phone-dock-btn" id="phone-act-cam">Camera</button>
          <button type="button" class="phone-dock-btn" id="phone-act-help">Controls</button>
        </div>
      </div>
    `;

    this.statusClockEl = document.getElementById('phone-clock');
    this.balanceLineEl = document.getElementById('phone-balance-line');
    this.missionBannerEl = document.getElementById('phone-mission-chip');

    document.getElementById('btn-phone-close')?.addEventListener('click', () => {
      this.cb.onPlayClick();
      this.setOpen(false);
    });

    this.drawer.querySelectorAll<HTMLButtonElement>('[data-phone-app]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const appId = btn.dataset.phoneApp as SmartphoneAppId;
        this.cb.onPlayClick();
        this.setOpen(false);
        this.cb.onOpenApp(appId);
      });
    });

    document.getElementById('phone-act-save')?.addEventListener('click', () => {
      this.cb.onPlayClick();
      this.cb.onQuickSave();
    });
    document.getElementById('phone-act-daily')?.addEventListener('click', () => {
      this.cb.onPlayClick();
      this.setOpen(false);
      this.cb.onOpenApp('daily');
    });
    document.getElementById('phone-act-cam')?.addEventListener('click', () => {
      this.cb.onPlayClick();
      this.cb.onToggleCam();
    });
    document.getElementById('phone-act-help')?.addEventListener('click', () => {
      this.cb.onPlayClick();
      this.setOpen(false);
      this.cb.onOpenApp('controls');
    });
  }

  public toggle(): boolean {
    this.setOpen(!this.isOpen);
    return this.isOpen;
  }

  public setOpen(open: boolean): void {
    if (this.isOpen === open) return;
    this.isOpen = open;
    if (this.drawer) {
      this.drawer.classList.toggle('open', open);
      this.drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
    this.cb.onToggle(open);
  }

  public syncState(save: SaveState): void {
    if (!this.isOpen || !this.drawer) return;
    if (this.statusClockEl) {
      this.statusClockEl.textContent = formatMarwariTime(save.timeOfDayMinutes);
    }
    if (this.balanceLineEl) {
      const loc = getLocalityName(save.playerPos.x, save.playerPos.z);
      this.balanceLineEl.textContent = `₹${Math.round(save.stats.money).toLocaleString('en-IN')} • ${toMarwariDigits(save.stats.diamonds ?? 0)} Gems • ${loc}`;
    }
    if (this.missionBannerEl) {
      const activeQ =
        save.questState.quests.find((q) => q.id === save.questState.activeQuestId) ?? save.questState.quests[0];
      const step = activeQ?.steps.find((st) => !st.completed);
      this.missionBannerEl.textContent = step ? `Next: ${step.text}` : `${activeQ?.title ?? 'Mission Ready'}`;
    }
  }
}
