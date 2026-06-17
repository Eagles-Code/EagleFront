import { DestroyRef, inject, NgZone, signal, type WritableSignal } from '@angular/core';

/** Default auto-dismiss duration for transient success / status banners (ms). */
export const DEFAULT_TRANSIENT_MESSAGE_MS = 4000;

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

/** Writable signal that clears itself after {@link DEFAULT_TRANSIENT_MESSAGE_MS}. */
export function createTransientMessageSignal(
  destroyRef = inject(DestroyRef),
  durationMs = DEFAULT_TRANSIENT_MESSAGE_MS,
): WritableSignal<string | null> {
  const zone = inject(NgZone);
  const sig = signal<string | null>(null);
  bindTransientAutoDismiss(sig, destroyRef, durationMs, zone);
  return sig;
}
