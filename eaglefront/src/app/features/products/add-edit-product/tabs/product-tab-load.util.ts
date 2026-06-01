import { effect, untracked } from '@angular/core';

/** Loads tab data when `productPublicId` is available (on mount / route change). */
export function bindProductTabLoad(productPublicId: () => string, load: () => void): void {
  effect(() => {
    const id = productPublicId();
    if (id) {
      untracked(() => load());
    }
  });
}
