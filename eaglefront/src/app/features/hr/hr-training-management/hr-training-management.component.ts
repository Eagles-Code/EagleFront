import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { HrTrainingService, type TrainingRecordRow } from '../../../core/hr/hr-training.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-hr-training-management',
  imports: [TranslatePipe],
  templateUrl: './hr-training-management.component.html',
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrTrainingManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(HrTrainingService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly rows = signal<TrainingRecordRow[]>([]);
  protected readonly loading = signal(true);

  constructor() {
    this.reload();
  }

  private reload(): void {
    this.loading.set(true);
    this.api
      .list(1, 50)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.rows.set(p.items ?? []);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected title(row: TrainingRecordRow): string {
    return this.i18n.lang() === 'ar' ? row.titleAr : row.titleEn;
  }

  protected remove(row: TrainingRecordRow): void {
    this.api.delete(row.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => this.reload() });
  }
}
