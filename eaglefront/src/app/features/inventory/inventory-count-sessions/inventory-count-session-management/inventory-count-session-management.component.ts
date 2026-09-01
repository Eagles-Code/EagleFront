import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../../core/ui/app-pagination-nav.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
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
import { Router } from '@angular/router';
import { EMPTY, Subject, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  InventoryCountDocumentStatus,
  type InventoryCountDocumentStatusValue,
  type InventoryCountSessionListItemDto,
} from '../../../../core/inventory/inventory-count-session.model';
import {
  authHasInventoryCountCreatePermission,
  authHasInventoryCountDeletePermission,
  authHasInventoryCountViewPermission,
} from '../../../../core/inventory/inventory-count-session-permissions';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import type { InventoryCountSessionsSummaryDto } from '../../../../core/inventory/inventory-count-session.model';
import { InventoryCountSessionsService } from '../../../../core/inventory/inventory-count-sessions.service';
import { resolveInventoryCountSessionError } from '../inventory-count-session-error.util';
import type { InventoryCountSessionsSummaryQuery } from '../../../../core/inventory/inventory-count-session.model';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';

type StatusTab = 'all' | 'open' | 'posted';

@Component({
  selector: 'app-inventory-count-session-management',
  imports: [
    FormsModule,
    TranslatePipe, PrintExportToolbarComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './inventory-count-session-management.component.html',
  styleUrl: './inventory-count-session-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryCountSessionManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly DocumentStatus = InventoryCountDocumentStatus;
  private readonly auth = inject(AuthService);
  private readonly sessionsApi = inject(InventoryCountSessionsService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.count';

  protected override get reportFileName(): string {
    return 'inventory-count-sessions';
  }

  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<InventoryCountSessionListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<InventoryCountSessionsSummaryDto | null>(null);
  protected readonly statusTab = signal<StatusTab>('all');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryCountSessionManagement.noPermission'), 'inventory-count-session-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const tab = this.statusTab();
          let status: InventoryCountDocumentStatusValue | null = null;
          if (tab === 'open') {
            status = InventoryCountDocumentStatus.Draft;
          } else if (tab === 'posted') {
            status = InventoryCountDocumentStatus.Posted;
          }
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.sessionsApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              status,
              fromUtc,
              toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.rows.set(res.items ?? []);
          this.totalCount.set(res.totalCount ?? 0);
          this.totalPages.set(res.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveInventoryCountSessionError(err, this.i18n));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryCountViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasInventoryCountCreatePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasInventoryCountDeletePermission(this.auth);
  }

  protected sessionTitle(row: InventoryCountSessionListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
  }

  protected warehouseName(row: InventoryCountSessionListItemDto): string {
    return this.i18n.lang() === 'en' ? row.warehouseNameEn : row.warehouseNameAr;
  }

  protected statusLabel(status: InventoryCountDocumentStatusValue): string {
    return this.i18n.translate(`inventoryCountSessionManagement.status.${status}`);
  }

  protected statusClass(status: InventoryCountDocumentStatusValue): string {
    return status === InventoryCountDocumentStatus.Posted ? 'itm-badge--posted' : 'itm-badge--draft';
  }

  protected setTab(tab: StatusTab): void {
    this.statusTab.set(tab);
    this.pageIndex.set(0);
    this.requestLoad();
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
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestLoad();
  }

  protected formatDate(dateLike: string): string {
    if (!dateLike) {
      return '—';
    }
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected createSession(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/inventory/count-sessions/new']);
  }

  protected openSession(row: InventoryCountSessionListItemDto): void {
    void this.router.navigate(['/app/inventory/count-sessions', row.publicId]);
  }

  protected deleteSession(row: InventoryCountSessionListItemDto): void {
    if (!this.hasDeletePermission() || row.status !== InventoryCountDocumentStatus.Draft) {
      return;
    }
    if (!confirm(this.i18n.translate('inventoryCountSessionManagement.actionDelete') + '?')) {
      return;
    }
    this.sessionsApi.delete(row.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.requestLoad(),
      error: (err) => this.error.set(resolveInventoryCountSessionError(err, this.i18n)),
    });
  }

  protected printList(): void {
    super.printReport();
  }

  protected override exportPdf(): void {
    super.exportPdf();
  }

  protected override exportExcel(): void {
    super.exportExcel();
  }

  protected override exportCsv(): void {
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const headers = ['Code', 'Name', 'Warehouse', 'Date', 'Status', 'Progress'];
    return mapListRowsToDocument({
      title: this.i18n.translate('inventoryCountSessionManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.code,
          this.sessionTitle(r),
          this.warehouseName(r),
          r.countDate,
          String(r.status),
          `${r.progressPercent}%`,
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private buildSummaryQuery(): InventoryCountSessionsSummaryQuery {
    const tab = this.statusTab();
    let status: InventoryCountDocumentStatusValue | null = null;
    if (tab === 'open') {
      status = InventoryCountDocumentStatus.Draft;
    } else if (tab === 'posted') {
      status = InventoryCountDocumentStatus.Posted;
    }
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return { status, fromUtc, toUtc };
  }

  private refreshSummary(): void {
    this.sessionsApi
      .getSummary(this.buildSummaryQuery())
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => this.summary.set(summary));
  }

  private ensureUserThenLoad(): void {
    const u = this.auth.user();
    if (u?.permissions?.length) {
      this.requestLoad();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.requestLoad(),
      error: () => this.requestLoad(),
    });
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
    this.refreshSummary();
  }
}
