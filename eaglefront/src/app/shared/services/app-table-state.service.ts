import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import type { AppTablePersistedState } from '../components/data/app-table/app-table.types';

const KEY_PREFIX = 'eagle.app-table.';

@Injectable({ providedIn: 'root' })
export class AppTableStateService {
  private readonly platformId = inject(PLATFORM_ID);

  load(stateKey: string): AppTablePersistedState | null {
    if (!this.canUseStorage() || !stateKey.trim()) {
      return null;
    }

    try {
      const raw = localStorage.getItem(this.storageKey(stateKey));
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as AppTablePersistedState;
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  save(stateKey: string, partial: Partial<AppTablePersistedState>): void {
    if (!this.canUseStorage() || !stateKey.trim()) {
      return;
    }

    const current = this.load(stateKey) ?? {};
    const next: AppTablePersistedState = { ...current, ...partial };
    try {
      localStorage.setItem(this.storageKey(stateKey), JSON.stringify(next));
    } catch {
      // Quota / private mode — ignore.
    }
  }

  clear(stateKey: string): void {
    if (!this.canUseStorage() || !stateKey.trim()) {
      return;
    }

    try {
      localStorage.removeItem(this.storageKey(stateKey));
    } catch {
      // ignore
    }
  }

  private storageKey(stateKey: string): string {
    return `${KEY_PREFIX}${stateKey.trim()}`;
  }

  private canUseStorage(): boolean {
    return isPlatformBrowser(this.platformId);
  }
}
