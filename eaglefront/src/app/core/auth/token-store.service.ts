import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { STORAGE_ACCESS_TOKEN } from '../constants/api.constants';

const STORAGE_USER_SNAPSHOT = 'eagle.currentUser';

@Injectable({ providedIn: 'root' })
export class TokenStore {
  private readonly platformId = inject(PLATFORM_ID);

  getAccessToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    return localStorage.getItem(STORAGE_ACCESS_TOKEN);
  }

  setAccessToken(token: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    localStorage.setItem(STORAGE_ACCESS_TOKEN, token);
  }

  getUserSnapshotJson(): string | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    return localStorage.getItem(STORAGE_USER_SNAPSHOT);
  }

  setUserSnapshotJson(json: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    localStorage.setItem(STORAGE_USER_SNAPSHOT, json);
  }

  clearSession(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    localStorage.removeItem(STORAGE_ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_USER_SNAPSHOT);
    localStorage.removeItem('eagle.sessionMeta');
  }
}
