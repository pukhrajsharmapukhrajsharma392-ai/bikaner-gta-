import {
  formatMarwariTime,
  INGREDIENT_NAMES,
  SNACK_NAMES,
  toMarwariDigits,
} from '../marwari';
import {
  CarriedItem,
  GraphicsPreset,
  GraphicsSettings,
  QuestCategory,
  SaveState,
  ShopData,
} from '../types';
import { settingsForPreset } from './graphics_settings';
import { sanitizeSaveState } from '../platform';
import { REFUEL_COST } from './economy';

export interface MenuHostCallbacks {
  getSave: () => SaveState;
  getCarried: () => CarriedItem | null;
  getFps: () => number;
  getLocality: () => string;
  getTelemetry?: () => {
    gpuRenderer: string;
    hardwareRecommended: string;
    drawCalls: number;
    triangles: number;
    frameMs: number;
    p95FrameMs: number;
    recastActive: boolean;
  };
  closeModal: () => void;
  openModal: (html: string) => void;
  setModalHtml: (html: string) => void;
  showToast: (text: string) => void;
  onResume: () => void;
  onReturnTitle: () => void;
  onManualSave: () => Promise<void>;
  onResetGame: () => Promise<void>;
  onImportSave: (save: SaveState) => Promise<void>;
  onUpdateAudio: (patch: Partial<SaveState['audioSettings']>) => void;
  onUpdateGraphics: (next: GraphicsSettings) => void;
  onSelectQuest: (questId: string) => void;
  onToggleTrackerCollapsed: () => void;
  onNavigateTo: (label: string, x: number, z: number) => void;
  onDropCarried: () => void;
  onBankTransfer: (mode: 'deposit' | 'withdraw', amount: number) => boolean;
  onExchangeDiamonds?: (count: number) => boolean;
  onBuyShopFromMenu: (shopId: string) => void;
  onOpenShopLaptop: (shopId: string) => void;
  onBuyVehicleFromMenu: (vehicleId: string) => void;
  onTestDriveVehicle?: (vehicleId: string) => void;
  onRefuelVehicle: (vehicleId: string) => void;
  onRepairVehicle?: (vehicleId: string) => void;
  onOpenSubMenu: (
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
  ) => void;
}

const QUEST_CAT_LABELS: Record<QuestCategory, string> = {
  daily: 'Roz Ka Kaam',
  story: 'Kahani Mission',
  shop: 'Dukaan Sudhar',
  expansion: 'Vyapar Vistar',
  delivery: 'Supply Delivery',
  competitor: 'Muqabala',
  side: 'Sehat & Shehar',
  event: 'Khas Ghatna',
};

const PRESET_LABELS: Record<GraphicsPreset, string> = {
  low: 'Kam (Low)',
  medium: 'Madhyam (Medium)',
  high: 'Uchch (High)',
  ultra: 'Ultra',
};

function esc(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function menuShell(title: string, subtitle: string, bodyHtml: string, showBackPause = true): string {
  return `
    <div class="sim-modal-head">
      <div>
        <h2>${title}</h2>
        <div class="sim-modal-sub">${subtitle}</div>
      </div>
      <div class="sim-modal-head-actions">
        ${showBackPause ? '<button class="btn-sec small-btn" id="mm-back-pause">◀ Menu</button>' : ''}
        <button class="btn-sec small-btn" id="mm-close">Band [Esc]</button>
      </div>
    </div>
    <div class="sim-modal-body">
      ${bodyHtml}
    </div>
    <div class="sim-modal-foot">Bikaneri Dhandha 2.0 • [E] Kaam/Baat • [V] Camera • [Q] Drop • [Esc] Menu</div>
  `;
}

export function formatCarriedText(item: CarriedItem | null): string {
  if (!item) return 'Haath Khaali Hai';
  if (item.kind === 'cloth') return 'Safai Ka Kapda';
  if (item.kind === 'ingredient') return `${INGREDIENT_NAMES[item.ingredient]} (${item.qty})`;
  if (item.kind === 'raw_shaped') return `Kachcha ${SNACK_NAMES[item.snack]} (${item.qty})`;
  if (item.kind === 'prop') return `${item.label} (${item.weightKg} kg)`;
  return `Thali: ${item.items.map((x) => `${SNACK_NAMES[x.snack]}${x.burnt ? ' [Jala]' : ''}`).join(', ')}`;
}

export function renderPauseMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const body = `
    <div class="sim-pause-grid">
      <button class="btn-pri sim-pause-tile" id="pm-resume">▶ Khel Jari Rakho<span>Wapas shehar mein jao</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-journal">📜 Mission Diary [J]<span>Aaj ke & kahani missions</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-map">🗺️ Bikaner Map [M]<span>Dukaan, ghar & GPS</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-inv">🎒 Saamaan & Bhandar [I]<span>Haath ka saamaan & stock</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-prof">👤 Profile & Sehat [P]<span>Level, Saakh & 7 stats</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-biz">🏦 Bank & Vyapar<span>Rokda, bank & competitors</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-shops">🏪 Dukaan Management<span>Dukaan status & kharidari</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-veh">🛵 Vehicle Selection<span>Scooter, Auto, Thar, Fortuner & Camper</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-daily">📊 Daily Hisaab Report<span>Kamai, kharcha & history</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-settings">⚙️ Settings & Graphics<span>Low/Medium/High/Ultra</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-save">💾 Save / Load<span>Backup & reset</span></button>
      <button class="btn-sec sim-pause-tile" id="pm-controls">📖 Niyam & Controls<span>Keyboard, camera & cooking</span></button>
    </div>
    <div class="sim-pause-foot">
      <div style="display:flex;align-items:center;gap:10px;">
        <img src="assets/branding/bhujiya-world-logo.jpg" alt="Bhujiya World" style="width:36px;height:36px;border-radius:8px;object-fit:cover;border:1px solid rgba(229,183,98,0.65);" />
        <div>Din ${toMarwariDigits(s.day)} • ${formatMarwariTime(s.timeOfDayMinutes)} • ${esc(host.getLocality())}</div>
      </div>
      <button class="btn-sec danger-btn" id="pm-title">🏠 Mukhya Menu (Title)</button>
    </div>
  `;
  host.openModal(menuShell('PAUSE MENU', `${s.stats.name} — ${s.stats.profession}`, body, false));
  document.getElementById('mm-close')?.addEventListener('click', () => host.onResume());
  document.getElementById('pm-resume')?.addEventListener('click', () => host.onResume());
  document.getElementById('pm-journal')?.addEventListener('click', () => host.onOpenSubMenu('journal'));
  document.getElementById('pm-map')?.addEventListener('click', () => host.onOpenSubMenu('map'));
  document.getElementById('pm-inv')?.addEventListener('click', () => host.onOpenSubMenu('inventory'));
  document.getElementById('pm-prof')?.addEventListener('click', () => host.onOpenSubMenu('profile'));
  document.getElementById('pm-biz')?.addEventListener('click', () => host.onOpenSubMenu('business'));
  document.getElementById('pm-shops')?.addEventListener('click', () => host.onOpenSubMenu('shops'));
  document.getElementById('pm-veh')?.addEventListener('click', () => host.onOpenSubMenu('vehicles'));
  document.getElementById('pm-daily')?.addEventListener('click', () => host.onOpenSubMenu('daily'));
  document.getElementById('pm-settings')?.addEventListener('click', () => host.onOpenSubMenu('settings'));
  document.getElementById('pm-save')?.addEventListener('click', () => host.onOpenSubMenu('saveload'));
  document.getElementById('pm-controls')?.addEventListener('click', () => host.onOpenSubMenu('controls'));
  document.getElementById('pm-title')?.addEventListener('click', () => {
    host.closeModal();
    host.onReturnTitle();
  });
}

