import { Injectable, signal } from '@angular/core';
import { msToMinuteRoundedHours } from './timesheet-hours.util';

const STORAGE_KEY = 'eagle.timesheet.timer';

export interface TimesheetTimerState {
  startedAt: number;
  taskPublicId: string;
  projectPublicId: string;
  employeePublicId: string;
  taskLabel: string;
}

@Injectable({ providedIn: 'root' })
export class TimesheetTimerService {
  readonly active = signal<TimesheetTimerState | null>(null);
  readonly elapsedSeconds = signal(0);

  private tickHandle: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.restore();
  }

  isRunning(): boolean {
    return this.active() !== null;
  }

  start(state: Omit<TimesheetTimerState, 'startedAt'>): void {
    const next: TimesheetTimerState = { ...state, startedAt: Date.now() };
    this.active.set(next);
    this.persist(next);
    this.startTick();
  }

  stop(): number {
    const current = this.active();
    if (!current) {
      return 0;
    }
    const elapsedMs = Date.now() - current.startedAt;
    this.clear();
    return this.msToHours(elapsedMs);
  }

  cancel(): void {
    this.clear();
  }

  msToHours(ms: number): number {
    return msToMinuteRoundedHours(ms);
  }

  formatElapsed(totalSeconds: number): string {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  }

  private restore(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as TimesheetTimerState;
      if (
        parsed?.startedAt &&
        parsed.taskPublicId &&
        parsed.projectPublicId &&
        parsed.employeePublicId
      ) {
        this.active.set(parsed);
        this.startTick();
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  private persist(state: TimesheetTimerState): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  private clearStorage(): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  private clear(): void {
    this.active.set(null);
    this.elapsedSeconds.set(0);
    this.clearStorage();
    this.stopTick();
  }

  private startTick(): void {
    this.stopTick();
    this.syncElapsed();
    this.tickHandle = setInterval(() => this.syncElapsed(), 1000);
  }

  private stopTick(): void {
    if (this.tickHandle !== null) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  private syncElapsed(): void {
    const current = this.active();
    if (!current) {
      this.elapsedSeconds.set(0);
      return;
    }
    this.elapsedSeconds.set(Math.floor((Date.now() - current.startedAt) / 1000));
  }
}
