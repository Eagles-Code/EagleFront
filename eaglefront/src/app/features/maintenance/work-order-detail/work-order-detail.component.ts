import {createToastErrorSignal, createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import { CurrencyAmountPipe } from '../../../core/currency';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Subject,
  catchError,
  debounceTime,
  finalize,
  map,
  of,
  switchMap,
  throwError,
} from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { InventorySerialStatus } from '../../../core/inventory/inventory-serial.model';
import { InventorySerialsService } from '../../../core/inventory/inventory-serials.service';
import {
  MaintenanceWorkOrderStatus,
  type MaintenanceWorkOrderDetailDto,
  type MaintenanceWorkOrderPartLineDto,
  type MaintenanceWorkOrderStatusValue,
} from '../../../core/maintenance/maintenance-work-order.model';
import {
  authHasMaintenanceWorkOrderApprovePermission,
  authHasMaintenanceWorkOrderDeletePermission,
  authHasMaintenanceWorkOrderEditPermission,
  authHasMaintenanceWorkOrderPrintPermission,
  authHasMaintenanceWorkOrderViewPermission,
} from '../../../core/maintenance/maintenance-work-order-permissions';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import {
  filterOpeningBalanceProducts,
  findExactOpeningBalanceProduct,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../core/products/products.service';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import { resolveMaintenanceWorkOrderError } from '../work-orders/work-order-error.util';
import { buildMaintenanceWorkOrderPrintDocument } from '../work-orders/work-order-print.util';
import { WorkOrderLifecyclePanelComponent } from '../work-order-lifecycle-panel/work-order-lifecycle-panel.component';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import {
  formatWorkOrderDate,
  workOrderCanComplete,
  workOrderCanModifyParts,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SERIAL_VERIFY_DEBOUNCE_MS = 400;
const MAX_VOUCHER_SIZE_BYTES = 5 * 1024 * 1024;

@Component({
  selector: 'app-work-order-detail',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, DecimalPipe, WorkOrderLifecyclePanelComponent,
    CurrencyAmountPipe,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './work-order-detail.component.html',
  styleUrls: ['./work-order-detail.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkOrderDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  protected readonly MaintenanceWorkOrderStatus = MaintenanceWorkOrderStatus;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly productsApi = inject(ProductsService);
  private readonly serialsApi = inject(InventorySerialsService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly printExport = inject(PrintExportFacade);
  private readonly productSearchRequest = new Subject<string>();
  private readonly partSerialRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);  protected readonly message = createTransientMessageSignal();
  protected readonly row = signal<MaintenanceWorkOrderDetailDto | null>(null);
  protected readonly partModalOpen = signal(false);
  protected readonly invoiceModalOpen = signal(false);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productSearch = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly productCatalogLoading = signal(false);
  protected readonly partProductHasSerial = signal(false);
  protected readonly serialVerifying = signal(false);
  protected readonly serialVerified = signal(false);
  protected readonly serialVerifyMessage = signal<string | null>(null);

  protected readonly partForm = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    unitPrice: [0, [Validators.required, Validators.min(0)]],
    serialNo: [''],
  });

  protected readonly invoiceForm = this.fb.nonNullable.group({
    invoiceDate: [this.todayIso(), Validators.required],
    settlement: ['cash'],
    paidAmount: [0, [Validators.min(0)]],
    dueDate: [''],
  });

  /** Tracks the latest invoice-form value so template-bound computeds react to user input. */
  private readonly invoiceFormValue = signal(this.invoiceForm.getRawValue());

  protected readonly voucherFile = signal<File | null>(null);

  protected readonly invoiceSettlements: ReadonlyArray<{ value: string; labelKey: string }> = [
    { value: 'cash', labelKey: 'maintenanceWorkOrderDetail.settlementCash' },
    { value: 'credit', labelKey: 'maintenanceWorkOrderDetail.settlementCredit' },
  ];

  protected readonly invoiceTotal = computed(() => this.row()?.partsSubTotal ?? 0);

  protected readonly invoiceIsCredit = computed(() => this.invoiceFormValue().settlement === 'credit');

  /** Effective amount paid up-front, clamped to the invoice total. */
  protected readonly invoicePaidAmount = computed(() => {
    if (this.invoiceIsCredit()) {
      return 0;
    }
    const raw = Number(this.invoiceFormValue().paidAmount) || 0;
    return Math.min(Math.max(raw, 0), this.invoiceTotal());
  });

  protected readonly invoiceRemaining = computed(() =>
    Math.max(this.invoiceTotal() - this.invoicePaidAmount(), 0),
  );

  /** Remainder is on account, so a due date is needed. */
  protected readonly invoiceNeedsDueDate = computed(() => this.invoiceRemaining() > 0.02);

  protected onVoucherSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      this.voucherFile.set(null);
      return;
    }
    if (file.size > MAX_VOUCHER_SIZE_BYTES) {
      this.message.set(this.i18n.translate('maintenanceWorkOrderDetail.voucherTooLarge'));
      input.value = '';
      this.voucherFile.set(null);
      return;
    }
    this.voucherFile.set(file);
  }

  protected clearVoucher(): void {
    this.voucherFile.set(null);
  }

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.productSearch().trim();
    if (!q) {
      return [];
    }
    const local = filterOpeningBalanceProducts(this.productOptions(), q, 15);
    const seen = new Set(local.map((p) => p.publicId));
    const merged = [...local];
    for (const row of this.apiProductHints()) {
      if (!seen.has(row.publicId)) {
        seen.add(row.publicId);
        merged.push(row);
      }
    }
    return merged.slice(0, 20);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceWorkOrderDetail.noPermission'), 'work-order-detail-perm-0');
      }
    });

    this.loadDetail();

    this.invoiceForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.invoiceFormValue.set(this.invoiceForm.getRawValue()));

    this.productsApi
      .lookup({ includeInactive: false })
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.productOptions.set(items.map((p) => toOpeningBalanceProductOption(p))));

    this.productSearchRequest
      .pipe(
        debounceTime(PRODUCT_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.apiProductHints.set([]);
            return EMPTY;
          }
          this.productCatalogLoading.set(true);
          return this.productsApi
            .listPaged({ pageNumber: 1, pageSize: 25, search: trimmed, includeInactive: false })
            .pipe(
              map((page) => (page.items ?? []).map((row) => toOpeningBalanceProductOption(row))),
              catchError(() => of([] as OpeningBalanceProductOption[])),
              finalize(() => this.productCatalogLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.apiProductHints.set(items));

    // Auto-verify the spare-part serial against the warehouse as the user types (no button).
    this.partSerialRequest
      .pipe(
        debounceTime(SERIAL_VERIFY_DEBOUNCE_MS),
        switchMap((serial) => {
          const workOrder = this.row();
          const productPublicId = this.productId() || this.partForm.controls.productPublicId.value;
          const serialNo = serial.trim();
          if (!workOrder || !productPublicId || !serialNo) {
            this.serialVerifying.set(false);
            this.serialVerified.set(false);
            this.serialVerifyMessage.set(null);
            return EMPTY;
          }
          this.serialVerifying.set(true);
          this.serialVerifyMessage.set(null);
          return this.verifySerialInWarehouse(serialNo, productPublicId, workOrder.warehousePublicId).pipe(
            catchError(() => of(false)),
            finalize(() => this.serialVerifying.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((ok) => {
        this.serialVerified.set(ok);
        this.serialVerifyMessage.set(
          ok
            ? this.i18n.translate('maintenanceWorkOrderDetail.partSerialVerifySuccess')
            : this.i18n.translate('maintenanceWorkOrderDetail.partSerialVerifyFailed'),
        );
      });

    this.partForm.controls.serialNo.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.serialVerified.set(false);
        this.serialVerifyMessage.set(null);
        this.partSerialRequest.next(value ?? '');
      });
  }

  protected hasViewPermission(): boolean {
    return authHasMaintenanceWorkOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasMaintenanceWorkOrderEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasMaintenanceWorkOrderApprovePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasMaintenanceWorkOrderDeletePermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasMaintenanceWorkOrderPrintPermission(this.auth);
  }

  protected canAddPart(): boolean {
    const r = this.row();
    return !!r && workOrderCanModifyParts(r.status) && this.hasEditPermission();
  }

  protected canComplete(): boolean {
    const r = this.row();
    return (
      !!r &&
      workOrderCanComplete(r.status) &&
      r.parts.length > 0 &&
      this.hasEditPermission()
    );
  }

  protected canCancel(): boolean {
    const r = this.row();
    return (
      !!r &&
      r.status !== MaintenanceWorkOrderStatus.Closed &&
      r.status !== MaintenanceWorkOrderStatus.Completed &&
      r.status !== MaintenanceWorkOrderStatus.Cancelled &&
      this.hasDeletePermission()
    );
  }

  protected canCreateInvoice(): boolean {
    const r = this.row();
    return (
      !!r &&
      (r.status === MaintenanceWorkOrderStatus.ReadyForInvoice ||
        r.status === MaintenanceWorkOrderStatus.ReadyForDelivery) &&
      !r.linkedSalesInvoicePublicId &&
      this.hasApprovePermission()
    );
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en : ar;
  }

  protected statusLabel(status: MaintenanceWorkOrderStatusValue): string {
    return workOrderStatusLabel(this.i18n, status);
  }

  protected statusClass(status: MaintenanceWorkOrderStatusValue): string {
    return workOrderStatusBadgeClass(status);
  }

  protected formatDate(dateLike?: string | null): string {
    return formatWorkOrderDate(this.i18n, dateLike);
  }

  protected problemDescription(r: MaintenanceWorkOrderDetailDto): string {
    const ar = r.notesAr?.trim();
    const en = r.notesEn?.trim();
    if (this.i18n.lang() === 'en') {
      return en || ar || '';
    }
    return ar || en || '';
  }

  protected partProductName(line: MaintenanceWorkOrderPartLineDto): string {
    return this.localizedName(line.productNameAr, line.productNameEn);
  }

  protected partUnitName(line: MaintenanceWorkOrderPartLineDto): string {
    return this.localizedName(line.unitNameAr, line.unitNameEn);
  }

  protected productOptionLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected openPartModal(): void {
    if (!this.canAddPart()) {
      return;
    }
    this.partForm.reset({ productPublicId: '', qty: 1, unitPrice: 0, serialNo: '' });
    this.productSearch.set('');
    this.productId.set('');
    this.partProductHasSerial.set(false);
    this.serialVerified.set(false);
    this.serialVerifyMessage.set(null);
    this.partModalOpen.set(true);
  }

  protected closePartModal(): void {
    if (this.submitting()) {
      return;
    }
    this.partModalOpen.set(false);
  }

  protected openInvoiceModal(): void {
    if (!this.canCreateInvoice()) {
      return;
    }
    this.voucherFile.set(null);
    this.invoiceForm.reset({
      invoiceDate: this.todayIso(),
      settlement: 'cash',
      paidAmount: this.row()?.partsSubTotal ?? 0,
      dueDate: this.todayIso(),
    });
    this.invoiceModalOpen.set(true);
  }

  protected closeInvoiceModal(): void {
    if (this.submitting()) {
      return;
    }
    this.invoiceModalOpen.set(false);
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.partForm.patchValue({ productPublicId: '', serialNo: '' });
    this.partProductHasSerial.set(false);
    this.serialVerified.set(false);
    this.serialVerifyMessage.set(null);
    this.productPickerOpen.set(value.trim().length > 0);
    this.productSearchRequest.next(value);
  }

  protected onProductSearchBlur(): void {
    queueMicrotask(() => this.productPickerOpen.set(false));
  }

  protected selectPartProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.partForm.patchValue({ productPublicId: p.publicId, serialNo: '' });
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.apiProductHints.set([]);
    this.serialVerified.set(false);
    this.serialVerifyMessage.set(null);
    this.productsApi.getByPublicId(p.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (detail) => {
        this.partProductHasSerial.set(detail.hasSerial);
        if (detail.hasSerial) {
          this.partForm.patchValue({ qty: 1 });
        }
        if (detail.salePrice != null && detail.salePrice > 0) {
          this.partForm.patchValue({ unitPrice: detail.salePrice });
        }
      },
    });
  }

  protected confirmAddPart(): void {
    const pid = this.publicId();
    if (!pid || !this.canAddPart()) {
      return;
    }
    if (!this.productId() && this.productSearch().trim()) {
      const exact =
        findExactOpeningBalanceProduct(this.productOptions(), this.productSearch()) ??
        findExactOpeningBalanceProduct(this.apiProductHints(), this.productSearch());
      if (exact) {
        this.selectPartProduct(exact);
      }
    }
    this.partForm.markAllAsTouched();
    if (this.partForm.invalid) {
      return;
    }
    const v = this.partForm.getRawValue();
    this.submitting.set(true);
    this.message.set(null);
    this.productsApi
      .getByPublicId(v.productPublicId)
      .pipe(
        switchMap((detail) => {
          const unitPublicId = detail.salesUnitPublicId || detail.baseUnitPublicId;
          const workOrder = this.row();
          if (!workOrder) {
            return throwError(() => new Error('missing work order'));
          }
          if (detail.hasSerial) {
            const serialNo = v.serialNo.trim();
            if (!serialNo) {
              return throwError(() => ({ code: 'PART_SERIAL_REQUIRED' }));
            }
            return this.verifySerialInWarehouse(serialNo, v.productPublicId, workOrder.warehousePublicId).pipe(
              switchMap((ok) => {
                if (!ok) {
                  return throwError(() => ({ code: 'PART_SERIAL_INVALID' }));
                }
                return this.api.addPart(pid, {
                  productPublicId: v.productPublicId,
                  unitPublicId,
                  qty: 1,
                  unitPrice: v.unitPrice,
                  serialNumbers: [serialNo],
                });
              }),
            );
          }
          return this.api.addPart(pid, {
            productPublicId: v.productPublicId,
            unitPublicId,
            qty: v.qty,
            unitPrice: v.unitPrice,
          });
        }),
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.partModalOpen.set(false);
          this.message.set(this.i18n.translate('maintenanceWorkOrderDetail.addPartSuccess'));
          this.loadDetail();
        },
        error: (err) => this.message.set(this.resolvePartError(err)),
      });
  }

  private verifySerialInWarehouse(serialNo: string, productPublicId: string, warehousePublicId: string) {
    const sn = serialNo.trim();
    if (!warehousePublicId || !sn) {
      return of(false);
    }
    return this.serialsApi
      .listPaged({
        pageNumber: 1,
        pageSize: 10,
        warehousePublicId,
        productPublicId,
        serialNo: sn,
        status: InventorySerialStatus.InStock,
      })
      .pipe(
        map((page) =>
          (page.items ?? []).some((row) => row.serialNo.trim().toLowerCase() === sn.toLowerCase()),
        ),
        catchError(() => of(false)),
      );
  }

  private resolvePartError(err: unknown): string {
    if (err && typeof err === 'object' && 'code' in err) {
      const code = String((err as { code: string }).code);
      if (code === 'PART_SERIAL_REQUIRED') {
        return this.i18n.translate('maintenanceWorkOrderDetail.partSerialRequired');
      }
      if (code === 'PART_SERIAL_INVALID') {
        return this.i18n.translate('maintenanceWorkOrderDetail.partSerialVerifyFailed');
      }
    }
    return this.resolveError(err);
  }

  protected completeWorkOrder(): void {
    const pid = this.publicId();
    if (!pid || !this.canComplete()) {
      return;
    }
    this.submitting.set(true);
    this.message.set(null);
    this.api
      .complete(pid)
      .pipe(finalize(() => this.submitting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.row.update((r) =>
            r ? { ...r, status: MaintenanceWorkOrderStatus.ReadyForInvoice } : r,
          );
          this.message.set(this.i18n.translate('maintenanceWorkOrderDetail.completeSuccess'));
          this.loadDetail();
        },
        error: (err) => this.message.set(this.resolveError(err)),
      });
  }

  protected confirmInvoice(): void {
    const pid = this.publicId();
    if (!pid || !this.canCreateInvoice()) {
      return;
    }
    this.invoiceForm.markAllAsTouched();
    if (this.invoiceForm.invalid) {
      return;
    }
    const v = this.invoiceForm.getRawValue();
    const paidAmount = this.invoicePaidAmount();
    const dueDate = this.invoiceNeedsDueDate() ? v.dueDate || v.invoiceDate : null;

    this.submitting.set(true);
    this.message.set(null);
    this.api
      .createInvoice(pid, {
        invoiceDate: v.invoiceDate,
        dueDate,
        paidAmount,
        voucher: this.voucherFile(),
      })
      .pipe(finalize(() => this.submitting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (invoicePublicId) => {
          this.invoiceModalOpen.set(false);
          this.voucherFile.set(null);
          this.message.set(this.i18n.translate('maintenanceWorkOrderDetail.invoiceSuccess'));
          if (invoicePublicId) {
            // The draft is created but not posted; the work order stays "ready for invoice"
            // and is only closed once the invoice is posted from the sales screen.
            this.row.update((r) =>
              r ? { ...r, linkedSalesInvoicePublicId: invoicePublicId } : r,
            );
            this.loadDetail();
            void this.router.navigate(['/app/sales/invoices', invoicePublicId]);
          } else {
            this.loadDetail();
          }
        },
        error: (err) => this.message.set(this.resolveError(err)),
      });
  }

  protected cancelWorkOrder(): void {
    const pid = this.publicId();
    if (!pid || !this.canCancel()) {
      return;
    }
    this.submitting.set(true);
    this.message.set(null);
    this.api
      .cancel(pid)
      .pipe(finalize(() => this.submitting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('maintenanceWorkOrderDetail.cancelSuccess'));
          this.loadDetail();
        },
        error: (err) => this.message.set(this.resolveError(err)),
      });
  }

  protected print(): void {
    const r = this.row();
    if (!r || !this.hasPrintPermission()) {
      return;
    }
    this.printExport.preview(buildMaintenanceWorkOrderPrintDocument(r, this.i18n), {
      resourceCode: 'maintenance.work-order',
      fileName: `maintenance-work-order-${r.documentNo}`,
      documentKind: 'maintenance-work-order',
    });
  }

  protected removePart(partPublicId: string): void {
    const pid = this.publicId();
    if (!pid || !this.canAddPart()) {
      return;
    }
    this.submitting.set(true);
    this.message.set(null);
    this.api
      .removePart(pid, partPublicId)
      .pipe(finalize(() => this.submitting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('maintenanceWorkOrderDetail.removePartSuccess'));
          this.loadDetail();
        },
        error: (err) => this.message.set(this.resolveError(err)),
      });
  }

  protected onLifecycleRefresh(): void {
    this.loadDetail();
  }

  private loadDetail(): void {
    const pid = this.publicId();
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);    this.api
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

  private todayIso(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private resolveError(err: unknown): string {
    return resolveMaintenanceWorkOrderError(err, this.i18n);
  }
}
