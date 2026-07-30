import { DestroyRef, inject, NgZone, signal, type WritableSignal } from '@angular/core';
import { ToastService } from './toast.service';

/** Default auto-dismiss duration for transient success / status messages (ms). */
export const DEFAULT_TRANSIENT_MESSAGE_MS = 4000;

function bindToastOnSet(
  sig: WritableSignal<string | null>,
  show: (message: string) => void,
  zone: NgZone,
): void {
  const originalSet = sig.set.bind(sig);
  const originalUpdate = sig.update.bind(sig);

  sig.set = (value: string | null) => {
    originalSet(value);
    if (value != null && value !== '') {
      zone.run(() => show(value));
    }
  };

  sig.update = (updateFn) => {
    originalUpdate(updateFn);
    const value = sig();
    if (value != null && value !== '') {
      zone.run(() => show(value));
    }
  };
}

/** Signal for errors: shows toast and keeps value for template control flow. */
export function createToastErrorSignal(
  destroyRef = inject(DestroyRef),
): WritableSignal<string | null> {
  const toast = inject(ToastService);
  const zone = inject(NgZone);
  const sig = signal<string | null>(null);
  bindToastOnSet(sig, (msg) => toast.error(msg), zone);
  return sig;
}

/** Signal for success: shows toast and auto-clears after default duration. */
export function createToastSuccessSignal(
  destroyRef = inject(DestroyRef),
  durationMs = DEFAULT_TRANSIENT_MESSAGE_MS,
): WritableSignal<string | null> {
  const toast = inject(ToastService);
  const zone = inject(NgZone);
  const sig = signal<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const originalSet = sig.set.bind(sig);
  sig.set = (value: string | null) => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
    originalSet(value);
    if (value != null && value !== '') {
      zone.run(() => toast.success(value));
      timer = setTimeout(() => {
        zone.run(() => {
          if (sig() === value) {
            originalSet(null);
          }
        });
        timer = undefined;
      }, durationMs);
    }
  };

  destroyRef.onDestroy(() => {
    if (timer) clearTimeout(timer);
  });
  return sig;
}

/** @deprecated Use createToastSuccessSignal — kept for gradual migration. */
export function createTransientMessageSignal(
  destroyRef = inject(DestroyRef),
  durationMs = DEFAULT_TRANSIENT_MESSAGE_MS,
): WritableSignal<string | null> {
  return createToastSuccessSignal(destroyRef, durationMs);
}

export function bindTransientAutoDismiss(
  sig: WritableSignal<string | null>,
  destroyRef: DestroyRef,
  durationMs = DEFAULT_TRANSIENT_MESSAGE_MS,
  zone?: NgZone,
): void {
  const ngZone = zone ?? inject(NgZone);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clearTimer = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const originalSet = sig.set.bind(sig);
  const originalUpdate = sig.update.bind(sig);

  const scheduleClear = (value: string): void => {
    timer = setTimeout(() => {
      ngZone.run(() => {
        if (sig() === value) {
          originalSet(null);
        }
      });
      timer = undefined;
    }, durationMs);
  };

  sig.set = (value: string | null) => {
    clearTimer();
    originalSet(value);
    if (value != null && value !== '') {
      scheduleClear(value);
    }
  };

  sig.update = (updateFn) => {
    clearTimer();
    originalUpdate(updateFn);
    const value = sig();
    if (value != null && value !== '') {
      scheduleClear(value);
    }
  };

  destroyRef.onDestroy(clearTimer);
}