function wireShellNav(host: MenuHostCallbacks): void {
  document.getElementById('mm-close')?.addEventListener('click', () => host.closeModal());
  document.getElementById('mm-back-pause')?.addEventListener('click', () => host.onOpenSubMenu('pause'));
}

export function renderSettingsMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const g = s.graphicsSettings;
  const a = s.audioSettings;
  const presets: GraphicsPreset[] = ['low', 'medium', 'high', 'ultra'];
  const telem = host.getTelemetry?.();
  const telemHtml = telem
    ? `<div style="margin:6px 0 10px;padding:8px 10px;border-radius:8px;background:rgba(20,16,14,0.75);border:1px solid rgba(194,142,84,0.35);font-size:12px;color:#e8d7bd;line-height:1.45;">
         <strong>GPU / Engine:</strong> ${esc(telem.gpuRenderer)} • <strong>Auto Rec:</strong> ${esc(telem.hardwareRecommended.toUpperCase())}<br/>
         <strong>Render Telemetry:</strong> ${toMarwariDigits(telem.drawCalls)} calls • ${toMarwariDigits(telem.triangles)} tris • ${telem.frameMs.toFixed(1)} ms (p95 ${telem.p95FrameMs.toFixed(1)} ms) • <strong>AI WASM:</strong> ${telem.recastActive ? 'Recast/Detour Active' : 'Yuka Grid'}
       </div>`
    : '';

  const body = `
    <div class="sim-settings-section">
      <h3>Graphics Quality (Current FPS: ${toMarwariDigits(host.getFps())})</h3>
      ${telemHtml}
      <div class="sim-preset-row">
        ${presets
          .map(
            (p) =>
              `<button class="btn-sec ${g.preset === p ? 'active-pill' : ''}" data-preset="${p}">${PRESET_LABELS[p]}</button>`
          )
          .join('')}
      </div>
      <div class="sim-form-grid">
        <label>Resolution Scale
          <select id="gs-res">
            <option value="0.75" ${g.resolutionScale <= 0.78 ? 'selected' : ''}>75% (Performance)</option>
            <option value="0.9" ${g.resolutionScale > 0.78 && g.resolutionScale < 0.96 ? 'selected' : ''}>90% (Balanced)</option>
            <option value="1" ${g.resolutionScale >= 0.96 && g.resolutionScale <= 1.05 ? 'selected' : ''}>100% (Native)</option>
            <option value="1.15" ${g.resolutionScale > 1.05 ? 'selected' : ''}>115% (Crisp)</option>
          </select>
        </label>
        <label>Frame Rate Limit
          <select id="gs-fps">
            <option value="30" ${g.targetFps === 30 ? 'selected' : ''}>30 FPS</option>
            <option value="60" ${g.targetFps === 60 ? 'selected' : ''}>60 FPS</option>
            <option value="0" ${g.targetFps === 0 ? 'selected' : ''}>Unlimited / VSync</option>
          </select>
        </label>
        <label>Shadows (Parchhai)
          <select id="gs-shd">
            <option value="off" ${g.shadows === 'off' ? 'selected' : ''}>Band (Off)</option>
            <option value="low" ${g.shadows === 'low' ? 'selected' : ''}>Halki (Low)</option>
            <option value="medium" ${g.shadows === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${g.shadows === 'high' ? 'selected' : ''}>High (Soft PCF)</option>
          </select>
        </label>
        <label>Texture Detail
          <select id="gs-tex">
            <option value="low" ${g.textures === 'low' ? 'selected' : ''}>Low</option>
            <option value="medium" ${g.textures === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${g.textures === 'high' ? 'selected' : ''}>High (Anisotropic)</option>
          </select>
        </label>
        <label>Anti-Aliasing (AA)
          <select id="gs-aa">
            <option value="off" ${g.antialiasing === 'off' ? 'selected' : ''}>Off</option>
            <option value="fxaa" ${g.antialiasing === 'fxaa' ? 'selected' : ''}>Smooth FX</option>
            <option value="msaa4" ${g.antialiasing === 'msaa4' ? 'selected' : ''}>High MSAA</option>
          </select>
        </label>
        <label>View Distance
          <select id="gs-dist">
            <option value="near" ${g.viewDistance === 'near' ? 'selected' : ''}>Nazdeek (Near)</option>
            <option value="medium" ${g.viewDistance === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="far" ${g.viewDistance === 'far' ? 'selected' : ''}>Full Distance (Far)</option>
          </select>
        </label>
        <label>Touch Controls (Mobile)
          <select id="gs-touch">
            <option value="auto" ${(g.touchMode ?? 'auto') === 'auto' ? 'selected' : ''}>Auto (Phone/Touch)</option>
            <option value="on" ${g.touchMode === 'on' ? 'selected' : ''}>Hamesha Chalu (On)</option>
            <option value="off" ${g.touchMode === 'off' ? 'selected' : ''}>Band (Off)</option>
          </select>
        </label>
      </div>
      <div class="sim-check-row">
        <label><input type="checkbox" id="gs-fx" ${g.effects ? 'checked' : ''} /> Atmosphere Effects & N8AO</label>
        <label><input type="checkbox" id="gs-mb" ${g.motionBlur ? 'checked' : ''} /> Dynamic Speed FOV</label>
        <label><input type="checkbox" id="gs-vs" ${g.vsync ? 'checked' : ''} /> V-Sync</label>
        <label><input type="checkbox" id="gs-sfps" ${g.showFps ? 'checked' : ''} /> Screen par FPS & Engine Stats dikhao</label>
      </div>
    </div>
    <div class="sim-settings-section">
      <h3>Camera Controls</h3>
      <div class="sim-audio-grid">
        <label class="sim-check-inline"><input type="checkbox" id="gs-invy" ${g.cameraInvertY ? 'checked' : ''} /> Camera Invert Y-Axis</label>
        <label>Look Sensitivity: <span id="gs-sens-val">${(g.cameraSensitivity ?? 1.0).toFixed(2)}x</span>
          <input type="range" id="gs-sens" min="40" max="220" value="${Math.round((g.cameraSensitivity ?? 1.0) * 100)}" />
        </label>
        <label>Field of View (FOV): <span id="gs-fov-val">${Math.round(g.cameraFov ?? 58)}°</span>
          <input type="range" id="gs-fov" min="48" max="78" value="${Math.round(g.cameraFov ?? 58)}" />
        </label>
      </div>
    </div>
    <div class="sim-settings-section">
      <h3>Awaaz & Audio Mixing</h3>
      <div class="sim-audio-grid">
        <label class="sim-check-inline"><input type="checkbox" id="as-mute" ${a.muted ? 'checked' : ''} /> Poori Awaaz Band (Mute)</label>
        <label>Marwari Dialogues: <span id="as-v-val">${Math.round(a.voiceVolume * 100)}%</span>
          <input type="range" id="as-v" min="0" max="100" value="${Math.round(a.voiceVolume * 100)}" />
        </label>
        <label>Rasoi & Steps (SFX): <span id="as-s-val">${Math.round(a.sfxVolume * 100)}%</span>
          <input type="range" id="as-s" min="0" max="100" value="${Math.round(a.sfxVolume * 100)}" />
        </label>
        <label>Shehar & Music (BGM): <span id="as-b-val">${Math.round(a.bgmVolume * 100)}%</span>
          <input type="range" id="as-b" min="0" max="100" value="${Math.round(a.bgmVolume * 100)}" />
        </label>
      </div>
    </div>
  `;
  host.openModal(menuShell('SETTINGS & GRAPHICS', 'Performance, visual quality aur audio control', body));
  wireShellNav(host);

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = (btn as HTMLElement).dataset.preset as GraphicsPreset;
      const next = settingsForPreset(p, s.graphicsSettings.showFps, s.graphicsSettings.touchMode, {
        cameraSensitivity: s.graphicsSettings.cameraSensitivity,
        cameraInvertY: s.graphicsSettings.cameraInvertY,
        cameraFov: s.graphicsSettings.cameraFov,
      });
      host.onUpdateGraphics(next);
      renderSettingsMenu(host);
    });
  });

  const applyCustomGfx = () => {
    const res = Number((document.getElementById('gs-res') as HTMLSelectElement).value);
    const fps = Number((document.getElementById('gs-fps') as HTMLSelectElement).value) as 30 | 60 | 0;
    const shd = (document.getElementById('gs-shd') as HTMLSelectElement).value as GraphicsSettings['shadows'];
    const tex = (document.getElementById('gs-tex') as HTMLSelectElement).value as GraphicsSettings['textures'];
    const aa = (document.getElementById('gs-aa') as HTMLSelectElement).value as GraphicsSettings['antialiasing'];
    const dist = (document.getElementById('gs-dist') as HTMLSelectElement).value as GraphicsSettings['viewDistance'];
    const touchMode = (document.getElementById('gs-touch') as HTMLSelectElement).value as GraphicsSettings['touchMode'];
    const fx = (document.getElementById('gs-fx') as HTMLInputElement).checked;
    const mb = (document.getElementById('gs-mb') as HTMLInputElement).checked;
    const vs = (document.getElementById('gs-vs') as HTMLInputElement).checked;
    const sfps = (document.getElementById('gs-sfps') as HTMLInputElement).checked;
    const camSens = Number((document.getElementById('gs-sens') as HTMLInputElement)?.value ?? 100) / 100;
    const camInvY = Boolean((document.getElementById('gs-invy') as HTMLInputElement)?.checked);
    const camFov = Number((document.getElementById('gs-fov') as HTMLInputElement)?.value ?? 58);
    const sensLbl = document.getElementById('gs-sens-val');
    if (sensLbl) sensLbl.textContent = `${camSens.toFixed(2)}x`;
    const fovLbl = document.getElementById('gs-fov-val');
    if (fovLbl) fovLbl.textContent = `${Math.round(camFov)}°`;
    host.onUpdateGraphics({
      preset: g.preset,
      resolutionScale: res,
      targetFps: fps,
      shadows: shd,
      textures: tex,
      antialiasing: aa,
      viewDistance: dist,
      effects: fx,
      motionBlur: mb,
      vsync: vs,
      showFps: sfps,
      touchMode,
      cameraSensitivity: camSens,
      cameraInvertY: camInvY,
      cameraFov: camFov,
    });
  };
  ['gs-res', 'gs-fps', 'gs-shd', 'gs-tex', 'gs-aa', 'gs-dist', 'gs-touch', 'gs-fx', 'gs-mb', 'gs-vs', 'gs-sfps', 'gs-invy'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', applyCustomGfx);
  });
  ['gs-sens', 'gs-fov'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', applyCustomGfx);
  });

  document.getElementById('as-mute')?.addEventListener('change', (e) => {
    host.onUpdateAudio({ muted: (e.target as HTMLInputElement).checked });
  });
  document.getElementById('as-v')?.addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    const lbl = document.getElementById('as-v-val');
    if (lbl) lbl.textContent = `${val}%`;
    host.onUpdateAudio({ voiceVolume: val / 100 });
  });
  document.getElementById('as-s')?.addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    const lbl = document.getElementById('as-s-val');
    if (lbl) lbl.textContent = `${val}%`;
    host.onUpdateAudio({ sfxVolume: val / 100 });
  });
  document.getElementById('as-b')?.addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    const lbl = document.getElementById('as-b-val');
    if (lbl) lbl.textContent = `${val}%`;
    host.onUpdateAudio({ bgmVolume: val / 100 });
  });
}

