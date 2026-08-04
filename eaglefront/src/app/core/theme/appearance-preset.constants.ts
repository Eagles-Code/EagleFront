export const APPEARANCE_PRESET_STORAGE_KEY = 'eagle.ui.appearance';

export type AppearancePresetId = 'eagle' | 'luminous' | 'obsidian' | 'emerald' | 'amethyst';

export interface AppearancePreviewColors {
  bg: string;
  sidebar: string;
  surface: string;
  primary: string;
  onPrimary: string;
  text: string;
  muted: string;
  accent?: string;
}

export interface AppearancePresetDefinition {
  id: AppearancePresetId;
  style: 'default' | 'luminous' | 'obsidian' | 'emerald' | 'amethyst';
  /** Default theme when this style is first chosen from the gallery. */
  defaultTheme: 'light' | 'dark';
  preview: AppearancePreviewColors;
  labelKey: string;
  descKey: string;
}

export const APPEARANCE_PRESETS: readonly AppearancePresetDefinition[] = [
  {
    id: 'eagle',
    style: 'default',
    defaultTheme: 'light',
    preview: {
      bg: '#f7fafc',
      sidebar: '#f1f4f6',
      surface: '#ffffff',
      primary: '#002045',
      onPrimary: '#ffffff',
      text: '#181c1e',
      muted: '#43474e',
    },
    labelKey: 'appearance.eagle.label',
    descKey: 'appearance.eagle.desc',
  },
  {
    id: 'luminous',
    style: 'luminous',
    defaultTheme: 'light',
    preview: {
      bg: '#f8fafc',
      sidebar: '#f1f5f9',
      surface: '#ffffff',
      primary: '#6366f1',
      onPrimary: '#ffffff',
      text: '#0f172a',
      muted: '#64748b',
      accent: '#818cf8',
    },
    labelKey: 'appearance.luminous.label',
    descKey: 'appearance.luminous.desc',
  },
  {
    id: 'obsidian',
    style: 'obsidian',
    defaultTheme: 'dark',
    preview: {
      bg: '#0b1326',
      sidebar: '#131b2e',
      surface: '#171f33',
      primary: '#4d8eff',
      onPrimary: '#ffffff',
      text: '#dbe2fd',
      muted: '#c2c6d6',
      accent: '#adc6ff',
    },
    labelKey: 'appearance.obsidian.label',
    descKey: 'appearance.obsidian.desc',
  },
  {
    id: 'emerald',
    style: 'emerald',
    defaultTheme: 'light',
    preview: {
      bg: '#f5f7fa',
      sidebar: '#0a1210',
      surface: '#ffffff',
      primary: '#064e3b',
      onPrimary: '#ffffff',
      text: '#171c1f',
      muted: '#404944',
      accent: '#d4af37',
    },
    labelKey: 'appearance.emerald.label',
    descKey: 'appearance.emerald.desc',
  },
  {
    id: 'amethyst',
    style: 'amethyst',
    defaultTheme: 'light',
    preview: {
      bg: '#fbf8ff',
      sidebar: '#4c1d95',
      surface: '#ffffff',
      primary: '#340075',
      onPrimary: '#ffffff',
      text: '#1a1b23',
      muted: '#4a4452',
      accent: '#ffc329',
    },
    labelKey: 'appearance.amethyst.label',
    descKey: 'appearance.amethyst.desc',
  },
] as const;

export function normalizeAppearancePreset(raw: string | null | undefined): AppearancePresetId | null {
  if (raw === 'eagle' || raw === 'luminous' || raw === 'obsidian' || raw === 'emerald' || raw === 'amethyst') {
    return raw;
  }
  return null;
}

/** Maps legacy style + theme storage to a gallery style id (theme stays independent). */
export function presetFromStyleAndTheme(
  style: 'default' | 'luminous' | 'obsidian' | 'emerald' | 'amethyst',
  _theme: 'light' | 'dark',
): AppearancePresetId {
  if (style === 'amethyst') {
    return 'amethyst';
  }
  if (style === 'emerald') {
    return 'emerald';
  }
  if (style === 'obsidian') {
    return 'obsidian';
  }
  if (style === 'luminous') {
    return 'luminous';
  }
  return 'eagle';
}

export function getAppearancePreset(id: AppearancePresetId): AppearancePresetDefinition {
  const preset = APPEARANCE_PRESETS.find((p) => p.id === id);
  if (!preset) {
    return APPEARANCE_PRESETS[0];
  }
  return preset;
}
