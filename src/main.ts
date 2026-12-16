import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { N8AOPass } from 'n8ao';
import { AudioEngine, SurfaceKind } from './audio';
import {
  applyPresetToN8AOPass,
  createBikanerCinematicPass,
  createConfiguredN8AOPass,
  probeWebGPUBackend,
  WebGPUProbeReport,
} from './systems/bikaner_renderer';
import { stepVehicleDynamics, VEHICLE_HULLS } from './systems/vehicle_physics';
import {
  applyCharacterAppearance,
  ArticulatedCharacter,
  attachCarriedVisualToCharacter,
  attachCarriedVisualToFirstPerson,
  createCharacter,
  createFirstPersonHands,
  FirstPersonHands,
  updateCharacterAnimation,
  updateFirstPersonHands,
} from './character';
import { EnvironmentSystem } from './environment';
import { JunagarhRefs } from './junagarh';
import { CameraController } from './systems/camera_controller';
import { detectHardwareProfile, EngineProfiler, HardwareProfile } from './systems/profiler';
import {
  classifySurfaceMaterial,
  sampleTerrainHeight,
  sampleTerrainSurface,
} from './systems/terrain_system';
import {
  GOAL_PARK_POLYGON,
  isPointInGisPolygon,
  PUBLIC_PARK_RESERVOIR_POLYGON,
  SOORSAGAR_LAKE_POLYGON,
} from './systems/bikaner_gis';
import {
  CHAPTERS,
  DIALOGUE_DB,
  DISH_RECIPES,
  INGREDIENT_COSTS,
  INGREDIENT_NAMES,
  SNACK_NAMES,
  toMarwariDigits,
} from './marwari';
import {
  attachNativeTouchController,
  clearSavedGame,
  createDefaultSaveState,
  createEmptyLedger,
  loadGameState,
  registerAutoSave,
  saveGameState,
  setTouchControls,
} from './platform';
import {
  calculateIngredientOrderCost,
  calculateUpgradeCost,
  EconomySystem,
  REFUEL_COST,
  sanitizeSnackPrice,
} from './systems/economy';
import { GameEventBus } from './systems/event_bus';
import {
  applyGraphicsToRenderer,
  isLikelyMobileDevice,
  PerformanceMonitor,
} from './systems/graphics_settings';
import { NativeTouchController } from './touch_controls';
import { PhysicsSystem } from './systems/physics';
import { QuestSystem, resetDailyJobQuest } from './systems/quests';
import { CitySimulation, formatOrderSummary, ShopCustomerAgent } from './traffic_customers';
import {
  AnimState,
  CameraMode,
  CarriedItem,
  CookingSlot,
  GraphicsSettings,
  IngredientId,
  InteractableTarget,
  PreparedItem,
  SaveState,
  ScreenMode,
  ShopData,
  SnackId,
  WeatherType,
} from './types';
import { MarwariUI } from './ui';
import {
  buildBikanerWorld,
  refreshShopVisuals,
  syncShopKitchenVisuals,
  VehicleInstance,
  WorldRefs,
} from './world';

class BikaneriDhandhaGame {
  private renderer!: THREE.WebGLRenderer;
  private composer!: EffectComposer;
  private renderTarget!: THREE.WebGLRenderTarget;
  private renderPass!: RenderPass;
  private n8aoPass: N8AOPass | null = null;
  private bloomPass!: UnrealBloomPass;
  private cinematicPass!: ShaderPass;
  private smaaPass: SMAAPass | null = null;
  private profiler = new EngineProfiler();
  private hwProfile: HardwareProfile | null = null;
  private webgpuProbe: WebGPUProbeReport = {
    supported: false,
    activeBackend: 'webgl2',
    adapterInfo: 'WebGL2 N8AO + SMAA Active',
  };
  private usePostProcessing = true;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private timer = new THREE.Timer();
  private touchCtrl!: NativeTouchController;

  private audio = new AudioEngine();
  private bus = new GameEventBus();
  private physics = new PhysicsSystem();
  private economy = new EconomySystem(this.bus);
  private quests!: QuestSystem;
  private perfMon = new PerformanceMonitor();
  private env!: EnvironmentSystem;
  private world!: WorldRefs;
  private citySim!: CitySimulation;
  private ui!: MarwariUI;

  private save: SaveState = createDefaultSaveState();
  private screen: ScreenMode = 'title';
  private paused = false;

  private playerChar!: ArticulatedCharacter;
  private fpHands!: FirstPersonHands;
  private camCtrl!: CameraController;
  private playerPos = new THREE.Vector3(0, 0, 22);
  private playerVelX = 0;
  private playerVelY = 0;
  private playerVelZ = 0;
  private onGround = true;
  private wasGrounded = true;
  private isCrouching = false;
  private landingSquash = 0;
  private prevCharYaw = 0;
  private turnLean = 0;
  private introTime = 0;
  private activeVehicle: VehicleInstance | null = null;
  private keys = new Set<string>();
  private draggingLook = false;
  private activeLookPointerId: number | null = null;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private weatherTimer = 0;
  private hungerEnergyTimer = 0;
  private frameAccum = 0;
  private arrivedJobStallNotified = false;
  private currentTarget: InteractableTarget | null = null;
  private navBeacon!: THREE.Group;
  private navDiamond!: THREE.Mesh;
  private navRing!: THREE.Mesh;
  private navPulse = 0;
  private hornAlertPos: THREE.Vector3 | null = null;
  private hornAlertTimer = 0;
  private coyoteTimer = 0;

  // Pooled per-frame movement scratch vectors (prevents GC churn)
  private _moveFwd = new THREE.Vector3();
  private _moveRight = new THREE.Vector3();
  private _moveDir = new THREE.Vector3();
  private _moveDelta = new THREE.Vector3();

  // V2.0 Physical Shop & Kitchen Runtime State
  private carried: CarriedItem | null = null;
  private cookingSlots: CookingSlot[] = [];
  private nextSlotSeq = 1;
  private nextItemSeq = 1;
  private actionAnim: AnimState | null = null;
  private actionAnimTimer = 0;
  private activeShopCache: ShopData | null = null;
  private discoveredFortPois = new Set<string>();

  private worldReady = false;
  private pendingStartMode: 'new' | 'continue' | null = null;

