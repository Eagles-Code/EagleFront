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
import { Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { NotificationEventsService } from '../../core/notifications/notification-events.service';
import { formatNotificationDateTime } from '../../core/notifications/notification-time.util';
import { notificationPerformedByLabel } from '../../core/notifications/notification-performed-by.util';
import { notificationReferenceRoute } from '../../core/notifications/notification-reference.util';
import {
  NotificationsService,
  type NotificationStatusFilter,
  type UserNotificationDto,
} from '../../core/notifications/notifications.service';
import {
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  AppTableToolbarStartDirective,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../shared/components';
import { appTableLazyToPageQuery } from '../../shared/utils/app-table-lazy.util';

@Component({
  selector: 'app-notifications-center',
  imports: [RouterLink, TranslatePipe, AppTableComponent, AppTableCellDirective, AppTableActionsDirective, AppTableToolbarStartDirective],
  templateUrl: './notifications-center.component.html',
  styleUrl: './notifications-center.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsCenterComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(NotificationsService);
  private readonly events = inject(NotificationEventsService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = { first: 0, rows: 20, sortField: 'createdAt', sortOrder: -1, globalFilter: '', filters: {} };

  protected readonly lang = this.i18n.lang;
  protected readonly statusFilter = signal<NotificationStatusFilter>('All');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly sortBy = signal<'createdAt' | 'status' | 'title'>('createdAt');
  protected readonly descending = signal(true);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<UserNotificationDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly bulkBusy = signal(false);

  protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'titleEn', header: this.i18n.translate('notifications.colTitle'), sortable: true },
    { field: 'performedByNameEn', header: this.i18n.translate('notifications.colPerformedBy') },
    { field: 'messageEn', header: this.i18n.translate('notifications.colBody') },
    { field: 'createdAt', header: this.i18n.translate('notifications.colCreatedAt'), sortable: true },
    { field: 'isRead', header: this.i18n.translate('notifications.colStatus') },
  ]);

  constructor() {
    this.listRequest
      .pipe(
        switchMap((event) => {
          this.loading.set(true);
          this.error.set(null);
          this.lastLazy = event;
          const q = appTableLazyToPageQuery(event);
          const sortBy =
            q.sortBy === 'createdAt' || q.sortBy === 'status' || q.sortBy === 'title'
              ? q.sortBy
              : this.sortBy();
          return this.api
            .listPaged({
              pageNumber: q.pageNumber,
              pageSize: q.pageSize,
              status: this.statusFilter(),
              search: q.search,
              sortBy,
              descending: q.sortBy ? q.descending : this.descending(),
              fromDate: this.fromDate() || undefined,
              toDate: this.toDate() || undefined,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount);
        },
        error: (err) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.error.set(resolveApiError(err, this.i18n));
        },
      });

    this.events.notificationReceived$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh());

    afterNextRender(() => this.refresh());

  }

  protected titleFor(n: UserNotificationDto): string {
    return this.lang() === 'en' ? n.titleEn : n.titleAr;
  }

  protected messageFor(n: UserNotificationDto): string {
    return this.lang() === 'en' ? (n.messageEn ?? '') : (n.messageAr ?? '');
  }

  protected performedByFor(n: UserNotificationDto): string {
    return notificationPerformedByLabel(
      this.lang(),
      n,
      this.i18n.translate('notifications.systemActor'),
    );
  }

  protected dateFor(n: UserNotificationDto): string {
    return formatNotificationDateTime(n.createdAt, this.lang());
  }

  protected linkFor(n: UserNotificationDto): string[] | null {
    return notificationReferenceRoute(n.referenceEntityType, n.referenceEntityPublicId);
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value as NotificationStatusFilter);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onFromDateChange(value: string): void {
    this.fromDate.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onToDateChange(value: string): void {
    this.toDate.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onSortChange(value: string): void {
    this.sortBy.set(value as 'createdAt' | 'status' | 'title');
    this.listRequest.next({ ...this.lastLazy, first: 0, sortField: value });
  }

  protected toggleSortDirection(): void {
    this.descending.update((v) => !v);
    this.listRequest.next({ ...this.lastLazy, first: 0, sortOrder: this.descending() ? -1 : 1 });
  }

  protected refresh(): void {
    this.listRequest.next(this.lastLazy);
  }

  protected rowBusy(n: UserNotificationDto): boolean {
    return this.rowBusyPublicId() === n.publicId || this.loading();
  }

  protected markRead(n: UserNotificationDto): void {
    if (n.isRead || this.rowBusy(n)) {
      return;
    }
    this.rowBusyPublicId.set(n.publicId);
    this.api
      .markRead(n.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refresh(),
        error: (err) => this.error.set(resolveApiError(err, this.i18n)),
      });
  }

  protected markUnread(n: UserNotificationDto): void {
    if (!n.isRead || this.rowBusy(n)) {
      return;
    }
    this.rowBusyPublicId.set(n.publicId);
    this.api
      .markUnread(n.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refresh(),
        error: (err) => this.error.set(resolveApiError(err, this.i18n)),
      });
  }

  protected markAllRead(): void {
    if (this.bulkBusy() || this.loading() || this.totalCount() === 0) {
      return;
    }
    this.bulkBusy.set(true);
    this.api
      .markAllRead()
      .pipe(finalize(() => this.bulkBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refresh(),
        error: (err) => this.error.set(resolveApiError(err, this.i18n)),
      });
  }

  protected confirmDeleteAll(): void {
    if (this.bulkBusy() || this.loading() || this.totalCount() === 0) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('notifications.confirmDeleteAll'))) {
      return;
    }
    this.bulkBusy.set(true);
    this.api
      .deleteAll()
      .pipe(finalize(() => this.bulkBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.listRequest.next({ ...this.lastLazy, first: 0 });
        },
        error: (err) => this.error.set(resolveApiError(err, this.i18n)),
      });
  }

  protected confirmDelete(n: UserNotificationDto): void {
    if (this.rowBusy(n)) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('notifications.confirmDelete'))) {
      return;
    }
    this.rowBusyPublicId.set(n.publicId);
    this.api
      .delete(n.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refresh(),
        error: (err) => this.error.set(resolveApiError(err, this.i18n)),
      });
  }

  protected onLazyLoad(event: AppTableLazyEvent): void { this.listRequest.next(event); }
}
