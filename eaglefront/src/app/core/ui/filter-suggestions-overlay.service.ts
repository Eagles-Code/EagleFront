import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

const SUGGESTION_LIST_SELECTOR = 'ul[class*="-suggest"], div[class*="-suggest"]';
const SUGGESTION_OVERLAY_CLASS = 'app-filter-suggestions--overlay';
const SUGGESTION_Z_INDEX = '9999';

/** Keeps filter autocomplete lists visible above overflow-hidden panels. */
@Injectable({ providedIn: 'root' })
export class FilterSuggestionsOverlayService {
  private readonly platformId = inject(PLATFORM_ID);
  private observer: MutationObserver | null = null;
  private raf = 0;
  private boundSchedule: (() => void) | null = null;

  attach(): void {
    if (!isPlatformBrowser(this.platformId) || this.observer) {
      return;
    }

    this.clearStrayOverlayStyles();

    this.boundSchedule = () => this.schedule();
    this.observer = new MutationObserver(this.boundSchedule);
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden'],
    });

    document.addEventListener('scroll', this.boundSchedule, true);
    document.addEventListener('focusin', this.boundSchedule, true);
    document.addEventListener('input', this.boundSchedule, true);
    window.addEventListener('resize', this.boundSchedule);

    this.schedule();
  }

  detach(): void {
    this.observer?.disconnect();
    this.observer = null;

    if (this.boundSchedule) {
      document.removeEventListener('scroll', this.boundSchedule, true);
      document.removeEventListener('focusin', this.boundSchedule, true);
      document.removeEventListener('input', this.boundSchedule, true);
      window.removeEventListener('resize', this.boundSchedule);
      this.boundSchedule = null;
    }

    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }

    if (isPlatformBrowser(this.platformId)) {
      this.clearStrayOverlayStyles();
    }
  }

  /** Removes overlay positioning from nodes wrongly targeted before the selector fix. */
  private clearStrayOverlayStyles(): void {
    for (const el of document.querySelectorAll<HTMLElement>(`.${SUGGESTION_OVERLAY_CLASS}`)) {
      this.clearOverlayStyles(el);
    }

    for (const el of document.querySelectorAll<HTMLElement>('[class*="-suggestions__"], [class*="-suggestions-"]')) {
      if (el.style.getPropertyValue('position') === 'fixed') {
        this.clearOverlayStyles(el);
      }
    }
  }

  private schedule = (): void => {
    if (this.raf) {
      return;
    }
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.repositionAll();
    });
  };

  private repositionAll(): void {
    for (const ul of document.querySelectorAll<HTMLElement>(SUGGESTION_LIST_SELECTOR)) {
      if (!this.isVisibleList(ul)) {
        this.clearOverlayStyles(ul);
        continue;
      }

      const anchor = this.findAnchor(ul);
      if (!anchor) {
        continue;
      }

      this.applyFixedPosition(ul, anchor);
    }
  }

  private isVisibleList(el: HTMLElement): boolean {
    if (!el.isConnected) {
      return false;
    }

    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }

    return el.childElementCount > 0 || Boolean(el.textContent?.trim());
  }

  private findAnchor(ul: HTMLElement): HTMLElement | null {
    const wrap = ul.closest('.app-filter-search-wrap');
    if (wrap instanceof HTMLElement) {
      return wrap;
    }

    const fieldShell = ul.closest(
      '[class*="--search"], [class*="customer-filter"], [class*="supplier-filter"], [class*="product-search"]',
    );
    if (fieldShell instanceof HTMLElement) {
      const nestedWrap = fieldShell.querySelector('.app-filter-search-wrap');
      if (nestedWrap instanceof HTMLElement) {
        return nestedWrap;
      }

      const input = fieldShell.querySelector('input[type="search"], input[type="text"]');
      if (input instanceof HTMLElement) {
        return input;
      }

      return fieldShell;
    }

    const parent = ul.parentElement;
    if (!parent) {
      return null;
    }

    const controlWrap = parent.querySelector('.itf-field__control-wrap');
    if (controlWrap instanceof HTMLElement) {
      return controlWrap;
    }

    const input = parent.querySelector('input[type="search"], input[type="text"]');
    if (input instanceof HTMLElement) {
      return input;
    }

    return parent;
  }

  private applyFixedPosition(ul: HTMLElement, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    ul.classList.add(SUGGESTION_OVERLAY_CLASS);
    ul.style.setProperty('position', 'fixed', 'important');
    ul.style.setProperty('top', `${Math.round(rect.bottom + 4)}px`, 'important');
    ul.style.setProperty('left', `${Math.round(rect.left)}px`, 'important');
    ul.style.setProperty('width', `${Math.round(rect.width)}px`, 'important');
    ul.style.setProperty('right', 'auto', 'important');
    ul.style.setProperty('bottom', 'auto', 'important');
    ul.style.setProperty('inset-inline', 'unset', 'important');
    ul.style.setProperty('z-index', SUGGESTION_Z_INDEX, 'important');
    ul.style.setProperty('pointer-events', 'auto', 'important');
  }

  private clearOverlayStyles(el: HTMLElement): void {
    el.classList.remove(SUGGESTION_OVERLAY_CLASS);
    el.style.removeProperty('position');
    el.style.removeProperty('top');
    el.style.removeProperty('left');
    el.style.removeProperty('width');
    el.style.removeProperty('right');
    el.style.removeProperty('bottom');
    el.style.removeProperty('inset-inline');
    el.style.removeProperty('z-index');
  }
}
