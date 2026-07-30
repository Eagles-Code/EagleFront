import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {createToastErrorSignal, createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, from, of } from 'rxjs';
import { catchError, concatMap, finalize, last } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { InventoryBalancesService } from '../../../core/inventory/inventory-balances.service';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import type {
  ProductionOrderComponentDto,
  ProductionOrderDetailDto,
} from '../../../core/manufacturing/production-order.model';
import { resolveProductionOrderErrorKey } from '../../../core/manufacturing/production-order-error.util';
import {
  authHasProductionOrderEditPermission,
  authHasProductionOrderViewPermission,
} from '../../../core/manufacturing/production-order-permissions';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import {
  canIssueMaterial,
} from '../production-order.util';
import {
  availableQtyFromBalance,
  computeIssueProgress,
  issueQtyForRow,
  isShortage,
  matchComponentByScan,
  validateIssueQty,
  type MaterialIssueValidationErrorKey,
} from './material-issue.util';

interface MaterialIssueRowView {
  component: ProductionOrderComponentDto;
  availableQty: number | null;
  issueQty: number;
  validationError: MaterialIssueValidationErrorKey | null;
  highlighted: boolean;
}

@Component({
  selector: 'app-material-issue',
  imports: [RouterLink, TranslatePipe, DecimalPipe],
  templateUrl: './material-issue.component.html',
  styleUrl: './material-issue.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaterialIssueComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ProductionOrdersService);
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly balancesLoading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<ProductionOrderDetailDto | null>(null);
  protected readonly warehouse = signal<WarehouseLookupItem | null>(null);
  protected readonly rows = signal<MaterialIssueRowView[]>([]);
  protected readonly scanInput = signal('');

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly progress = computed(() =>
    computeIssueProgress(this.rows().map((row) => row.component)),
  );

  protected readonly canSubmit = computed(() => {
    if (!this.hasEditPermission() || this.submitting()) {
      return false;
    }
    const d = this.detail();
    if (!d || !canIssueMaterial(d.status)) {
      return false;
    }
    return this.rows().some((row) => row.issueQty > 0 && !row.validationError);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingMaterialIssue.noPermission'), 'material-issue-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasProductionOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasProductionOrderEditPermission(this.auth);
  }

  protected componentName(row: ProductionOrderComponentDto): string {
    return this.i18n.lang() === 'en' ? row.productNameEn : row.productNameAr;
  }

  protected warehouseLabel(): string {
    const wh = this.warehouse();
    if (!wh) {
      return '—';
    }
    const name = this.i18n.lang() === 'en' ? wh.nameEn : wh.nameAr;
    return wh.code?.trim() ? `${name} (${wh.code})` : name;
  }

  protected isRowShortage(row: MaterialIssueRowView): boolean {
    return isShortage(row.component.remainingQty, row.availableQty);
  }

  protected formatQty(qty: number | null): string {
    if (qty === null || !Number.isFinite(qty)) {
      return '—';
    }
    return qty.toLocaleString(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    });
  }

  protected backToHub(): void {
    void this.router.navigate(['/app/manufacturing/material-issue']);
  }

  protected onScanInput(value: string): void {
    this.scanInput.set(value);
  }

  protected applyScan(): void {
    const code = this.scanInput().trim();
    if (!code) {
      return;
    }
    const components = this.rows().map((row) => row.component);
    const match = matchComponentByScan(code, components);
    if (!match) {
      this.error.set(this.i18n.translate('manufacturingMaterialIssue.scanNotFound'));
      return;
    }
    this.rows.update((rows) =>
      rows.map((row) => {
        if (row.component.publicId !== match.publicId) {
          return { ...row, highlighted: false };
        }
        const issueQty = issueQtyForRow(row.component.remainingQty, row.availableQty);
        const validationError = validateIssueQty(issueQty, row.component.remainingQty, row.availableQty);
        return { ...row, issueQty, validationError, highlighted: true };
      }),
    );
    this.scanInput.set('');
  }

  protected onScanKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.applyScan();
    }
  }

  protected onIssueQtyChange(publicId: string, rawValue: string): void {
    const qty = Number.parseFloat(rawValue);
    this.rows.update((rows) =>
      rows.map((row) => {
        if (row.component.publicId !== publicId) {
          return row;
        }
        const issueQty = Number.isFinite(qty) ? qty : 0;
        const validationError = validateIssueQty(
          issueQty,
          row.component.remainingQty,
          row.availableQty,
        );
        return { ...row, issueQty, validationError };
      }),
    );
  }

  protected issueAllAvailable(): void {
    this.rows.update((rows) =>
      rows.map((row) => {
        const issueQty = issueQtyForRow(row.component.remainingQty, row.availableQty);
        const validationError = validateIssueQty(
          issueQty,
          row.component.remainingQty,
          row.availableQty,
        );
        return { ...row, issueQty, validationError };
      }),
    );
  }

  protected confirmIssue(): void {
    const id = this.publicId();
    const d = this.detail();
    if (!id || !d || !this.canSubmit()) {
      return;
    }

    const toIssue = this.rows().filter((row) => row.issueQty > 0 && !row.validationError);
    if (toIssue.length === 0) {
      this.error.set(this.i18n.translate('manufacturingMaterialIssue.errors.nothingToIssue'));
      return;
    }

    this.submitting.set(true);
    from(toIssue)
      .pipe(
        concatMap((row) =>
          this.api.issueMaterial(id, {
            componentPublicId: row.component.publicId,
            qty: row.issueQty,
          }),
        ),
        last(),
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('manufacturingMaterialIssue.confirmSuccess'));
          this.load();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private load(): void {
    const id = this.publicId();
    if (!id || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.api
      .getByPublicId(id)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detail) => {
          if (!canIssueMaterial(detail.status)) {
            this.error.set(this.i18n.translate('manufacturingMaterialIssue.invalidStatus'));
            void this.router.navigate(['/app/manufacturing/production-orders', id]);
            return;
          }
          this.detail.set(detail);
          this.loadWarehouse(detail.sourceWarehousePublicId, detail.branchPublicId);
          this.loadComponentsWithBalances(id, detail.sourceWarehousePublicId);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadWarehouse(warehousePublicId: string, branchPublicId: string): void {
    this.warehousesApi
      .lookup({ branchPublicId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          const match = items.find((item) => item.publicId === warehousePublicId) ?? null;
          this.warehouse.set(match);
        },
        error: () => this.warehouse.set(null),
      });
  }

  private loadComponentsWithBalances(orderPublicId: string, warehousePublicId: string): void {
    this.balancesLoading.set(true);
    this.api
      .getComponents(orderPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (components) => {
          const issueable = components.filter((row) => !row.isByProduct);
          if (issueable.length === 0) {
            this.rows.set([]);
            this.balancesLoading.set(false);
            return;
          }
          const requests = issueable.map((component) =>
            this.balancesApi
              .listPaged({
                pageNumber: 1,
                pageSize: 1,
                warehousePublicId,
                productPublicId: component.componentProductPublicId,
              })
              .pipe(
                catchError(() =>
                  of({ items: [], pageNumber: 1, pageSize: 1, totalCount: 0, totalPages: 0 }),
                ),
              ),
          );
          forkJoin(requests)
            .pipe(
              finalize(() => this.balancesLoading.set(false)),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: (results) => {
                this.rows.set(
                  issueable.map((component, index) => {
                    const balance = results[index]?.items?.[0];
                    const availableQty = balance
                      ? availableQtyFromBalance(balance.onHandQty, balance.reservedQty)
                      : null;
                    return {
                      component,
                      availableQty,
                      issueQty: 0,
                      validationError: null,
                      highlighted: false,
                    };
                  }),
                );
              },
              error: () => {
                this.rows.set(
                  issueable.map((component) => ({
                    component,
                    availableQty: null,
                    issueQty: 0,
                    validationError: null,
                    highlighted: false,
                  })),
                );
              },
            });
        },
        error: () => {
          this.balancesLoading.set(false);
          this.rows.set([]);
        },
      });
  }

  private resolveError(err: unknown): string {
    const key = resolveProductionOrderErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('manufacturingMaterialIssue.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
