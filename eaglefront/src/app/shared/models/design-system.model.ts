import type { ThemeMode } from '../enums/theme-mode.enum';

export type SpacingToken = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';

export type RadiusToken = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full';

export interface DesignSystemThemeState {
  mode: ThemeMode;
  direction: 'ltr' | 'rtl';
  locale: string;
}
