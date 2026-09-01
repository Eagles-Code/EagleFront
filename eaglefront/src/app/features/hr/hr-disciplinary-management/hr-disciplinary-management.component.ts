import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HrDisciplinaryService, type DisciplinaryRow } from '../../../core/hr/hr-disciplinary.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { employeeInitials } from '../employee.util';

@Component({
  selector: 'app-hr-disciplinary-management',
  imports: [
    FormsModule,
    TranslatePipe,
    AppDateInputComponent,
  ],
  templateUrl: './hr-disciplinary-management.component.html',
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrDisciplinaryManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(HrDisciplinaryService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly rows = signal<DisciplinaryRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  constructor() {
    this.load();
  }

  protected name(row: DisciplinaryRow): string {
    return this.i18n.lang() === 'ar' ? row.employeeNameAr : row.employeeNameEn;
  }

  protected initials(row: DisciplinaryRow): string {
    return employeeInitials(this.name(row));
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.load();
  }

  protected remove(row: DisciplinaryRow): void {
    this.api
      .delete(row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load() });
  }

  private load(): void {
    this.loading.set(true);
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    this.api
      .list({ pageNumber: 1, pageSize: 50, fromUtc, toUtc })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.rows.set(p.items ?? []);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.loading.set(false);
        },
      });
  }
}
