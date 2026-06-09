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
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferFulfillmentStatusValue,
  type InventoryTransferListItemDto,
} from '../../../../core/inventory/inventory-transfer.model';
import {
  authHasInventoryTransferCreatePermission,
  authHasInventoryTransferEditPermission,
  authHasInventoryTransferViewPermission,
} from '../../../../core/inventory/inventory-transfer-permissions';
import type { InventoryTransfersSummaryDto } from '../../../../core/inventory/inventory-transfer.model';
import { InventoryTransfersService } from '../../../../core/inventory/inventory-transfers.service';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';

@Component({
  selector: 'app-inventory-transfer-management',
  imports: [TranslatePipe],
  templateUrl: './inventory-transfer-management.component.html',
  styleUrl: './inventory-transfer-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryTransferManagementComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly FulfillmentStatus = InventoryTransferFulfillmentStatus;
  private readonly auth = inject(AuthService);
  private readonly transfersApi = inject(InventoryTransfersService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<InventoryTransferListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<InventoryTransfersSummaryDto | null>(null);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly draftWarehouseId = signal('');
  protected readonly draftStatus = signal<string>('');
  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedStatus = signal<InventoryTransferFulfillmentStatusValue | null>(null);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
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
    const maxButtons = 7;
    if (n <= maxButtons) {
      return Array.from({ length: n }, (_, i) => i + 1);
    }
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + maxButtons - 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  protected readonly inTransitRows = computed(() =>
    this.rows().filter(
      (r) =>
        r.fulfillmentStatus === InventoryTransferFulfillmentStatus.InTransit ||
        r.fulfillmentStatus === InventoryTransferFulfillmentStatus.PartiallyReceived,
    ),
  );

  constructor() {
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.error.set(null);
          return this.transfersApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              warehousePublicId: this.appliedWarehouseId() || null,
              status: this.appliedStatus(),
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
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryTransferViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasInventoryTransferCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasInventoryTransferEditPermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected warehouseName(row: InventoryTransferListItemDto, kind: 'from' | 'to'): string {
    if (kind === 'from') {
      return this.i18n.lang() === 'en' ? row.fromWarehouseNameEn : row.fromWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? row.toWarehouseNameEn : row.toWarehouseNameAr;
  }

  protected statusLabel(status: InventoryTransferFulfillmentStatusValue): string {
    return this.i18n.translate(`inventoryTransferManagement.status.${status}`);
  }

  protected statusClass(status: InventoryTransferFulfillmentStatusValue): string {
    switch (status) {
      case InventoryTransferFulfillmentStatus.Draft:
        return 'itm-badge--draft';
      case InventoryTransferFulfillmentStatus.InTransit:
        return 'itm-badge--posted';
      case InventoryTransferFulfillmentStatus.PartiallyReceived:
        return 'itm-badge--partial';
      case InventoryTransferFulfillmentStatus.Received:
        return 'itm-badge--received';
      case InventoryTransferFulfillmentStatus.Cancelled:
        return 'itm-badge--cancelled';
      default:
        return '';
    }
  }

  protected applyFilters(): void {
    const s = this.draftStatus();
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedStatus.set(s ? (Number(s) as InventoryTransferFulfillmentStatusValue) : null);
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
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  protected createTransfer(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/inventory/transfers/new']);
  }

  protected viewTransfer(row: InventoryTransferListItemDto): void {
    void this.router.navigate(['/app/inventory/transfers', row.publicId]);
  }

  protected editTransfer(row: InventoryTransferListItemDto): void {
    if (row.fulfillmentStatus !== InventoryTransferFulfillmentStatus.Draft) {
      return;
    }
    void this.router.navigate(['/app/inventory/transfers', row.publicId, 'edit']);
  }

  protected receiveTransfer(row: InventoryTransferListItemDto): void {
    if (!row.canCurrentUserReceive) {
      return;
    }
    if (
      row.fulfillmentStatus !== InventoryTransferFulfillmentStatus.InTransit &&
      row.fulfillmentStatus !== InventoryTransferFulfillmentStatus.PartiallyReceived
    ) {
      return;
    }
    void this.router.navigate(['/app/inventory/transfers', row.publicId, 'receive']);
  }

  protected exportCsv(): void {
    const header = ['Code', 'From', 'To', 'Date', 'Status', 'Lines', 'Qty'];
    const lines = this.rows().map((r) =>
      [
        r.code,
        this.warehouseName(r, 'from'),
        this.warehouseName(r, 'to'),
        r.transferDate,
        String(r.fulfillmentStatus),
        String(r.lineCount),
        String(r.totalQty),
      ].join(','),
    );
    const blob = new Blob([`\uFEFF${[header.join(','), ...lines].join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'inventory-transfers.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  private ensureUserThenLoad(): void {
    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      summary: this.transfersApi.getSummary().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ warehouses, summary }) => {
        this.warehouses.set(warehouses);
        this.summary.set(summary);
      });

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
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventoryTransferManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
