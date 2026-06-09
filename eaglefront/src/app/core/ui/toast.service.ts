import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: number;
  title: string;
  body?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly active = signal<ToastMessage | null>(null);
  private dismissTimer?: ReturnType<typeof setTimeout>;

  show(title: string, body?: string, durationMs = 5000): void {
    if (this.dismissTimer) {
      clearTimeout(this.dismissTimer);
    }
    const id = ++this.seq;
    this.active.set({ id, title, body });
    this.dismissTimer = setTimeout(() => this.dismiss(id), durationMs);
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
