import { Injectable, inject, NgZone, signal } from '@angular/core';
import { DEFAULT_TRANSIENT_MESSAGE_MS } from './transient-message.util';

export interface ToastMessage {
  id: number;
  title: string;
  body?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly zone = inject(NgZone);
  private seq = 0;
  readonly active = signal<ToastMessage | null>(null);
  private dismissTimer?: ReturnType<typeof setTimeout>;

  show(title: string, body?: string, durationMs = DEFAULT_TRANSIENT_MESSAGE_MS): void {
    if (this.dismissTimer) {
      clearTimeout(this.dismissTimer);
    }
    const id = ++this.seq;
    this.active.set({ id, title, body });
    this.dismissTimer = setTimeout(() => {
      this.zone.run(() => this.dismiss(id));
    }, durationMs);
  }

  dismiss(id?: number): void {
    const cur = this.active();
    if (cur && (id === undefined || cur.id === id)) {
      this.active.set(null);
    }
    if (this.dismissTimer) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = undefined;
    }
  }
}
