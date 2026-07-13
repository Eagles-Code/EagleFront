import { NgClass } from '@angular/common';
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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { resolveApiError } from '../../../../core/api/resolve-api-error.util';
import { formatDisplayDate } from '../../../../core/i18n/format-display-date.util';
import type { LocaleId } from '../../../../core/i18n/locale.util';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { mapInventoryTransferDetailToDocument } from '../../../../core/inventory/inventory-transfer-print.mapper';
import { inventoryTransferFulfillmentStatusBadgeClass } from '../../../../core/inventory/inventory-transfer-status.util';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferDetailDto,
  type InventoryTransferFulfillmentStatusValue,
  type InventoryTransferLineDto,
} from '../../../../core/inventory/inventory-transfer.model';
import {
  authCanPrintInventoryTransfer,
  authHasInventoryTransferEditPermission,
  authHasInventoryTransferViewPermission,
} from '../../../../core/inventory/inventory-transfer-permissions';
import { InventoryTransfersService } from '../../../../core/inventory/inventory-transfers.service';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-inventory-transfer-detail',
  imports: [
    NgClass,
    RouterLink,
    TranslatePipe,
    PrintExportToolbarComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './inventory-transfer-detail.component.html',
  styleUrl: './inventory-transfer-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryTransferDetailComponent extends BaseReportComponent {
  protected readonly FulfillmentStatus = InventoryTransferFulfillmentStatus;
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(InventoryTransfersService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.transfer';
  protected override readonly printDocumentKind = 'inventory-transfer';

  protected override get reportFileName(): string {
    const code = this.row()?.code;
    return code ? `inventory-transfer-${code}` : 'inventory-transfer';
  }

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly row = signal<InventoryTransferDetailDto | null>(null);

  protected readonly publicId = computed(
    () => this.route.snapshot.paramMap.get('publicId') ?? '',
  );

  protected readonly pageTitle = computed(() => {
    const r = this.row();
    return r
      ? `${this.i18n.translate('inventoryTransferDetail.pageTitle')} #${r.code}`
      : this.i18n.translate('inventoryTransferDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const r = this.row();
    return r ? this.warehouseName('from') + ' → ' + this.warehouseName('to') : null;
  });

  constructor() {
    super();
    afterNextRender(() => this.ensureDefaultTemplate());
    this.loadDetail();
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryTransferViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasInventoryTransferEditPermission(this.auth);
  }

  protected canEdit(): boolean {
    const r = this.row();
    return !!r && r.fulfillmentStatus === InventoryTransferFulfillmentStatus.Draft && this.hasEditPermission();
  }

  protected canReceive(): boolean {
    const r = this.row();
    return !!r && r.canCurrentUserReceive && this.hasEditPermission();
  }

  protected showNotResponsibleHint(): boolean {
    const r = this.row();
    if (!r || !this.hasEditPermission()) {
      return false;
    }
    const receivable =
      r.fulfillmentStatus === InventoryTransferFulfillmentStatus.InTransit ||
      r.fulfillmentStatus === InventoryTransferFulfillmentStatus.PartiallyReceived;
    return receivable && !r.canCurrentUserReceive;
  }

  protected warehouseName(kind: 'from' | 'to'): string {
    const r = this.row();
    if (!r) {
      return '—';
    }
    if (kind === 'from') {
      return this.i18n.lang() === 'en' ? r.fromWarehouseNameEn : r.fromWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? r.toWarehouseNameEn : r.toWarehouseNameAr;
  }

  protected productName(line: InventoryTransferLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected unitName(line: InventoryTransferLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected statusLabel(status: InventoryTransferFulfillmentStatusValue): string {
    return this.i18n.translate(`inventoryTransferManagement.status.${status}`);
  }

  protected statusClass(status: InventoryTransferFulfillmentStatusValue): string {
    return inventoryTransferFulfillmentStatusBadgeClass(status);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('complete') || className.includes('received') || className.includes('fulfilled')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft') || className.includes('transit')) return 'warn';
    if (className.includes('cancel')) return 'danger';
    return 'info';
  }

  protected formatDate(dateLike?: string | null): string {
    if (!dateLike) {
      return '—';
    }
    return formatDisplayDate(dateLike, this.i18n.lang());
  }

  protected printTransfer(): void {
    if (!this.row() || !authCanPrintInventoryTransfer(this.auth)) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (!this.row()) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (!this.row()) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (!this.row()) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const detail = this.row()!;
    return mapInventoryTransferDetailToDocument({
      detail,
      locale: this.lang() as LocaleId,
      i18n: this.i18n,
      statusLabel: (status) => this.statusLabel(status),
      warehouseName: (kind) => this.warehouseName(kind),
      productName: (line) => this.productName(line),
      unitName: (line) => this.unitName(line),
      formatDate: (value) => this.formatDate(value),
    });
  }

  private loadDetail(): void {
    const pid = this.publicId();
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getByPublicId(pid)
      .pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((d) => this.row.set(d));
  }

  private resolveError(err: unknown): string {
    return resolveApiError(err, this.i18n, {
      forbiddenKey: 'inventoryTransferManagement.errorForbidden',
    });
  }
}
