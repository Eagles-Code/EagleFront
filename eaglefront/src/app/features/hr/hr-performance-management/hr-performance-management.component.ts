import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { HrPerformanceService, type PerformanceReviewRow } from '../../../core/hr/hr-performance.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { employeeInitials } from '../employee.util';

@Component({
  selector: 'app-hr-performance-management',
  imports: [TranslatePipe],
  templateUrl: './hr-performance-management.component.html',
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrPerformanceManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(HrPerformanceService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly loading = signal(false);
  protected readonly rows = signal<PerformanceReviewRow[]>([]);

  constructor() {
    this.reload();
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected name(row: PerformanceReviewRow): string {
    return this.lang() === 'ar' ? row.employeeNameAr : row.employeeNameEn;
  }

  protected initials(row: PerformanceReviewRow): string {
    return employeeInitials(this.name(row));
  }

  protected reload(): void {
    this.loading.set(true);
    this.api
      .list(1, 50)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (p) => this.rows.set(p.items ?? []) });
  }

  protected remove(row: PerformanceReviewRow): void {
    this.api.delete(row.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => this.reload() });
  }
}
