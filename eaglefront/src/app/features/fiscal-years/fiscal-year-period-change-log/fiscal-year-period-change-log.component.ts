import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { FiscalYearsService } from '../../../core/accounting/fiscal-years.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PeriodChangeLogItemDto } from '../../../core/models/fiscal-year.model';
import { PeriodChangeAction } from '../../../core/models/fiscal-year.model';

@Component({
  selector: 'app-fiscal-year-period-change-log',
  imports: [DatePipe, TranslatePipe],
  templateUrl: './fiscal-year-period-change-log.component.html',
  styleUrl: './fiscal-year-period-change-log.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiscalYearPeriodChangeLogComponent {
  readonly fiscalYearPublicId = input.required<string>();
  readonly closed = output<void>();

  private readonly fiscalApi = inject(FiscalYearsService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly rows = signal<PeriodChangeLogItemDto[]>([]);
  protected readonly pageIndex = signal(0);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly pageSize = 10;

  protected readonly PeriodChangeAction = PeriodChangeAction;

  constructor() {
    this.load();
  }

  protected load(): void {
    const fyId = this.fiscalYearPublicId();
    this.loading.set(true);
    this.fiscalApi
      .getPeriodChangeLog(fyId, { pageNumber: this.pageIndex() + 1, pageSize: this.pageSize })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items);
          this.totalCount.set(pr.totalCount);
          this.totalPages.set(pr.totalPages);
        },
        error: () => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
        },
      });
  }

  protected periodLabel(row: PeriodChangeLogItemDto): string {
    return this.i18n.lang() === 'en' ? row.periodNameEn : row.periodNameAr;
  }

  protected actionLabel(row: PeriodChangeLogItemDto): string {
    return row.action === PeriodChangeAction.Reopened
      ? this.i18n.translate('fiscalYearManagement.changeLogActionReopened')
      : this.i18n.translate('fiscalYearManagement.changeLogActionClosed');
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.load();
  }

  protected dismiss(): void {
    this.closed.emit();
  }
}
