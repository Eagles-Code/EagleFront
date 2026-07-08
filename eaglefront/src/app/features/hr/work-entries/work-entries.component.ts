import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { EMPTY, Subject, forkJoin } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { PayrollDomainService } from '../../../core/hr/payroll-domain.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PayrollCrudRow, WorkEntryDto, WorkEntrySource, WorkEntryState } from '../../../core/models/payroll-domain.model';
import { formatPayrollDate } from '../payroll.util';

@Component({
  selector: 'app-work-entries',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './work-entries.component.html',
  styleUrls: ['../payroll-shared.scss', './work-entries.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkEntriesComponent {
  private readonly api = inject(PayrollDomainService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);
  private readonly refresh = new Subject<void>();

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<WorkEntryDto[]>([]);
  protected readonly workEntryTypes = signal<PayrollCrudRow[]>([]);
  protected readonly totalPages = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 15;
  protected readonly pageNumbers = computed(() => Array.from({ length: this.totalPages() }, (_, i) => i + 1));
  protected readonly conflictRows = computed(() => this.rows().filter((row) => row.state === 'conflict'));

  protected readonly filters = this.fb.nonNullable.group({
    employeePublicId: [''],
    periodStart: [''],
    periodEnd: [''],
    workEntryTypePublicId: [''],
    state: ['' as '' | WorkEntryState],
    source: ['' as '' | WorkEntrySource],
  });

  protected readonly formatDate = (value: string) => formatPayrollDate(value, this.i18n.lang());

  protected stateLabel(state: WorkEntryState): string {
    const map: Record<WorkEntryState, string> = {
      draft: 'payrollSetup.workEntries.stateDraft',
      validated: 'payrollSetup.workEntries.stateValidated',
      conflict: 'payrollSetup.workEntries.stateConflict',
    };
    return this.i18n.translate(map[state] ?? state);
  }

  protected sourceLabel(source: WorkEntrySource): string {
    const map: Record<WorkEntrySource, string> = {
      attendance: 'payrollSetup.workEntries.sourceAttendance',
      leave: 'payrollSetup.workEntries.sourceLeave',
      manual: 'payrollSetup.workEntries.sourceManual',
      contract: 'payrollSetup.workEntries.sourceContract',
    };
    return this.i18n.translate(map[source] ?? source);
  }

  constructor() {
    this.refresh
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          this.error.set(null);
          const raw = this.filters.getRawValue();
          return forkJoin({
            entries: this.api.listWorkEntries({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              employeePublicId: raw.employeePublicId || null,
              periodStart: raw.periodStart || null,
              periodEnd: raw.periodEnd || null,
              workEntryTypePublicId: raw.workEntryTypePublicId || null,
              state: raw.state || null,
              source: raw.source || null,
            }),
            types: this.api.listCrud('hr/work-entry-types', { pageNumber: 1, pageSize: 100 }),
          }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ entries, types }) => {
          this.rows.set(entries.items);
          this.totalPages.set(entries.totalPages);
          this.workEntryTypes.set(types.items);
        },
        error: (err: unknown) => this.handleError(err),
      });

    afterNextRender(() => this.reload());
  }

  protected applyFilters(): void {
    const raw = this.filters.getRawValue();
    if (raw.periodStart && raw.periodEnd && raw.periodStart > raw.periodEnd) {
      this.error.set(this.i18n.translate('payrollSetup.workEntries.periodOrderError'));
      return;
    }
    this.pageIndex.set(0);
    this.reload();
  }

  protected clearFilters(): void {
    this.filters.reset({
      employeePublicId: '',
      periodStart: '',
      periodEnd: '',
      workEntryTypePublicId: '',
      state: '',
      source: '',
    });
    this.applyFilters();
  }

  protected goToPage(page: number): void {
    this.pageIndex.set(page);
    this.reload();
  }

  protected rowId(row: PayrollCrudRow): string {
    const id = row['publicId'];
    return typeof id === 'string' ? id : '';
  }

  protected rowName(row: PayrollCrudRow): string {
    const code = row['code'];
    const name = row['name'];
    return `${typeof code === 'string' && code ? `${code} - ` : ''}${typeof name === 'string' ? name : this.rowId(row)}`;
  }

  protected stateClass(state: WorkEntryState): string {
    return `work-entries-page__state work-entries-page__state--${state}`;
  }

  protected periodLabel(row: WorkEntryDto): string {
    if (row.dateFrom || row.dateTo) {
      return `${row.dateFrom ? this.formatDate(row.dateFrom) : '-'} - ${row.dateTo ? this.formatDate(row.dateTo) : '-'}`;
    }
    return this.formatDate(row.date);
  }

  private reload(): void {
    this.refresh.next();
  }

  private handleError(err: unknown): typeof EMPTY {
    const message = err instanceof Error && err.message ? err.message : this.i18n.translate('payrollSetup.common.requestFailed');
    this.error.set(message);
    return EMPTY;
  }
}