export function renderMissionJournalMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const qs = s.questState;
  const cards = qs.quests
    .map((q) => {
      const doneSteps = q.steps.filter((st) => st.completed).length;
      const pct = Math.round((doneSteps / Math.max(1, q.steps.length)) * 100);
      return `
        <div class="sim-quest-card ${q.active ? 'active-q' : ''} ${q.completed ? 'done-q' : ''}">
          <div class="sim-qc-head">
            <div>
              <span class="sim-tag">${QUEST_CAT_LABELS[q.category]}</span>
              <strong>${esc(q.title)}</strong>
            </div>
            <div class="sim-qc-meta">
              <span>${toMarwariDigits(doneSteps)}/${toMarwariDigits(q.steps.length)} (${toMarwariDigits(pct)}%)</span>
              ${
                q.completed
                  ? '<span class="sim-done-badge">✓ Poora Hua</span>'
                  : q.active
                  ? '<span class="sim-act-badge">★ Active</span>'
                  : `<button class="btn-pri small-btn" data-track-q="${q.id}">Track Karo</button>`
              }
            </div>
          </div>
          <p class="sim-qc-desc">${esc(q.description)}</p>
          <div class="sim-qc-steps">
            ${q.steps
              .map(
                (st, idx) => `
              <div class="sim-qc-step ${st.completed ? 'step-ok' : ''}">
                <span>${st.completed ? '✓' : `${toMarwariDigits(idx + 1)}.`} ${esc(st.text)}</span>
                <span>${st.targetCount > 1 ? `${toMarwariDigits(st.currentCount)}/${toMarwariDigits(st.targetCount)}` : st.completed ? 'Done' : 'Baaki'}</span>
              </div>`
              )
              .join('')}
          </div>
          <div class="sim-qc-reward">Inaam: ${esc(q.rewardText)}</div>
        </div>
      `;
    })
    .join('');

  host.openModal(
    menuShell('MISSION JOURNAL', 'Asli kaam poora karne par hi har step complete hoga', `<div class="sim-quest-list">${cards}</div>`)
  );
  wireShellNav(host);
  document.querySelectorAll('[data-track-q]').forEach((el) => {
    el.addEventListener('click', () => {
      const qid = (el as HTMLElement).dataset.trackQ!;
      host.onSelectQuest(qid);
      renderMissionJournalMenu(host);
    });
  });
}

