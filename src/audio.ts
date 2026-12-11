import { AudioSettings, VoiceProfile } from './types';

export type SfxId =
  | 'footstep'
  | 'fry'
  | 'cash'
  | 'bell'
  | 'horn'
  | 'click'
  | 'success'
  | 'pour'
  | 'clean'
  | 'chop'
  | 'pack'
  | 'burn'
  | 'door_open'
  | 'door_close'
  | 'quest_step'
  | 'quest_complete'
  | 'drink'
  | 'eat'
  | 'prop';

export type SurfaceKind = 'asphalt' | 'sandstone' | 'wood_tile' | 'desert_sand';

export interface SpeakOptions {
  profile: VoiceProfile;
  speaker: string;
  text: string;
  clip?: string;
  priority?: 'low' | 'normal' | 'high';
  cooldownMs?: number;
  durationSec?: number;
  onSubtitle?: (speaker: string, text: string, durationSec: number) => void;
}

const PROFILE_TTS_PARAMS: Record<VoiceProfile, { pitch: number; rate: number }> = {
  player: { pitch: 1.05, rate: 1.02 },
  owner: { pitch: 0.78, rate: 0.92 },
  cust_m: { pitch: 0.95, rate: 1.0 },
  cust_f: { pitch: 1.28, rate: 1.02 },
  cust_old: { pitch: 0.72, rate: 0.84 },
  cust_young: { pitch: 1.18, rate: 1.14 },
  competitor: { pitch: 0.85, rate: 1.04 },
  delivery: { pitch: 1.0, rate: 1.1 },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private bgm: HTMLAudioElement | null = null;
  private sfxBuffers = new Map<string, AudioBuffer>();
  private voBuffers = new Map<string, AudioBuffer>();
  private customAssetPack: Record<string, string> = {};
  private unlocked = false;

  public settings: AudioSettings = {
    muted: false,
    voiceVolume: 0.9,
    sfxVolume: 0.55,
    bgmVolume: 0.2,
  };

  private ambienceGain: GainNode | null = null;
  private activeVoSource: AudioBufferSourceNode | null = null;
  private activeVoElement: HTMLAudioElement | null = null;
  private activeVoPriority: 'low' | 'normal' | 'high' = 'low';
  private activeVoEndAt = 0;
  private lastProfileSpeakTime = new Map<VoiceProfile, number>();

  public get muted(): boolean {
    return this.settings.muted;
  }

  public applySettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (this.bgm) this.bgm.volume = this.settings.muted ? 0 : this.settings.bgmVolume;
    if (this.ambienceGain) this.ambienceGain.gain.value = this.settings.muted ? 0 : 0.04;
  }

  public registerVoiceAssetPack(map: Record<string, string>): void {
    Object.assign(this.customAssetPack, map);
    if (this.unlocked) {
      for (const url of Object.values(map)) {
        void this.preloadBuffer(this.voBuffers, url, url);
      }
    }
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (this.bgm && !this.settings.muted && this.bgm.paused) {
        void this.bgm.play().catch(() => {});
      }
      return;
    }
    this.unlocked = true;

    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.startAmbienceBed();
    } catch {
      this.ctx = null;
    }

    try {
      this.bgm = new Audio('assets/audio/bikaner_theme.mp3');
      this.bgm.loop = true;
      this.bgm.volume = this.settings.muted ? 0 : this.settings.bgmVolume;
      void this.bgm.play().catch(() => {});
    } catch {}

    const sfxFiles: Partial<Record<SfxId, string>> = {
      footstep: 'assets/audio/sfx_footstep.wav',
      fry: 'assets/audio/sfx_fry.wav',
      cash: 'assets/audio/sfx_cash.wav',
      bell: 'assets/audio/sfx_bell.wav',
      horn: 'assets/audio/sfx_horn.wav',
      click: 'assets/audio/sfx_click.wav',
      success: 'assets/audio/sfx_success.wav',
      pour: 'assets/audio/sfx_pour.wav',
      clean: 'assets/audio/sfx_clean.wav',
      chop: 'assets/audio/sfx_chop.wav',
      pack: 'assets/audio/sfx_pack.wav',
      burn: 'assets/audio/sfx_burn.wav',
    };
    for (const [k, url] of Object.entries(sfxFiles)) {
      void this.preloadBuffer(this.sfxBuffers, k, url);
    }

    // Preload all Marwari voice recordings for zero-latency playback
    const voUrls = [
      'assets/audio/vo_player_greet.mp3',
      'assets/audio/vo_player_confirm.mp3',
      'assets/audio/vo_player_serve.mp3',
      'assets/audio/vo_player_stock_low.mp3',
      'assets/audio/vo_player_good_day.mp3',
      'assets/audio/vo_player_take_order.mp3',
      'assets/audio/vo_player_owner_ask.mp3',
      'assets/audio/vo_player_burnt.mp3',
      'assets/audio/vo_player_salary_yay.mp3',
      'assets/audio/vo_employer_offer.mp3',
      'assets/audio/vo_owner_morning.mp3',
      'assets/audio/vo_owner_warn.mp3',
      'assets/audio/vo_owner_stock_ok.mp3',
      'assets/audio/vo_owner_salary.mp3',
      'assets/audio/vo_cust_m_order1.mp3',
      'assets/audio/vo_cust_m_order2.mp3',
      'assets/audio/vo_cust_m_happy.mp3',
      'assets/audio/vo_cust_m_unhappy.mp3',
      'assets/audio/vo_cust_m_impatient.mp3',
      'assets/audio/vo_cust_f_order1.mp3',
      'assets/audio/vo_cust_f_order2.mp3',
      'assets/audio/vo_cust_f_happy.mp3',
      'assets/audio/vo_cust_f_wrong.mp3',
      'assets/audio/vo_cust_old_order.mp3',
      'assets/audio/vo_cust_old_happy.mp3',
      'assets/audio/vo_cust_old_burnt.mp3',
      'assets/audio/vo_cust_young_order.mp3',
      'assets/audio/vo_cust_young_price.mp3',
      'assets/audio/vo_delivery_arrive.mp3',
      'assets/audio/vo_competitor_taunt.mp3',
      'assets/audio/vo_npc_greet.mp3',
      'assets/audio/vo_npc_ask.mp3',
      'assets/audio/vo_friend_praise.mp3',
      ...Object.values(this.customAssetPack),
    ];
    const priorityUrls = voUrls.slice(0, 10);
    const deferredUrls = voUrls.slice(10);
    for (const url of priorityUrls) {
      void this.preloadBuffer(this.voBuffers, url, url);
    }
    // Stagger secondary voice preloads in small batches so mobile connections are not saturated on startup
    for (let i = 0; i < deferredUrls.length; i += 6) {
      const batch = deferredUrls.slice(i, i + 6);
      setTimeout(() => {
        for (const url of batch) {
          void this.preloadBuffer(this.voBuffers, url, url);
        }
      }, 350 + (i / 6) * 450);
    }
  }

  private startAmbienceBed(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      ch[i] = last * 1.8;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.7;

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = this.settings.muted ? 0 : 0.04;

    src.connect(filter);
    filter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.ctx.destination);
    src.start();
  }

  private async preloadBuffer(target: Map<string, AudioBuffer>, key: string, url: string): Promise<void> {
    if (!this.ctx || target.has(key)) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      target.set(key, decoded);
    } catch {}
  }

  public toggleMute(): boolean {
    this.settings.muted = !this.settings.muted;
    this.applySettings(this.settings);
    if (this.settings.muted) {
      this.stopCurrentVoice();
    }
    return this.settings.muted;
  }

  public playSfx(id: SfxId, volume = 1.0): void {
    if (this.settings.muted || !this.ctx || !this.unlocked) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const buf = this.sfxBuffers.get(id);
    if (!buf) {
      this.playProceduralSfx(id, volume);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume * this.settings.sfxVolume));
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  public playFootstep(surface: SurfaceKind, volume = 0.35): void {
    if (this.settings.muted || !this.ctx || !this.unlocked) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    const rate =
      surface === 'wood_tile'
        ? 1.18
        : surface === 'sandstone'
        ? 1.04
        : surface === 'desert_sand'
        ? 0.72
        : 0.9;

    const buf = this.sfxBuffers.get('footstep');
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate + (Math.random() - 0.5) * 0.1;
      const filter = this.ctx.createBiquadFilter();
      filter.type = surface === 'desert_sand' ? 'lowpass' : 'bandpass';
      filter.frequency.value =
        surface === 'wood_tile' ? 1400 : surface === 'sandstone' ? 980 : surface === 'desert_sand' ? 420 : 680;
      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volume * this.settings.sfxVolume));
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    }
  }

  private playProceduralSfx(id: SfxId, volume: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = Math.max(0, Math.min(1, volume * this.settings.sfxVolume));

    const tone = (freq0: number, freq1: number, dur: number, type: OscillatorType, startOff = 0, gainMul = 0.25) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq0, t + startOff);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t + startOff + dur);
      g.gain.setValueAtTime(0.001, t + startOff);
      g.gain.linearRampToValueAtTime(vol * gainMul, t + startOff + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + startOff + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t + startOff);
      osc.stop(t + startOff + dur + 0.02);
    };

    if (id === 'door_open') {
      tone(190, 260, 0.18, 'triangle', 0, 0.22);
      tone(420, 320, 0.09, 'sine', 0.05, 0.12);
    } else if (id === 'door_close') {
      tone(220, 110, 0.14, 'triangle', 0, 0.28);
    } else if (id === 'quest_step') {
      tone(587, 784, 0.16, 'sine', 0, 0.2);
      tone(880, 880, 0.18, 'triangle', 0.08, 0.16);
    } else if (id === 'quest_complete') {
      tone(523, 523, 0.18, 'triangle', 0, 0.22);
      tone(659, 659, 0.18, 'triangle', 0.1, 0.22);
      tone(784, 1046, 0.36, 'sine', 0.2, 0.24);
    } else if (id === 'drink') {
      tone(340, 520, 0.12, 'sine', 0, 0.18);
      tone(420, 620, 0.12, 'sine', 0.11, 0.16);
    } else if (id === 'eat') {
      tone(260, 150, 0.08, 'square', 0, 0.12);
      tone(280, 140, 0.08, 'square', 0.1, 0.1);
    } else if (id === 'prop') {
      tone(155, 88, 0.12, 'triangle', 0, 0.28);
    }
  }

  private stopCurrentVoice(): void {
    try {
      this.activeVoSource?.stop();
    } catch {}
    this.activeVoSource = null;
    if (this.activeVoElement) {
      try {
        this.activeVoElement.pause();
      } catch {}
      this.activeVoElement = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {}
  }

  public speakDialogue(opts: SpeakOptions): boolean {
    const now = performance.now();
    const priority = opts.priority ?? 'normal';
    const cooldown = opts.cooldownMs ?? (priority === 'low' ? 3500 : 1200);
    const lastForProfile = this.lastProfileSpeakTime.get(opts.profile) ?? 0;

    if (priority === 'low' && now - lastForProfile < cooldown) {
      return false;
    }
    if (now < this.activeVoEndAt) {
      if (priority === 'low') return false;
      if (priority === 'normal' && this.activeVoPriority === 'high') return false;
    }

    this.lastProfileSpeakTime.set(opts.profile, now);
    const durSec = opts.durationSec ?? Math.max(2.8, Math.min(5.5, opts.text.length * 0.085));

    // Synchronized subtitle
    if (opts.onSubtitle) {
      opts.onSubtitle(opts.speaker, opts.text, durSec);
    }

    if (this.settings.muted || !this.unlocked) {
      return true;
    }

    this.stopCurrentVoice();
    this.activeVoPriority = priority;
    this.activeVoEndAt = now + durSec * 1000;

    const clipUrl = (opts.clip && this.customAssetPack[opts.clip]) || opts.clip;
    if (clipUrl) {
      const buf = this.voBuffers.get(clipUrl);
      if (buf && this.ctx) {
        if (this.ctx.state === 'suspended') void this.ctx.resume();
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const gain = this.ctx.createGain();
        gain.gain.value = this.settings.voiceVolume;
        src.connect(gain);
        gain.connect(this.ctx.destination);
        src.onended = () => {
          if (this.activeVoSource === src) {
            this.activeVoSource = null;
          }
        };
        this.activeVoSource = src;
        this.activeVoEndAt = now + buf.duration * 1000;
        src.start();
        return true;
      }

      // HTMLAudioElement fallback while buffer decodes
      try {
        const a = new Audio(clipUrl);
        a.volume = this.settings.voiceVolume;
        this.activeVoElement = a;
        void a.play().catch(() => this.speakFallbackTTS(opts.profile, opts.text));
        return true;
      } catch {}
    }

    // Secondary Web Speech API fallback (for dynamic lines without pre-recorded audio)
    this.speakFallbackTTS(opts.profile, opts.text);
    return true;
  }

  private speakFallbackTTS(profile: VoiceProfile, text: string): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const utt = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      const hiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
      if (hiVoice) utt.voice = hiVoice;
      utt.lang = 'hi-IN';
      const p = PROFILE_TTS_PARAMS[profile];
      utt.pitch = p.pitch;
      utt.rate = p.rate;
      utt.volume = this.settings.voiceVolume;
      synth.speak(utt);
    } catch {}
  }
}
