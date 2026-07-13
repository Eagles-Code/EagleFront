export type BreakpointName = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';

export interface BreakpointState {
  name: BreakpointName;
  width: number;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
}