export function renderInventoryMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const carried = host.getCarried();
  const stockShops = s.shops.filter((sh) => sh.owned || (sh.isJobStall && s.job.shiftActive));
  const shopCards = stockShops
    .map((sh) => {
      const ings = Object.entries(sh.ingredients)
        .map(
          ([k, v]) =>
            `<span class="sim-chip ${v < 4 ? 'low-chip' : ''}">${INGREDIENT_NAMES[k as keyof typeof INGREDIENT_NAMES]}: <strong>${toMarwariDigits(v)}</strong></span>`
        )
        .join('');
      const prepTray =
        sh.trayItems.length > 0
          ? sh.trayItems.map((it) => `${SNACK_NAMES[it.snack]} (${toMarwariDigits(it.quality)}%)`).join(', ')
          : 'Counter thali khaali hai';
      return `
        <div class="sim-box-card">
          <div class="sim-box-head"><strong>${esc(sh.name)}</strong><span>${sh.owned ? 'Khud Ki Dukaan' : 'Duty Thela'}</span></div>
          <div class="sim-chip-wrap">${ings}</div>
          <div class="sim-muted">Counter Thali: ${esc(prepTray)}</div>
        </div>
      `;
    })
    .join('');

  const body = `
    <div class="sim-box-card highlight-box">
      <div class="sim-box-head">
        <strong>Haath Mein Current Item (Carried)</strong>
        ${carried ? '<button class="btn-sec small-btn" id="inv-drop">Neeche Rakho [Q]</button>' : ''}
      </div>
      <div class="sim-carried-big">${esc(formatCarriedText(carried))}</div>
    </div>
    <h3 style="margin:12px 0 8px;">Dukaan Ka Kachha Maal & Stock</h3>
    ${shopCards || '<p class="sim-muted">Abhi koi active dukaan ya duty nahi hai. Bhanwarlalji se kaam shuru karo ya dukaan kharido.</p>'}
  `;
  host.openModal(menuShell('INVENTORY & BHANDAR', 'Haath ka saamaan, kachha maal aur thali stock', body));
  wireShellNav(host);
  document.getElementById('inv-drop')?.addEventListener('click', () => {
    host.onDropCarried();
    renderInventoryMenu(host);
  });
}

