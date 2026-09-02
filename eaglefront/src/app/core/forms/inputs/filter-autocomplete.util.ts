import type { WritableSignal } from '@angular/core';

/** Defer closing so mousedown on a suggestion item can run before the list is removed. */
export function scheduleCloseFilterAutocomplete(open: WritableSignal<boolean>): void {
  setTimeout(() => open.set(false), 150);
}
