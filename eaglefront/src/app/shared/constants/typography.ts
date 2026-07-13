export const TYPOGRAPHY = {
  fontFamily: {
    ar: "'Noto Sans Arabic', 'Inter', system-ui, sans-serif",
    en: "'Inter', 'Noto Sans Arabic', system-ui, sans-serif",
    mono: "'IBM Plex Mono', ui-monospace, monospace",
  },
  displayLg: { weight: 700, size: '2rem', lineHeight: '2.5rem' },
  headlineMd: { weight: 600, size: '1.5rem', lineHeight: '2rem' },
  headlineSm: { weight: 600, size: '1.125rem', lineHeight: '1.5rem' },
  titleLg: { weight: 600, size: '1.5rem', lineHeight: '2rem' },
  titleSm: { weight: 600, size: '1.125rem', lineHeight: '1.5rem' },
  bodyMd: { weight: 400, size: '1rem', lineHeight: '1.5rem' },
  bodySm: { weight: 400, size: '0.875rem', lineHeight: '1.25rem' },
  labelLg: { weight: 600, size: '1rem', lineHeight: '1.25rem' },
  labelMd: { weight: 600, size: '0.875rem', lineHeight: '1rem' },
  dataMono: { weight: 400, size: '0.8125rem', lineHeight: '1.125rem' },
} as const;
