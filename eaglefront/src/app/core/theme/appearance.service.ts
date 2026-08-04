import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { UserUiPreferencesService } from '../identity/user-ui-preferences.service';
import {
  APPEARANCE_PRESET_STORAGE_KEY,
  APPEARANCE_PRESETS,
  getAppearancePreset,
  normalizeAppearancePreset,
  presetFromStyleAndTheme,
  type AppearancePresetId,
} from './appearance-preset.constants';
import { StyleVariantService } from './style-variant.service';
import { ThemeService } from './theme.service';
import type { ThemeId } from './theme.constants';

@Injectable({ providedIn: 'root' })
export class AppearanceService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly styleVariant = inject(StyleVariantService);
  private readonly theme = inject(ThemeService);
  private readonly preferencesApi = inject(UserUiPreferencesService);
  private readonly presetSignal = signal<AppearancePresetId>('eagle');
  private hoverRestore: AppearancePresetId | null = null;

  readonly preset = this.presetSignal.asReadonly();
  readonly presets = APPEARANCE_PRESETS;

  readonly currentPreset = computed(() => {
    const id = this.presetSignal();
    return getAppearancePreset(id);
  });

  /** Shell light/dark toggle — switches theme within the active style. */
  readonly themeMode = this.theme.theme;

  /** Applies stored style + theme or migrates legacy pair. */
  applyStored(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.styleVariant.applyStored();
    this.theme.applyStored();

    const storedPreset = normalizeAppearancePreset(localStorage.getItem(APPEARANCE_PRESET_STORAGE_KEY));
    if (storedPreset) {
      this.applyPreset(storedPreset, { persist: false, syncServer: false, keepTheme: true });
      return;
    }

    const style = this.styleVariant.variant();
    const themeId = this.theme.theme();
    const migrated = presetFromStyleAndTheme(style, themeId);
    this.applyPreset(migrated, { persist: true, syncServer: false, keepTheme: true });
  }

  /** Called after login when server may supply uiStyleVariant. */
  applyForUser(userPublicId: string, serverVariant?: string | null): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.styleVariant.applyForUser(userPublicId, serverVariant);

    const storedPreset = normalizeAppearancePreset(localStorage.getItem(APPEARANCE_PRESET_STORAGE_KEY));
    if (storedPreset) {
      this.applyPreset(storedPreset, { persist: false, syncServer: false, keepTheme: true });
      return;
    }

    const style = this.styleVariant.variant();
    const themeId = this.theme.theme();
    this.applyPreset(presetFromStyleAndTheme(style, themeId), {
      persist: true,
      syncServer: false,
      keepTheme: true,
    });
  }

  /** Gallery style selection — keeps the current light/dark mode within the new style. */
  setPreset(id: AppearancePresetId): void {
    this.hoverRestore = null;
    this.applyPreset(id, { persist: true, syncServer: true, keepTheme: true });
  }

  /** Shell light/dark toggle — keeps the active style, switches its theme variant. */
  setThemeMode(next: ThemeId): void {
    this.hoverRestore = null;
    this.theme.setTheme(next, { persist: true });
  }

  /** Temporary preview on hover — reverts unless selected. */
  previewPreset(id: AppearancePresetId): void {
    if (this.presetSignal() === id) {
      return;
    }
    this.hoverRestore = this.presetSignal();
    this.applyPreset(id, { persist: false, syncServer: false, keepTheme: true });
  }

  clearPreview(): void {
    if (this.hoverRestore === null) {
      return;
    }
    const restore = this.hoverRestore;
    this.hoverRestore = null;
    if (this.presetSignal() !== restore) {
      this.applyPreset(restore, { persist: false, syncServer: false, keepTheme: true });
    }
  }

  private applyPreset(
    id: AppearancePresetId,
    options: {
      persist?: boolean;
      syncServer?: boolean;
      keepTheme?: boolean;
    } = { persist: true, syncServer: true, keepTheme: false },
  ): void {
    const def = getAppearancePreset(id);
    this.presetSignal.set(id);
    this.styleVariant.setVariant(def.style, {
      persist: options.persist,
      syncServer: false,
    });

    const themeId = options.keepTheme ? this.theme.theme() : def.defaultTheme;
    this.theme.setTheme(themeId, { persist: options.persist !== false });

    if (options.persist !== false && isPlatformBrowser(this.platformId)) {
      localStorage.setItem(APPEARANCE_PRESET_STORAGE_KEY, id);
    }

    if (options.syncServer !== false) {
      this.preferencesApi.syncStyleVariant(def.style).subscribe();
    }
  }
}
