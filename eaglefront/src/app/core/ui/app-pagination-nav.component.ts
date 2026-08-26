import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';
import { buildPaginationItems } from './pagination.util';

@Component({
  selector: 'app-pagination-nav',
  imports: [TranslatePipe],
  template: `
    <nav class="app-pagination__nav" [attr.aria-label]="ariaLabelKey() | translate">
      <button
        type="button"
        class="app-pagination__btn"
        [disabled]="disabled() || pageIndex() <= 0"
        (click)="emitPage(0)"
        [attr.aria-label]="'pagination.first' | translate"
      >
        <span class="material-symbols-outlined" translate="no">first_page</span>
      </button>
      <button
        type="button"
        class="app-pagination__btn"
        [disabled]="disabled() || pageIndex() <= 0"
        (click)="emitPage(pageIndex() - 1)"
        [attr.aria-label]="'pagination.prev' | translate"
      >
        <span class="material-symbols-outlined" translate="no">chevron_left</span>
      </button>
      @for (item of items(); track trackItem(item)) {
        @if (item.kind === 'ellipsis') {
          <span class="app-pagination__ellipsis" aria-hidden="true">…</span>
        } @else {
          <button
            type="button"
            class="app-pagination__btn"
            [class.app-pagination__btn--active]="item.page === pageIndex() + 1"
            [disabled]="disabled()"
            (click)="emitPage(item.page - 1)"
            [attr.aria-label]="'pagination.page' | translate: { page: item.page }"
            [attr.aria-current]="item.page === pageIndex() + 1 ? 'page' : null"
          >
            {{ item.page }}
          </button>
        }
      }
      <button
        type="button"
        class="app-pagination__btn"
        [disabled]="disabled() || pageIndex() >= totalPages() - 1"
        (click)="emitPage(pageIndex() + 1)"
        [attr.aria-label]="'pagination.next' | translate"
      >
        <span class="material-symbols-outlined" translate="no">chevron_right</span>
      </button>
      <button
        type="button"
        class="app-pagination__btn"
        [disabled]="disabled() || pageIndex() >= totalPages() - 1"
        (click)="emitPage(totalPages() - 1)"
        [attr.aria-label]="'pagination.last' | translate"
      >
        <span class="material-symbols-outlined" translate="no">last_page</span>
      </button>
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppPaginationNavComponent {
  readonly pageIndex = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly disabled = input(false);
  readonly ariaLabelKey = input('pagination.nav');

  readonly pageIndexChange = output<number>();

  protected readonly items = computed(() =>
    buildPaginationItems(this.pageIndex() + 1, this.totalPages()),
  );

  protected trackItem(item: ReturnType<typeof buildPaginationItems>[number]): string {
    return item.kind === 'page' ? `page-${item.page}` : `ellipsis-${item.id}`;
  }

  protected emitPage(index: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    const next = Math.max(0, Math.min(max, index));
    if (next !== this.pageIndex()) {
      this.pageIndexChange.emit(next);
    }
  }
}
