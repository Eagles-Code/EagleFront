import type { BreakpointName } from '../models/breakpoint.model';

/** Responsive breakpoints (min-width, px). Keep in sync with `_breakpoints.scss`. */
export const BREAKPOINTS = {
  xs: 0,
  sm: 576,
  md: 768,
  lg: 992,
  xl: 1200,
  xxl: 1400,
} as const satisfies Record<BreakpointName, number>;

export const BREAKPOINT_ORDER: readonly BreakpointName[] = [
  'xs',
  'sm',
  'md',
  'lg',
  'xl',
  'xxl',
] as const;
