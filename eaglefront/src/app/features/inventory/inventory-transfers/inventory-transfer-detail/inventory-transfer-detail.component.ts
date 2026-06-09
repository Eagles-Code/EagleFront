import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { resolveApiError } from '../../../../core/api/resolve-api-error.util';
import { formatDisplayDate } from '../../../../core/i18n/format-display-date.util';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferDetailDto,
  type InventoryTransferFulfillmentStatusValue,
  type InventoryTransferLineDto,
} from '../../../../core/inventory/inventory-transfer.model';
import {
  authHasInventoryTransferEditPermission,
  authHasInventoryTransferViewPermission,
} from '../../../../core/inventory/inventory-transfer-permissions';
import { InventoryTransfersService } from '../../../../core/inventory/inventory-transfers.service';

@Component({
  selector: 'app-inventory-transfer-detail',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './inventory-transfer-detail.component.html',
  styleUrl: './inventory-transfer-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryTransferDetailComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly FulfillmentStatus = InventoryTransferFulfillmentStatus;
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(InventoryTransfersService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly row = signal<InventoryTransferDetailDto | null>(null);

  protected readonly publicId = computed(
    () => this.route.snapshot.paramMap.get('publicId') ?? '',
  );

  constructor() {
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
    switch (status) {
      case InventoryTransferFulfillmentStatus.Draft:
        return 'itd-badge--draft';
      case InventoryTransferFulfillmentStatus.InTransit:
        return 'itd-badge--posted';
      case InventoryTransferFulfillmentStatus.PartiallyReceived:
        return 'itd-badge--partial';
      case InventoryTransferFulfillmentStatus.Received:
        return 'itd-badge--received';
      case InventoryTransferFulfillmentStatus.Cancelled:
        return 'itd-badge--cancelled';
      default:
        return '';
    }
  }

  protected formatDate(dateLike?: string | null): string {
    if (!dateLike) {
      return '—';
    }
    return formatDisplayDate(dateLike, this.i18n.lang());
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
