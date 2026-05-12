import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { normalizeTheme, THEME_STORAGE_KEY, type ThemeId } from './theme.constants';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly themeSignal = signal<ThemeId>('light');
  readonly theme = this.themeSignal.asReadonly();

  /** يطبّق المظهر المحفوظ على `<html>` (المتصفح فقط). */
  applyStored(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    this.setTheme(normalizeTheme(stored), { persist: false });
  }

  /** اختيار المستخدم فقط — لا يرتبط بإعدادات نظام التشغيل. */
  setTheme(next: ThemeId, options: { persist?: boolean } = { persist: true }): void {
    this.themeSignal.set(next);
    this.applyDom(next);
    if (options.persist !== false && isPlatformBrowser(this.platformId)) {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    }
  }

  toggle(): void {
    this.setTheme(this.themeSignal() === 'dark' ? 'light' : 'dark');
  }

  private applyDom(id: ThemeId): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    document.documentElement.setAttribute('data-theme', id);
  }
}
