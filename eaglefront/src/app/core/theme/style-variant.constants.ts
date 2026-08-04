export type StyleVariantId = 'default' | 'luminous' | 'obsidian' | 'emerald' | 'amethyst';

export function normalizeStyleVariant(raw: string | null | undefined): StyleVariantId {
  if (raw === 'luminous') {
    return 'luminous';
  }
  if (raw === 'obsidian') {
    return 'obsidian';
  }
  if (raw === 'emerald') {
    return 'emerald';
  }
  if (raw === 'amethyst') {
    return 'amethyst';
  }
  return 'default';
}

export type UserStyleVariantMap = Record<string, StyleVariantId>;

export const STYLE_VARIANT_STORAGE_KEY = 'eagle.ui.style';
