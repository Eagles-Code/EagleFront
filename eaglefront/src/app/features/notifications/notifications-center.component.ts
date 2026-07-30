import { createToastErrorSignal } from '../../core/ui/transient-message.util';
import { ToastService } from '../../core/ui/toast.service';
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
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { NotificationEventsService } from '../../core/notifications/notification-events.service';
import { formatNotificationDateTime } from '../../core/notifications/notification-time.util';
import { notificationPerformedByLabel } from '../../core/notifications/notification-performed-by.util';
import { notificationRouteFor } from '../../core/notifications/notification-reference.util';
import { openNotification } from '../../core/notifications/notification-open.util';
import {
  NotificationsService,
  type NotificationStatusFilter,
  type UserNotificationDto,
} from '../../core/notifications/notifications.service';

@Component({
  selector: 'app-notifications-center',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './notifications-center.component.html',
  styleUrl: './notifications-center.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsCenterComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(NotificationsService);
  private readonly events = inject(NotificationEventsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = 20;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<NotificationStatusFilter>('All');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly sortBy = signal<'createdAt' | 'status' | 'title'>('createdAt');
  protected readonly descending = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<UserNotificationDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly bulkBusy = signal(false);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx: 0, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    this.listRequest
      .pipe(
        switchMap(() => {
          this.loading.set(true);          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              status: this.statusFilter(),
              search: this.searchQuery(),
              sortBy: this.sortBy(),
              descending: this.descending(),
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
          this.totalPages.set(pr.totalPages);
        },
        error: (err) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveApiError(err, this.i18n));
        },
      });

    this.events.notificationReceived$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh());

    afterNextRender(() => this.refresh());

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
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
    return notificationRouteFor(n);
  }

  protected onItemOpen(n: UserNotificationDto, event?: Event): void {
    if (event) {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.nc-table__actions')) {
        return;
      }
    }
    openNotification(n, {
      router: this.router,
      markRead: (publicId) => this.api.markRead(publicId),
    }, {
      onMarkedRead: () => {
        this.rows.update((rows) =>
          rows.map((r) => (r.publicId === n.publicId ? { ...r, isRead: true } : r)),
        );
      },
    });
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(value.trim());
      this.pageIndex.set(0);
      this.refresh();
    }, 300);
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value as NotificationStatusFilter);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onFromDateChange(value: string): void {
    this.fromDate.set(value);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onToDateChange(value: string): void {
    this.toDate.set(value);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onSortChange(value: string): void {
    this.sortBy.set(value as 'createdAt' | 'status' | 'title');
    this.pageIndex.set(0);
    this.refresh();
  }

  protected toggleSortDirection(): void {
    this.descending.update((v) => !v);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected refresh(): void {
    this.listRequest.next();
  }

  protected goPage(idx: number): void {
    if (idx < 0 || idx >= this.totalPages() || this.loading()) {
      return;
    }
    this.pageIndex.set(idx);
    this.refresh();
  }

  protected rowBusy(n: UserNotificationDto): boolean {
    return this.rowBusyPublicId() === n.publicId || this.loading();
  }

  protected markRead(n: UserNotificationDto): void {
    if (n.isRead || this.rowBusy(n)) {
      return;
    }
    this.onItemOpen(n);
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
          this.pageIndex.set(0);
          this.refresh();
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
}
