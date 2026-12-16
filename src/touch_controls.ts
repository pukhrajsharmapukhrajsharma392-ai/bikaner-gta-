export type TouchControlMode = 'none' | 'play' | 'drive';

export interface TouchInputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  jumpRequested: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  throttle: boolean;
  brake: boolean;
  handbrake: boolean;
}

export interface TouchControlCallbacks {
  onInteract: () => void;
  onJump: () => void;
  onDrop: () => void;
  onCamera: () => void;
  onMap: () => void;
  onHorn: () => void;
  onExitVehicle: () => void;
  onPunch?: () => void;
  onCrouch?: () => void;
  onEnterNearestVehicle?: () => void;
}

/**
 * Native browser touch controls (virtual joystick, driving pedals, action pads)
 * usable across iPhone Safari, Android Chrome, and touch devices without external APIs.
 */
export class NativeTouchController {
  private root: HTMLElement | null = null;
  private playGroup: HTMLElement | null = null;
  private driveGroup: HTMLElement | null = null;
  private joyZone: HTMLElement | null = null;
  private joyKnob: HTMLElement | null = null;
  private interactBtn: HTMLButtonElement | null = null;
  private sprintBtn: HTMLButtonElement | null = null;
  private dropBtn: HTMLButtonElement | null = null;

  private mode: TouchControlMode = 'none';
  private enabledForDevice = false;
  private deviceOverride: 'auto' | 'on' | 'off' = 'auto';
  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private lastInteractLabel: string | null = '__init__';
  private lastHasCarried: boolean | null = null;

