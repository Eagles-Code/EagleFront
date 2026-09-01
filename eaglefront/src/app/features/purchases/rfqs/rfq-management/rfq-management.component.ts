import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, catchError, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { authHasPurchaseRequestViewPermission } from '../../../../core/purchases/purchase-request-permissions';
import type { RfqListItemDto } from '../../../../core/purchases/rfq.model';
import { RfqStatus } from '../../../../core/purchases/rfq.model';
import { RfqsService } from '../../../../core/purchases/rfqs.service';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-rfq-management',
  imports: [
    FormsModule,
    TranslatePipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './rfq-management.component.html',
  styleUrl: './rfq-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RfqManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(RfqsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly rows = signal<RfqListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 10;
  private readonly reload$ = new Subject<void>();
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) return { from: 0, to: 0, idx };
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('rfqManagement.noPermission'), 'rfq-management-perm-0');
      }
    });

    this.reload$
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              fromUtc,
              toUtc,
            })
            .pipe(
            catchError(() => {
              this.error.set(this.i18n.translate('rfqManagement.loadError'));
              return of({ items: [], pageNumber: 1, pageSize: this.pageSize, totalCount: 0, totalPages: 0 });
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.rows.set(page.items);
        this.totalCount.set(page.totalCount);
      });
    this.reload$.next();
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseRequestViewPermission(this.auth);
  }

  protected statusKey(status: number): string {
    const map: Record<number, string> = {
      [RfqStatus.Draft]: 'rfqManagement.statusDraft',
      [RfqStatus.Sent]: 'rfqManagement.statusSent',
      [RfqStatus.ResponsesReceived]: 'rfqManagement.statusResponses',
      [RfqStatus.Approved]: 'rfqManagement.statusApproved',
      [RfqStatus.Converted]: 'rfqManagement.statusConverted',
      [RfqStatus.Cancelled]: 'rfqManagement.statusCancelled',
    };
    return map[status] ?? 'rfqManagement.statusDraft';
  }

  protected statusClass(status: number): string {
    const map: Record<number, string> = {
      [RfqStatus.Draft]: 'doc-badge--draft',
      [RfqStatus.Sent]: 'doc-badge--sent',
      [RfqStatus.ResponsesReceived]: 'doc-badge--responses',
      [RfqStatus.Approved]: 'doc-badge--approved',
      [RfqStatus.Converted]: 'doc-badge--converted',
      [RfqStatus.Cancelled]: 'doc-badge--cancelled',
    };
    return map[status] ?? 'doc-badge--unknown';
  }

  protected formatDate(dateLike: string): string {
    if (!dateLike) return '—';
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) return '—';
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected goPage(p: number): void {
    this.pageIndex.set(Math.max(0, p - 1));
    this.reload$.next();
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
    this.reload$.next();
  }

  protected winnerName(row: RfqListItemDto): string {
    if (!row.winnerSupplierNameAr && !row.winnerSupplierNameEn) return '—';
    return this.i18n.lang() === 'en'
      ? row.winnerSupplierNameEn || row.winnerSupplierNameAr || '—'
      : row.winnerSupplierNameAr || row.winnerSupplierNameEn || '—';
  }

  protected open(row: RfqListItemDto): void {
    void this.router.navigate(['/app/purchases/rfqs', row.publicId]);
  }

  protected create(): void {
    void this.router.navigate(['/app/purchases/rfqs/new']);
  }

}
