import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { UserUiPreferencesService } from '../identity/user-ui-preferences.service';
import { normalizeStyleVariant, type StyleVariantId } from './style-variant.constants';
import {
  readGuestStyleVariant,
  readStyleVariantForUser,
  writeGuestStyleVariant,
  writeUserStyleVariant,
} from './user-style-storage';

@Injectable({ providedIn: 'root' })
export class StyleVariantService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly preferencesApi = inject(UserUiPreferencesService);
  private readonly variantSignal = signal<StyleVariantId>('default');
  private activeUserPublicId: string | null = null;

  readonly variant = this.variantSignal.asReadonly();

  /** Applies guest or last-known variant before auth hydrates. */
  applyStored(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const guest = readGuestStyleVariant();
    this.setVariant(guest ?? 'default', { persist: false, syncServer: false });
  }

  /**
   * Called after login / `loadCurrentUser`.
   * Local preference wins; otherwise server value; otherwise default.
   */
  applyForUser(userPublicId: string, serverVariant?: string | null): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.activeUserPublicId = userPublicId.trim() || null;
    const local = readStyleVariantForUser(this.activeUserPublicId);
    if (local) {
      this.setVariant(local, { persist: false, syncServer: false });
      return;
    }
    const fromServer = serverVariant ? normalizeStyleVariant(serverVariant) : null;
    if (fromServer && fromServer !== 'default') {
      this.setVariant(fromServer, { persist: true, syncServer: false });
      return;
    }
    this.setVariant('default', { persist: false, syncServer: false });
  }

  setVariant(
    next: StyleVariantId,
    options: { persist?: boolean; syncServer?: boolean } = { persist: true, syncServer: true },
  ): void {
    this.variantSignal.set(next);
    this.applyDom(next);
    if (options.persist !== false && isPlatformBrowser(this.platformId)) {
      const userId = this.activeUserPublicId;
      if (userId) {
        writeUserStyleVariant(userId, next);
      } else {
        writeGuestStyleVariant(next);
      }
    }
    if (options.syncServer !== false && this.activeUserPublicId) {
      this.preferencesApi.syncStyleVariant(next).subscribe();
    }
  }

  private applyDom(id: StyleVariantId): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    document.documentElement.setAttribute('data-style', id);
  }
}
