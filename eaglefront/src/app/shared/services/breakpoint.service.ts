import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal, computed, DestroyRef } from '@angular/core';
import { BREAKPOINTS, BREAKPOINT_ORDER } from '../constants/breakpoints';
import type { BreakpointName, BreakpointState } from '../models/breakpoint.model';

function resolveBreakpoint(width: number): BreakpointName {
  let current: BreakpointName = 'xs';
  for (const name of BREAKPOINT_ORDER) {
    if (width >= BREAKPOINTS[name]) {
      current = name;
    }
  }
  return current;
}

function toState(width: number): BreakpointState {
  const name = resolveBreakpoint(width);
  return {
    name,
    width,
    isMobile: width < BREAKPOINTS.md,
    isTablet: width >= BREAKPOINTS.md && width < BREAKPOINTS.lg,
    isDesktop: width >= BREAKPOINTS.lg,
  };
}

@Injectable({ providedIn: 'root' })
export class BreakpointService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly stateSignal = signal<BreakpointState>(toState(BREAKPOINTS.lg));

  readonly state = this.stateSignal.asReadonly();
  readonly name = computed(() => this.stateSignal().name);
  readonly isMobile = computed(() => this.stateSignal().isMobile);
  readonly isTablet = computed(() => this.stateSignal().isTablet);
  readonly isDesktop = computed(() => this.stateSignal().isDesktop);
  readonly width = computed(() => this.stateSignal().width);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const update = () => this.stateSignal.set(toState(window.innerWidth));
    update();

    window.addEventListener('resize', update, { passive: true });
    this.destroyRef.onDestroy(() => window.removeEventListener('resize', update));
  }

  matches(min: BreakpointName): boolean {
    return this.stateSignal().width >= BREAKPOINTS[min];
  }
}
