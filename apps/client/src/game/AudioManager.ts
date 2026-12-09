const AUDIO_SETTINGS_KEY = 'barf_pani_audio_settings';

export interface AudioSettings {
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  controlsOpacity: number;
}

class AudioManager {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = this.loadSettings();
  private ambientTimer: number | null = null;
  private listeners = new Set<(settings: AudioSettings) => void>();

  private loadSettings(): AudioSettings {
    try {
      const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioSettings>;
        return {
          sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : 0.7,
          musicVolume: typeof parsed.musicVolume === 'number' ? parsed.musicVolume : 0.35,
          muted: Boolean(parsed.muted),
          controlsOpacity:
            typeof parsed.controlsOpacity === 'number'
              ? Math.min(1, Math.max(0.2, parsed.controlsOpacity))
              : 0.7,
        };
      }
    } catch {
      // Ignore storage failures
    }
    return { sfxVolume: 0.7, musicVolume: 0.35, muted: false, controlsOpacity: 0.7 };
  }

  subscribe(listener: (settings: AudioSettings) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<AudioSettings>): AudioSettings {
    this.settings = {
      ...this.settings,
      ...patch,
    };
    localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(this.settings));
    const snapshot = this.getSettings();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
    return snapshot;
  }

  private ensureCtx(): AudioContext | null {
    if (this.settings.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.2,
    freqEnd?: number,
    isMusic = false,
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const vol = isMusic ? this.settings.musicVolume : this.settings.sfxVolume;
    if (vol <= 0.01) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak * vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playCountdownTick(isFinal = false): void {
    this.playTone(isFinal ? 880 : 520, isFinal ? 0.25 : 0.12, 'triangle', 0.22);
  }

  playFreeze(): void {
    this.playTone(960, 0.14, 'sawtooth', 0.18, 320);
    setTimeout(() => this.playTone(1320, 0.18, 'sine', 0.14, 620), 60);
  }

  playRescue(): void {
    this.playTone(440, 0.12, 'triangle', 0.18, 660);
    setTimeout(() => this.playTone(660, 0.18, 'triangle', 0.2, 990), 80);
  }

  playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.22, 'triangle', 0.22), idx * 95);
    });
  }

  playDefeat(): void {
    const notes = [440, 392, 349.23, 293.66];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.24, 'sawtooth', 0.14), idx * 120);
    });
  }

  startAmbientLoop(): void {
    this.stopAmbientLoop();
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0];
    let step = 0;
    this.ambientTimer = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0.02) return;
      const note = scale[step % scale.length];
      step += 1;
      this.playTone(note, 0.35, 'sine', 0.06, undefined, true);
    }, 900);
  }

  stopAmbientLoop(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }
}

export const audioManager = new AudioManager();