  public async boot(): Promise<void> {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const maxDpr = isLikelyMobileDevice() ? 1.75 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;

    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.12, 2950);
    this.scene.add(this.camera);
    this.camCtrl = new CameraController(this.camera);

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(window.innerWidth * dpr)),
      Math.max(1, Math.floor(window.innerHeight * dpr)),
      {
        type: THREE.HalfFloatType,
        samples: 0, // Depth-based N8AO runs without MSAA renderTarget conflicts; SMAA handles post edges
      }
    );
    this.renderTarget = renderTarget;
    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setSize(window.innerWidth, window.innerHeight);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    try {
      this.n8aoPass = createConfiguredN8AOPass(
        this.scene,
        this.camera,
        window.innerWidth,
        window.innerHeight,
        this.save.graphicsSettings.preset
      );
      this.composer.addPass(this.n8aoPass);
      this.renderPass.enabled = !this.n8aoPass.enabled;
    } catch {
      this.n8aoPass = null;
      this.renderPass.enabled = true;
    }

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.16,
      0.38,
      1.12
    );
    this.bloomPass = bloomPass;
    this.composer.addPass(bloomPass);

    this.cinematicPass = createBikanerCinematicPass();
    this.composer.addPass(this.cinematicPass);

    try {
      this.smaaPass = new SMAAPass();
      this.smaaPass.setSize(window.innerWidth, window.innerHeight);
      this.composer.addPass(this.smaaPass);
    } catch {
      this.smaaPass = null;
    }

    this.composer.addPass(new OutputPass());

    this.profiler.attachStatsOverlay();
    this.hwProfile = detectHardwareProfile(this.renderer, this.webgpuProbe);
    void probeWebGPUBackend().then((r) => {
      this.webgpuProbe = r;
      if (this.hwProfile) {
        this.hwProfile = detectHardwareProfile(this.renderer, r);
      }
    });

    this.quests = new QuestSystem(
      this.bus,
      () => this.save,
      (kind, title, rewardText) => {
        if (kind === 'complete') {
          this.audio.playSfx('quest_complete', 0.8);
          this.save.stats.mood = Math.min(100, this.save.stats.mood + 12);
          this.ui.showToast(`★ Mission Pooro: ${title}${rewardText ? ` (${rewardText})` : ''}`);
        } else {
          this.audio.playSfx('quest_step', 0.6);
          this.ui.showToast(`✓ Lakshya Pooro: ${title}`);
        }
      }
    );

    this.env = new EnvironmentSystem(this.scene);
    this.env.initIBL(this.renderer);

    this.navBeacon = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf5c465,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.28, 4.4, 16, 1, true), beamMat);
    beam.position.y = 2.2;
    this.navRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.86, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf5c465,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.navRing.rotation.x = -Math.PI * 0.5;
    this.navRing.position.y = 0.045;
    this.navDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffd570,
        emissive: 0xffaa33,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.7,
      })
    );
    this.navDiamond.position.y = 4.6;
    this.navBeacon.add(beam, this.navRing, this.navDiamond);
    this.navBeacon.visible = false;
    this.scene.add(this.navBeacon);

    const onResize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      applyGraphicsToRenderer(this.save.graphicsSettings, this.renderer, this.camera, this.env.sunLight);
      this.renderer.setSize(w, h);
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
      this.n8aoPass?.setSize(w, h);
      this.smaaPass?.setSize(w, h);
      bloomPass.resolution.set(w, h);
      this.cinematicPass?.uniforms?.uResolution?.value?.set(w, h);
    };
    window.addEventListener('resize', onResize);

    const loop = (t: number) => {
      this.timer.update(t);
      if (document.hidden) {
        requestAnimationFrame(loop);
        return;
      }
      const rawDt = this.timer.getDelta();
      const targetFps = this.save.graphicsSettings.targetFps;
      let stepDt = rawDt;
      if (targetFps === 30) {
        this.frameAccum += rawDt;
        if (this.frameAccum < 0.03) {
          requestAnimationFrame(loop);
          return;
        }
        stepDt = Math.min(0.05, this.frameAccum);
        this.frameAccum = 0;
        this.profiler.beginFrame();
        this.step(stepDt);
      } else {
        stepDt = Math.min(0.05, rawDt);
        this.profiler.beginFrame();
        this.step(stepDt);
      }
      this.renderer.info.reset();
      if (this.usePostProcessing) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.profiler.endFrame(Math.max(0.001, stepDt), this.renderer);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    this.touchCtrl = new NativeTouchController({
      onInteract: () => {
        this.audio.unlock();
        if (this.ui.isModalOpen || this.screen !== 'playing') return;
        if (this.activeVehicle) this.exitVehicle();
        else if (this.currentTarget) this.triggerInteraction(this.currentTarget);
      },
      onJump: () => {
        this.audio.unlock();
      },
      onDrop: () => {
        if (!this.ui.isModalOpen && !this.activeVehicle && this.carried) {
          this.audio.playSfx('click');
          this.handleDiscardCarried();
        }
      },
      onCamera: () => {
        if (!this.ui.isModalOpen && !this.activeVehicle) {
          this.audio.playSfx('click');
          this.toggleCamera();
        }
      },
      onMap: () => {
        if (!this.activeVehicle && this.screen === 'playing') {
          this.audio.playSfx('click');
          if (this.ui.isModalOpen) this.ui.closeModal();
          else this.ui.openFullMapModal(this.save);
        }
      },
      onHorn: () => {
        if (this.activeVehicle && !this.ui.isModalOpen) {
          this.audio.playSfx('horn', 0.65);
          this.hornAlertPos = this.playerPos.clone();
          this.hornAlertTimer = 0.6;
        }
      },
      onExitVehicle: () => {
        if (this.activeVehicle && !this.ui.isModalOpen) {
          this.exitVehicle();
        }
      },
      onPunch: () => {
        this.audio.unlock();
        this.handlePunchAction();
      },
      onCrouch: () => {
        if (!this.ui.isModalOpen && !this.activeVehicle && this.screen === 'playing') {
          this.isCrouching = !this.isCrouching;
        }
      },
      onEnterNearestVehicle: () => {
        this.audio.unlock();
        this.enterNearestVehicleShortcut();
      },
    });
    attachNativeTouchController(this.touchCtrl);

    this.ui = new MarwariUI(this.audio, {
      onSaveRequested: () => this.persistSave(true),
      onResetGame: async () => {
        await this.executeNewGameStart();
      },
      onImportSave: async (imported) => {
        this.save = imported;
        this.resetTransientRuntimeState();
        this.audio.applySettings(this.save.audioSettings);
        this.applyGraphicsSettings(this.save.graphicsSettings);
        this.setCarried(null);
        this.cookingSlots = [];
        this.applyLoadedStateToWorld();
        await this.persistSave(true);
      },
      onReturnTitle: () => this.returnToTitleScreen(),
      onToggleCamera: () => this.toggleCamera(),
      onJobAccept: () => this.handleJobAccept(),
      onStartMorningShift: () => this.handleStartMorningShift(),
      onCompleteShiftWithOwner: () => this.handleCompleteShiftWithOwner(),
      onEatSnack: (sn) => this.handleEatSnack(sn),
      onBuyShop: (id) => this.handleBuyShop(id),
      onOrderIngredient: (id, ing, qty, cost) => this.handleOrderIngredient(id, ing, qty, cost),
      onPickIngredient: (id, ing) => this.handlePickIngredient(id, ing),
      onStartPrepDish: (id, sn) => this.handleStartPrepDish(id, sn),
      onDropInKadhai: (id) => this.handleDropInKadhai(id),
      onTakeFromKadhai: (id, slotId) => this.handleTakeFromKadhai(id, slotId),
      onTeaAction: (id, action) => this.handleTeaAction(id, action),
      onCounterAction: (id, action) => this.handleCounterAction(id, action),
      onDiscardCarried: () => this.handleDiscardCarried(),
      onBuyUpgrade: (id, key, cost) => this.handleBuyUpgrade(id, key, cost),
      onToggleStaff: (id, empId) => this.handleToggleStaff(id, empId),
      onUpdatePrice: (id, sn, price) => this.handleUpdatePrice(id, sn, price),
      onBuyHouse: (id) => this.handleBuyHouse(id),
      onSleep: () => this.handleSleep(),
      onCustomizePlayer: (sh, tb, tc) => this.handleCustomizePlayer(sh, tb, tc),
      onBuyVehicle: (id) => this.handleBuyVehicle(id),
      onTestDriveVehicle: (id) => this.handleTestDriveVehicle(id),
      onRefuelVehicle: (id) => this.handleRefuelVehicle(id),
      onRepairVehicle: (id) => this.handleRepairVehicle(id),
      onSetNavTarget: (lbl, x, z) => {
        this.save.navTarget = { label: lbl, x, z };
        this.ui.showToast(`Manzil Tay: ${lbl}`);
      },
      onFastTravel: (lbl, x, z, yaw) => this.handleFastTravel(lbl, x, z, yaw),
      onAudioSettingsChanged: () => {
        this.save.audioSettings = { ...this.audio.settings };
        void this.persistSave(false);
      },
      onGraphicsSettingsChanged: (next) => {
        this.applyGraphicsSettings(next);
        void this.persistSave(false);
      },
      onSelectQuest: (qid) => {
        this.quests.setActiveQuest(qid);
      },
      onToggleQuestTracker: () => {
        this.save.questState.trackerCollapsed = !this.save.questState.trackerCollapsed;
      },
      onBankTransfer: (mode, amount) => {
        const ok =
          mode === 'deposit'
            ? this.economy.depositToBank(this.save, amount)
            : this.economy.withdrawFromBank(this.save, amount);
        if (ok) {
          this.audio.playSfx('cash', 0.45);
          this.ui.showToast(mode === 'deposit' ? 'Bank mein jama safal!' : 'Bank soon nikaasi safal!');
        }
        return ok;
      },
      onExchangeDiamonds: (count) => {
        const ok = this.economy.exchangeDiamonds(this.save, count);
        if (ok) {
          this.audio.playSfx('cash', 0.48);
          this.ui.showToast(`+${count * 250} ₹ Vyapar Capital Prapt!`);
        }
        return ok;
      },
      onOpenShopLaptopById: (shopId) => {
        const shop = this.save.shops.find((s) => s.id === shopId);
        if (shop) this.ui.openLaptopModal(this.save, shop);
      },
      getTelemetry: () => {
        const s = this.profiler.snapshot;
        return {
          gpuRenderer: this.hwProfile?.gpuRenderer ?? this.webgpuProbe.adapterInfo,
          hardwareRecommended: this.hwProfile?.recommendedPreset ?? 'high',
          drawCalls: s.drawCalls,
          triangles: s.triangles,
          frameMs: s.frameMs,
          p95FrameMs: s.p95FrameMs,
          recastActive: Boolean(this.citySim?.npcAi?.isRecastWasmReady()),
        };
      },
      onModalToggle: (open) => {
        if (open) {
          this.keys.clear();
          this.touchCtrl?.resetAllInputs();
          this.draggingLook = false;
          this.activeLookPointerId = null;
          setTouchControls('none');
        } else if (this.screen === 'playing') {
          setTouchControls(this.activeVehicle ? 'drive' : 'play', (dx, dy) => this.rotateCam(dx, dy));
        }
      },
    });

    this.bindInputs(canvas);
    this.bindUIButtons();
    this.registerWindowGame();

    const existing = await loadGameState();
    if (existing) {
      this.save = existing;
      this.audio.applySettings(this.save.audioSettings);
      document.getElementById('btn-continue')!.style.display = 'inline-flex';
    }

    await this.physics.init(this.save.playerPos.x, this.save.playerPos.y, this.save.playerPos.z);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.world = await buildBikanerWorld(this.scene, this.env, this.save, maxAniso, this.physics);
    this.world.junagarh.group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry && m.geometry.attributes?.position?.count >= 24 && m.geometry.attributes.position.count <= 8000) {
        this.camCtrl.registerBvhObstacle(m);
      }
    });
    this.applyGraphicsSettings(this.save.graphicsSettings);
    this.citySim = new CitySimulation(this.scene);
    await this.citySim.init(this.world.employerPos);

    this.playerChar = await createCharacter(
      'assets/models/player.glb',
      this.save.stats.shirtColor,
      this.save.stats.turbanColor,
      this.save.stats.hasTurban
    );
    this.playerPos.set(this.save.playerPos.x, this.save.playerPos.y, this.save.playerPos.z);
    this.playerChar.root.position.copy(this.playerPos);
    this.playerChar.root.rotation.y = this.save.playerPos.rotY;
    this.scene.add(this.playerChar.root);

    this.fpHands = createFirstPersonHands(this.save.stats.shirtColor);
    this.fpHands.root.visible = false;
    this.camera.add(this.fpHands.root);

    this.camCtrl.firstPersonBlend = this.save.cameraMode === 'first' ? 1 : 0;
    this.camCtrl.resetTarget(this.playerPos, this.save.playerPos.rotY);

    registerAutoSave(() => this.syncSaveObject());
    this.worldReady = true;

    if (this.pendingStartMode === 'new') {
      this.pendingStartMode = null;
      await this.executeNewGameStart();
    } else if (this.pendingStartMode === 'continue') {
      this.pendingStartMode = null;
      this.executeContinueStart();
    }
  }

  private speak(entryKey: keyof typeof DIALOGUE_DB, priority: 'low' | 'normal' | 'high' = 'normal'): void {
    const e = DIALOGUE_DB[entryKey];
    if (!e) return;
    this.audio.speakDialogue({
      profile: e.profile,
      speaker: e.speaker,
      text: e.text,
      clip: e.clip,
      priority,
      onSubtitle: (sp, tx, dur) => this.ui.showSubtitle(sp, tx, dur),
    });
  }

  private setCarried(next: CarriedItem | null): void {
    this.carried = next;
    attachCarriedVisualToCharacter(this.playerChar, next);
    attachCarriedVisualToFirstPerson(this.fpHands, next);
  }

  private playActionAnim(anim: AnimState, duration = 0.85): void {
    this.actionAnim = anim;
    this.actionAnimTimer = duration;
  }

  public toggleCamera(): CameraMode {
    this.save.cameraMode = this.save.cameraMode === 'third' ? 'first' : 'third';
    if (this.save.cameraMode === 'first') {
      this.camCtrl.clampPitchForMode(true);
      this.ui.showToast('First-Person Camera Chalu');
    } else {
      this.camCtrl.clampPitchForMode(false);
      this.ui.showToast('Third-Person Camera Chalu');
    }
    return this.save.cameraMode;
  }

  private applyGraphicsSettings(settings: GraphicsSettings): void {
    this.save.graphicsSettings = { ...settings };
    this.touchCtrl?.setDeviceOverride(settings.touchMode);
    this.profiler.setOverlayVisible(Boolean(settings.showFps));
    this.camCtrl?.setSettings({
      sensitivity: settings.cameraSensitivity ?? 1.0,
      invertY: Boolean(settings.cameraInvertY),
      baseFov: settings.cameraFov ?? 58,
      dynamicFov: Boolean(settings.motionBlur),
    });

    const useAO = Boolean(this.n8aoPass && settings.effects && settings.preset !== 'low');
    this.usePostProcessing = settings.effects || settings.antialiasing !== 'off';
    if (this.renderer && this.camera && this.env) {
      applyGraphicsToRenderer(settings, this.renderer, this.camera, this.env.sunLight, this.scene);
      this.env.syncFarPlane(this.camera.far);
      if (this.renderTarget) {
        const wantMsaa = useAO
          ? 0
          : settings.antialiasing === 'msaa4'
          ? Math.min(4, this.renderer.capabilities.maxSamples || 0)
          : settings.antialiasing === 'fxaa'
          ? Math.min(2, this.renderer.capabilities.maxSamples || 0)
          : 0;
        if (this.renderTarget.samples !== wantMsaa) {
          this.renderTarget.samples = wantMsaa;
          this.renderTarget.dispose();
        }
      }
      if (this.composer) {
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.setSize(window.innerWidth, window.innerHeight);
      }
      this.n8aoPass?.setSize(window.innerWidth, window.innerHeight);
      this.smaaPass?.setSize(window.innerWidth, window.innerHeight);
      this.cinematicPass?.uniforms?.uResolution?.value?.set(
        Math.max(1, window.innerWidth),
        Math.max(1, window.innerHeight)
      );
    }
    if (this.n8aoPass && this.renderPass) {
      if (useAO) {
        applyPresetToN8AOPass(this.n8aoPass, settings.preset);
        this.renderPass.enabled = !this.n8aoPass.enabled;
      } else {
        this.n8aoPass.enabled = false;
        this.renderPass.enabled = true;
      }
    }
    if (this.smaaPass) {
      this.smaaPass.enabled = useAO && settings.antialiasing !== 'off';
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = settings.effects;
    }
    if (this.cinematicPass) {
      this.cinematicPass.enabled = settings.effects && settings.preset !== 'low';
    }
  }

  private resetTransientRuntimeState(): void {
    this.activeVehicle = null;
    this.isCrouching = false;
    this.landingSquash = 0;
    this.keys.clear();
    this.touchCtrl?.resetAllInputs();
    this.draggingLook = false;
    this.activeLookPointerId = null;
    this.hornAlertTimer = 0;
    this.hornAlertPos = null;
    this.camCtrl?.clearCinematicShot();
    this.playerVelY = 0;
    this.onGround = true;
    const vehHud = document.getElementById('vehicle-hud');
    if (vehHud) vehHud.style.display = 'none';
    if (this.playerChar) {
      this.playerChar.root.visible = this.save.cameraMode === 'third';
    }
  }

  private returnToTitleScreen(): void {
    this.screen = 'title';
    this.ui.smartphone?.setOpen(false);
    this.ui.closeModal();
    this.resetTransientRuntimeState();
    document.getElementById('hud')!.classList.remove('visible');
    document.getElementById('title-overlay')!.classList.remove('hidden');
    document.getElementById('btn-continue')!.style.display = 'inline-flex';
    setTouchControls('none');
    void this.persistSave(false);
    this.updateWindowGameState();
  }

  private async executeNewGameStart(): Promise<void> {
    await clearSavedGame();
    this.save = createDefaultSaveState();
    this.arrivedJobStallNotified = false;
    this.resetTransientRuntimeState();
    this.audio.applySettings(this.save.audioSettings);
    this.applyGraphicsSettings(this.save.graphicsSettings);
    this.setCarried(null);
    this.cookingSlots = [];
    this.applyLoadedStateToWorld();
    await this.persistSave(false);
    this.startIntroThenPlay();
  }

  private executeContinueStart(): void {
    this.resetTransientRuntimeState();
    this.audio.applySettings(this.save.audioSettings);
    this.applyGraphicsSettings(this.save.graphicsSettings);
    this.setCarried(null);
    this.cookingSlots = [];
    this.applyLoadedStateToWorld();
    this.enterPlayingImmediately();
  }

  private bindUIButtons(): void {
    document.getElementById('btn-start-new')!.addEventListener('click', async () => {
      this.audio.unlock();
      this.audio.playSfx('click');
      if (!this.worldReady) {
        this.pendingStartMode = 'new';
        document.getElementById('title-overlay')!.classList.add('hidden');
        return;
      }
      await this.executeNewGameStart();
    });

    document.getElementById('btn-continue')!.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('click');
      if (!this.worldReady) {
        this.pendingStartMode = 'continue';
        document.getElementById('title-overlay')!.classList.add('hidden');
        return;
      }
      this.executeContinueStart();
    });

    document.getElementById('btn-map')!.addEventListener('click', () => {
      this.audio.playSfx('click');
      this.ui.openFullMapModal(this.save);
    });

    document.getElementById('btn-horn')!.addEventListener('click', () => {
      this.audio.playSfx('horn', 0.6);
      if (this.activeVehicle) {
        this.hornAlertPos = this.playerPos.clone();
        this.hornAlertTimer = 0.6;
      }
    });

    document.getElementById('btn-exit-veh')!.addEventListener('click', () => {
      this.exitVehicle();
    });
  }

  private applyLoadedStateToWorld(): void {
    this.playerPos.set(this.save.playerPos.x, this.save.playerPos.y, this.save.playerPos.z);
    this.physics.teleportPlayer(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    this.playerChar.root.position.copy(this.playerPos);
    this.playerChar.root.rotation.y = this.save.playerPos.rotY;
    this.prevCharYaw = this.playerChar.root.rotation.y;
    this.camCtrl?.resetTarget(this.playerPos, this.playerChar.root.rotation.y);
    applyCharacterAppearance(
      this.playerChar,
      this.save.stats.shirtColor,
      this.save.stats.hasTurban,
      this.save.stats.turbanColor
    );
    for (const s of this.save.shops) {
      this.citySim.clearCustomersForShop(s.id, this.world.shopVisuals.get(s.id));
      const vis = this.world.shopVisuals.get(s.id);
      if (vis) {
        refreshShopVisuals(s, vis);
        syncShopKitchenVisuals(s, vis, [], null);
      }
    }
    for (const v of this.save.vehicles) {
      const inst = this.world.vehicleInstances.get(v.id);
      if (inst) {
        inst.data = v;
        inst.root.position.set(v.x, 0, v.z);
        inst.root.rotation.y = v.rotY;
      }
    }
  }

  private startIntroThenPlay(): void {
    document.getElementById('title-overlay')!.classList.add('hidden');
    this.screen = 'intro';
    this.introTime = 0;
    this.ui.showSubtitle('Bikaner Shehar', 'Subah ro vela, Kote Gate ra bazaar khul rahya hai sa...');
    this.updateWindowGameState();
  }

  private enterPlayingImmediately(): void {
    document.getElementById('title-overlay')!.classList.add('hidden');
    this.screen = 'playing';
    document.getElementById('hud')!.classList.add('visible');
    setTouchControls('play', (dx, dy) => this.rotateCam(dx, dy));
    this.ui.showToast('Ram Ram Sa! Kote Gate kanai Bhanwarji ro Kachori Thela dhoondho.');
    this.updateWindowGameState();
  }

  private bindInputs(canvas: HTMLCanvasElement): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (this.screen !== 'playing') return;

      if (e.code === 'Escape') {
        this.audio.playSfx('click');
        if (this.ui.smartphone.isOpen) this.ui.smartphone.setOpen(false);
        else if (this.ui.isModalOpen) this.ui.closeModal();
        else this.ui.openSubMenu('pause');
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        this.audio.playSfx('click');
        if (this.ui.isModalOpen) this.ui.closeModal();
        this.ui.toggleSmartphone();
        return;
      }
      if (e.code === 'KeyF' && !this.ui.isModalOpen) {
        this.enterNearestVehicleShortcut();
        return;
      }
      if (e.code === 'KeyJ' && !this.activeVehicle) {
        this.audio.playSfx('click');
        if (this.ui.isModalOpen) this.ui.closeModal();
        else this.ui.openSubMenu('journal');
        return;
      }
      if (e.code === 'KeyI' && !this.activeVehicle) {
        this.audio.playSfx('click');
        if (this.ui.isModalOpen) this.ui.closeModal();
        else this.ui.openSubMenu('inventory');
        return;
      }
      if (e.code === 'KeyP' && !this.activeVehicle) {
        this.audio.playSfx('click');
        if (this.ui.isModalOpen) this.ui.closeModal();
        else this.ui.openSubMenu('profile');
        return;
      }
      if (e.code === 'KeyV' && !this.ui.isModalOpen && !this.activeVehicle) {
        this.audio.playSfx('click');
        this.toggleCamera();
        return;
      }
      if (e.code === 'KeyC' && !this.ui.isModalOpen && !this.activeVehicle) {
        this.isCrouching = !this.isCrouching;
        return;
      }
      if (e.code === 'KeyQ' && !this.ui.isModalOpen && !this.activeVehicle && this.carried) {
        this.audio.playSfx('click');
        this.handleDiscardCarried();
        return;
      }
      if (e.code === 'KeyM') {
        this.audio.playSfx('click');
        if (this.ui.isModalOpen) this.ui.closeModal();
        else this.ui.openFullMapModal(this.save);
        return;
      }
      if (e.code === 'KeyH' && this.activeVehicle) {
        this.audio.playSfx('horn', 0.65);
        this.hornAlertPos = this.playerPos.clone();
        this.hornAlertTimer = 0.6;
        return;
      }
      if (e.code === 'KeyR' && this.activeVehicle && !this.ui.isModalOpen) {
        this.unstuckActiveVehicle();
        return;
      }
      if (e.code === 'KeyE' && !this.ui.isModalOpen) {
        if (this.activeVehicle) {
          this.exitVehicle();
        } else if (this.currentTarget) {
          this.triggerInteraction(this.currentTarget);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    const clearHeldInputs = () => {
      this.keys.clear();
      this.touchCtrl?.resetAllInputs();
      this.draggingLook = false;
      this.activeLookPointerId = null;
    };
    window.addEventListener('blur', clearHeldInputs);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearHeldInputs();
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'playing' || this.ui.isModalOpen) return;
      this.audio.unlock();
      if (this.activeLookPointerId !== null && this.activeLookPointerId !== e.pointerId) return;
      this.activeLookPointerId = e.pointerId;
      this.draggingLook = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.draggingLook || e.pointerId !== this.activeLookPointerId) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      const mult = e.pointerType === 'touch' ? 1.25 : 1.0;
      this.rotateCam(dx * mult, dy * mult);
    });
    const endLookPointer = (e: PointerEvent) => {
      if (e.pointerId !== this.activeLookPointerId) return;
      this.draggingLook = false;
      this.activeLookPointerId = null;
    };
    window.addEventListener('pointerup', endLookPointer);
    window.addEventListener('pointercancel', endLookPointer);
  }

  private rotateCam(dx: number, dy: number): void {
    this.camCtrl?.rotateInput(dx, dy, this.save.cameraMode === 'first');
  }

  public step(dt: number): void {
    if (this.paused) return;
    this.perfMon.sample(dt);

    if (!this.worldReady) {
      this.introTime += dt;
      const ang = this.introTime * 0.14;
      this.camera.position.set(Math.sin(ang) * 38, 22, Math.cos(ang) * 38);
      this.camera.lookAt(0, 3, 0);
      this.env.update(this.save.timeOfDayMinutes, this.save.weather, this.playerPos, dt);
      return;
    }

    if (this.screen === 'title') {
      this.introTime += dt;
      const ang = this.introTime * 0.14;
      this.camera.position.set(Math.sin(ang) * 38, 22, Math.cos(ang) * 38);
      this.camera.lookAt(0, 3, 0);
      this.env.update(this.save.timeOfDayMinutes, this.save.weather, this.playerPos, dt);
      this.citySim.update(dt, this.save, this.playerPos, this.world.shopVisuals, () => {}, () => {});
      return;
    }

    if (this.screen === 'intro') {
      this.introTime += dt;
      const dur = 3.2;
      const t = Math.min(1, this.introTime / dur);
      const ease = t * t * (3 - 2 * t);
      const startPos = new THREE.Vector3(24, 28, -32);
      const endPos = new THREE.Vector3(
        this.playerPos.x + Math.sin(this.camCtrl.yaw) * 6,
        this.playerPos.y + 3.2,
        this.playerPos.z + Math.cos(this.camCtrl.yaw) * 6
      );
      this.camera.position.lerpVectors(startPos, endPos, ease);
      const look = new THREE.Vector3().lerpVectors(
        new THREE.Vector3(0, 4, 0),
        new THREE.Vector3(this.playerPos.x, 1.4, this.playerPos.z),
        ease
      );
      this.camera.lookAt(look);
      this.env.update(this.save.timeOfDayMinutes, this.save.weather, this.playerPos, dt);
      this.citySim.update(dt, this.save, this.playerPos, this.world.shopVisuals, () => {}, () => {});
      if (t >= 1) {
        this.enterPlayingImmediately();
      }
      return;
    }

    // Pause simulation progression cleanly while any modal/pause menu is open
    if (this.ui.isModalOpen) {
      const idleState: AnimState = this.actionAnim ?? (this.carried ? 'carry' : 'idle');
      updateCharacterAnimation(this.playerChar, idleState, dt);
      updateFirstPersonHands(this.fpHands, idleState, Boolean(this.carried), dt, this.save.stats.shirtColor);
      this.updateCamera(dt);
      this.syncHudFrame(dt);
      return;
    }

    // 1. Advance Game Clock
    this.save.timeOfDayMinutes += dt * 1.4;
    if (this.save.timeOfDayMinutes >= 1440) {
      this.save.timeOfDayMinutes -= 1440;
      this.save.day += 1;
      this.processEndOfDayAccounting();
    }

    // 2. Dynamic Weather (Clear, Cloudy, Dusty, Rain, Thunderstorm)
    this.weatherTimer += dt;
    if (this.weatherTimer > 90) {
      this.weatherTimer = 0;
      const list: WeatherType[] = ['clear', 'clear', 'cloudy', 'dusty', 'rain', 'thunderstorm'];
      this.save.weather = list[Math.floor(Math.random() * list.length)];
    }

    // 3. Process pending supply deliveries (physical delivery worker!)
    const totalNow = this.save.day * 1440 + this.save.timeOfDayMinutes;
    for (let i = this.save.pendingOrders.length - 1; i >= 0; i--) {
      const ord = this.save.pendingOrders[i];
      if (totalNow >= ord.deliverAtMinutes) {
        const shop = this.save.shops.find((s) => s.id === ord.shopId);
        const vis = this.world.shopVisuals.get(ord.shopId);
        if (shop && ord.ingredientId) {
          shop.ingredients[ord.ingredientId] = (shop.ingredients[ord.ingredientId] ?? 0) + ord.qty;
          this.audio.playSfx('bell', 0.7);
          this.speak('delivery_arrive', 'normal');
          this.ui.showToast(`Saamaan aa gayo: ${ord.label}`);
          this.bus.emit('delivery_arrived', { shopId: ord.shopId });
          if (vis) void this.citySim.spawnDeliveryWorker(vis);
        } else if (shop && ord.snackId) {
          shop.stock[ord.snackId] += ord.qty;
          this.audio.playSfx('bell', 0.7);
          this.speak('delivery_arrive', 'normal');
          this.ui.showToast(`Saamaan aa gayo: ${ord.label}`);
          this.bus.emit('delivery_arrived', { shopId: ord.shopId });
          if (vis) void this.citySim.spawnDeliveryWorker(vis);
        }
        this.save.pendingOrders.splice(i, 1);
      }
    }

    // 4. Hunger, Thirst, Energy & Mood functional simulation
    this.hungerEnergyTimer += dt;
    if (this.hungerEnergyTimer >= 2.0) {
      this.hungerEnergyTimer = 0;
      const isHotSun = this.save.timeOfDayMinutes >= 660 && this.save.timeOfDayMinutes <= 990 && this.save.weather === 'clear';
      this.save.stats.hunger = Math.max(0, this.save.stats.hunger - 0.28);
      this.save.stats.thirst = Math.max(0, this.save.stats.thirst - (isHotSun ? 0.44 : 0.30));
      this.save.stats.energy = Math.max(0, this.save.stats.energy - 0.20);
      if (this.save.stats.hunger < 20 || this.save.stats.thirst < 20) {
        this.save.stats.mood = Math.max(10, this.save.stats.mood - 0.55);
      } else if (this.save.stats.energy > 50 && this.save.stats.thirst > 45 && this.save.stats.hunger > 45) {
        this.save.stats.mood = Math.min(100, this.save.stats.mood + 0.12);
      }
      if (this.save.stats.hunger <= 5 || this.save.stats.thirst <= 5) {
        this.save.stats.health = Math.max(12, this.save.stats.health - 0.45);
      }
    }

    // 5. Update Cooking Slots (Kadhai & Tea Stove) & Kitchen Ceiling Fans
    this.updateCookingSlots(dt);
    for (const fan of this.world.ceilingFans) {
      fan.rotation.y += dt * 7.2;
    }

    // 6. Active Shop detection & Dynamic Quest Arrival/Kitchen events
    this.activeShopCache = this.findActiveShopNearPlayer();
    if (this.activeShopCache) {
      if (this.activeShopCache.isJobStall && !this.arrivedJobStallNotified) {
        this.arrivedJobStallNotified = true;
        this.bus.emit('arrived_shop', { shopId: this.activeShopCache.id, isJobStall: true });
      }
      const vis = this.world.shopVisuals.get(this.activeShopCache.id);
      if (vis) {
        if (
          this.playerPos.distanceTo(vis.stations.prepPos) < 3.6 ||
          this.playerPos.distanceTo(vis.stations.kadhaiPos) < 3.6
        ) {
          this.bus.emit('entered_kitchen', { shopId: this.activeShopCache.id });
        }
      }
    }

    // Sync kitchen 3D visuals & steam/frying VFX for active cooking slots
    const steamEmitters: Array<{ pos: THREE.Vector3; isBurnt: boolean }> = [];
    for (const slot of this.cookingSlots) {
      const vis = this.world.shopVisuals.get(slot.shopId);
      if (!vis) continue;
      if (slot.station === 'kadhai') {
        steamEmitters.push({ pos: vis.stations.kadhaiTipPos, isBurnt: slot.state === 'burnt' });
      } else if (slot.station === 'tea_stove') {
        steamEmitters.push({ pos: vis.stations.teaTipPos, isBurnt: slot.state === 'burnt' });
      }
    }
    this.env.updateCookingEffects(dt, steamEmitters);

    if (this.activeShopCache) {
      const vis = this.world.shopVisuals.get(this.activeShopCache.id);
      if (vis) {
        const kadhaiSlots = this.cookingSlots.filter(
          (s) => s.shopId === this.activeShopCache!.id && s.station === 'kadhai'
        );
        const teaSlot =
          this.cookingSlots.find(
            (s) => s.shopId === this.activeShopCache!.id && s.station === 'tea_stove'
          ) ?? null;
        syncShopKitchenVisuals(this.activeShopCache, vis, kadhaiSlots, teaSlot);
      }
    }

    // 7. Action animation countdown & Movement & Physics Step
    if (this.actionAnimTimer > 0) {
      this.actionAnimTimer -= dt;
      if (this.actionAnimTimer <= 0) {
        this.actionAnim = null;
      }
    }
    if (this.hornAlertTimer > 0) {
      this.hornAlertTimer -= dt;
      if (this.hornAlertTimer <= 0) this.hornAlertPos = null;
    }

    if (!this.ui.isModalOpen) {
      if (this.activeVehicle) {
        this.updateVehicleControl(dt);
      } else {
        this.updatePlayerMovement(dt);
      }
    } else {
      const idleState: AnimState = this.actionAnim ?? (this.carried ? 'carry' : 'idle');
      updateCharacterAnimation(this.playerChar, idleState, dt);
      updateFirstPersonHands(this.fpHands, idleState, Boolean(this.carried), dt, this.save.stats.shirtColor);
    }

    this.physics.step(dt);

    // Distance-based LOD culling for city props according to graphics settings
    const lodMaxDist =
      this.save.graphicsSettings.viewDistance === 'near'
        ? 46
        : this.save.graphicsSettings.viewDistance === 'medium'
        ? 82
        : 145;
    const lodMaxDistSq = lodMaxDist * lodMaxDist;
    for (const obj of this.world.lodDetails) {
      const dx = obj.position.x - this.playerPos.x;
      const dz = obj.position.z - this.playerPos.z;
      obj.visible = dx * dx + dz * dz <= lodMaxDistSq;
    }

    // 8. Discover nearby shops
    for (const s of this.save.shops) {
      if (!s.discovered && Math.hypot(s.x - this.playerPos.x, s.z - this.playerPos.z) < 16) {
        s.discovered = true;
        this.ui.showToast(`Nayi dukaan mili: ${s.name}`);
      }
    }

    // 9. Nearest interactable
    this.currentTarget = this.activeVehicle ? null : this.findNearestInteractable();
    this.ui.setPrompt(
      this.currentTarget ? `[E] ${this.currentTarget.label}` : null,
      this.currentTarget ? () => this.triggerInteraction(this.currentTarget!) : null
    );
    this.touchCtrl?.updateContext(
      this.currentTarget ? this.currentTarget.label : null,
      Boolean(this.carried)
    );

    // 10. Nav beacon (pulsing ground ring + overhead diamond marker)
    if (this.save.navTarget) {
      this.navBeacon.visible = true;
      this.navBeacon.position.set(this.save.navTarget.x, 0, this.save.navTarget.z);
      this.navPulse += dt * 3.0;
      const ringScale = 0.92 + Math.sin(this.navPulse) * 0.14;
      this.navRing.scale.set(ringScale, ringScale, 1);
      this.navDiamond.position.y = 4.65 + Math.sin(this.navPulse * 0.9) * 0.28;
      this.navDiamond.rotation.y += dt * 1.8;
      if (Math.hypot(this.playerPos.x - this.save.navTarget.x, this.playerPos.z - this.save.navTarget.z) < 4.5) {
        this.save.navTarget = null;
      }
    } else {
      this.navBeacon.visible = false;
    }

    // 11. Camera, Environment, Terrain, Water Buoyancy, Junagarh, GIS Streaming, & Spatial Audio
    this.updateCamera(dt);
    this.env.setDrivingMode(Boolean(this.activeVehicle));
    this.env.update(this.save.timeOfDayMinutes, this.save.weather, this.playerPos, dt);
    const nowSec = performance.now() * 0.001;
    const isWetWeather = this.save.weather === 'rain' || this.save.weather === 'thunderstorm';
    const windStr = this.env.getWindStrength();
    const terrainWeather =
      this.save.weather === 'dusty'
        ? 'dust'
        : this.save.weather === 'rain' || this.save.weather === 'thunderstorm'
        ? this.save.weather
        : 'clear';
    this.world.terrain.update(dt, windStr, terrainWeather, this.playerPos);
    this.world.waterManager.stepBuoyancy(dt, nowSec, windStr);
    this.world.junagarh.update(dt, nowSec, this.playerPos, this.save.timeOfDayMinutes);
    this.world.bikanerGis.update(
      dt,
      nowSec,
      this.playerPos,
      this.env.getSunDir(),
      this.env.getSkyTopColor(),
      this.env.getSkyHorizonColor(),
      this.env.getSunColor(),
      isWetWeather,
      this.save.weather === 'dusty',
      this.save.graphicsSettings.effects && this.save.graphicsSettings.preset !== 'low',
      this.save.graphicsSettings.viewDistance
    );

    if (this.cinematicPass?.uniforms) {
      const subDepth = this.world.waterManager.getCameraSubmergence(this.camera.position, nowSec, windStr);
      this.cinematicPass.uniforms.uUnderwater.value = Math.min(1, subDepth * 1.6);
      this.cinematicPass.uniforms.uLightningFlash.value = this.env.lightningFlash;
      this.cinematicPass.uniforms.uTime.value = nowSec;
    }
    if (this.env.justStruckThunder) {
      this.camCtrl?.addTrauma(0.28);
    }

    const nearestLakeDist = Math.min(
      Math.hypot(this.playerPos.x - 459, this.playerPos.z + 439),
      Math.hypot(this.playerPos.x - 165, this.playerPos.z - 698)
    );
    const inFortInterior =
      this.playerPos.x >= 180 &&
      this.playerPos.x <= 326 &&
      this.playerPos.z >= -318 &&
      this.playerPos.z <= -175 &&
      this.playerPos.y > 0.3;
    const nearParkOrFort =
      isPointInGisPolygon(this.playerPos.x, this.playerPos.z, GOAL_PARK_POLYGON, 24) ||
      (this.playerPos.x >= 114 && this.playerPos.x <= 333 && this.playerPos.z >= -333 && this.playerPos.z <= -165);
    this.audio.updateSpatialAmbience({
      dt,
      windStrength: windStr,
      distToNearestLake: nearestLakeDist,
      hourOfDay: this.save.timeOfDayMinutes / 60,
      inInterior: Boolean(this.activeShopCache) || inFortInterior,
      isNearParkOrFort: nearParkOrFort,
      justStruckThunder: this.env.justStruckThunder,
      isRain: isWetWeather,
    });
    this.citySim.update(
      dt,
      this.save,
      this.playerPos,
      this.world.shopVisuals,
      (ev) => {
        this.audio.speakDialogue({
          profile: ev.profile,
          speaker: ev.speaker,
          text: ev.text,
          clip: ev.clip,
          priority: ev.priority,
          onSubtitle: (sp, tx, dur) => this.ui.showSubtitle(sp, tx, dur),
        });
      },
      (shopId, earned, satisfaction, repDelta, missed) => {
        this.handleCustomerTransactionCallback(shopId, earned, satisfaction, repDelta, missed);
      },
      this.world.colliders,
      this.hornAlertPos,
      (axis, posCoord, laneCoord, dir) =>
        this.world.bikanerGis.shouldYieldAtIntersection(axis, posCoord, laneCoord, dir, nowSec),
      this.physics.spatialGrid,
      this.world.vehicleInstances.values()
    );

    this.checkChapterProgress();

    // Occasional ambient passerby greeting outside shops
    if (!this.activeShopCache && Math.random() < dt * 0.14 && !this.ui.isModalOpen) {
      const line = this.citySim.getNearbyPasserbyLine(this.playerPos);
      if (line) {
        this.audio.speakDialogue({
          profile: line.profile,
          speaker: 'Rahgeer',
          text: line.text,
          clip: line.clip,
          priority: 'low',
          onSubtitle: (sp, tx, dur) => this.ui.showSubtitle(sp, tx, dur),
        });
      }
    }

    this.syncHudFrame(dt);
  }

  private syncHudFrame(dt: number): void {
    const shopCusts = this.activeShopCache ? this.citySim.getActiveOrdersForShop(this.activeShopCache.id) : [];
    const shopSlots = this.activeShopCache
      ? this.cookingSlots.filter((s) => s.shopId === this.activeShopCache!.id)
      : [];

    const totals = this.economy.getTodayTotals(this.save);
    this.syncSaveObject();
    this.ui.updateHUD(
      this.save,
      dt,
      this.activeShopCache,
      shopCusts,
      shopSlots,
      this.carried,
      Boolean(this.activeVehicle),
      {
        questHint: this.quests.getContextualHint(),
        fps: this.perfMon.fps,
        frameMs: this.perfMon.frameMs,
        todayRevenue: totals.revenue,
        todayExpenses: totals.expenses,
        totalBizEarnings: totals.totalBusinessEarnings,
      }
    );
    this.updateWindowGameState();
  }

  private updateCookingSlots(dt: number): void {
    for (const slot of this.cookingSlots) {
      const shop = this.save.shops.find((s) => s.id === slot.shopId);
      const equipMult = shop
        ? (1 + (shop.upgrades.equipmentLevel - 1) * 0.18) * (0.65 + 0.35 * (shop.equipmentHealth / 100))
        : 1;
      slot.progress += dt * equipMult;

      const prevState = slot.state;
      if (slot.progress >= slot.burnTime) {
        slot.state = 'burnt';
      } else if (slot.progress >= slot.burnTime * 0.84) {
        slot.state = 'overcooked';
      } else if (slot.progress >= slot.cookTime) {
        slot.state = 'ready';
      } else {
        slot.state = 'cooking';
      }

      if (prevState !== slot.state) {
        if (slot.state === 'ready') {
          this.audio.playSfx('bell', 0.55);
          this.ui.showToast(`${SNACK_NAMES[slot.snack]} taiyaar hai! Turant kaadho!`);
          this.bus.emit('dish_cooked', { shopId: slot.shopId, snack: slot.snack, quality: 95 });
        } else if (slot.state === 'burnt') {
          this.audio.playSfx('burn', 0.75);
          this.speak('player_burnt', 'high');
          this.ui.showToast(`Are! ${SNACK_NAMES[slot.snack]} jal gayo!`);
          if (shop) {
            shop.dailyLedger.wastedCost += 10;
            if (shop.isJobStall && Math.random() > 0.35) {
              setTimeout(() => this.speak('owner_warn', 'normal'), 1600);
            }
          }
        }
      }
    }
  }

  private handleFastTravel(lbl: string, x: number, z: number, yaw?: number): boolean {
    if (this.activeVehicle) {
      this.ui.showToast('Pehle gaadi se utaro [E]!');
      return false;
    }
    if (this.carried) {
      this.ui.showToast('Haath mein saman hai — pehle [Q] se chhodo!');
      return false;
    }
    const clamped = this.clampToBikanerRadius(x, z);
    const junaY = this.world?.junagarh?.sampleFloorY?.(clamped.x, clamped.z, 0) ?? 0;
    const floorY = Math.max(junaY, sampleTerrainHeight(clamped.x, clamped.z));
    this.playerPos.set(clamped.x, floorY, clamped.z);
    this.playerVelY = 0;
    this.onGround = true;
    this.physics.teleportPlayer(clamped.x, floorY, clamped.z);
    this.playerChar.root.position.copy(this.playerPos);
    if (typeof yaw === 'number') {
      this.camCtrl.yaw = yaw;
      this.playerChar.root.rotation.y = yaw;
      this.prevCharYaw = yaw;
      this.camCtrl.resetTarget(this.playerPos, yaw);
    }
    const nowS = performance.now() * 0.001;
    this.world?.junagarh?.update(0.25, nowS, this.playerPos, this.save.timeOfDayMinutes);
    this.world?.bikanerGis?.update(
      0.25,
      nowS,
      this.playerPos,
      this.env.getSunDir(),
      this.env.getSkyTopColor(),
      this.env.getSkyHorizonColor(),
      this.env.getSunColor(),
      this.save.weather === 'rain' || this.save.weather === 'thunderstorm',
      this.save.weather === 'dusty',
      this.save.graphicsSettings.effects && this.save.graphicsSettings.preset !== 'low',
      this.save.graphicsSettings.viewDistance
    );
    this.save.navTarget = { label: lbl, x: clamped.x, z: clamped.z };
    this.audio.playSfx('click', 0.75);
    this.ui.showToast(`Auto-Safar: ${lbl} pahunch gaye!`);
    this.updateWindowGameState();
    return true;
  }

  private findActiveShopNearPlayer(): ShopData | null {
    for (const s of this.save.shops) {
      if (Math.hypot(s.x - this.playerPos.x, s.z - this.playerPos.z) < 6.8) {
        return s;
      }
    }
    return null;
  }

  private detectSurfaceUnderPlayer(): SurfaceKind {
    if (this.activeShopCache) return 'wood_tile';
    for (const h of this.save.houses) {
      if (Math.abs(this.playerPos.x - h.x) < 4.5 && Math.abs(this.playerPos.z - h.z) < 4.0) {
        return 'wood_tile';
      }
    }
    return classifySurfaceMaterial(this.playerPos.x, this.playerPos.z, this.playerPos.y);
  }

  private updatePlayerMovement(dt: number): void {
    let f = this.touchCtrl?.state.moveY ?? 0;
    let r = this.touchCtrl?.state.moveX ?? 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) f += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) f -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) r += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) r -= 1;

    const wantSprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      Boolean(this.touchCtrl?.state.sprint);
    const sprinting = wantSprint && this.save.stats.stamina > 8;
    if (sprinting) this.isCrouching = false;

    const inputMag = Math.min(1, Math.hypot(f, r));
    const moving = inputMag > 0.05;

    const nowSec = performance.now() * 0.001;
    const terrainSurf = sampleTerrainSurface(this.playerPos.x, this.playerPos.z, this.playerPos.y);
    const waterQuery = this.world?.waterManager?.queryWaterAt(
      this.playerPos.x,
      this.playerPos.z,
      nowSec,
      this.env.getWindStrength()
    );
    const isWading = Boolean(waterQuery?.inWater && this.playerPos.y < waterQuery.waterSurfaceY + 0.12);

    const weightFactor =
      this.carried?.kind === 'prop'
        ? Math.min(1, this.carried.weightKg / 26)
        : this.carried
        ? 0.22
        : 0;

    if (moving && sprinting) {
      this.save.stats.stamina = Math.max(0, this.save.stats.stamina - dt * (14 + weightFactor * 5));
    } else {
      this.save.stats.stamina = Math.min(100, this.save.stats.stamina + dt * 11);
    }

    this._moveFwd.set(-Math.sin(this.camCtrl.yaw), 0, -Math.cos(this.camCtrl.yaw));
    this._moveRight.set(Math.cos(this.camCtrl.yaw), 0, -Math.sin(this.camCtrl.yaw));
    this._moveDir.set(0, 0, 0).addScaledVector(this._moveFwd, f).addScaledVector(this._moveRight, r);

    let dxMove = 0;
    let dzMove = 0;
    const surfaceSpeedScale = isWading ? 0.68 : terrainSurf.surface === 'desert_sand' ? 0.88 : 1.0;
    if (this._moveDir.lengthSq() > 0.001) {
      this._moveDir.normalize();
      const strBonus = 1 + (this.save.stats.strength - 50) * 0.003;
      const carrySlow = 1 - weightFactor * 0.28;
      const fatigueSlow = this.save.stats.thirst < 12 || this.save.stats.energy < 12 ? 0.85 : 1;
      const stanceSpd = this.isCrouching ? 2.65 : sprinting ? 8.2 : 4.6;
      const spd = stanceSpd * surfaceSpeedScale * inputMag * strBonus * carrySlow * fatigueSlow;
      dxMove = this._moveDir.x * spd * dt;
      dzMove = this._moveDir.z * spd * dt;

      if (this.save.cameraMode === 'third') {
        const targetRot = Math.atan2(-this._moveDir.x, -this._moveDir.z);
        let diff = targetRot - this.playerChar.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerChar.root.rotation.y += diff * Math.min(1, dt * 12);
      }
    }

    if (this.save.cameraMode === 'first') {
      this.playerChar.root.rotation.y = this.camCtrl.yaw;
    }

    let yawDelta = this.playerChar.root.rotation.y - this.prevCharYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevCharYaw = this.playerChar.root.rotation.y;
    this.turnLean = THREE.MathUtils.lerp(
      this.turnLean,
      THREE.MathUtils.clamp(yawDelta / Math.max(0.008, dt) * 0.04, -0.22, 0.22),
      Math.min(1, dt * 10)
    );

    if (this.onGround) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    const jumpPressed = this.keys.has('Space') || Boolean(this.touchCtrl?.state.jumpRequested);
    if (this.touchCtrl) this.touchCtrl.state.jumpRequested = false;
    if (jumpPressed && this.coyoteTimer > 0 && this.save.stats.stamina > 6) {
      this.isCrouching = false;
      this.playerVelY = 6.2 * (1 - weightFactor * 0.25);
      this.onGround = false;
      this.coyoteTimer = 0;
      this.save.stats.stamina = Math.max(0, this.save.stats.stamina - 6);
    }

    const prevX = this.playerPos.x;
    const prevZ = this.playerPos.z;
    const preStepVelY = this.playerVelY;

    if (this.physics.ready) {
      this.playerVelY = this.onGround ? -1.2 : this.playerVelY - 18 * dt;
      this._moveDelta.set(dxMove, this.playerVelY * dt, dzMove);
      const res = this.physics.movePlayer(this.playerPos, this._moveDelta);
      const dyn = this.resolveDynamicVehicleObstacles(null, res.nextPos.x, res.nextPos.z, 0.42);
      const dynMoved = Math.hypot(dyn.x - res.nextPos.x, dyn.z - res.nextPos.z) > 0.01;
      const clamped = this.clampToBikanerRadius(dyn.x, dyn.z);
      const terrH = sampleTerrainHeight(clamped.x, clamped.z);
      const junaH = this.world.junagarh.sampleFloorY?.(clamped.x, clamped.z, res.nextPos.y) ?? 0;
      const supportFloor = waterQuery?.inWater ? Math.max(-1.15, terrH) : Math.max(junaH, terrH);

      let nextY = res.nextPos.y;
      let groundedNow = res.grounded;
      if (nextY < supportFloor - 0.02 || (res.grounded && terrH > 0.03)) {
        nextY = Math.max(nextY, supportFloor);
        groundedNow = true;
      }

      this.playerPos.set(clamped.x, nextY, clamped.z);
      if (clamped.clamped || dynMoved || Math.abs(nextY - res.nextPos.y) > 0.015) {
        this.physics.teleportPlayer(clamped.x, nextY, clamped.z);
      }
      this.onGround = groundedNow;
      if (this.onGround && this.playerVelY < 0) this.playerVelY = 0;
    } else {
      const statRes = this.resolveCollisions(this.playerPos.x + dxMove, this.playerPos.z + dzMove, 0.4, this.playerPos.y);
      const dyn = this.resolveDynamicVehicleObstacles(null, statRes.x, statRes.z, 0.4);
      const clamped = this.clampToBikanerRadius(dyn.x, dyn.z);
      this.playerPos.x = clamped.x;
      this.playerPos.z = clamped.z;
      const junaY = this.world.junagarh.sampleFloorY?.(clamped.x, clamped.z, this.playerPos.y) ?? 0;
      const terrY = sampleTerrainHeight(clamped.x, clamped.z);
      const floorY = waterQuery?.inWater ? Math.max(-1.15, terrY) : Math.max(junaY, terrY);
      this.playerVelY -= 18 * dt;
      this.playerPos.y += this.playerVelY * dt;
      if (this.playerPos.y <= floorY + 0.01) {
        this.playerPos.y = floorY;
        this.playerVelY = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }
    }

    if (this.onGround && !this.wasGrounded && preStepVelY < -3.8) {
      const impact = Math.min(1, (Math.abs(preStepVelY) - 3.5) / 11);
      this.landingSquash = Math.max(this.landingSquash, impact);
      this.camCtrl?.addTrauma(impact * 0.25);
      this.audio.playFootstep(this.detectSurfaceUnderPlayer(), 0.48);
    }
    this.wasGrounded = this.onGround;
    this.landingSquash = Math.max(0, this.landingSquash - dt * 5.2);

    this.playerChar.root.position.copy(this.playerPos);
    const invDt = 1 / Math.max(0.008, dt);
    this.playerVelX = (this.playerPos.x - prevX) * invDt;
    this.playerVelZ = (this.playerPos.z - prevZ) * invDt;
    const actualHorizSpeed = Math.hypot(this.playerVelX, this.playerVelZ);

    let anim: AnimState;
    if (this.actionAnim) {
      anim = this.actionAnim;
    } else if (!this.onGround) {
      anim = 'jump';
    } else if (moving && actualHorizSpeed > 0.25) {
      anim = this.isCrouching ? 'crouch_walk' : isWading ? 'wade' : sprinting ? 'run' : 'walk';
    } else if (this.isCrouching) {
      anim = 'crouch';
    } else {
      anim = this.carried ? 'carry' : 'idle';
    }

    const charFwdX = -Math.sin(this.playerChar.root.rotation.y);
    const charFwdZ = -Math.cos(this.playerChar.root.rotation.y);
    const charRightX = Math.cos(this.playerChar.root.rotation.y);
    const charRightZ = -Math.sin(this.playerChar.root.rotation.y);
    const slopeFwd = charFwdX * terrainSurf.normalX + charFwdZ * terrainSurf.normalZ;
    const slopeRight = charRightX * terrainSurf.normalX + charRightZ * terrainSurf.normalZ;

    updateCharacterAnimation(
      this.playerChar,
      anim,
      dt,
      () => {
        this.audio.playFootstep(this.detectSurfaceUnderPlayer(), this.isCrouching ? 0.16 : sprinting ? 0.42 : 0.28);
      },
      Boolean(this.carried),
      'neutral',
      this.turnLean,
      weightFactor,
      {
        slopeFwd,
        slopeRight,
        landingSquash: this.landingSquash,
        surfaceSpeedScale,
      }
    );
    updateFirstPersonHands(this.fpHands, anim, Boolean(this.carried), dt, this.save.stats.shirtColor);
  }

  private clampToBikanerRadius(x: number, z: number, maxRadius = 1995): { x: number; z: number; clamped: boolean } {
    const r = Math.hypot(x, z);
    if (r <= maxRadius) return { x, z, clamped: false };
    const s = maxRadius / r;
    return { x: x * s, z: z * s, clamped: true };
  }

  private updateVehicleControl(dt: number): void {
    const v = this.activeVehicle!;
    let throttle = 0;
    let steer = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchCtrl?.state.throttle) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchCtrl?.state.brake) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchCtrl?.state.steerLeft) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchCtrl?.state.steerRight) steer -= 1;
    const handbrake = this.keys.has('Space') || Boolean(this.touchCtrl?.state.handbrake);
    throttle = Math.max(-1, Math.min(1, throttle));
    steer = Math.max(-1, Math.min(1, steer));

    if (v.data.fuel <= 0.1) throttle = 0;
    const terrSurf = sampleTerrainSurface(v.root.position.x, v.root.position.z, v.root.position.y);
    const junaFloor = this.world.junagarh.sampleFloorY?.(v.root.position.x, v.root.position.z, v.root.position.y) ?? 0;
    const groundY = Math.max(junaFloor, terrSurf.height);
    const prevVehX = v.root.position.x;
    const prevVehZ = v.root.position.z;

    stepVehicleDynamics(
      v,
      throttle,
      steer,
      this.save.weather === 'rain' || this.save.weather === 'thunderstorm',
      dt,
      (nx, nz, r, py) => this.resolveVehicleHullCollisions(v.data.id, nx, nz, r, py),
      (x, z, maxR) => this.clampToBikanerRadius(x, z, maxR),
      {
        handbrake,
        groundY,
        surface: terrSurf.surface,
        groundNormalX: terrSurf.normalX,
        groundNormalZ: terrSurf.normalZ,
        onImpact: (impactSpeed) => {
          this.camCtrl?.addTrauma(Math.min(0.65, Math.max(0.08, (impactSpeed - 3.2) * 0.08)));
          this.audio.playSfx('prop', Math.min(0.85, impactSpeed * 0.08));
          const prevHp = v.data.health ?? 100;
          const dmg = Math.max(2, Math.round((impactSpeed - 3.8) * 3.0));
          v.data.health = Math.max(0, prevHp - dmg);
          if (v.data.health <= 0 && prevHp > 0) {
            this.ui.showToast(`${v.data.name} takkar se band ho gi! Pause > Vehicles se repair karvao.`);
          }
        },
      }
    );

    const invDtV = 1 / Math.max(0.008, dt);
    this.playerVelX = (v.root.position.x - prevVehX) * invDtV;
    this.playerVelZ = (v.root.position.z - prevVehZ) * invDtV;
    this.playerPos.copy(v.root.position);
    if (v.data.type === 'scooter' || v.data.type === 'auto') {
      this.playerChar.root.visible = true;
      this.playerChar.root.position.set(v.root.position.x, v.root.position.y + 0.14, v.root.position.z);
      this.playerChar.root.rotation.y = v.data.rotY + Math.PI;
      updateCharacterAnimation(this.playerChar, 'sit', dt);
    } else {
      this.playerChar.root.visible = false;
      this.playerChar.root.position.copy(v.root.position);
    }
    this.fpHands.root.visible = false;

    let yawDiff = v.data.rotY + Math.PI - this.camCtrl.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    if (!this.draggingLook) {
      this.camCtrl.yaw += yawDiff * Math.min(1, dt * 2.5);
    }

    document.getElementById('veh-name')!.textContent = v.data.name;
    document.getElementById('veh-speed')!.textContent = `${Math.round(Math.abs(v.speed) * 3.6)} km/h`;
    const hp = Math.round(v.data.health ?? 100);
    document.getElementById('veh-fuel')!.textContent = hp < 100 ? `Fuel: ${Math.round(v.data.fuel)}% • HP: ${hp}%` : `Fuel: ${Math.round(v.data.fuel)}%`;
  }

  private resolveCollisions(nx: number, nz: number, radius: number, playerY = 0): { x: number; z: number } {
    if (this.world?.colliders?.length) {
      const r = this.physics.spatialGrid.resolveCircle(nx, nz, radius, playerY, 0.32);
      return { x: r.x, z: r.z };
    }
    return { x: nx, z: nz };
  }

  private resolveDynamicVehicleObstacles(
    selfId: string | null,
    nx: number,
    nz: number,
    radius: number
  ): { x: number; z: number } {
    let x = nx;
    let z = nz;
    if (this.world?.vehicleInstances) {
      for (const other of this.world.vehicleInstances.values()) {
        if (other.data.id === selfId) continue;
        const hull = VEHICLE_HULLS[other.data.type] ?? VEHICLE_HULLS.sedan;
        const oFwdX = Math.sin(other.data.rotY);
        const oFwdZ = Math.cos(other.data.rotY);
        for (const sign of [-1, 1]) {
          const cx = other.root.position.x + oFwdX * hull.axleOffset * sign;
          const cz = other.root.position.z + oFwdZ * hull.axleOffset * sign;
          const minR = radius + hull.radius;
          const dx = x - cx;
          const dz = z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < minR * minR) {
            const d = Math.sqrt(d2) || 0.001;
            const push = minR - d;
            x += (dx / d) * push;
            z += (dz / d) * push;
          }
        }
      }
    }
    if (this.citySim) {
      for (const tv of this.citySim.getTrafficWorldPositions()) {
        const hx = tv.axis === 'ew' ? tv.halfLen : tv.halfWidth;
        const hz = tv.axis === 'ew' ? tv.halfWidth : tv.halfLen;
        const cx = Math.max(tv.x - hx, Math.min(x, tv.x + hx));
        const cz = Math.max(tv.z - hz, Math.min(z, tv.z + hz));
        const dx = x - cx;
        const dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          const d = Math.sqrt(d2) || 0.001;
          const push = radius - d;
          x += (dx / d) * push;
          z += (dz / d) * push;
        }
      }
    }
    return { x, z };
  }

  private resolveVehicleHullCollisions(
    selfId: string,
    nx: number,
    nz: number,
    radius: number,
    groundY = 0
  ): { x: number; z: number } {
    const st = this.resolveCollisions(nx, nz, radius, groundY);
    return this.resolveDynamicVehicleObstacles(selfId, st.x, st.z, radius);
  }

  private updateCamera(dt: number): void {
    const isSprinting =
      !this.activeVehicle && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    this.camCtrl.update({
      dt,
      playerPos: this.playerPos,
      playerVelX: this.playerVelX,
      playerVelZ: this.playerVelZ,
      isFirstPerson: this.save.cameraMode === 'first',
      isCrouching: this.isCrouching,
      isSprinting,
      inShop: Boolean(this.activeShopCache),
      vehicleSpeed: this.activeVehicle?.speed ?? 0,
      vehicleMaxSpeed: this.activeVehicle?.data.maxSpeed ?? 30,
      inVehicle: Boolean(this.activeVehicle),
      vehicleType: this.activeVehicle?.data.type,
      castRapierDistance: (origin, target) => this.physics.castCameraDistance(origin, target),
      sampleFloorY: (x, z, refY) =>
        Math.max(
          this.world.junagarh.sampleFloorY?.(x, z, refY) ?? 0,
          sampleTerrainHeight(x, z)
        ),
    });

    if (this.activeVehicle) {
      const vt = this.activeVehicle.data.type;
      this.playerChar.root.visible = vt === 'scooter' || vt === 'auto';
      this.fpHands.root.visible = false;
    } else {
      const isFP = this.camCtrl.firstPersonBlend > 0.72;
      this.playerChar.root.visible = !isFP;
      if (!isFP) this.fpHands.root.visible = false;
    }
  }

  private findNearestInteractable(): InteractableTarget | null {
    const px = this.playerPos.x;
    const pz = this.playerPos.z;
    let best: InteractableTarget | null = null;
    let bestDist = 5.6;

    const consider = (t: InteractableTarget, maxD = 2.6) => {
      const d = Math.hypot(t.x - px, t.z - pz);
      if (d < maxD && d < bestDist) {
        bestDist = d;
        best = t;
      }
    };

    // 1. Employer at Kote Gate Shop
    consider(
      {
        id: 'emp',
        kind: 'employer',
        label: this.save.job.employed ? 'Bhanwarlalji (Duty / Nashto)' : 'Bhanwarlalji Soon Kaam Maango',
        x: this.world.employerPos.x,
        z: this.world.employerPos.z,
        refId: 'job_bhanwar',
      },
      2.6
    );

    // 2. Physical Shop Workstations (when working job stall OR inside owned shop)
    for (const s of this.save.shops) {
      const canWorkHere = (s.isJobStall && this.save.job.employed && this.save.job.shiftActive) || s.owned;
      if (!canWorkHere) continue;
      const vis = this.world.shopVisuals.get(s.id);
      if (!vis) continue;

      // Queuing Customers (deliver or acknowledge!)
      const custs = this.citySim.getActiveOrdersForShop(s.id);
      for (const c of custs) {
        if (c.state !== 'queuing') continue;
        const lbl =
          this.carried?.kind === 'prepared'
            ? `${c.name} ne order paroso`
            : !c.order.acknowledged
            ? `${c.name} ro order lo`
            : `${c.name}: ${formatOrderSummary(c.order)}`;
        consider(
          {
            id: `cust_${c.id}`,
            kind: 'shop_customer',
            label: lbl,
            x: c.pos.x,
            z: c.pos.z,
            refId: s.id,
            subId: c.id,
          },
          2.6
        );
      }

      consider(
        {
          id: `stor_${s.id}`,
          kind: 'shop_storage',
          label: 'Bhandar Rack (Kachho Maal Lo)',
          x: vis.stations.storagePos.x,
          z: vis.stations.storagePos.z,
          refId: s.id,
        },
        2.1
      );
      consider(
        {
          id: `prep_${s.id}`,
          kind: 'shop_prep',
          label: 'Taiyaari Patiyo (Aakaar / Packing)',
          x: vis.stations.prepPos.x,
          z: vis.stations.prepPos.z,
          refId: s.id,
        },
        2.1
      );

      const kadhaiSlots = this.cookingSlots.filter((sl) => sl.shopId === s.id && sl.station === 'kadhai');
      const readyKadhai = kadhaiSlots.find((sl) => sl.state === 'ready' || sl.state === 'overcooked' || sl.state === 'burnt');
      const kadhaiLbl =
        this.carried?.kind === 'raw_shaped' && DISH_RECIPES[this.carried.snack].station === 'kadhai'
          ? `Kadhai mein ${SNACK_NAMES[this.carried.snack]} talo`
          : readyKadhai
          ? readyKadhai.state === 'burnt'
            ? `Jalyo ${SNACK_NAMES[readyKadhai.snack]} phenko`
            : `${SNACK_NAMES[readyKadhai.snack]} jhaara soon kaadho`
          : 'Garam Kadhai';
      consider(
        {
          id: `kad_${s.id}`,
          kind: 'shop_kadhai',
          label: kadhaiLbl,
          x: vis.stations.kadhaiPos.x,
          z: vis.stations.kadhaiPos.z,
          refId: s.id,
        },
        2.1
      );

      consider(
        {
          id: `tea_${s.id}`,
          kind: 'shop_tea',
          label: 'Chai Ri Bhatti',
          x: vis.stations.teaPos.x,
          z: vis.stations.teaPos.z,
          refId: s.id,
        },
        2.1
      );
      consider(
        {
          id: `cnt_${s.id}`,
          kind: 'shop_counter',
          label:
            s.isJobStall && this.save.job.shiftActive && !this.save.job.morningCleaned
              ? 'Counter Ponchho / Paroso'
              : 'Parosan Counter / Thaali / Safai',
          x: vis.stations.counterPos.x,
          z: vis.stations.counterPos.z,
          refId: s.id,
        },
        2.5
      );
      if (s.upgrades.cleanliness < 88 || (s.isJobStall && this.save.job.shiftActive && (!this.save.job.morningCleaned || this.save.job.phase === 'closing_clean'))) {
        consider(
          {
            id: `clean_${s.id}`,
            kind: 'shop_clean',
            label: 'Counter Saaf Karo (Ponchho)',
            x: vis.stations.cleanPos.x,
            z: vis.stations.cleanPos.z,
            refId: s.id,
          },
          2.2
        );
      }
    }

    // 3. Exercise Akhara
    consider(
      {
        id: 'akhara',
        kind: 'exercise',
        label: 'Akhada Mein Kasrat Karo (+Strength)',
        x: this.world.exercisePos.x,
        z: this.world.exercisePos.z,
        refId: 'akhara',
      },
      3.0
    );

    // 3b. Matka Cold Water Pots (Thirst restoration)
    this.world.matkaPositions.forEach((mp, idx) => {
      consider(
        {
          id: `matka_${idx}`,
          kind: 'matka',
          label: 'Matka Soon Thando Paani Piyo (+Thirst)',
          x: mp.x,
          z: mp.z,
          refId: String(idx),
        },
        2.1
      );
    });

    // 3c. Dynamic Rigid-Body Movable Props
    if (!this.carried) {
      for (const prop of this.physics.props) {
        if (prop.carried) continue;
        consider(
          {
            id: `prop_${prop.id}`,
            kind: 'physics_prop',
            label: `${prop.label} uthao (${prop.weightKg} kg)`,
            x: prop.mesh.position.x,
            z: prop.mesh.position.z,
            refId: prop.id,
          },
          2.0
        );
      }
    }

    // 3d. Physical Hinged Doors (for owned houses, shops & Junagarh Pols)
    for (const door of this.physics.doors) {
      if (Math.abs(door.hingePos.y - this.playerPos.y) > 2.8) continue;
      const unownedHouse = this.save.houses.some((h) => !h.owned && `door_${h.id}` === door.id);
      if (unownedHouse) continue;
      const cx = door.hingePos.x + Math.cos(-door.currentAngle) * (door.width * 0.5);
      const cz = door.hingePos.z + Math.sin(-door.currentAngle) * (door.width * 0.5);
      consider(
        {
          id: `door_${door.id}`,
          kind: 'door',
          label: `${door.label} ${door.isOpen ? 'Band Karo' : 'Kholo'}`,
          x: cx,
          z: cz,
          refId: door.id,
        },
        door.height > 3.2 ? 3.2 : 1.95
      );
    }

    // 4. Purchasable shops & owned laptop
    for (const s of this.save.shops) {
      if (s.isJobStall) continue;
      if (!s.owned) {
        consider(
          {
            id: `shop_${s.id}`,
            kind: 'shop',
            label: `${s.name} Dekho / Kharido (₹${s.price.toLocaleString('en-IN')})`,
            x: s.x,
            z: s.z,
            refId: s.id,
          },
          5.0
        );
      } else {
        const cos = Math.cos(s.rotY);
        const sin = Math.sin(s.rotY);
        const lx = s.x + 3.15 * cos - 1.45 * sin;
        const lz = s.z - 3.15 * sin - 1.45 * cos;
        consider(
          {
            id: `lap_${s.id}`,
            kind: 'laptop',
            label: `${s.name} ro Laptop Kholo`,
            x: lx,
            z: lz,
            refId: s.id,
          },
          2.5
        );
      }
    }

    // 5. Houses
    for (const h of this.save.houses) {
      if (!h.owned) {
        const dp = this.world.houseDoorPositions.get(h.id)!;
        consider(
          {
            id: `house_${h.id}`,
            kind: 'house_door',
            label: `${h.name} Kharido (₹${h.price.toLocaleString('en-IN')})`,
            x: dp.x,
            z: dp.z,
            refId: h.id,
          },
          3.8
        );
      } else {
        const bp = this.world.bedPositions.get(h.id)!;
        consider(
          {
            id: `bed_${h.id}`,
            kind: 'bed',
            label: 'So Jaao / Almaari (Ghar Prabandhan)',
            x: bp.x,
            z: bp.z,
            refId: h.id,
          },
          3.6
        );
      }
    }

    // 6. Vehicles
    for (const v of this.save.vehicles) {
      consider(
        {
          id: `veh_${v.id}`,
          kind: 'vehicle',
          label: v.owned ? `${v.name} Chalaao` : `${v.name} Kharido (₹${v.price.toLocaleString('en-IN')})`,
          x: v.x,
          z: v.z,
          refId: v.id,
        },
        3.2
      );
    }

    // 7. Heritage Monument, Palace & Real GIS City Landmark POIs
    const jg: JunagarhRefs | undefined = this.world.junagarh;
    if (jg) {
      for (const poi of jg.pois) {
        if (Math.abs(poi.y - this.playerPos.y) > 2.8) continue;
        consider(
          {
            id: `lm_${poi.id}`,
            kind: 'landmark',
            label: poi.label,
            x: poi.x,
            z: poi.z,
            refId: poi.id,
          },
          poi.radius ?? 4.5
        );
      }
    }
    if (this.world.bikanerGis && this.playerPos.y < 2.2) {
      for (const cp of this.world.bikanerGis.cityPois) {
        consider(
          {
            id: `city_${cp.id}`,
            kind: 'landmark',
            label: cp.label,
            x: cp.x,
            z: cp.z,
            refId: cp.id,
          },
          cp.radius
        );
      }
    }

    return best;
  }

  private triggerInteraction(t: InteractableTarget): void {
    this.audio.playSfx('click');

    if (t.kind === 'employer') {
      const jobShop = this.save.shops.find((s) => s.isJobStall)!;
      if (!this.save.job.employed) {
        this.speak('owner_offer', 'normal');
      } else {
        this.speak('player_owner_ask', 'normal');
      }
      this.ui.openJobModal(this.save, jobShop);
      return;
    }

    if (t.kind === 'shop_storage') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      this.playActionAnim('open_storage', 0.6);
      if (shop.isJobStall && this.save.job.shiftActive && !this.save.job.morningStockChecked) {
        this.save.job.morningStockChecked = true;
        this.ui.showToast('Bhandar ri jaanch poori ho gi!');
        this.checkMorningPrepDone();
      }
      const orders = this.citySim.getActiveOrdersForShop(shop.id);
      this.ui.openStorageModal(this.save, shop, orders);
      return;
    }

    if (t.kind === 'shop_prep') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      this.ui.openPrepModal(shop, this.carried);
      return;
    }

    if (t.kind === 'shop_kadhai') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      const slots = this.cookingSlots.filter((sl) => sl.shopId === shop.id && sl.station === 'kadhai');
      // Quick direct drop if holding shaped food and kadhai has space
      if (this.carried?.kind === 'raw_shaped' && DISH_RECIPES[this.carried.snack].station === 'kadhai' && slots.length < 3) {
        this.handleDropInKadhai(shop.id);
        return;
      }
      // Quick direct take if holding nothing (or prepared tray) and a slot is ready/burnt
      const readyOrBurnt = slots.find((sl) => sl.state === 'ready' || sl.state === 'overcooked' || sl.state === 'burnt');
      if (readyOrBurnt && (!this.carried || this.carried.kind === 'prepared')) {
        this.handleTakeFromKadhai(shop.id, readyOrBurnt.id);
        return;
      }
      this.ui.openKadhaiModal(shop, slots, this.carried);
      return;
    }

    if (t.kind === 'shop_tea') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      const teaSlot = this.cookingSlots.find((sl) => sl.shopId === shop.id && sl.station === 'tea_stove') ?? null;
      if (teaSlot && teaSlot.state === 'ready') {
        this.handleTeaAction(shop.id, 'pour');
        return;
      }
      this.ui.openTeaStoveModal(shop, teaSlot, this.carried);
      return;
    }

    if (t.kind === 'shop_counter') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      const orders = this.citySim.getActiveOrdersForShop(shop.id);
      this.ui.openCounterModal(shop, orders, this.carried);
      return;
    }

    if (t.kind === 'shop_clean') {
      this.handleCounterAction(t.refId, 'clean');
      return;
    }

    if (t.kind === 'shop_customer') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      const vis = this.world.shopVisuals.get(shop.id)!;
      const cust = this.citySim.shopCustomers.find((c) => c.id === t.subId);
      if (!cust) return;

      if (this.carried?.kind === 'prepared' && this.carried.items.length > 0) {
        if (!cust.order.acknowledged) {
          cust.order.acknowledged = true;
          this.bus.emit('order_acknowledged', { shopId: shop.id, customerId: cust.id });
        }
        this.handleDeliverToCustomer(shop, vis, cust);
      } else if (!cust.order.acknowledged) {
        cust.order.acknowledged = true;
        this.playActionAnim('pickup', 0.65);
        this.speak('player_take_order', 'normal');
        this.ui.showToast(`${cust.name} ro order liyo: ${formatOrderSummary(cust.order)}`);
        this.bus.emit('order_acknowledged', { shopId: shop.id, customerId: cust.id });
      } else {
        this.speak('player_confirm', 'low');
        this.ui.showToast(`Baaki order: ${formatOrderSummary(cust.order)}`);
      }
      return;
    }

    if (t.kind === 'door') {
      const door = this.physics.doors.find((d) => d.id === t.refId);
      if (door) {
        const opened = this.physics.toggleDoor(door);
        this.playActionAnim('open_door', 0.6);
        this.audio.playSfx(opened ? 'door_open' : 'door_close', 0.7);
        this.bus.emit('door_toggled', { doorId: door.id, open: opened });
        this.ui.showToast(`${door.label} ${opened ? 'khol diyo' : 'band kar diyo'}`);
      }
      return;
    }

    if (t.kind === 'matka') {
      this.playActionAnim('eat', 0.9);
      this.audio.playSfx('drink', 0.75);
      this.save.stats.thirst = 100;
      this.save.stats.energy = Math.min(100, this.save.stats.energy + 10);
      this.save.stats.mood = Math.min(100, this.save.stats.mood + 6);
      this.bus.emit('drank_water', { thirst: this.save.stats.thirst });
      this.ui.showToast('Matka ro thando paani pi ke taravat aa gi! (Thirst 100%)');
      return;
    }

    if (t.kind === 'physics_prop') {
      if (this.carried) {
        this.ui.showToast('Pehla haath ro saamaan [Q] soon neeche raakho!');
        return;
      }
      const prop = this.physics.pickUpProp(t.refId);
      if (prop) {
        this.playActionAnim('pickup', 0.65);
        this.audio.playSfx('prop', 0.65);
        this.setCarried({
          kind: 'prop',
          propId: prop.id,
          label: prop.label,
          weightKg: prop.weightKg,
        });
        this.bus.emit('prop_moved', { propId: prop.id });
        this.ui.showToast(`${prop.label} utha liyo — [Q] soon chaaho jathai raakho.`);
      }
      return;
    }

    if (t.kind === 'shop') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      this.speak('player_greet', 'normal');
      this.ui.openPropertyModal(this.save, shop);
    } else if (t.kind === 'laptop') {
      const shop = this.save.shops.find((s) => s.id === t.refId)!;
      this.ui.openLaptopModal(this.save, shop);
    } else if (t.kind === 'house_door' || t.kind === 'bed') {
      const house = this.save.houses.find((h) => h.id === t.refId)!;
      this.ui.openHouseModal(this.save, house);
    } else if (t.kind === 'vehicle') {
      const inst = this.world.vehicleInstances.get(t.refId)!;
      if (inst.data.owned) {
        this.enterVehicle(inst);
      } else {
        this.ui.openVehicleModal(this.save, inst.data);
      }
    } else if (t.kind === 'exercise') {
      this.handleExercise();
    } else if (t.kind === 'landmark') {
      const poi =
        this.world.junagarh?.pois.find((p) => p.id === t.refId) ??
        this.world.bikanerGis?.cityPois.find((p) => p.id === t.refId);
      this.audio.playSfx('bell', 0.65);
      if (!this.discoveredFortPois.has(t.refId)) {
        this.discoveredFortPois.add(t.refId);
        this.save.stats.mood = Math.min(100, this.save.stats.mood + 5);
        this.save.stats.xp += 15;
        this.ui.showToast(`${poi?.title ?? 'Junagarh Qila darshan'} (+15 XP • +5 Mood)`);
      } else {
        this.ui.showToast(poi?.title ?? 'Junagarh Qila Darshan');
      }
      this.ui.showSubtitle(
        poi?.title ?? 'Junagarh Qila — Suraj Pol',
        poi?.description ??
          '1589 AD mein Maharaja Rai Singhji dwara banwayo gayo Bikaner ro ajeeb aur ajay Junagarh Qila!'
      );
    }
  }

  private handleDeliverToCustomer(
    shop: ShopData,
    vis: NonNullable<ReturnType<WorldRefs['shopVisuals']['get']>>,
    cust: ShopCustomerAgent
  ): void {
    if (!this.carried || this.carried.kind !== 'prepared') return;
    this.playActionAnim('handover', 0.9);
    this.speak('player_serve', 'normal');

    const { remainingItems, result } = this.citySim.deliverItemsToCustomer(
      cust,
      shop,
      vis,
      this.carried.items,
      (ev) => {
        setTimeout(() => {
          this.audio.speakDialogue({
            profile: ev.profile,
            speaker: ev.speaker,
            text: ev.text,
            clip: ev.clip,
            priority: ev.priority,
            onSubtitle: (sp, tx, dur) => this.ui.showSubtitle(sp, tx, dur),
          });
        }, 700);
      }
    );

    if (remainingItems.length > 0) {
      this.setCarried({ kind: 'prepared', items: remainingItems });
    } else {
      this.setCarried(null);
    }

    this.ui.showToast(result.message);
    if (result.accepted) {
      this.bus.emit('order_delivered', { shopId: shop.id, customerId: cust.id, earned: result.earned });
    }
    if (result.earned > 0 || result.repDelta !== 0) {
      this.handleCustomerTransactionCallback(shop.id, result.earned, result.satisfaction, result.repDelta, false);
    }
  }

  private handleCustomerTransactionCallback(
    shopId: string,
    earned: number,
    satisfaction: number,
    repDelta: number,
    missed?: boolean
  ): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop) return;

    if (shop.owned && earned > 0) {
      this.save.stats.money += earned;
      this.audio.playSfx('cash', 0.6);
    } else if (shop.isJobStall && earned > 0) {
      // Revenue belongs to Bhanwarlalji's shop; player gets ₹500 salary upon full shift verification!
      this.audio.playSfx('cash', 0.45);
    }
    if (!missed && earned > 0) {
      this.save.stats.mood = Math.min(100, this.save.stats.mood + 2);
      this.save.stats.customersServed = (this.save.stats.customersServed ?? 0) + 1;
      this.bus.emit('payment_received', { shopId, amount: earned, source: 'customer' });
    }

    this.save.stats.reputation = Math.max(0, Math.min(100, this.save.stats.reputation + repDelta));
    this.save.stats.xp += earned > 0 ? 18 : 2;

    if (shop.isJobStall && this.save.job.shiftActive) {
      if (!missed && earned > 0) {
        this.save.job.shiftOrdersDone += 1;
        this.save.job.shiftSatisfactionSum += satisfaction;
        this.save.job.shiftSatisfactionCount += 1;
        if (this.save.job.shiftOrdersDone >= 2 && this.save.job.phase === 'afternoon_service') {
          this.save.job.phase = 'evening_rush';
          this.ui.showToast('Shaam ri bheed shuru! Baaki order niptao.');
        }
        if (this.save.job.shiftOrdersDone >= this.save.job.shiftTargetOrders) {
          this.save.job.phase = 'closing_clean';
          this.ui.showToast('Shaam ri safai karo aur Bhanwarji soon ₹500 dihaadi lo!');
        }
      } else if (missed) {
        this.save.job.shiftWrongOrders += 1;
      }
    }
  }

  private handleJobAccept(): void {
    this.save.job.employed = true;
    this.save.job.shiftActive = false;
    this.save.job.phase = 'not_started';
    this.save.stats.profession = 'Thela Sahayak (Bhanwarji)';
    this.bus.emit('talked_owner', { employed: true });
    this.ui.showToast('Badhai ho! Ab aaj ri duty shuru karo.');
    this.persistSave(false);
  }

  private handleStartMorningShift(): void {
    const jobShop = this.save.shops.find((s) => s.isJobStall)!;
    jobShop.dailyLedger = createEmptyLedger();
    jobShop.dailyRevenue = 0;
    jobShop.dailyExpenses = 0;
    jobShop.upgrades.cleanliness = 55; // needs morning cleaning!
    this.save.job.shiftActive = true;
    this.save.job.phase = 'morning_prep';
    this.save.job.morningCleaned = false;
    this.save.job.morningStockChecked = false;
    this.save.job.closingCleaned = false;
    this.save.job.shiftOrdersDone = 0;
    this.save.job.shiftWrongOrders = 0;
    this.save.job.shiftSatisfactionSum = 0;
    this.save.job.shiftSatisfactionCount = 0;
    this.bus.emit('shift_started', { shopId: jobShop.id });
    this.speak('owner_morning', 'high');
    this.ui.showToast('Subah ri taiyaari: Counter ponchho aur bhandar jaancho!');
  }

  private checkMorningPrepDone(): void {
    if (
      this.save.job.shiftActive &&
      this.save.job.phase === 'morning_prep' &&
      this.save.job.morningCleaned &&
      this.save.job.morningStockChecked
    ) {
      this.save.job.phase = 'afternoon_service';
      this.audio.playSfx('bell', 0.65);
      this.speak('player_greet', 'normal');
      this.ui.showToast('Dukaan khuli! Gahak aa rahya hai sa!');
    }
  }

  private handleCompleteShiftWithOwner(): void {
    const jobShop = this.save.shops.find((s) => s.isJobStall)!;
    if (!this.save.job.shiftActive || this.save.job.shiftOrdersDone < this.save.job.shiftTargetOrders) {
      this.ui.showToast('Pehla poora order niptao sa!');
      return;
    }
    if (jobShop.upgrades.cleanliness < 70 && !this.save.job.closingCleaned) {
      this.ui.showToast('Shutter giravan soon pehla counter saaf karo sa!');
      return;
    }

    const salary = this.save.stats.dailySalary; // ₹500
    this.save.job.shiftActive = false;
    this.save.job.phase = 'completed';
    this.save.job.daysWorked += 1;
    this.save.stats.money += salary;
    this.save.stats.reputation = Math.min(100, this.save.stats.reputation + 3);
    this.save.stats.strength = Math.min(100, this.save.stats.strength + 2);
    this.save.stats.mood = Math.min(100, this.save.stats.mood + 10);
    jobShop.dailyLedger.salaryEarned = salary;
    this.bus.emit('shift_completed', { salary, ordersDone: this.save.job.shiftOrdersDone });

    this.citySim.clearCustomersForShop(jobShop.id, this.world.shopVisuals.get(jobShop.id));
    this.audio.playSfx('success', 0.8);
    this.speak('owner_salary', 'high');
    setTimeout(() => this.speak('player_salary_yay', 'normal'), 3600);

    const l = jobShop.dailyLedger;
    const avgSat = l.satisfactionCount > 0 ? Math.round(l.satisfactionSum / l.satisfactionCount) : 85;
    const exp = l.ingredientCost + l.wastedCost + jobShop.electricityPerDay;
    this.ui.closeModal();
    this.ui.openDaySummaryModal('Din Ro Kaam Pooro — ₹500 Dihaadi', {
      completedOrders: l.completedOrders,
      incorrectOrders: l.incorrectOrders,
      missedOrders: l.missedOrders,
      avgSatisfaction: avgSat,
      revenue: l.revenue,
      expenses: exp,
      netProfit: l.revenue - exp,
      salaryAwarded: salary,
    });
    this.persistSave(false);
  }

  private handlePickIngredient(shopId: string, ing: IngredientId): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop) return;
    if ((shop.ingredients[ing] ?? 0) <= 0) {
      this.speak('player_stock_low', 'normal');
      this.ui.showToast(`${INGREDIENT_NAMES[ing]} khatam ho gayo!`);
      return;
    }

    if (this.carried?.kind === 'prepared') {
      shop.trayItems.push(...this.carried.items);
      this.setCarried(null);
      this.ui.showToast('Haath ro taiyaar maal counter thaali par raakhyo.');
    }

    shop.ingredients[ing] -= 1;
    if (this.carried?.kind === 'ingredient' && this.carried.ingredient === ing && this.carried.qty < 4) {
      this.setCarried({ kind: 'ingredient', ingredient: ing, qty: this.carried.qty + 1 });
    } else {
      // Return previous carried ingredient back to storage if swapping
      if (this.carried?.kind === 'ingredient') {
        shop.ingredients[this.carried.ingredient] =
          (shop.ingredients[this.carried.ingredient] ?? 0) + this.carried.qty;
      }
      this.setCarried({ kind: 'ingredient', ingredient: ing, qty: 1 });
    }

    this.playActionAnim('pickup', 0.7);
    this.audio.playSfx('click', 0.6);
    this.bus.emit('storage_checked', { shopId });
    this.bus.emit('ingredient_collected', { shopId, ingredient: ing });
    this.ui.showToast(`${INGREDIENT_NAMES[ing]} haath mein liyo.`);
  }

  private handleOrderIngredient(shopId: string, ing: IngredientId, qty: number, _cost: number): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop) return;
    const calc = calculateIngredientOrderCost(shop, ing, qty);
    if (!calc.valid) {
      this.ui.showToast('Galat order sankhya ya saamaan hai!');
      return;
    }
    const authoritativeCost = calc.cost;
    if (!shop.isJobStall && this.save.stats.money < authoritativeCost) {
      this.ui.showToast('Saamaan mangvaan khaatar poora paisa koni!');
      return;
    }
    if (!shop.isJobStall) {
      this.save.stats.money -= authoritativeCost;
      shop.dailyExpenses += authoritativeCost;
      shop.dailyLedger.ingredientCost += authoritativeCost;
    } else {
      this.speak('owner_stock_ok', 'normal');
    }

    const deliverAt = this.save.day * 1440 + this.save.timeOfDayMinutes + 14; // ~10 real seconds
    this.save.pendingOrders.push({
      id: `ord_${Date.now()}_${Math.random()}`,
      shopId,
      label: `${INGREDIENT_NAMES[ing]} ×${calc.qty}`,
      ingredientId: ing,
      qty: calc.qty,
      cost: authoritativeCost,
      deliverAtMinutes: deliverAt,
    });
    this.audio.playSfx('cash', 0.5);
    this.bus.emit('supply_ordered', { shopId, ingredient: ing });
    this.ui.showToast(`Order de diyo! Delivery waalo aavela.`);
  }

  private handleStartPrepDish(shopId: string, snack: SnackId): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop) return;
    const rec = DISH_RECIPES[snack];

    // Check & consume ingredients from carried + shop storage
    for (const [k, needVal] of Object.entries(rec.ingredients)) {
      const ing = k as IngredientId;
      const need = needVal ?? 1;
      const carryHas = this.carried?.kind === 'ingredient' && this.carried.ingredient === ing ? this.carried.qty : 0;
      if ((shop.ingredients[ing] ?? 0) + carryHas < need) {
        this.speak('player_stock_low', 'normal');
        this.ui.showToast(`${INGREDIENT_NAMES[ing]} kam hai! Bhandar soon mangwao.`);
        return;
      }
    }

    for (const [k, needVal] of Object.entries(rec.ingredients)) {
      const ing = k as IngredientId;
      let rem = needVal ?? 1;
      if (this.carried?.kind === 'ingredient' && this.carried.ingredient === ing) {
        const take = Math.min(rem, this.carried.qty);
        rem -= take;
        const left = this.carried.qty - take;
        this.setCarried(left > 0 ? { kind: 'ingredient', ingredient: ing, qty: left } : null);
      }
      if (rem > 0) {
        shop.ingredients[ing] = Math.max(0, (shop.ingredients[ing] ?? 0) - rem);
      }
      shop.dailyLedger.ingredientCost += INGREDIENT_COSTS[ing] * (needVal ?? 1);
    }

    this.save.stats.energy = Math.max(5, this.save.stats.energy - 1.5);
    this.bus.emit('dish_prepped', { shopId, snack });

    if (snack === 'bhujia') {
      this.playActionAnim('pack_bhujia', 1.1);
      this.audio.playSfx('pack', 0.8);
      const item: PreparedItem = {
        id: `itm_${this.nextItemSeq++}`,
        snack: 'bhujia',
        quality: 92,
        burnt: false,
        overcooked: false,
        madeAtMinutes: this.save.timeOfDayMinutes,
      };
      this.givePreparedItemToPlayer(item);
      this.bus.emit('food_plated', { shopId, snack: 'bhujia' });
      this.ui.showToast('Bikaneri Bhujia packet taiyaar!');
      return;
    }

    if (this.carried?.kind === 'prepared') {
      shop.trayItems.push(...this.carried.items);
      this.setCarried(null);
      this.ui.showToast('Taiyaar maal counter thaali par raakhyo.');
    }

    this.playActionAnim('work', 1.0);
    this.audio.playSfx('chop', 0.8);
    this.setCarried({ kind: 'raw_shaped', snack, qty: 1 });
    this.ui.showToast(`Kachho ${SNACK_NAMES[snack]} taiyaar! Ab garam kadhai mein talo!`);
  }

  private handleDropInKadhai(shopId: string): void {
    if (this.carried?.kind !== 'raw_shaped') return;
    const snack = this.carried.snack;
    const rec = DISH_RECIPES[snack];
    if (rec.station !== 'kadhai') return;

    const slots = this.cookingSlots.filter((s) => s.shopId === shopId && s.station === 'kadhai');
    if (slots.length >= 3) {
      this.ui.showToast('Kadhai bhari hai! Pehla taiyaar maal baahar kaadho.');
      return;
    }

    this.cookingSlots.push({
      id: `slot_${this.nextSlotSeq++}`,
      shopId,
      station: 'kadhai',
      snack,
      progress: 0,
      cookTime: rec.cookSeconds,
      burnTime: rec.burnSeconds,
      state: 'cooking',
    });

    const left = this.carried.qty - 1;
    this.setCarried(left > 0 ? { kind: 'raw_shaped', snack, qty: left } : null);
    this.playActionAnim('fry', 0.9);
    this.audio.playSfx('fry', 0.8);
    this.bus.emit('dish_prepped', { shopId, snack });
    this.ui.showToast(`${SNACK_NAMES[snack]} kadhai mein dalyo — sunehari hovan par kaadhjo!`);
  }

  private handleTakeFromKadhai(shopId: string, slotId: string): void {
    const idx = this.cookingSlots.findIndex((s) => s.id === slotId && s.shopId === shopId);
    if (idx < 0) return;
    const slot = this.cookingSlots[idx];
    this.cookingSlots.splice(idx, 1);

    this.playActionAnim('fry', 0.8);
    if (slot.state === 'burnt') {
      this.audio.playSfx('burn', 0.6);
      this.ui.showToast(`Jalyo ${SNACK_NAMES[slot.snack]} phenk diyo.`);
      return;
    }

    const shop = this.save.shops.find((s) => s.id === shopId);
    const eqBonus = shop ? (shop.upgrades.equipmentLevel - 1) * 5 : 0;
    const quality =
      slot.state === 'ready'
        ? Math.min(100, 92 + eqBonus)
        : slot.state === 'overcooked'
        ? 62
        : 40; // taken out raw!

    const item: PreparedItem = {
      id: `itm_${this.nextItemSeq++}`,
      snack: slot.snack,
      quality,
      burnt: false,
      overcooked: slot.state === 'overcooked',
      madeAtMinutes: this.save.timeOfDayMinutes,
    };

    this.audio.playSfx('success', 0.5);
    this.givePreparedItemToPlayer(item);
    this.bus.emit('food_plated', { shopId, snack: slot.snack });
    this.ui.showToast(
      slot.state === 'ready'
        ? `Sunehari ${SNACK_NAMES[slot.snack]} taiyaar! Ab paroso!`
        : slot.state === 'overcooked'
        ? `${SNACK_NAMES[slot.snack]} thodi zyada sik gi!`
        : `${SNACK_NAMES[slot.snack]} kachhi hi kaadh li!`
    );
  }

  private handleTeaAction(
    shopId: string,
    action: 'start' | 'add_all' | 'stir' | 'pour' | 'discard'
  ): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop) return;
    const idx = this.cookingSlots.findIndex((s) => s.shopId === shopId && s.station === 'tea_stove');

    if (action === 'add_all' || action === 'start') {
      if (idx >= 0) return;
      const need: IngredientId[] = ['milk', 'water', 'tea_leaves', 'sugar'];
      for (const ing of need) {
        const carryHas = this.carried?.kind === 'ingredient' && this.carried.ingredient === ing ? this.carried.qty : 0;
        if ((shop.ingredients[ing] ?? 0) + carryHas < 1) {
          this.speak('player_stock_low', 'normal');
          this.ui.showToast(`${INGREDIENT_NAMES[ing]} kam hai!`);
          return;
        }
      }
      for (const ing of need) {
        if (this.carried?.kind === 'ingredient' && this.carried.ingredient === ing) {
          const left = this.carried.qty - 1;
          this.setCarried(left > 0 ? { kind: 'ingredient', ingredient: ing, qty: left } : null);
        } else {
          shop.ingredients[ing] -= 1;
        }
        shop.dailyLedger.ingredientCost += INGREDIENT_COSTS[ing];
      }
      const rec = DISH_RECIPES.chai;
      this.cookingSlots.push({
        id: `slot_${this.nextSlotSeq++}`,
        shopId,
        station: 'tea_stove',
        snack: 'chai',
        progress: 0,
        cookTime: rec.cookSeconds,
        burnTime: rec.burnSeconds,
        state: 'cooking',
        teaSteps: { milk: true, water: true, leaves: true, sugar: true, stirred: false },
      });
      this.playActionAnim('stir_tea', 1.0);
      this.audio.playSfx('pour', 0.65);
      this.bus.emit('dish_prepped', { shopId, snack: 'chai' });
      this.ui.showToast('Chai ubal rahi hai — hila ke kulhad mein chhaano!');
      return;
    }

    if (idx < 0) return;
    const slot = this.cookingSlots[idx];

    if (action === 'stir') {
      this.playActionAnim('stir_tea', 0.9);
      this.audio.playSfx('pour', 0.4);
      if (slot.teaSteps) slot.teaSteps.stirred = true;
      slot.progress = Math.min(slot.cookTime, slot.progress + 1.0);
      this.ui.showToast('Chai badhiya hila di!');
    } else if (action === 'discard' || slot.state === 'burnt') {
      this.cookingSlots.splice(idx, 1);
      this.audio.playSfx('burn', 0.5);
      this.ui.showToast('Jali chai phenk di.');
    } else if (action === 'pour') {
      this.cookingSlots.splice(idx, 1);
      this.playActionAnim('pour_tea', 0.9);
      this.audio.playSfx('pour', 0.85);
      const stirredBonus = slot.teaSteps?.stirred ? 8 : 0;
      const q = slot.state === 'ready' ? Math.min(100, 90 + stirredBonus) : slot.state === 'overcooked' ? 68 : 45;
      this.givePreparedItemToPlayer({
        id: `itm_${this.nextItemSeq++}`,
        snack: 'chai',
        quality: q,
        burnt: false,
        overcooked: slot.state === 'overcooked',
        madeAtMinutes: this.save.timeOfDayMinutes,
      });
      this.bus.emit('food_plated', { shopId, snack: 'chai' });
      this.ui.showToast('Garmagaram Masala Chai cup mein taiyaar!');
    }
  }

  private handleCounterAction(
    shopId: string,
    action: 'ack_order' | 'place_tray' | 'pickup_tray' | 'clean' | 'repair'
  ): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop) return;

    if (action === 'ack_order') {
      const custs = this.citySim.getActiveOrdersForShop(shopId);
      let count = 0;
      for (const c of custs) {
        if (!c.order.acknowledged) {
          c.order.acknowledged = true;
          count++;
        }
      }
      if (count > 0) {
        this.playActionAnim('pickup', 0.7);
        this.speak('player_take_order', 'normal');
        this.bus.emit('order_acknowledged', { shopId, customerId: custs[0]?.id ?? 'counter' });
        this.ui.showToast(`${toMarwariDigits(count)} gahak order likh liyo!`);
      }
      return;
    }

    if (action === 'place_tray') {
      if (this.carried?.kind !== 'prepared') return;
      shop.trayItems.push(...this.carried.items);
      this.setCarried(null);
      this.playActionAnim('handover', 0.6);
      this.audio.playSfx('click', 0.6);
      this.ui.showToast('Thaali counter par raakh di.');
      return;
    }

    if (action === 'pickup_tray') {
      if (shop.trayItems.length === 0) return;
      const existing = this.carried?.kind === 'prepared' ? this.carried.items : [];
      const take = shop.trayItems.splice(0, Math.max(0, 4 - existing.length));
      if (take.length > 0) {
        this.setCarried({ kind: 'prepared', items: [...existing, ...take] });
        this.playActionAnim('pickup', 0.65);
        this.audio.playSfx('click', 0.6);
        this.ui.showToast('Thaali haath mein utha li — ab gahak ne paroso!');
      }
      return;
    }

    if (action === 'clean') {
      this.playActionAnim('clean', 1.2);
      this.audio.playSfx('clean', 0.85);
      shop.upgrades.cleanliness = 100;
      this.save.stats.energy = Math.max(5, this.save.stats.energy - 2);
      this.bus.emit('shop_cleaned', { shopId });
      if (shop.isJobStall && this.save.job.shiftActive) {
        if (!this.save.job.morningCleaned) {
          this.save.job.morningCleaned = true;
          this.checkMorningPrepDone();
        }
        if (this.save.job.phase === 'closing_clean') {
          this.save.job.closingCleaned = true;
        }
      }
      this.ui.showToast('Counter chamka diyo (Safai 100%)!');
      return;
    }

    if (action === 'repair') {
      const cost = shop.isJobStall ? 0 : 40;
      if (cost > 0 && this.save.stats.money < cost) {
        this.ui.showToast('Marammat khaatar ₹40 chaahije!');
        return;
      }
      if (cost > 0) {
        this.save.stats.money -= cost;
        shop.dailyExpenses += cost;
        shop.dailyLedger.maintenanceCost += cost;
      }
      shop.equipmentHealth = 100;
      this.playActionAnim('work', 1.0);
      this.audio.playSfx('success', 0.6);
      this.ui.showToast('Kadhai aur bhatti 100% theek ho gi!');
    }
  }

  private givePreparedItemToPlayer(item: PreparedItem): void {
    if (this.carried?.kind === 'prepared') {
      if (this.carried.items.length < 4) {
        this.setCarried({ kind: 'prepared', items: [...this.carried.items, item] });
        return;
      }
    }
    this.setCarried({ kind: 'prepared', items: [item] });
  }

  private handleDiscardCarried(): void {
    if (!this.carried) return;
    if (this.carried.kind === 'prop') {
      const dropPos = new THREE.Vector3(
        this.playerPos.x - Math.sin(this.playerChar.root.rotation.y) * 1.15,
        this.playerPos.y + 0.1,
        this.playerPos.z - Math.cos(this.playerChar.root.rotation.y) * 1.15
      );
      this.physics.dropProp(this.carried.propId, dropPos);
      this.audio.playSfx('prop', 0.6);
      this.ui.showToast(`${this.carried.label} neeche raakh diyo.`);
    } else if (this.carried.kind === 'ingredient' && this.activeShopCache) {
      // Return unused ingredient safely to nearby shop storage
      const ing = this.carried.ingredient;
      this.activeShopCache.ingredients[ing] =
        (this.activeShopCache.ingredients[ing] ?? 0) + this.carried.qty;
      this.ui.showToast(`${INGREDIENT_NAMES[ing]} vaapas bhandar mein raakhyo.`);
    } else {
      this.ui.showToast('Haath ro saamaan chhod diyo.');
    }
    this.setCarried(null);
  }

  private handlePunchAction(): void {
    if (this.ui.isModalOpen || this.activeVehicle || this.screen !== 'playing') return;
    this.playActionAnim('punch', 0.42);
    this.audio.playSfx('click', 0.45);
    this.save.stats.stamina = Math.max(0, this.save.stats.stamina - 2);
    if (this.currentTarget?.kind === 'exercise') {
      this.triggerInteraction(this.currentTarget);
    }
  }

  private enterNearestVehicleShortcut(): void {
    if (this.ui.isModalOpen || this.screen !== 'playing') return;
    if (this.activeVehicle) {
      this.exitVehicle();
      return;
    }
    let nearest: VehicleInstance | null = null;
    let nearestDist = 14;
    for (const inst of this.world.vehicleInstances.values()) {
      const d = Math.hypot(inst.root.position.x - this.playerPos.x, inst.root.position.z - this.playerPos.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = inst;
      }
    }
    if (nearest) {
      if (nearest.data.owned) {
        this.enterVehicle(nearest);
      } else {
        this.ui.openVehicleModal(this.save, nearest.data);
      }
      return;
    }
    let nearestOwned: VehicleInstance | null = null;
    let minOwned = 99999;
    for (const inst of this.world.vehicleInstances.values()) {
      if (!inst.data.owned) continue;
      const d = Math.hypot(inst.root.position.x - this.playerPos.x, inst.root.position.z - this.playerPos.z);
      if (d < minOwned) {
        minOwned = d;
        nearestOwned = inst;
      }
    }
    if (nearestOwned) {
      this.save.navTarget = {
        label: nearestOwned.data.name,
        x: nearestOwned.root.position.x,
        z: nearestOwned.root.position.z,
      };
      this.ui.showToast(`${nearestOwned.data.name} ${Math.round(minOwned)}m door hai — Map par marker set!`);
    } else {
      this.ui.openSubMenu('vehicles');
    }
  }

  private enterVehicle(inst: VehicleInstance): void {
    if (this.carried?.kind === 'prop') {
      this.ui.showToast('Pehla haath ro saamaan [Q] se chhodo!');
      return;
    }
    this.activeVehicle = inst;
    this.playerChar.root.visible = false;
    document.getElementById('vehicle-hud')!.style.display = 'flex';
    setTouchControls('drive', (dx, dy) => this.rotateCam(dx, dy));
    this.ui.showToast(`${inst.data.name} start ho gayo! WASD chalaao • [Space] Drift • [R] Unstuck`);
  }

  private unstuckActiveVehicle(): void {
    const v = this.activeVehicle;
    if (!v) return;
    v.speed = 0;
    const bx = v.root.position.x;
    const bz = v.root.position.z;
    const hull = VEHICLE_HULLS[v.data.type] ?? VEHICLE_HULLS.sedan;
    const candidates: Array<[number, number]> = [[0, 0]];
    for (let r = 2.5; r <= 12; r += 2.5) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        candidates.push([Math.cos(ang) * r, Math.sin(ang) * r]);
      }
    }
    for (const [ox, oz] of candidates) {
      const c = this.clampToBikanerRadius(bx + ox, bz + oz, 1988);
      const res = this.resolveVehicleHullCollisions(v.data.id, c.x, c.z, hull.radius + 0.35, 0);
      if (Math.hypot(res.x - c.x, res.z - c.z) < 0.08) {
        const gy = this.world.junagarh.sampleFloorY?.(res.x, res.z, v.root.position.y) ?? 0;
        v.root.position.set(res.x, gy, res.z);
        v.data.x = res.x;
        v.data.z = res.z;
        this.audio.playSfx('click');
        this.ui.showToast('Gaadi saaf raste par set ho gi!');
        return;
      }
    }
  }

  private exitVehicle(): void {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    v.speed = 0;
    this.activeVehicle = null;
    const vx = v.root.position.x;
    const vz = v.root.position.z;
    const cosY = Math.cos(v.data.rotY);
    const sinY = Math.sin(v.data.rotY);
    // Oriented driver-left, passenger-right, front, rear, and diagonal exit probes
    const localOffsets: Array<[number, number]> = [
      [-1.85, 0],
      [1.85, 0],
      [-2.5, 0.8],
      [2.5, 0.8],
      [0, -2.9],
      [0, 2.9],
    ];
    let safeX = vx;
    let safeZ = vz;
    for (const [lx, lz] of localOffsets) {
      const wx = vx + lx * cosY + lz * sinY;
      const wz = vz - lx * sinY + lz * cosY;
      const c = this.clampToBikanerRadius(wx, wz, 1995);
      const st = this.resolveCollisions(c.x, c.z, 0.45, v.root.position.y);
      const dyn = this.resolveDynamicVehicleObstacles(null, st.x, st.z, 0.48);
      if (Math.hypot(dyn.x - c.x, dyn.z - c.z) < 0.08) {
        safeX = dyn.x;
        safeZ = dyn.z;
        break;
      }
      safeX = dyn.x;
      safeZ = dyn.z;
    }
    const finalClamp = this.clampToBikanerRadius(safeX, safeZ, 1995);
    const exitFloorY = this.world.junagarh.sampleFloorY?.(finalClamp.x, finalClamp.z, v.root.position.y) ?? 0;
    this.playerPos.set(finalClamp.x, exitFloorY, finalClamp.z);
    this.playerVelY = 0;
    this.onGround = true;
    this.physics.teleportPlayer(this.playerPos.x, exitFloorY, this.playerPos.z);
    this.playerChar.root.position.copy(this.playerPos);
    this.playerChar.root.visible = this.save.cameraMode === 'third';
    document.getElementById('vehicle-hud')!.style.display = 'none';
    setTouchControls('play', (dx, dy) => this.rotateCam(dx, dy));
  }

  private handleEatSnack(snack: SnackId): void {
    const cost = snack === 'chai' ? 10 : 15;
    if (this.save.stats.money < cost) {
      this.ui.showToast('Thaara kanai poora paisa koni sa!');
      return;
    }
    this.save.stats.money -= cost;
    this.save.stats.hunger = Math.min(100, this.save.stats.hunger + (snack === 'chai' ? 18 : 35));
    if (snack === 'chai') {
      this.save.stats.thirst = Math.min(100, this.save.stats.thirst + 25);
    }
    this.save.stats.health = Math.min(100, this.save.stats.health + 12);
    this.save.stats.energy = Math.min(100, this.save.stats.energy + 18);
    this.save.stats.mood = Math.min(100, this.save.stats.mood + 9);
    this.playActionAnim('eat', 0.85);
    this.audio.playSfx(snack === 'chai' ? 'drink' : 'eat', 0.65);
    this.bus.emit('ate_snack', { snack });
    this.ui.showToast(`${SNACK_NAMES[snack]} kha ke taazgi aa gi!`);
  }

  private handleExercise(): void {
    if (this.save.stats.energy < 15) {
      this.ui.showToast('Urja ghani kam hai, pehla nashto karo ya aaram karo.');
      return;
    }
    this.save.stats.energy = Math.max(0, this.save.stats.energy - 12);
    this.save.stats.hunger = Math.max(0, this.save.stats.hunger - 8);
    this.save.stats.thirst = Math.max(0, this.save.stats.thirst - 9);
    this.save.stats.strength = Math.min(100, this.save.stats.strength + 4);
    this.save.stats.stamina = Math.min(100, this.save.stats.stamina + 10);
    this.save.stats.mood = Math.min(100, this.save.stats.mood + 8);
    this.save.stats.xp += 12;
    this.playActionAnim('work', 0.9);
    this.audio.playSfx('success', 0.45);
    this.bus.emit('exercised', { strength: this.save.stats.strength });
    this.ui.showToast('Akhada mein jordaar kasrat! Strength +4 badhi.');
  }

  private handleBuyShop(shopId: string): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop || shop.owned) return;
    if (this.save.stats.money < shop.price) {
      const shortage = shop.price - this.save.stats.money;
      this.ui.showToast(`Paisa kam padya! ₹${shortage.toLocaleString('en-IN')} aur chaahije.`);
      return;
    }
    this.save.stats.money -= shop.price;
    shop.owned = true;
    shop.discovered = true;
    const ownedCount = this.save.shops.filter((s) => s.owned).length;
    this.save.stats.profession = ownedCount > 1 ? 'Bikaneri Vyapar Seth' : 'Dukaan Maalik';
    this.save.stats.reputation = Math.min(100, this.save.stats.reputation + 5);
    this.save.stats.mood = Math.min(100, this.save.stats.mood + 15);
    this.save.stats.xp += 100;
    const vis = this.world.shopVisuals.get(shop.id);
    if (vis) refreshShopVisuals(shop, vis);
    this.camCtrl.startCinematicShot(
      new THREE.Vector3(shop.x + Math.sin(shop.rotY) * 10, 4.2, shop.z + Math.cos(shop.rotY) * 10),
      new THREE.Vector3(shop.x, 1.8, shop.z),
      2.2
    );
    this.audio.playSfx('success', 0.7);
    this.speak('player_good_day', 'high');
    this.bus.emit('shop_bought', { shopId, price: shop.price });
    this.ui.showToast(`Badhai ho Sethji! "${shop.name}" thaari ho gi!`);
    this.persistSave(false);
  }

  private handleBuyUpgrade(
    shopId: string,
    key: 'interiorLevel' | 'equipmentLevel' | 'marketingLevel' | 'cleanliness',
    _cost: number
  ): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop || !shop.owned) return;
    const calc = calculateUpgradeCost(shop, key);
    if (!calc.valid) {
      this.ui.showToast('Yo upgrade pehla soon pooro ho chukyo hai!');
      return;
    }
    if (this.save.stats.money < calc.cost) {
      this.ui.showToast('Upgrade khaatar paisa kam hai sa!');
      return;
    }
    this.save.stats.money -= calc.cost;
    shop.dailyExpenses += calc.cost;
    shop.dailyLedger.maintenanceCost += calc.cost;
    if (key === 'cleanliness') {
      shop.upgrades.cleanliness = 100;
    } else {
      shop.upgrades[key] = Math.min(3, shop.upgrades[key] + 1);
    }
    this.save.stats.reputation = Math.min(100, this.save.stats.reputation + 4);
    this.save.stats.xp += 50;
    const vis = this.world.shopVisuals.get(shop.id);
    if (vis) refreshShopVisuals(shop, vis);
    this.camCtrl.startCinematicShot(
      new THREE.Vector3(shop.x + Math.sin(shop.rotY) * 8.5, 3.6, shop.z + Math.cos(shop.rotY) * 8.5),
      new THREE.Vector3(shop.x, 1.5, shop.z),
      1.7
    );
    this.audio.playSfx('success', 0.6);
    this.bus.emit('upgrade_bought', { shopId, key });
    this.ui.showToast('Dukaan ro upgrade pooro ho gayo!');
    this.persistSave(false);
  }

  private handleToggleStaff(shopId: string, empId: string): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    const emp = shop?.staff.find((e) => e.id === empId);
    if (!emp) return;
    emp.hired = !emp.hired;
    this.audio.playSfx('click');
    this.ui.showToast(emp.hired ? `${emp.name} kaam par laag gayo.` : `${emp.name} ne chhutti de di.`);
  }

  private handleUpdatePrice(shopId: string, snackId: SnackId, price: number): void {
    const shop = this.save.shops.find((s) => s.id === shopId);
    if (!shop) return;
    shop.prices[snackId] = sanitizeSnackPrice(price, shop.prices[snackId]);
    this.audio.playSfx('click');
  }

  private handleBuyHouse(houseId: string): void {
    const house = this.save.houses.find((h) => h.id === houseId);
    if (!house || house.owned) return;
    if (this.save.stats.money < house.price) {
      this.ui.showToast(`Ghar kharidan khaatar ₹${(house.price - this.save.stats.money).toLocaleString('en-IN')} aur chaahije.`);
      return;
    }
    this.save.stats.money -= house.price;
    house.owned = true;
    this.save.stats.reputation = Math.min(100, this.save.stats.reputation + 8);
    this.save.stats.mood = Math.min(100, this.save.stats.mood + 15);
    this.save.stats.xp += 150;
    this.camCtrl.startCinematicShot(
      new THREE.Vector3(house.x + 2, 4.5, house.z - 11),
      new THREE.Vector3(house.x, 2, house.z),
      2.2
    );
    this.audio.playSfx('success', 0.7);
    this.speak('player_good_day', 'high');
    this.bus.emit('house_bought', { houseId });
    this.ui.showToast(`Badhai ho! "${house.name}" ab thaaro ghar hai!`);
    this.persistSave(false);
  }

  private handleSleep(): void {
    const fade = document.getElementById('sleep-fade')!;
    fade.classList.add('active');
    setTimeout(() => {
      this.processEndOfDayAccounting();
      this.save.day += 1;
      this.save.timeOfDayMinutes = 450; // 07:30 AM
      this.save.stats.energy = 100;
      this.save.stats.health = Math.min(100, this.save.stats.health + 15);
      this.save.stats.thirst = 90;
      this.save.stats.mood = Math.min(100, this.save.stats.mood + 12);
      this.save.stats.hunger = Math.max(20, this.save.stats.hunger - 20);
      resetDailyJobQuest(this.save.questState);
      void this.persistSave(false);
      fade.classList.remove('active');
      this.ui.showToast(`Nayo Savero — Din ${this.save.day} Shuru!`);
    }, 900);
  }

  private processEndOfDayAccounting(): void {
    // Allow new shift on new day
    if (this.save.job.employed) {
      this.save.job.shiftActive = false;
      this.save.job.phase = 'not_started';
      this.save.job.morningCleaned = false;
      this.save.job.morningStockChecked = false;
      this.save.job.closingCleaned = false;
      this.save.job.shiftOrdersDone = 0;
    }

    let totalDeductions = 0;
    for (const s of this.save.shops) {
      if (s.owned) {
        let wages = 0;
        for (const st of s.staff) {
          if (st.hired) wages += st.dailyWage;
        }
        const fixedCosts = s.rentPerDay + s.electricityPerDay + wages;
        totalDeductions += fixedCosts;
      }
      this.citySim.clearCustomersForShop(s.id, this.world.shopVisuals.get(s.id));
    }

    this.economy.recordDailySnapshot(this.save, totalDeductions);
    for (const s of this.save.shops) {
      if (s.owned || s.isJobStall) {
        s.dailyLedger = createEmptyLedger();
        s.dailyRevenue = 0;
        s.dailyExpenses = 0;
      }
    }

    if (totalDeductions > 0) {
      this.save.stats.money = Math.max(0, this.save.stats.money - totalDeductions);
      this.ui.showToast(`Dukaan kirayo, bijli aur karigar pagaar kati: ₹${totalDeductions}`);
    }
    for (const c of this.save.competitors) {
      c.dailyRevenue = 0;
    }
  }

  private handleCustomizePlayer(shirtColor: string, hasTurban: boolean, turbanColor: string): void {
    this.save.stats.shirtColor = shirtColor;
    this.save.stats.hasTurban = hasTurban;
    this.save.stats.turbanColor = turbanColor;
    applyCharacterAppearance(this.playerChar, shirtColor, hasTurban, turbanColor);
    this.ui.showToast('Nayo pehnava ghano phabai sa!');
  }

  private handleBuyVehicle(vehicleId: string): void {
    const inst = this.world.vehicleInstances.get(vehicleId);
    if (!inst || inst.data.owned) return;
    if (this.save.stats.money < inst.data.price) {
      this.ui.showToast(`Vahan khaatar ₹${(inst.data.price - this.save.stats.money).toLocaleString('en-IN')} aur chaahije.`);
      return;
    }
    this.save.stats.money -= inst.data.price;
    inst.data.owned = true;
    this.audio.playSfx('success', 0.65);
    this.bus.emit('vehicle_bought', { vehicleId });
    this.ui.showToast(`${inst.data.name} kharid liyo! Ab [E] daba ke chalaao.`);
    this.persistSave(false);
  }

  private handleTestDriveVehicle(vehicleId: string): void {
    const inst = this.world.vehicleInstances.get(vehicleId);
    if (!inst) return;
    if (inst.data.fuel <= 0.1) inst.data.fuel = 15;
    this.enterVehicle(inst);
    this.ui.showToast(`${inst.data.name} Test Drive shuru! [E] se utaro ya bazaar mein kharido.`);
  }

  private handleRefuelVehicle(vehicleId: string): void {
    const inst = this.world.vehicleInstances.get(vehicleId);
    if (!inst) return;
    if (inst.data.fuel >= 99) {
      this.ui.showToast('Tanki pehla soon poori bhari hai!');
      return;
    }
    if (this.save.stats.money < REFUEL_COST) {
      this.ui.showToast(`Petrol khaatar ₹${REFUEL_COST} chaahije.`);
      return;
    }
    this.save.stats.money -= REFUEL_COST;
    inst.data.fuel = 100;
    this.audio.playSfx('cash', 0.45);
    this.ui.showToast('Tanki full ho gi!');
  }

  private handleRepairVehicle(vehicleId: string): void {
    const inst = this.world.vehicleInstances.get(vehicleId);
    if (!inst) return;
    if ((inst.data.health ?? 100) >= 98) {
      this.ui.showToast('Gaadi bilkul fit hai!');
      return;
    }
    const REPAIR_COST = 250;
    if (this.save.stats.money < REPAIR_COST) {
      this.ui.showToast(`Repair khaatar ₹${REPAIR_COST} chaahije.`);
      return;
    }
    this.save.stats.money -= REPAIR_COST;
    inst.data.health = 100;
    this.audio.playSfx('cash', 0.5);
    this.ui.showToast(`${inst.data.name} mistri ne repair kar di!`);
    this.persistSave(false);
  }

  private checkChapterProgress(): void {
    const newLevel = 1 + Math.floor(this.save.stats.xp / 100);
    if (newLevel > this.save.stats.level) {
      this.save.stats.level = newLevel;
      this.save.stats.diamonds = (this.save.stats.diamonds ?? 0) + 3;
      this.audio.playSfx('success', 0.6);
      this.ui.showToast(`Badhai! Ab Level ${newLevel} par pahunch gya! (+3 Gems)`);
    }

    const ownedShops = this.save.shops.filter((s) => s.owned);
    const ownedHouses = this.save.houses.filter((h) => h.owned);
    let ch = this.save.chapterIndex;

    if (ch === 0 && this.save.job.employed) ch = 1;
    if (ch === 1 && this.save.job.daysWorked >= 1) ch = 2;
    if (ch === 2 && this.save.stats.money >= 5000) ch = 3;
    if (ch === 3 && ownedShops.length >= 1) ch = 4;
    if (ch === 4 && ownedShops.some((s) => s.totalRevenue > 0)) ch = 5;
    if (ch === 5 && ownedShops.some((s) => s.upgrades.equipmentLevel > 1 || s.upgrades.interiorLevel > 1)) ch = 6;
    if (ch === 6 && this.save.stats.reputation >= 25) ch = 7;
    if (ch === 7 && ownedShops.length >= 2) ch = 8;
    if (ch === 8 && ownedHouses.length >= 1) ch = 9;

    if (ch > this.save.chapterIndex) {
      this.save.chapterIndex = ch;
      this.save.stats.diamonds = (this.save.stats.diamonds ?? 0) + 2;
      this.audio.playSfx('success', 0.7);
      this.ui.showToast(`Nayo Adhyay: ${CHAPTERS[ch].title} (+2 Gems)`);
      if (ch === 3) {
        const firstShop = this.save.shops.find((s) => s.id === 'shop_kachori_1')!;
        this.save.navTarget = { label: firstShop.name, x: firstShop.x, z: firstShop.z };
      }
    }
  }

  private syncSaveObject(): SaveState {
    this.save.playerPos = {
      x: Math.round(this.playerPos.x * 100) / 100,
      y: Math.round(this.playerPos.y * 100) / 100,
      z: Math.round(this.playerPos.z * 100) / 100,
      rotY: this.playerChar.root.rotation.y,
    };
    return this.save;
  }

  private persistSave(showBadge: boolean): Promise<void> {
    return saveGameState(this.syncSaveObject()).then(() => {
      if (showBadge) this.ui.showSaveIndicator();
    });
  }

  private updateWindowGameState(): void {
    const ownedShops = this.save.shops.filter((s) => s.owned).length;
    const ownedHouses = this.save.houses.filter((h) => h.owned).length;
    const activeOrdersCount = this.activeShopCache
      ? this.citySim.getActiveOrdersForShop(this.activeShopCache.id).length
      : 0;
    const activeQ = this.quests.getActiveQuest();
    const curStep = this.quests.getCurrentStep(activeQ);
    if (window.game) {
      window.game.state = {
        screen: this.screen === 'intro' ? 'playing' : this.screen,
        score: this.save.stats.money,
        lives: Math.round(this.save.stats.health),
        money: this.save.stats.money,
        bankMoney: this.save.stats.bankMoney,
        day: this.save.day,
        chapter: this.save.chapterIndex + 1,
        ownedShops,
        ownedHouses,
        inVehicle: Boolean(this.activeVehicle),
        cameraMode: this.save.cameraMode,
        shiftPhase: this.save.job.phase,
        shiftOrdersDone: this.save.job.shiftOrdersDone,
        activeOrdersCount,
        activeQuestId: activeQ.id,
        activeQuestStep: curStep?.id ?? '',
        fps: this.perfMon.fps,
        carriedSummary: this.ui.formatCarriedLabel(this.carried),
        player: {
          x: Math.round(this.playerPos.x * 100) / 100,
          y: Math.round(this.playerPos.y * 100) / 100,
          z: Math.round(this.playerPos.z * 100) / 100,
        },
        junagarhZones: this.world?.junagarh?.getStreamStats?.().activeZones ?? [],
        junagarhNpcs: this.world?.junagarh?.getStreamStats?.().npcCount ?? 0,
        renderBackend: this.hwProfile?.gpuRenderer ?? this.webgpuProbe.adapterInfo,
        visibleGisChunks:
          this.world?.bikanerGis?.chunks.filter((c) => c.group.visible).map((c) => c.id) ?? [],
      };
    }
  }

  private registerWindowGame(): void {
    window.game = {
      state: {
        screen: 'title',
        score: 0,
        lives: 100,
        money: 0,
        bankMoney: 0,
        day: 1,
        chapter: 1,
        ownedShops: 0,
        ownedHouses: 0,
        inVehicle: false,
        cameraMode: 'third',
        shiftPhase: 'not_started',
        shiftOrdersDone: 0,
        activeOrdersCount: 0,
        activeQuestId: 'q_daily_job',
        activeQuestStep: 's_arrive',
        fps: 60,
        carriedSummary: 'Haath Khaali',
        player: { x: this.playerPos.x, y: 0, z: this.playerPos.z },
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds / 0.016));
        for (let i = 0; i < steps; i++) {
          this.step(0.016);
        }
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      teleport: (x: number, z: number, y = 0) => {
        this.playerPos.set(x, y, z);
        this.physics.teleportPlayer(x, y, z);
        this.playerChar.root.position.copy(this.playerPos);
        const nowS = performance.now() * 0.001;
        this.world?.junagarh?.update(0.25, nowS, this.playerPos, this.save.timeOfDayMinutes);
        this.world?.bikanerGis?.update(
          0.25,
          nowS,
          this.playerPos,
          this.env.getSunDir(),
          this.env.getSkyTopColor(),
          this.env.getSkyHorizonColor(),
          this.env.getSunColor(),
          this.save.weather === 'rain' || this.save.weather === 'thunderstorm',
          this.save.weather === 'dusty',
          this.save.graphicsSettings.effects && this.save.graphicsSettings.preset !== 'low',
          this.save.graphicsSettings.viewDistance
        );
        this.updateWindowGameState();
      },
      toggleCamera: () => this.toggleCamera(),
    };
  }
}

const game = new BikaneriDhandhaGame();
void game.boot();
