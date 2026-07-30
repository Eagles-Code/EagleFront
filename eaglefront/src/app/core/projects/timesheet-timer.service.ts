import { Injectable, signal } from '@angular/core';
import { clockTimesToRoundedHours, formatClockTime, msToMinuteRoundedHours, parseClockTime } from './timesheet-hours.util';

const STORAGE_KEY = 'eagle.timesheet.timer';
const REVIEW_STORAGE_KEY = 'eagle.timesheet.timer.review';

export interface TimesheetTimerState {
  startedAt: number;
  taskPublicId: string;
  projectPublicId: string;
  employeePublicId: string;
  taskLabel: string;
}

export interface TimesheetTimerSession extends TimesheetTimerState {
  endedAt: number;
}

export interface TimesheetTimerReview {
  taskPublicId: string;
  projectPublicId: string;
  employeePublicId: string;
  taskLabel: string;
  workDate: string;
  startTime: string;
  endTime: string;
  savedEntryPublicId: string | null;
  lastSavedHours: number | null;
}

@Injectable({ providedIn: 'root' })
export class TimesheetTimerService {
  readonly active = signal<TimesheetTimerState | null>(null);
  readonly pendingReview = signal<TimesheetTimerReview | null>(null);
  readonly elapsedSeconds = signal(0);

  private tickHandle: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.restore();
  }

  isRunning(): boolean {
    return this.active() !== null;
  }

  start(state: Omit<TimesheetTimerState, 'startedAt'>): void {
    this.setReview(null);
    const next: TimesheetTimerState = { ...state, startedAt: Date.now() };
    this.active.set(next);
    this.persist(next);
    this.startTick();
  }

  stop(): TimesheetTimerReview | null {
    const current = this.active();
    if (!current) {
      return null;
    }
    const endedAt = Date.now();
    const review: TimesheetTimerReview = {
      taskPublicId: current.taskPublicId,
      projectPublicId: current.projectPublicId,
      employeePublicId: current.employeePublicId,
      taskLabel: current.taskLabel,
      workDate: this.formatLocalDate(new Date()),
      startTime: formatClockTime(new Date(current.startedAt)),
      endTime: formatClockTime(new Date(endedAt)),
      savedEntryPublicId: null,
      lastSavedHours: null,
    };
    this.setReview(review);
    this.clear();
    return review;
  }

  updateActiveStartTime(value: string): void {
    const current = this.active();
    if (!current) {
      return;
    }
    const minutes = parseClockTime(value);
    if (minutes === null) {
      return;
    }
    const started = new Date(current.startedAt);
    started.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    const next: TimesheetTimerState = { ...current, startedAt: started.getTime() };
    this.active.set(next);
    this.persist(next);
    this.syncElapsed();
  }

  activeStartTime(): string {
    const current = this.active();
    if (!current) {
      return '';
    }
    return formatClockTime(new Date(current.startedAt));
  }

  updateReviewStart(value: string): void {
    const review = this.pendingReview();
    if (!review) {
      return;
    }
    this.setReview({ ...review, startTime: value });
  }

  updateReviewEnd(value: string): void {
    const review = this.pendingReview();
    if (!review) {
      return;
    }
    this.setReview({ ...review, endTime: value });
  }

  markReviewSaved(entryPublicId: string, hours: number): void {
    const review = this.pendingReview();
    if (!review) {
      return;
    }
    this.setReview({
      ...review,
      savedEntryPublicId: entryPublicId,
      lastSavedHours: hours,
    });
  }

  isReviewSaved(): boolean {
    return this.pendingReview()?.savedEntryPublicId != null;
  }

  reviewHours(): number {
    const review = this.pendingReview();
    if (!review) {
      return 0;
    }
    return clockTimesToRoundedHours(review.startTime, review.endTime);
  }

  clearReview(): void {
    this.setReview(null);
  }

  elapsedHoursFromSession(session: TimesheetTimerSession): number {
    return this.msToHours(session.endedAt - session.startedAt);
  }

  cancel(): void {
    this.clear();
    this.clearReview();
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
      const reviewRaw = localStorage.getItem(REVIEW_STORAGE_KEY);
      if (reviewRaw) {
        const parsedReview = JSON.parse(reviewRaw) as TimesheetTimerReview;
        if (parsedReview?.taskPublicId && parsedReview.startTime && parsedReview.endTime) {
          this.pendingReview.set({
            ...parsedReview,
            workDate: parsedReview.workDate ?? this.formatLocalDate(new Date()),
            savedEntryPublicId: parsedReview.savedEntryPublicId ?? null,
            lastSavedHours: parsedReview.lastSavedHours ?? null,
          });
        }
      }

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
      localStorage.removeItem(REVIEW_STORAGE_KEY);
    }
  }

  private setReview(review: TimesheetTimerReview | null): void {
    this.pendingReview.set(review);
    if (typeof localStorage === 'undefined') {
      return;
    }
    if (review) {
      localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(review));
    } else {
      localStorage.removeItem(REVIEW_STORAGE_KEY);
    }
  }

  private formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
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