export function renderCharacterProfileMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const st = s.stats;
  const needXp = st.level * 100;
  const ownedShops = s.shops.filter((x) => x.owned).length;
  const statRows: Array<[string, number, string]> = [
    ['Sehat (Health)', st.health, '#3ca35b'],
    ['Dam (Stamina)', st.stamina, '#4192c9'],
    ['Bhookh (Hunger)', st.hunger, '#d97a2b'],
    ['Pyaas (Thirst)', st.thirst, '#3897b8'],
    ['Urja (Energy)', st.energy, '#d4b33f'],
    ['Taaqat (Strength)', st.strength, '#c4583f'],
    ['Mood (Mann)', st.mood, '#8f69bd'],
  ];

  const body = `
    <div class="sim-prof-top">
      <div class="sim-prof-badge">
        <div class="sim-prof-lvl">Level ${toMarwariDigits(st.level)}</div>
        <div class="sim-prof-xp">XP: ${toMarwariDigits(st.xp)} / ${toMarwariDigits(needXp)}</div>
      </div>
      <div class="sim-prof-info">
        <div><strong>Naam:</strong> ${esc(st.name)}</div>
        <div><strong>Pesha:</strong> ${esc(st.profession)}</div>
        <div><strong>Shehar Anubhav:</strong> ${toMarwariDigits(s.day)} Din (${toMarwariDigits(s.job.daysWorked)} din kaam)</div>
        <div><strong>Saakh:</strong> ${toMarwariDigits(st.reputation)}/100 • <strong>Gahak:</strong> ${toMarwariDigits(st.customersServed ?? 0)} • <strong>Heere:</strong> ${toMarwariDigits(st.diamonds ?? 0)}</div>
      </div>
    </div>
    <div class="sim-stat-list">
      ${statRows
        .map(
          ([lbl, val, col]) => `
        <div class="sim-stat-row">
          <div class="sim-stat-lbl"><span>${lbl}</span><span>${toMarwariDigits(Math.round(val))}%</span></div>
          <div class="sim-stat-track"><div class="sim-stat-fill" style="width:${Math.max(0, Math.min(100, val))}%;background:${col}"></div></div>
        </div>`
        )
        .join('')}
    </div>
  `;
  host.openModal(menuShell('CHARACTER PROFILE', 'Sharirik kshamta, pesha aur pratishtha', body));
  wireShellNav(host);
}

