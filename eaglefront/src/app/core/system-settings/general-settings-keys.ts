export const GENERAL_SETTING_KEYS = {
  defaultCountryCode: 'Core.DefaultCountryCode',
  defaultCurrencyCode: 'Core.DefaultCurrencyCode',
  defaultLanguageCode: 'Core.DefaultLanguageCode',
  defaultTimeZoneId: 'Core.DefaultTimeZoneId',
  defaultDateFormat: 'Core.DefaultDateFormat',
  defaultNumberDecimalPlaces: 'Core.DefaultNumberDecimalPlaces',
  weekStartsOn: 'Core.WeekStartsOn',
  imagesUploadFolder: 'Core.Images.UploadFolder',
  imagesAllowedExtensions: 'Core.Images.AllowedExtensions',
  imagesMaxFileSizeBytes: 'Core.Images.MaxFileSizeBytes',
  uiDefaultTheme: 'Core.Ui.DefaultTheme',
} as const;

export const GENERAL_SETTING_KEY_LIST = Object.values(GENERAL_SETTING_KEYS);

export const DATE_FORMAT_OPTIONS = [
  { value: 'yyyy-MM-dd', labelKey: 'generalSettings.dateFormatYmd' },
  { value: 'dd/MM/yyyy', labelKey: 'generalSettings.dateFormatDmy' },
  { value: 'MM/dd/yyyy', labelKey: 'generalSettings.dateFormatMdy' },
] as const;

export const THEME_OPTIONS = [
  { value: 'system', labelKey: 'generalSettings.themeSystem', icon: 'computer' },
  { value: 'light', labelKey: 'generalSettings.themeLight', icon: 'light_mode' },
  { value: 'dark', labelKey: 'generalSettings.themeDark', icon: 'dark_mode' },
] as const;

export const WEEK_DAY_OPTIONS = [
  { value: '0', labelKey: 'shell.profile.weekDay.sunday' },
  { value: '1', labelKey: 'shell.profile.weekDay.monday' },
  { value: '2', labelKey: 'shell.profile.weekDay.tuesday' },
  { value: '3', labelKey: 'shell.profile.weekDay.wednesday' },
  { value: '4', labelKey: 'shell.profile.weekDay.thursday' },
  { value: '5', labelKey: 'shell.profile.weekDay.friday' },
  { value: '6', labelKey: 'shell.profile.weekDay.saturday' },
] as const;

/** Common image extensions for multi-select UI (stored as comma-separated in SystemSettings). */
export const IMAGE_EXTENSION_OPTIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.svg'] as const;

export function parseImageExtensionsCsv(value: string | null | undefined): Set<string> {
  const selected = new Set<string>();
  if (!value?.trim()) {
    return selected;
  }
  for (const part of value.split(',')) {
    const trimmed = part.trim().toLowerCase();
    if (!trimmed) {
      continue;
    }
    selected.add(trimmed.startsWith('.') ? trimmed : `.${trimmed}`);
  }
  return selected;
}

export function formatImageExtensionsCsv(selected: Iterable<string>): string {
  return [...selected]
    .map((ext) => ext.trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join(',');
}
