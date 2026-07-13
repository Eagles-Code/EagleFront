import { Injectable, computed, inject } from '@angular/core';
import { ThemeService } from '../../core/theme/theme.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { ThemeMode } from '../enums/theme-mode.enum';
import { BreakpointService } from './breakpoint.service';
import type { DesignSystemThemeState } from '../models/design-system.model';

/**
 * Thin facade over existing ThemeService + I18nService + BreakpointService.
 * Does not duplicate theme persistence — delegates to core services.
 */
@Injectable({ providedIn: 'root' })
export class DesignSystemService {
  private readonly themeService = inject(ThemeService);
  private readonly i18n = inject(I18nService);
  private readonly breakpoints = inject(BreakpointService);

  readonly theme = this.themeService.theme;
  readonly isDark = computed(() => this.themeService.theme() === 'dark');
  readonly isMobile = this.breakpoints.isMobile;
  readonly isDesktop = this.breakpoints.isDesktop;
  readonly breakpoint = this.breakpoints.state;

  readonly direction = computed<'ltr' | 'rtl'>(() =>
    this.i18n.lang() === 'en' ? 'ltr' : 'rtl',
  );

  readonly snapshot = computed<DesignSystemThemeState>(() => ({
    mode: this.themeService.theme() === 'dark' ? ThemeMode.Dark : ThemeMode.Light,
    direction: this.direction(),
    locale: this.i18n.lang(),
  }));

  setTheme(mode: ThemeMode): void {
    this.themeService.setTheme(mode === ThemeMode.Dark ? 'dark' : 'light');
  }

  toggleTheme(): void {
    this.themeService.toggle();
  }
}
