import { FormsModule } from '@angular/forms';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, finalize, switchMap } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  ProductionOrderStatus,
  type ProductionOrderListItemDto,
} from '../../../core/manufacturing/production-order.model';
import { resolveProductionOrderErrorKey } from '../../../core/manufacturing/production-order-error.util';
import {
  authHasProductionOrderEditPermission,
  authHasProductionOrderViewPermission,
} from '../../../core/manufacturing/production-order-permissions';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import {
  canReceiveProduction,
  formatProductionOrderDate,
  productionOrderProductName,
  productionOrderStatusBadgeClass,
  productionOrderStatusLabelKey,
} from '../production-order.util';

type ReceivableStatusFilter =
  | typeof ProductionOrderStatus.Released
  | typeof ProductionOrderStatus.InProgress;

@Component({
  selector: 'app-production-receipt-hub',
  imports: [
    FormsModule,
    TranslatePipe, DecimalPipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './production-receipt-hub.component.html',
  styleUrl: './production-receipt-hub.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionReceiptHubComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProductionOrdersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly ProductionOrderStatus = ProductionOrderStatus;
  protected readonly statusFilter = signal<ReceivableStatusFilter>(ProductionOrderStatus.Released);
  protected readonly pageSize = 10;

  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly rows = signal<ProductionOrderListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly statusLabelKey = productionOrderStatusLabelKey;
  protected readonly statusBadgeClass = productionOrderStatusBadgeClass;
  protected readonly formatDate = formatProductionOrderDate;

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: this.rows() };
    }
    return {
      from: idx * ps + 1,
      to: Math.min(total, (idx + 1) * ps),
      idx,
      slice: this.rows(),
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionReceiptHub.noPermission'), 'production-receipt-hub-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              status: this.statusFilter(),
              fromDate: this.appliedFromDate().trim() || null,
              toDate: this.appliedToDate().trim() || null,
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
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => this.refresh());
  }

  protected hasViewPermission(): boolean {
    return authHasProductionOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasProductionOrderEditPermission(this.auth);
  }

  protected canOpenReceipt(row: ProductionOrderListItemDto): boolean {
    return canReceiveProduction(row.status) && this.hasEditPermission();
  }

  protected productName(row: ProductionOrderListItemDto): string {
    return productionOrderProductName(row, this.i18n.lang());
  }

  protected setStatusFilter(filter: ReceivableStatusFilter): void {
    if (this.statusFilter() === filter) {
      return;
    }
    this.statusFilter.set(filter);
    this.pageIndex.set(0);
    this.refresh();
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

  protected refresh(): void {
    this.listRequest.next();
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

  protected goToPage(page: number): void {
    const idx = page - 1;
    if (idx < 0 || idx >= this.totalPages()) {
      return;
    }
    this.pageIndex.set(idx);
    this.refresh();
  }

  protected openReceipt(publicId: string): void {
    void this.router.navigate([
      '/app/manufacturing/production-orders',
      publicId,
      'production-receipt',
    ]);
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
      return this.i18n.translate('manufacturingProductionReceiptHub.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
