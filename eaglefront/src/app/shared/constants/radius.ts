/** Border radius scale — aligned with PrimeNG `{border.radius.*}` / EaglePreset. */
export const RADIUS = {
  none: '0',
  xs: '0.125rem',
  sm: '0.25rem',
  md: '0.375rem',
  lg: '0.5rem',
  xl: '0.75rem',
  card: '0.5rem',
  full: '9999px',
} as const;

export type RadiusKey = keyof typeof RADIUS;
