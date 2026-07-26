import { Injectable, NgZone, inject } from '@angular/core';

const VOLUME = 0.88;

@Injectable({ providedIn: 'root' })
export class ChatSoundService {
  private readonly zone = inject(NgZone);
  private ctx: AudioContext | null = null;
  private unlocked = false;

  constructor() {
    if (typeof document === 'undefined') {
      return;
    }
    const unlock = (): void => {
      void this.warmUp();
    };
    for (const eventName of ['pointerdown', 'touchstart', 'keydown', 'click'] as const) {
      document.addEventListener(eventName, unlock, { passive: true, capture: true });
    }
  }

  warmUp(): void {
    if (typeof window === 'undefined') {
      return;
    }
    this.zone.runOutsideAngular(() => {
      void this.unlockContext();
    });
  }

  play(): void {
    if (typeof window === 'undefined') {
      return;
    }
    this.zone.runOutsideAngular(() => {
      void this.playTone();
    });
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    return this.ctx;
  }

  private async unlockContext(): Promise<void> {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (!this.unlocked) {
        const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(0);
        source.stop(0);
        this.unlocked = true;
      }
    } catch {
      // Browser blocked audio.
    }
  }

  private async playTone(): Promise<void> {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.value = VOLUME;
      master.connect(ctx.destination);

      const tones = [
        { freq: 523.25, start: 0, duration: 0.14 },
        { freq: 659.25, start: 0.1, duration: 0.16 },
      ];

      for (const tone of tones) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = tone.freq;
        osc.connect(env);
        env.connect(master);

        const start = now + tone.start;
        env.gain.setValueAtTime(0, start);
        env.gain.linearRampToValueAtTime(1, start + 0.01);
        env.gain.exponentialRampToValueAtTime(0.001, start + tone.duration);
        osc.start(start);
        osc.stop(start + tone.duration + 0.03);
      }
    } catch {
      // Ignore playback errors.
    }
  }
}