export function renderBusinessMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  let todayRev = 0;
  let todayExp = 0;
  let totalBiz = 0;
  for (const sh of s.shops) {
    if (sh.owned) {
      todayRev += sh.dailyRevenue;
      todayExp += sh.dailyExpenses;
      totalBiz += sh.totalRevenue;
    }
  }
  const compsHtml = s.competitors
    .map(
      (c) => `
      <div class="sim-comp-row">
        <div><strong>${esc(c.name)}</strong> <span class="sim-muted">(${esc(c.locality)})</span></div>
        <div>Saakh: ${toMarwariDigits(c.reputation)} • Halchal: ${toMarwariDigits(c.customerActivity)}% • Aaj Bikri: ₹${toMarwariDigits(c.dailyRevenue)}</div>
      </div>`
    )
    .join('');

  const body = `
    <div class="sim-fin-cards">
      <div class="sim-fin-card"><span>Haath Mein Rokda</span><strong>₹${toMarwariDigits(s.stats.money)}</strong></div>
      <div class="sim-fin-card"><span>Bank Bachat (+2% Byaj)</span><strong>₹${toMarwariDigits(s.stats.bankMoney)}</strong></div>
      <div class="sim-fin-card"><span>Aaj Ki Dukaan Kamai</span><strong>₹${toMarwariDigits(todayRev)}</strong></div>
      <div class="sim-fin-card"><span>Kul Vyapar Kamai</span><strong>₹${toMarwariDigits(totalBiz)}</strong></div>
    </div>
    <div class="sim-bank-box">
      <h3>Bikaner Sahakari Bank Transactions</h3>
      <p class="sim-muted">Bank mein jama raashi par har raat 2% byaj milega aur kharchon se safe rahega.</p>
      <div class="sim-bank-btns">
        <button class="btn-pri" data-dep="200">Deposit ₹200</button>
        <button class="btn-pri" data-dep="1000">Deposit ₹1,000</button>
        <button class="btn-pri" data-dep="999999">Poora Deposit</button>
        <button class="btn-sec" data-wd="200">Withdraw ₹200</button>
        <button class="btn-sec" data-wd="1000">Withdraw ₹1,000</button>
        <button class="btn-sec" data-wd="999999">Poora Withdraw</button>
      </div>
      <div class="sim-bank-btns" style="margin-top:8px;border-top:1px solid rgba(194,142,84,0.2);padding-top:8px;">
        <button class="btn-pri" data-gem="1">Exchange 1 Heera (₹250)</button>
        <button class="btn-pri" data-gem="5">Exchange 5 Heere (₹1,250)</button>
      </div>
      <div class="sim-muted" style="margin-top:5px;">Bikaner Heere (${toMarwariDigits(s.stats.diamonds ?? 0)} gems) missions aur level up se milte hain.</div>
    </div>
    <h3 style="margin:12px 0 8px;">Shehar Ke Competitor Vyapari</h3>
    <div class="sim-comp-list">${compsHtml}</div>
    <div class="sim-muted" style="margin-top:8px;">Aaj ka kul vyapar kharcha: ₹${toMarwariDigits(todayExp)}</div>
  `;
  host.openModal(menuShell('VYAPAR & BANK MANAGEMENT', 'Cash, bank bachat aur bazaar competition', body));
  wireShellNav(host);
  document.querySelectorAll('[data-dep]').forEach((b) =>
    b.addEventListener('click', () => {
      const amt = Number((b as HTMLElement).dataset.dep);
      if (host.onBankTransfer('deposit', amt)) renderBusinessMenu(host);
      else host.showToast('Deposit karne ke liye sufficient cash nahi hai!');
    })
  );
  document.querySelectorAll('[data-wd]').forEach((b) =>
    b.addEventListener('click', () => {
      const amt = Number((b as HTMLElement).dataset.wd);
      if (host.onBankTransfer('withdraw', amt)) renderBusinessMenu(host);
      else host.showToast('Bank account mein sufficient balance nahi hai!');
    })
  );
  document.querySelectorAll('[data-gem]').forEach((b) =>
    b.addEventListener('click', () => {
      const cnt = Number((b as HTMLElement).dataset.gem);
      if (host.onExchangeDiamonds?.(cnt)) renderBusinessMenu(host);
      else host.showToast('Exchange ke liye poore Heere nahi hain! Missions poore karo.');
    })
  );
}

export function renderShopHubMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const rows = s.shops
    .map((sh: ShopData) => {
      const tag = sh.isJobStall ? 'Naukri Thela' : sh.owned ? 'Owned' : `Keemat: ₹${toMarwariDigits(sh.price)}`;
      const actions = sh.owned
        ? `<button class="btn-pri small-btn" data-sh-manage="${sh.id}">Dukaan Chalao (Laptop)</button>
           <button class="btn-sec small-btn" data-sh-nav="${sh.id}">GPS Map</button>`
        : sh.isJobStall
        ? `<button class="btn-sec small-btn" data-sh-nav="${sh.id}">Thela Tak Jao</button>`
        : `<button class="btn-pri small-btn" data-sh-buy="${sh.id}" ${s.stats.money < sh.price ? 'disabled' : ''}>Kharido ₹${toMarwariDigits(sh.price)}</button>
           <button class="btn-sec small-btn" data-sh-nav="${sh.id}">GPS Dikhao</button>`;
      return `
        <div class="sim-box-card">
          <div class="sim-box-head">
            <div><strong>${esc(sh.name)}</strong> <span class="sim-tag">${tag}</span></div>
            <div class="sim-muted">${esc(sh.locality)} • Saakh ${toMarwariDigits(sh.reputation)}</div>
          </div>
          <div class="sim-muted">Type: ${esc(sh.businessType)} • Safai: ${toMarwariDigits(sh.upgrades.cleanliness)}% • Aaj Kamai: ₹${toMarwariDigits(sh.dailyRevenue)}</div>
          <div class="sim-card-acts">${actions}</div>
        </div>
      `;
    })
    .join('');

  host.openModal(menuShell('SHOP MANAGEMENT', 'Bikaner ki dukaanein — kharido, upgrade karo aur chalao', `<div class="sim-quest-list">${rows}</div>`));
  wireShellNav(host);
  document.querySelectorAll('[data-sh-nav]').forEach((b) =>
    b.addEventListener('click', () => {
      const sh = s.shops.find((x) => x.id === (b as HTMLElement).dataset.shNav);
      if (sh) {
        host.onNavigateTo(sh.name, sh.x, sh.z);
        host.closeModal();
      }
    })
  );
  document.querySelectorAll('[data-sh-buy]').forEach((b) =>
    b.addEventListener('click', () => {
      host.onBuyShopFromMenu((b as HTMLElement).dataset.shBuy!);
      renderShopHubMenu(host);
    })
  );
  document.querySelectorAll('[data-sh-manage]').forEach((b) =>
    b.addEventListener('click', () => {
      host.onOpenShopLaptop((b as HTMLElement).dataset.shManage!);
    })
  );
}

