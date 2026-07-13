import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import {
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  AppTableToolbarStartDirective,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../../shared/components';
import { appTableLazyToPageQuery } from '../../../../shared/utils/app-table-lazy.util';
import { ScheduleActivityModalComponent } from '../../shared/schedule-activity-modal/schedule-activity-modal.component';
import { activityTypeBadgeClass, activityTypeLabel, formatCrmDate } from '../../crm.util';

@Component({
  selector: 'app-activities-list',
  imports: [
    TranslatePipe,
    RouterLink,
    ScheduleActivityModalComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
    AppTableToolbarStartDirective,
  ],
  templateUrl: './activities-list.component.html',
  styleUrl: './activities-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivitiesListComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly activitiesApi = inject(CrmActivitiesService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 15,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly completedFilter = signal<string>('all');
  protected readonly typeFilter = signal<string>('all');
  protected readonly showScheduleModal = signal(false);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<CrmActivityListItemDto[]>([]);
  protected readonly totalCount = signal(0);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly CrmActivityType = CrmActivityType;

  protected readonly columns = computed<AppTableColumn[]>(() => [
    {
      field: 'subject',
      header: this.i18n.translate('crm.activities.colSubject'),
      minWidth: '12rem',
    },
    {
      field: 'activityType',
      header: this.i18n.translate('crm.activities.colType'),
      minWidth: '8rem',
    },
    {
      field: 'dueDate',
      header: this.i18n.translate('crm.activities.colDue'),
      minWidth: '9rem',
    },
    {
      field: 'assignedToEmployeeNameEn',
      header: this.i18n.translate('crm.activities.colAssignee'),
      minWidth: '10rem',
    },
    {
      field: 'isCompleted',
      header: this.i18n.translate('crm.leads.colStatus'),
      minWidth: '8rem',
    },
  ]);

  constructor() {
    this.listRequest
      .pipe(
        switchMap((event) => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.lastLazy = event;
          const q = appTableLazyToPageQuery(event);
          const completed = this.completedFilter();
          const type = this.typeFilter();
          return this.activitiesApi
            .listPaged({
              pageNumber: q.pageNumber,
              pageSize: q.pageSize,
              activityType: type === 'all' ? null : (Number(type) as CrmActivityListItemDto['activityType']),
              isCompleted: completed === 'all' ? null : completed === 'done',
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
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

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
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
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next(this.lastLazy);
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
