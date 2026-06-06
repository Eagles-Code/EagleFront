import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HrDisciplinaryService, type DisciplinaryRow } from '../../../core/hr/hr-disciplinary.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { employeeInitials } from '../employee.util';

@Component({
  selector: 'app-hr-disciplinary-management',
  imports: [TranslatePipe],
  templateUrl: './hr-disciplinary-management.component.html',
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrDisciplinaryManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(HrDisciplinaryService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly rows = signal<DisciplinaryRow[]>([]);

  constructor() {
    this.api.list(1, 50).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (p) => this.rows.set(p.items ?? []) });
  }

  protected name(row: DisciplinaryRow): string {
    return this.i18n.lang() === 'ar' ? row.employeeNameAr : row.employeeNameEn;
  }

  protected initials(row: DisciplinaryRow): string {
    return employeeInitials(this.name(row));
  }

  protected remove(row: DisciplinaryRow): void {
    this.api.delete(row.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => this.api.list(1, 50).subscribe({ next: (p) => this.rows.set(p.items ?? []) }) });
  }
}