export function renderVehicleMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const rows = s.vehicles
    .map(
      (v) => {
        const hp = Math.round(v.health ?? 100);
        const canTest = Boolean(host.onTestDriveVehicle) && (v.owned || v.type === 'fortuner' || v.type === 'thar' || v.type === 'camper');
        return `
      <div class="sim-box-card">
        <div class="sim-box-head">
          <div><strong>${esc(v.name)}</strong> <span class="sim-tag">${v.owned ? 'Malik' : `₹${toMarwariDigits(v.price)}`}</span></div>
          <div>Fuel: ${toMarwariDigits(Math.round(v.fuel))}% • Halat: ${toMarwariDigits(hp)}% • Top Speed: ${toMarwariDigits(Math.round(v.maxSpeed * 3.6))} km/h</div>
        </div>
        <div class="sim-card-acts">
          <button class="btn-sec small-btn" data-v-nav="${v.id}">GPS Rasta Dikhao</button>
          ${canTest ? `<button class="btn-pri small-btn" data-v-test="${v.id}">${v.owned ? 'Chalaao' : 'Test Drive'}</button>` : ''}
          ${v.fuel < 99 && v.owned ? `<button class="btn-sec small-btn" data-v-fuel="${v.id}">Tank Full Karo (₹${REFUEL_COST})</button>` : ''}
          ${hp < 98 && host.onRepairVehicle ? `<button class="btn-sec small-btn" data-v-rep="${v.id}">Repair (₹250)</button>` : ''}
          ${!v.owned ? `<button class="btn-pri small-btn" data-v-buy="${v.id}" ${s.stats.money < v.price ? 'disabled' : ''}>Kharido ₹${toMarwariDigits(v.price)}</button>` : ''}
        </div>
      </div>`;
      }
    )
    .join('');

  host.openModal(menuShell('VEHICLE SELECTION', 'Sawari mein baithne ke liye [E], horn [H], drift [Space], unstuck [R]', `<div class="sim-quest-list">${rows}</div>`));
  wireShellNav(host);
  document.querySelectorAll('[data-v-nav]').forEach((b) =>
    b.addEventListener('click', () => {
      const v = s.vehicles.find((x) => x.id === (b as HTMLElement).dataset.vNav);
      if (v) {
        host.onNavigateTo(v.name, v.x, v.z);
        host.closeModal();
      }
    })
  );
  document.querySelectorAll('[data-v-test]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = (b as HTMLElement).dataset.vTest!;
      host.closeModal();
      host.onTestDriveVehicle?.(id);
    })
  );
  document.querySelectorAll('[data-v-buy]').forEach((b) =>
    b.addEventListener('click', () => {
      host.onBuyVehicleFromMenu((b as HTMLElement).dataset.vBuy!);
      renderVehicleMenu(host);
    })
  );
  document.querySelectorAll('[data-v-fuel]').forEach((b) =>
    b.addEventListener('click', () => {
      host.onRefuelVehicle((b as HTMLElement).dataset.vFuel!);
      renderVehicleMenu(host);
    })
  );
  document.querySelectorAll('[data-v-rep]').forEach((b) =>
    b.addEventListener('click', () => {
      host.onRepairVehicle?.((b as HTMLElement).dataset.vRep!);
      renderVehicleMenu(host);
    })
  );
}

