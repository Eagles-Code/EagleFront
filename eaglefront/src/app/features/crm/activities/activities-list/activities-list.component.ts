import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmActivitiesService } from '../../../../core/crm/crm-activities.service';
import { CrmActivityType, type CrmActivityListItemDto } from '../../../../core/crm/crm-activity.model';
import { CRM_ACTIVITY_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { ScheduleActivityModalComponent } from '../../shared/schedule-activity-modal/schedule-activity-modal.component';
import { activityTypeBadgeClass, activityTypeLabel, formatCrmDate } from '../../crm.util';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-activities-list',
  imports: [
    FormsModule,
    TranslatePipe, RouterLink, ScheduleActivityModalComponent,
    AppDateInputComponent,
  ],
  templateUrl: './activities-list.component.html',
  styleUrl: './activities-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivitiesListComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly activitiesApi = inject(CrmActivitiesService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 15;
  protected readonly pageIndex = signal(0);
  protected readonly completedFilter = signal<string>('all');
  protected readonly typeFilter = signal<string>('all');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly showScheduleModal = signal(false);

  protected readonly loading = signal(false);
  protected readonly rows = signal<CrmActivityListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly CrmActivityType = CrmActivityType;

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.activities.noPermission'), 'activities-list-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const completed = this.completedFilter();
          const type = this.typeFilter();
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.activitiesApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              activityType: type === 'all' ? null : (Number(type) as CrmActivityListItemDto['activityType']),
              isCompleted: completed === 'all' ? null : completed === 'done',
              dueFromUtc: fromUtc,
              dueToUtc: toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => this.refresh());
  }

  protected hasViewPermission(): boolean {
    const p = CRM_ACTIVITY_PERMISSIONS.view;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  protected hasCreatePermission(): boolean {
    const p = CRM_ACTIVITY_PERMISSIONS.create;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  protected hasEditPermission(): boolean {
    const p = CRM_ACTIVITY_PERMISSIONS.edit;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  protected typeLabel(type: number): string {
    return activityTypeLabel(type, this.i18n);
  }

  protected typeClass(type: number): string {
    return activityTypeBadgeClass(type);
  }

  protected dateLabel(value: string | null): string {
    return formatCrmDate(value, this.lang());
  }

  protected openSchedule(): void {
    this.showScheduleModal.set(true);
  }

  protected closeSchedule(): void {
    this.showScheduleModal.set(false);
  }

  protected onActivitySaved(): void {
    this.showScheduleModal.set(false);
    this.refresh();
  }

  protected complete(row: CrmActivityListItemDto): void {
    if (!this.hasEditPermission() || row.isCompleted) {
      return;
    }
    this.activitiesApi
      .complete(row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.refresh(), error: (err) => this.error.set(this.resolveError(err)) });
  }

  protected reschedule(row: CrmActivityListItemDto): void {
    if (!this.hasEditPermission() || row.isCompleted) {
      return;
    }
    const current = row.dueDate ? row.dueDate.slice(0, 16) : '';
    const next = globalThis.prompt?.(this.i18n.translate('crm.activities.reschedulePrompt'), current);
    if (!next) {
      return;
    }
    this.activitiesApi
      .reschedule(row.publicId, new Date(next).toISOString())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.refresh(), error: (err) => this.error.set(this.resolveError(err)) });
  }

  protected onFilterChange(): void {
    this.pageIndex.set(0);
    this.refresh();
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
    this.pageIndex.set(0);
    this.refresh();
  }

  protected goPage(p: number): void {
    this.pageIndex.set(Math.max(0, Math.min(this.totalPages() - 1, p)));
    this.listRequest.next();
  }

  protected refresh(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('crm.activities.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
