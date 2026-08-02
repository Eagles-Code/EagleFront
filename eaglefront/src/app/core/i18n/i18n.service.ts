import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { HotToastService } from '@ngxpert/hot-toast';
import { I18N_STORAGE_KEY } from './i18n.constants';
import { AR_MESSAGES, EN_MESSAGES } from './messages/ui.messages';
import { normalizeLocale, type LocaleId } from './locale.util';
import { interpolate, resolveMessage } from './resolve-message';

const TREES: Record<LocaleId, unknown> = {
  ar: AR_MESSAGES,
  en: EN_MESSAGES,
};

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly hotToast = inject(HotToastService, { optional: true });
  private readonly langSignal = signal<LocaleId>('ar');
  readonly lang = this.langSignal.asReadonly();

  /** True when the user explicitly chose a locale (stored in `localStorage`). */
  hasStoredLocalePreference(): boolean {
    if (!isPlatformBrowser(this.platformId)) {
      return false;
    }
    return localStorage.getItem(I18N_STORAGE_KEY) !== null;
  }

  /** Reads `localStorage` and applies locale + `dir` / `lang` on `<html>` (browser only). */
  applyStoredLocale(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.langSignal.set('ar');
      return;
    }
    const raw = localStorage.getItem(I18N_STORAGE_KEY);
    if (raw === null) {
      const id = normalizeLocale(raw);
      this.langSignal.set(id);
      this.applyDom(id);
      return;
    }
    this.use(raw);
  }

  /** Sets active locale and persists to `localStorage` on the client. */
  use(raw: string): void {
    const id = normalizeLocale(raw);
    this.langSignal.set(id);
    this.applyDom(id);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(I18N_STORAGE_KEY, id);
    }
  }

  translate(key: string, params?: Record<string, string | number>): string {
    const id = this.langSignal();
    const tree = TREES[id];
    const raw =
      resolveMessage(tree, key) ?? resolveMessage(AR_MESSAGES, key) ?? key;
    return interpolate(raw, params);
  }

  private applyDom(id: LocaleId): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    document.documentElement.lang = id === 'en' ? 'en' : 'ar';
    document.documentElement.dir = id === 'en' ? 'ltr' : 'rtl';
    this.applyToastPosition(id);
  }

  private applyToastPosition(_id: LocaleId): void {
    if (!this.hotToast) {
      return;
    }
    this.hotToast.defaultConfig = {
      ...this.hotToast.defaultConfig,
      position: 'top-center',
    };
  }
}