export function renderDailyReportMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  let todayRev = 0;
  let todayExp = 0;
  let todayOrders = 0;
  let todaySalary = 0;
  for (const sh of s.shops) {
    todayOrders += sh.dailyLedger.completedOrders;
    todaySalary += sh.dailyLedger.salaryEarned;
    if (sh.owned) {
      todayRev += sh.dailyRevenue;
      todayExp += sh.dailyExpenses;
    }
  }
  const histRows =
    s.dailyHistory.length > 0
      ? s.dailyHistory
          .map(
            (h) => `
          <tr>
            <td>Din ${toMarwariDigits(h.day)}</td>
            <td>${toMarwariDigits(h.orders)}</td>
            <td>₹${toMarwariDigits(h.revenue)}</td>
            <td>₹${toMarwariDigits(h.salary)}</td>
            <td>₹${toMarwariDigits(h.expenses)}</td>
            <td><strong>₹${toMarwariDigits(h.netProfit)}</strong></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="6" style="text-align:center;">Abhi pichhle din ka record nahi hai (raat ko sone par hisaab judega).</td></tr>';

  const body = `
    <div class="sim-fin-cards">
      <div class="sim-fin-card"><span>Aaj Ke Kul Orders</span><strong>${toMarwariDigits(todayOrders)}</strong></div>
      <div class="sim-fin-card"><span>Aaj Ki Dihadi</span><strong>₹${toMarwariDigits(todaySalary)}</strong></div>
      <div class="sim-fin-card"><span>Dukaan Bikri (Aaj)</span><strong>₹${toMarwariDigits(todayRev)}</strong></div>
      <div class="sim-fin-card"><span>Dukaan Kharcha (Aaj)</span><strong>₹${toMarwariDigits(todayExp)}</strong></div>
    </div>
    <h3 style="margin:12px 0 8px;">Pichhle Dino Ka Bahi-Khata</h3>
    <table class="sim-ledger-tbl">
      <thead><tr><th>Din</th><th>Orders</th><th>Bikri</th><th>Dihadi</th><th>Kharcha</th><th>Net Profit</th></tr></thead>
      <tbody>${histRows}</tbody>
    </table>
  `;
  host.openModal(menuShell('DAILY EARNINGS REPORT', 'Kamai, laagat, dihadi aur bahi-khata history', body));
  wireShellNav(host);
}

export function renderSaveLoadMenu(host: MenuHostCallbacks): void {
  const s = host.getSave();
  const body = `
    <div class="sim-box-card">
      <div class="sim-box-head"><strong>Current Progress</strong><span>Din ${toMarwariDigits(s.day)} • ₹${toMarwariDigits(s.stats.money)} Rokda</span></div>
      <div class="sim-muted">Auto-save har 12 seconds mein chalu hai. Aap manual save ya JSON backup bhi le sakte ho.</div>
      <div class="sim-card-acts" style="margin-top:12px;">
        <button class="btn-pri" id="sl-save-now">💾 Abhi Save Karo</button>
        <button class="btn-sec" id="sl-export">⬇ Backup Download (.json)</button>
        <label class="btn-sec" style="cursor:pointer;">⬆ File Se Load Karo <input type="file" id="sl-import" accept=".json" style="display:none;" /></label>
      </div>
    </div>
    <div class="sim-box-card" style="margin-top:12px;border-color:rgba(196,65,45,0.45);">
      <div class="sim-box-head"><strong>Naya Game Shuru Karo (Reset Save)</strong></div>
      <div class="sim-muted">Purana poora data mita ke Din 1 se nayi shuruaat karo.</div>
      <div class="sim-card-acts" style="margin-top:8px;">
        <button class="btn-sec danger-btn" id="sl-reset">Naya Game Reset Karo</button>
      </div>
    </div>
  `;
  host.openModal(menuShell('SAVE / LOAD MANAGEMENT', 'Cloud / Local Storage aur backup', body));
  wireShellNav(host);
  document.getElementById('sl-save-now')?.addEventListener('click', async () => {
    await host.onManualSave();
    host.showToast('Game safaltapoorvak save ho gaya!');
  });
  document.getElementById('sl-export')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(host.getSave(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bikaneri-dhandha-day-${s.day}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  document.getElementById('sl-import')?.addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const parsedRaw = JSON.parse(await file.text()) as unknown;
      const sanitized = sanitizeSaveState(parsedRaw);
      if (!sanitized) throw new Error('Invalid save');
      await host.onImportSave(sanitized);
      host.showToast('Backup load ho gaya!');
      host.closeModal();
    } catch {
      host.showToast('Galat save file!');
    }
  });
  let armReset = false;
  document.getElementById('sl-reset')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    if (!armReset) {
      armReset = true;
      btn.textContent = 'Pakka? Dubara click karo!';
      return;
    }
    await host.onResetGame();
    host.closeModal();
  });
}

export function renderTutorialMenu(host: MenuHostCallbacks): void {
  const body = `
    <div class="sim-ctrl-grid">
      <div class="sim-box-card">
        <h3>Keyboard & Mouse Controls</h3>
        <ul class="sim-ctrl-list">
          <li><strong>W A S D / Arrows:</strong> Chalna aur vehicle chalana</li>
          <li><strong>Shift:</strong> Tez daud (Dam kharch hoga) • <strong>Space:</strong> Koodna / Brake</li>
          <li><strong>E:</strong> Baat karo, door kholo, pakao, Matka se paani piyo, sawari chalo</li>
          <li><strong>Q:</strong> Haath mein pakda saamaan ya bori neeche rakho</li>
          <li><strong>H:</strong> Vehicle Horn bajao</li>
          <li><strong>C:</strong> Crouch / Jhooko • <strong>Space:</strong> Jump / Handbrake</li>
          <li><strong>V:</strong> Third-person / First-person camera • <strong>M:</strong> Map • <strong>J:</strong> Mission Diary</li>
          <li><strong>I:</strong> Inventory & Bhandar • <strong>P:</strong> Profile • <strong>Esc:</strong> Pause Menu</li>
        </ul>
      </div>
      <div class="sim-box-card">
        <h3>Rasoi Aur Dhandha Ki Asli Prakriya</h3>
        <ol class="sim-ctrl-list">
          <li>Bhanwarlalji se baat karke duty shuru karo aur subah safai & bhandar check karo.</li>
          <li>Gahak aaye tab <strong>Counter Order</strong> dhyan se suno.</li>
          <li><strong>Bhandar</strong> se sahi kachha maal lo -&gt; <strong>Taiyari Patiya</strong> par shape do -&gt; <strong>Kadhai / Chai Bhatti</strong> mein time par pakao (jalne mat dena!).</li>
          <li>Jhara se thali mein nikalo aur sahi gahak ke paas jaa ke <strong>[E]</strong> se paroso.</li>
          <li>Thakaan aur pyaas badhe toh <strong>Matka</strong> se paani piyo, <strong>Akhara</strong> mein kasrat karo aur raat ko bed par so ke naya din shuru karo.</li>
        </ol>
      </div>
    </div>
  `;
  host.openModal(menuShell('NIYAM, TRAINING & CONTROLS', 'Bikaneri Dhandha Simulator chalane ki poori jaankari', body));
  wireShellNav(host);
}