  public readonly state: TouchInputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpRequested: false,
    steerLeft: false,
    steerRight: false,
    throttle: false,
    brake: false,
    handbrake: false,
  };

  constructor(private cb: TouchControlCallbacks) {
    this.detectTouchCapability();
    this.bindDom();
  }

  private detectTouchCapability(): void {
    if (typeof window === 'undefined') return;
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const hasTouch = 'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    this.enabledForDevice = coarse || hasTouch;

    // Also enable dynamically if the user ever touches the screen on a hybrid laptop
    window.addEventListener(
      'touchstart',
      () => {
        if (!this.enabledForDevice) {
          this.enabledForDevice = true;
          this.syncVisibility();
        }
      },
      { passive: true, once: true }
    );
  }

  private bindDom(): void {
    if (typeof document === 'undefined') return;
    this.root = document.getElementById('native-touch-controls');
    this.playGroup = document.getElementById('tc-play-group');
    this.driveGroup = document.getElementById('tc-drive-group');
    this.joyZone = document.getElementById('tc-joystick');
    this.joyKnob = document.getElementById('tc-joystick-knob');
    this.interactBtn = document.getElementById('tc-interact') as HTMLButtonElement | null;
    this.sprintBtn = document.getElementById('tc-sprint') as HTMLButtonElement | null;
    this.dropBtn = document.getElementById('tc-drop') as HTMLButtonElement | null;

    if (this.joyZone && this.joyKnob) {
      const updateStick = (clientX: number, clientY: number) => {
        const maxR = 42;
        const dx = clientX - this.joyCenterX;
        const dy = clientY - this.joyCenterY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxR);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        this.joyKnob!.style.transform = `translate3d(${kx}px, ${ky}px, 0)`;

        const norm = clamped / maxR;
        if (norm < 0.14) {
          this.state.moveX = 0;
          this.state.moveY = 0;
        } else {
          this.state.moveX = kx / maxR;
          // Screen Y down = negative forward
          this.state.moveY = -ky / maxR;
        }
      };

      const resetStick = () => {
        this.joyPointerId = null;
        this.state.moveX = 0;
        this.state.moveY = 0;
        this.joyKnob!.style.transform = 'translate3d(0px, 0px, 0)';
        this.joyZone!.classList.remove('active');
      };

      this.joyZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.joyPointerId !== null) return;
        this.joyPointerId = e.pointerId;
        try {
          this.joyZone!.setPointerCapture(e.pointerId);
        } catch {}
        const rect = this.joyZone!.getBoundingClientRect();
        this.joyCenterX = rect.left + rect.width * 0.5;
        this.joyCenterY = rect.top + rect.height * 0.5;
        this.joyZone!.classList.add('active');
        updateStick(e.clientX, e.clientY);
      });

      this.joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateStick(e.clientX, e.clientY);
      });

      const onUp = (e: PointerEvent) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        resetStick();
      };
      this.joyZone.addEventListener('pointerup', onUp);
      this.joyZone.addEventListener('pointercancel', onUp);
    }

    const bindHoldBtn = (id: string, setter: (down: boolean) => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      const pointers = new Set<number>();
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        pointers.add(e.pointerId);
        try {
          el.setPointerCapture(e.pointerId);
        } catch {}
        el.classList.add('pressed');
        setter(true);
      });
      const release = (e: PointerEvent) => {
        e.preventDefault();
        pointers.delete(e.pointerId);
        if (pointers.size === 0) {
          el.classList.remove('pressed');
          setter(false);
        }
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', (e) => {
        pointers.delete(e.pointerId);
        if (pointers.size === 0) {
          el.classList.remove('pressed');
          setter(false);
        }
      });
    };

    const bindTapBtn = (id: string, handler: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      let lastFiredAt = 0;
      const fire = () => {
        const now = performance.now();
        if (now - lastFiredAt < 280) return;
        lastFiredAt = now;
        handler();
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('pressed');
      });
      el.addEventListener('pointerup', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove('pressed');
        fire();
      });
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fire();
      });
      el.addEventListener('pointercancel', () => el.classList.remove('pressed'));
    };

    bindTapBtn('tc-interact', () => this.cb.onInteract());
    bindTapBtn('tc-punch', () => this.cb.onPunch?.());
    bindTapBtn('tc-vehicle', () => this.cb.onEnterNearestVehicle?.());
    bindTapBtn('tc-crouch', () => this.cb.onCrouch?.());
    bindTapBtn('tc-jump', () => {
      this.state.jumpRequested = true;
      this.cb.onJump();
    });
    bindTapBtn('tc-drop', () => this.cb.onDrop());

    if (this.sprintBtn) {
      let lastSprintAt = 0;
      const toggleSprint = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        const now = performance.now();
        if (now - lastSprintAt < 250) return;
        lastSprintAt = now;
        this.state.sprint = !this.state.sprint;
        this.sprintBtn!.classList.toggle('active-toggle', this.state.sprint);
      };
      this.sprintBtn.addEventListener('pointerdown', toggleSprint);
      this.sprintBtn.addEventListener('click', toggleSprint);
    }

    bindHoldBtn('tc-steer-left', (d) => (this.state.steerLeft = d));
    bindHoldBtn('tc-steer-right', (d) => (this.state.steerRight = d));
    bindHoldBtn('tc-gas', (d) => (this.state.throttle = d));
    bindHoldBtn('tc-brake', (d) => (this.state.brake = d));
    bindHoldBtn('tc-handbrake', (d) => (this.state.handbrake = d));
    bindTapBtn('tc-horn', () => this.cb.onHorn());
    bindTapBtn('tc-exit', () => this.cb.onExitVehicle());

    this.syncVisibility();
  }

  public setMode(next: TouchControlMode): void {
    this.mode = next;
    this.resetAllInputs();
    this.syncVisibility();
  }

  public resetAllInputs(): void {
    this.joyPointerId = null;
    this.state.moveX = 0;
    this.state.moveY = 0;
    this.state.jumpRequested = false;
    this.state.steerLeft = false;
    this.state.steerRight = false;
    this.state.throttle = false;
    this.state.brake = false;
    this.state.handbrake = false;
    if (this.mode !== 'play') {
      this.state.sprint = false;
      this.sprintBtn?.classList.remove('active-toggle');
    }
    if (this.joyKnob) {
      this.joyKnob.style.transform = 'translate3d(0px, 0px, 0)';
    }
    this.joyZone?.classList.remove('active');
    document.querySelectorAll('.tc-btn.pressed').forEach((el) => el.classList.remove('pressed'));
  }

  public updateContext(interactLabel: string | null, hasCarried: boolean): void {
    if (interactLabel !== this.lastInteractLabel && this.interactBtn) {
      this.lastInteractLabel = interactLabel;
      this.interactBtn.classList.toggle('ready', Boolean(interactLabel));
      const shortLbl = interactLabel
        ? interactLabel.replace(/^\[E\]\s*/i, '').slice(0, 14)
        : 'Kaam [E]';
      this.interactBtn.textContent = interactLabel ? `✓ ${shortLbl}` : 'Kaam [E]';
      this.interactBtn.style.display = 'inline-flex';
    }
    if (hasCarried !== this.lastHasCarried && this.dropBtn) {
      this.lastHasCarried = hasCarried;
      this.dropBtn.style.display = hasCarried ? 'inline-flex' : 'none';
    }
  }

  public setDeviceOverride(pref?: 'auto' | 'on' | 'off'): void {
    this.deviceOverride = pref ?? 'auto';
    this.syncVisibility();
  }

  private syncVisibility(): void {
    if (!this.root) return;
    const devActive =
      this.deviceOverride === 'on'
        ? true
        : this.deviceOverride === 'off'
        ? false
        : this.enabledForDevice;
    const active = devActive && this.mode !== 'none';
    this.root.style.display = active ? 'block' : 'none';
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('touch-ui-active', active);
    }
    if (!active) return;
    if (this.playGroup) this.playGroup.style.display = this.mode === 'play' ? 'block' : 'none';
    if (this.driveGroup) this.driveGroup.style.display = this.mode === 'drive' ? 'block' : 'none';
  }
}
