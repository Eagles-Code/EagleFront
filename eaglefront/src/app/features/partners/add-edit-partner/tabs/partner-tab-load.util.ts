import { effect, untracked } from '@angular/core';

/** Loads tab data when `partnerPublicId` is available. */
export function bindPartnerTabLoad(partnerPublicId: () => string, load: () => void): void {
  effect(() => {
    const id = partnerPublicId();
    if (id) {
      untracked(() => load());
    }
  });
}
