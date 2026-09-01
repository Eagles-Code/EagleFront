import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CountriesLookupService } from '../../core/countries/countries-lookup.service';
import { CurrencyLookupService } from '../../core/currencies/currency-lookup.service';
import { LanguagesLookupService } from '../../core/languages/languages-lookup.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../core/models/code-lookup.model';
import { buildEaglePermissionCode } from '../../core/permissions/permission-catalog';
import { SystemSettingsService } from '../../core/system-settings/system-settings.service';
import {
  DATE_FORMAT_OPTIONS,
  formatImageExtensionsCsv,
  GENERAL_SETTING_KEYS,
  GENERAL_SETTING_KEY_LIST,
  IMAGE_EXTENSION_OPTIONS,
  parseImageExtensionsCsv,
  THEME_OPTIONS,
  WEEK_DAY_OPTIONS,
} from '../../core/system-settings/general-settings-keys';
import {
  loadSettingsByKeys,
  parseSettingInt,
  parseSettingString,
  saveChangedSettings,
  type SettingsValueMap,
} from '../../core/system-settings/system-settings-bulk.util';
import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { createToastErrorSignal } from '../../core/ui/transient-message.util';

@Component({
  selector: 'app-general-settings',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './general-settings.component.html',
  styleUrls: ['../accounting-reports/rep-shared.scss', './general-settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneralSettingsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly settingsApi = inject(SystemSettingsService);
  private readonly countriesApi = inject(CountriesLookupService);
  private readonly currenciesApi = inject(CurrencyLookupService);
  private readonly languagesApi = inject(LanguagesLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly countries = signal<CodeLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly languages = signal<CodeLookupItem[]>([]);

  protected readonly dateFormatOptions = DATE_FORMAT_OPTIONS;
  protected readonly themeOptions = THEME_OPTIONS;
  protected readonly weekDayOptions = WEEK_DAY_OPTIONS;
  protected readonly decimalOptions = [0, 1, 2, 3, 4, 5, 6] as const;
  protected readonly imageExtensionOptions = IMAGE_EXTENSION_OPTIONS;
  protected readonly selectedExtensions = signal<Set<string>>(new Set());

  private initialMap: SettingsValueMap = new Map();

  protected readonly form = this.fb.nonNullable.group({
    defaultCountryCode: [''],
    defaultCurrencyCode: [''],
    defaultLanguageCode: [''],
    defaultTimeZoneId: [''],
    defaultDateFormat: ['yyyy-MM-dd'],
    defaultNumberDecimalPlaces: [2],
    weekStartsOn: ['6'],
    imagesUploadFolder: ['uploads/images'],
    imagesMaxFileSizeBytes: ['5242880'],
    uiDefaultTheme: ['system'],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('generalSettings.noPermission'), 'general-settings-perm');
      }
    });

    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: () => this.load(), error: () => this.load() });
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'View'));
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'Edit'));
  }

  protected lookupLabel(item: CodeLookupItem): string {
    return this.i18n.lang() === 'en' ? item.nameEn || item.nameAr : item.nameAr || item.nameEn;
  }

  protected selectTheme(value: string): void {
    if (!this.hasEditPermission()) return;
    this.form.controls.uiDefaultTheme.setValue(value);
  }

  protected isExtensionSelected(ext: string): boolean {
    return this.selectedExtensions().has(ext);
  }

  protected toggleExtension(ext: string): void {
    if (!this.hasEditPermission()) {
      return;
    }
    const next = new Set(this.selectedExtensions());
    if (next.has(ext)) {
      next.delete(ext);
    } else {
      next.add(ext);
    }
    this.selectedExtensions.set(next);
  }

  protected extensionLabel(ext: string): string {
    return ext.replace(/^\./, '').toUpperCase();
  }

  protected cancel(): void {
    this.patchFromMap(this.initialMap);
  }

  protected save(): void {
    if (!this.hasEditPermission()) return;
    const raw = this.form.getRawValue();
    const current: Record<string, string | null> = {
      [GENERAL_SETTING_KEYS.defaultCountryCode]: raw.defaultCountryCode || null,
      [GENERAL_SETTING_KEYS.defaultCurrencyCode]: raw.defaultCurrencyCode || null,
      [GENERAL_SETTING_KEYS.defaultLanguageCode]: raw.defaultLanguageCode || null,
      [GENERAL_SETTING_KEYS.defaultTimeZoneId]: raw.defaultTimeZoneId || null,
      [GENERAL_SETTING_KEYS.defaultDateFormat]: raw.defaultDateFormat || null,
      [GENERAL_SETTING_KEYS.defaultNumberDecimalPlaces]: String(raw.defaultNumberDecimalPlaces),
      [GENERAL_SETTING_KEYS.weekStartsOn]: raw.weekStartsOn,
      [GENERAL_SETTING_KEYS.imagesUploadFolder]: raw.imagesUploadFolder || null,
      [GENERAL_SETTING_KEYS.imagesAllowedExtensions]:
        formatImageExtensionsCsv(this.selectedExtensions()) || null,
      [GENERAL_SETTING_KEYS.imagesMaxFileSizeBytes]: raw.imagesMaxFileSizeBytes || null,
      [GENERAL_SETTING_KEYS.uiDefaultTheme]: raw.uiDefaultTheme || null,
    };

    this.saving.set(true);
    saveChangedSettings(this.settingsApi, this.initialMap, current)
      .pipe(
        finalize(() => this.saving.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('generalSettings.saveError'));
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (!this.error()) {
          this.toast.success(this.i18n.translate('generalSettings.saved'));
          this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
          loadSettingsByKeys(this.settingsApi, GENERAL_SETTING_KEY_LIST)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((map) => {
              this.initialMap = new Map(map);
            });
        }
      });
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    forkJoin({
      settings: loadSettingsByKeys(this.settingsApi, GENERAL_SETTING_KEY_LIST),
      countries: this.countriesApi.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
      currencies: this.currenciesApi.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
      languages: this.languagesApi.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('generalSettings.loadError'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result) return;
        this.initialMap = new Map(result.settings);
        this.countries.set(result.countries);
        this.currencies.set(result.currencies);
        this.languages.set(result.languages);
        this.patchFromMap(result.settings);
      });
  }

  private patchFromMap(map: SettingsValueMap): void {
    const k = GENERAL_SETTING_KEYS;
    this.form.patchValue({
      defaultCountryCode: parseSettingString(map.get(k.defaultCountryCode)),
      defaultCurrencyCode: parseSettingString(map.get(k.defaultCurrencyCode)),
      defaultLanguageCode: parseSettingString(map.get(k.defaultLanguageCode)),
      defaultTimeZoneId: parseSettingString(map.get(k.defaultTimeZoneId), 'Africa/Cairo'),
      defaultDateFormat: parseSettingString(map.get(k.defaultDateFormat), 'yyyy-MM-dd'),
      defaultNumberDecimalPlaces: parseSettingInt(map.get(k.defaultNumberDecimalPlaces), 2),
      weekStartsOn: parseSettingString(map.get(k.weekStartsOn), '6'),
      imagesUploadFolder: parseSettingString(map.get(k.imagesUploadFolder), 'uploads/images'),
      imagesMaxFileSizeBytes: parseSettingString(map.get(k.imagesMaxFileSizeBytes), '5242880'),
      uiDefaultTheme: parseSettingString(map.get(k.uiDefaultTheme), 'system'),
    });
    this.selectedExtensions.set(
      parseImageExtensionsCsv(
        map.get(k.imagesAllowedExtensions) ?? '.jpg,.jpeg,.png,.webp,.gif',
      ),
    );
  }
}
