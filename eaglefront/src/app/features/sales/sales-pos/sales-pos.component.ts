import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { CurrencyAmountPipe } from '../../../core/currency';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concatMap,
  debounceTime,
  distinctUntilChanged,
  finalize,
  forkJoin,
  from,
  last,
  map,
  of,
  switchMap,
  firstValueFrom,
} from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { CategoriesService } from '../../../core/categories/categories.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CategoryLookupItem } from '../../../core/models/category.model';
import type { PartnerListItemDto } from '../../../core/models/partner.model';
import { PartnerType } from '../../../core/models/partner.model';
import type { ProductDetailDto, ProductListItemDto } from '../../../core/models/product.model';
import type { OrganizationDetailDto } from '../../../core/models/organization.model';
import { OrganizationService } from '../../../core/organizations/organization.service';
import { AccountingSettingsService } from '../../../core/accounting/accounting-settings.service';
import { ElectronicWalletsLookupService } from '../../../core/treasury/electronic-wallets-lookup.service';
import {
  resolveDefaultWalletPublicId,
  usesWalletPayment as isWalletPaymentMethod,
} from '../../../core/treasury/payment-method.util';
import type { AccountingSettingDetailDto } from '../../../core/models/accounting-setting.model';
import type { ElectronicWalletLedgerLookupDto } from '../../../core/models/ledger-dimension.model';
import { PartnersService } from '../../../core/partners/partners.service';
import { ProductsService } from '../../../core/products/products.service';
import { resolveSalesInvoiceError, isSalesSequenceConfigurationError } from '../../../core/sales/sales-invoice-error.util';
import {
  authHasSalesInvoiceApprovePermission,
  authHasSalesInvoiceCreatePermission,
} from '../../../core/sales/sales-invoice-permissions';
import type { SalesInvoiceDetailDto, SalesInvoicePaymentSplitInput } from '../../../core/sales/sales-invoice.model';
import {
  SalesInvoicePaymentMethod,
  SalesSettlementTerms,
  type SalesInvoicePaymentMethodValue,
  type SalesSettlementTermsValue,
} from '../../../core/sales/sales-invoice.model';
import { SalesInvoicesService } from '../../../core/sales/sales-invoices.service';
import { SalesPrintService } from '../../../core/sales/sales-print.service';
import { SalesSettingsService } from '../../../core/sales/sales-settings.service';
import { SalesPrintBehavior } from '../../../core/sales/sales-invoice.model';
import type { OpenPosShiftPayload, ProductSaleScanResultDto, SalesLineTrackingProductInfo, SalesLineTrackingResult, SalesPosShiftDto } from '../../../core/sales/sales-pos.model';
import { SalesPosService } from '../../../core/sales/sales-pos.service';
import { SalesPosShiftsService } from '../../../core/sales/sales-pos-shifts.service';
import { TaxRatesService } from '../../../core/tax-rates/tax-rates.service';
import { SalesLineTrackingModalComponent } from '../shared/sales-line-tracking-modal/sales-line-tracking-modal.component';
import {
  assertSerialsNotUsed,
  hasDuplicateSerialsInLines,
} from '../shared/sales-serial-validation.util';
import { SalesPosShiftModalComponent } from './sales-pos-shift-modal/sales-pos-shift-modal.component';
import { SalesPosSplitPaymentModalComponent } from './sales-pos-split-payment-modal/sales-pos-split-payment-modal.component';
import { productLogoSrc } from '../../products/product.util';
import {
  buildLinePayload,
  calcLineAmounts,
  cartTotals,
  productListLabel,
  roundMoney,
  scanDefaultQty,
} from './sales-pos.util';
import type { PosLinePayload } from '../../../core/sales/sales-pos.model';
import { resolveDefaultTaxRate } from '../sales-invoices/sales-invoice.util';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import type { SalesQuotationDefaultTaxRate } from '../sales-quotations/sales-quotation.util';

interface PosCartLine {
  id: string;
  serverLinePublicId?: string | null;
  productPublicId: string;
  productVariantPublicId: string | null;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitPublicId: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  batchPublicId: string | null;
  batchNo: string | null;
  serialNumbers: string[];
  hasSerial: boolean;
  hasBatch: boolean;
  trackInventory: boolean;
  barcodeSnapshot?: string | null;
}

interface PendingAddContext {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  unitPrice: number;
  qty: number;
  barcodeSnapshot?: string | null;
  tracking: SalesLineTrackingProductInfo;
}

@Component({
  selector: 'app-sales-pos',
  imports: [
    TranslatePipe,
    DecimalPipe,
    RouterLink,
    SalesPosShiftModalComponent,
    SalesPosSplitPaymentModalComponent,
    SalesLineTrackingModalComponent,
  
    CurrencyAmountPipe,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './sales-pos.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './sales-pos.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesPosComponent {
  private readonly toast = inject(ToastService);
  protected readonly SalesSettlementTerms = SalesSettlementTerms;
  protected readonly SalesInvoicePaymentMethod = SalesInvoicePaymentMethod;
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly posApi = inject(SalesPosService);
  private readonly shiftsApi = inject(SalesPosShiftsService);
  private readonly invoicesApi = inject(SalesInvoicesService);
  private readonly printService = inject(SalesPrintService);
  private readonly salesSettings = inject(SalesSettingsService);
  private readonly productsApi = inject(ProductsService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly partnersApi = inject(PartnersService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly orgApi = inject(OrganizationService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly taxRatesApi = inject(TaxRatesService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly barcodeInput = viewChild<ElementRef<HTMLInputElement>>('barcodeInput');
  private readonly customerSearchRequest = new Subject<string>();
  private readonly productSearchRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = createToastErrorSignal();
  protected readonly sequenceSetupRequired = signal(false);

  protected readonly branchPublicId = signal('');
  protected readonly shift = signal<SalesPosShiftDto | null>(null);
  protected readonly draft = signal<SalesInvoiceDetailDto | null>(null);
  protected readonly cartLines = signal<PosCartLine[]>([]);
  protected readonly isDirty = signal(false);
  protected readonly warehousePublicId = signal('');
  protected readonly currencyPublicId = signal('');
  protected readonly currencyCode = signal('');
  protected readonly showShiftModal = signal(false);
  protected readonly showPaymentModal = signal(false);
  protected readonly trackingContext = signal<PendingAddContext | null>(null);

  protected readonly reservedSerialNumbers = computed(() =>
    this.cartLines().flatMap((line) => line.serialNumbers.filter(Boolean)),
  );

  protected readonly categories = signal<CategoryLookupItem[]>([]);
  protected readonly selectedCategoryId = signal<string | 'all'>('all');
  protected readonly products = signal<ProductListItemDto[]>([]);
  protected readonly productsLoading = signal(false);
  protected readonly barcode = signal('');

  protected readonly customerSearch = signal('');
  protected readonly customerPickerOpen = signal(false);
  protected readonly customerOptions = signal<PartnerListItemDto[]>([]);
  protected readonly customerSearchLoading = signal(false);
  protected readonly selectedCustomer = signal<PartnerListItemDto | null>(null);

  protected readonly isDelivery = signal(false);
  protected readonly deliveryFee = signal(0);
  protected readonly deliveryDriverId = signal('');
  protected readonly drivers = signal<EmployeeLookupItemDto[]>([]);

  protected readonly settlementTerms = signal<SalesSettlementTermsValue>(SalesSettlementTerms.Cash);
  protected readonly paymentMethod = signal<SalesInvoicePaymentMethodValue>(SalesInvoicePaymentMethod.Cash);
  protected readonly paymentReferenceNo = signal('');
  protected readonly paymentElectronicWalletPublicId = signal('');
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
  protected readonly paidAmount = signal(0);
  protected readonly includeTax = signal(false);
  protected readonly defaultTaxRate = signal<SalesQuotationDefaultTaxRate | null>(null);
  protected readonly headerDiscount = signal(0);

  protected readonly totals = computed(() => {
    const base = cartTotals(this.cartLines(), this.isDelivery() ? this.deliveryFee() : 0);
    const headerDisc = this.headerDiscount();
    if (headerDisc <= 0) return base;
    return {
      ...base,
      netTotal: roundMoney(Math.max(0, base.netTotal - headerDisc)),
    };
  });
  protected readonly isCashSettlement = computed(() => this.settlementTerms() === SalesSettlementTerms.Cash);
  protected readonly showWalletPicker = computed(() => isWalletPaymentMethod(this.paymentMethod()));
  protected readonly canPay = computed(
    () =>
      this.hasApprovePermission() &&
      !!this.draft() &&
      !this.isDirty() &&
      this.cartLines().length > 0,
  );

  protected readonly filteredProducts = computed(() => {
    const cat = this.selectedCategoryId();
    if (cat === 'all') return this.products();
    return this.products().filter((p) => p.categoryPublicId === cat);
  });

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesPos.noPermission'), 'sales-pos-perm-0');
      }
    });

    effect(() => {
      if (this.settlementTerms() === SalesSettlementTerms.Cash) {
        this.paidAmount.set(this.totals().netTotal);
      }
    });

    effect(() => {
      const method = this.paymentMethod();
      const settings = this.accountingSettings();
      const wallets = this.wallets();
      if (!isWalletPaymentMethod(method) || wallets.length === 0) {
        return;
      }
      if (this.paymentElectronicWalletPublicId().trim()) {
        return;
      }
      const defaultWallet = resolveDefaultWalletPublicId(method, settings);
      if (defaultWallet) {
        this.paymentElectronicWalletPublicId.set(defaultWallet);
      }
    });

    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: () => this.bootstrap(), error: () => this.bootstrap() });
    });

    this.productSearchRequest
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => this.loadProducts(term));

    this.customerSearchRequest
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => {
        if (!term.trim()) {
          this.customerOptions.set([]);
          return;
        }
        this.customerSearchLoading.set(true);
        this.partnersApi
          .listPaged({ pageNumber: 1, pageSize: 20, search: term, partnerType: PartnerType.Customer })
          .pipe(
            catchError(() => of({ items: [] as PartnerListItemDto[], totalCount: 0, pageNumber: 1, pageSize: 20 })),
            finalize(() => this.customerSearchLoading.set(false)),
          )
          .subscribe((res) => this.customerOptions.set(res.items));
      });
  }

  private setError(err: unknown, fallbackKey: string): void {
    this.sequenceSetupRequired.set(isSalesSequenceConfigurationError(err));
    this.toast.error(resolveSalesInvoiceError(err, this.i18n, fallbackKey));
  }

  private clearError(): void {
    this.sequenceSetupRequired.set(false);
  }

  protected hasPermission(): boolean {
    return authHasSalesInvoiceCreatePermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasSalesInvoiceApprovePermission(this.auth);
  }

  protected productLabel(p: ProductListItemDto): string {
    return productListLabel(p, this.i18n.lang());
  }

  protected productLogo(p: ProductListItemDto): string | null {
    return productLogoSrc(p.logoUrl);
  }

  protected lineLabel(line: PosCartLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn || line.productNameAr : line.productNameAr || line.productNameEn;
  }

  protected customerOptionLabel(p: PartnerListItemDto): string {
    return this.i18n.lang() === 'en' ? p.nameEn || p.nameAr : p.nameAr || p.nameEn;
  }

  protected driverLabel(e: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? e.displayNameEn || e.displayNameAr : e.displayNameAr || e.displayNameEn;
  }

  protected shiftWarehouseLabel(): string {
    const s = this.shift();
    if (!s) return '';
    return this.i18n.lang() === 'en'
      ? s.warehouseNameEn || s.warehouseNameAr
      : s.warehouseNameAr || s.warehouseNameEn;
  }

  protected closeShift(): void {
    const shift = this.shift();
    if (!shift || this.cartLines().length) {
      if (this.cartLines().length) {
        this.toast.error(this.i18n.translate('salesPos.errors.clearCartBeforeCloseShift'));
      }
      return;
    }
    if (this.draft()) {
      this.toast.error(this.i18n.translate('salesPos.errors.saveOrSuspendBeforeCloseShift'));
      return;
    }
    this.busy.set(true);
    this.shiftsApi
      .close(shift.publicId)
      .pipe(
        finalize(() => this.busy.set(false)),
        catchError((err) => {
          this.setError(err, 'salesPos.errors.shiftCloseFailed');
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.shift.set(null);
        this.warehousePublicId.set('');
        this.toast.success(this.i18n.translate('salesPos.closeShiftSuccess'));
        this.showShiftModal.set(true);
      });
  }

  protected selectCategory(id: string | 'all'): void {
    this.selectedCategoryId.set(id);
    this.loadProducts(this.barcode());
  }

  protected onBarcodeInput(value: string): void {
    this.barcode.set(value);
    this.productSearchRequest.next(value);
  }

  protected onBarcodeKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const code = this.barcode().trim();
    if (!code) return;
    this.scanBarcode(code);
  }

  protected onCustomerSearch(value: string): void {
    this.customerSearch.set(value);
    this.customerPickerOpen.set(true);
    this.customerSearchRequest.next(value);
  }

  protected selectCustomer(p: PartnerListItemDto): void {
    this.selectedCustomer.set(p);
    this.customerSearch.set(this.customerOptionLabel(p));
    this.customerPickerOpen.set(false);
    this.markDirty();
  }

  protected onDeliveryToggle(checked: boolean): void {
    this.isDelivery.set(checked);
    if (!checked) {
      this.deliveryDriverId.set('');
    }
    this.markDirty();
  }

  protected onDeliveryFeeInput(value: string): void {
    const fee = roundMoney(Number(value) || 0);
    this.deliveryFee.set(fee);
    this.markDirty();
  }

  protected onDriverChange(value: string): void {
    this.deliveryDriverId.set(value);
    this.markDirty();
  }

  protected onSettlementTermsChange(terms: SalesSettlementTermsValue): void {
    this.settlementTerms.set(terms);
    if (terms === SalesSettlementTerms.Credit) {
      this.paidAmount.set(0);
    } else {
      this.paidAmount.set(this.totals().netTotal);
    }
    this.markDirty();
  }

  protected onPaymentMethodChange(method: SalesInvoicePaymentMethodValue): void {
    this.paymentMethod.set(method);
    this.paymentReferenceNo.set('');
    const defaultWallet = resolveDefaultWalletPublicId(method, this.accountingSettings());
    this.paymentElectronicWalletPublicId.set(isWalletPaymentMethod(method) ? (defaultWallet ?? '') : '');
    this.markDirty();
  }

  protected onPaymentReferenceInput(value: string): void {
    this.paymentReferenceNo.set(value);
    this.markDirty();
  }

  protected onPaymentWalletChange(value: string): void {
    this.paymentElectronicWalletPublicId.set(value);
    this.markDirty();
  }

  protected walletLabel(w: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn || w.nameAr : w.nameAr || w.nameEn;
    return `${w.code} — ${name}`;
  }

  protected onPaidAmountInput(value: string): void {
    this.paidAmount.set(Number(value) || 0);
    this.markDirty();
  }

  protected onIncludeTaxChange(enabled: boolean): void {
    this.includeTax.set(enabled);
    this.recalcAllLines();
    this.markDirty();
  }

  protected onHeaderDiscountInput(value: string): void {
    this.headerDiscount.set(Math.max(0, roundMoney(Number(value) || 0)));
    this.markDirty();
  }

  protected defaultTaxLabel(): string {
    const tax = this.defaultTaxRate();
    if (!tax) return '—';
    return this.i18n.lang() === 'en' ? tax.nameEn : tax.nameAr;
  }

  protected lineIsSerial(line: PosCartLine): boolean {
    return line.hasSerial || line.serialNumbers.length > 0;
  }

  protected lineSerialLabel(line: PosCartLine): string {
    return line.serialNumbers.filter(Boolean).join(' · ');
  }

  protected lineBatchLabel(line: PosCartLine): string | null {
    return line.batchNo?.trim() || null;
  }

  protected onLineQtyChange(line: PosCartLine, value: string): void {
    if (this.lineIsSerial(line)) return;
    const qty = Number(value);
    if (!Number.isFinite(qty) || qty <= 0) return;
    void this.applyLineQty(line, qty);
  }

  protected onLinePriceChange(line: PosCartLine, value: string): void {
    const unitPrice = roundMoney(Number(value) || 0);
    this.updateLocalLine(line.id, { unitPrice });
  }

  protected removeLine(line: PosCartLine): void {
    this.cartLines.update((rows) => rows.filter((l) => l.id !== line.id));
    this.markDirty();
  }

  protected addProductFromGrid(p: ProductListItemDto): void {
    if (!this.shift()) {
      this.toast.error(this.i18n.translate('salesPos.errors.shiftRequired'));
      return;
    }
    void this.addProduct(p.publicId, null, p.baseUnitPublicId ?? '', p.salePrice, 1);
  }

  protected saveDraft(): void {
    if (!this.validateForSave()) return;
    this.busy.set(true);
    this.clearError();
    this.persistCart()
      .pipe(
        finalize(() => this.busy.set(false)),
        catchError((err) => {
          this.setError(err, 'salesPos.errors.saveFailed');
          return EMPTY;
        }),
      )
      .subscribe((invoicePublicId) => {
        this.completeSaveAndStartNew(invoicePublicId);
      });
  }

  protected openPayment(): void {
    if (!this.hasApprovePermission()) {
      this.toast.error(this.i18n.translate('salesPos.errors.approveRequired'));
      return;
    }
    if (!this.cartLines().length) {
      this.toast.error(this.i18n.translate('salesPos.errors.emptyCart'));
      return;
    }
    if (this.isDirty() || !this.draft()) {
      this.toast.error(this.i18n.translate('salesPos.errors.saveRequiredForPay'));
      return;
    }
    if (this.showWalletPicker() && !this.paymentElectronicWalletPublicId().trim()) {
      this.toast.error(this.i18n.translate('paymentMethod.validationWalletRequired'));
      return;
    }
    this.showPaymentModal.set(true);
  }

  protected suspendSale(): void {
    const existing = this.draft();
    this.busy.set(true);
    const cancel$ = existing ? this.posApi.cancel(existing.publicId) : of(undefined);
    cancel$
      .pipe(
        finalize(() => this.busy.set(false)),
        catchError((err) => {
          this.setError(err, 'salesPos.errors.actionFailed');
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.resetSession();
        this.toast.success(this.i18n.translate('salesPos.suspended'));
      });
  }

  protected onShiftConfirmed(payload: OpenPosShiftPayload): void {
    this.busy.set(true);
    this.shiftsApi.open(payload).pipe(
      finalize(() => this.busy.set(false)),
      catchError((err) => {
        this.toast.error(resolveSalesInvoiceError(err, this.i18n, 'salesPos.errors.shiftOpenFailed'));
        return EMPTY;
      }),
    ).subscribe((shift) => {
      this.applyShift(shift);
      this.showShiftModal.set(false);
      this.clearError();
    });
  }

  protected onPaymentConfirmed(splits: SalesInvoicePaymentSplitInput[]): void {
    const draft = this.draft();
    if (!draft) return;
    const invoicePublicId = draft.publicId;
    const isDelivery = this.isDelivery();
    this.busy.set(true);
    this.invoicesApi
      .post(invoicePublicId, { paymentSplits: splits, idempotencyKey: crypto.randomUUID() })
      .pipe(
        switchMap(() =>
          this.printService.printInvoice(invoicePublicId, {
            isDelivery,
            layout: 'receipt',
          }),
        ),
        finalize(() => this.busy.set(false)),
        catchError((err) => {
          this.toast.error(resolveSalesInvoiceError(err, this.i18n, 'salesPos.errors.postFailed'));
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.showPaymentModal.set(false);
        this.toast.success(this.i18n.translate('salesPos.paymentSuccess'));
        this.resetSession();
        this.barcodeInput()?.nativeElement.focus();
      });
  }

  protected onTrackingConfirmed(result: SalesLineTrackingResult): void {
    const pending = this.trackingContext();
    if (!pending) return;
    if (!this.canCommitTracking(pending, result)) {
      return;
    }
    this.trackingContext.set(null);
    this.commitAddLine(pending, result);
  }

  protected onTrackingCancelled(): void {
    this.trackingContext.set(null);
  }

  private bootstrap(): void {
    if (!this.hasPermission()) {
      this.loading.set(false);
      return;
    }
    const branchId = this.auth.getSessionBranchPublicId()?.trim() ?? '';
    this.branchPublicId.set(branchId);
    if (!branchId) {
      this.toast.error(this.i18n.translate('salesPos.errors.branchRequired'));
      this.loading.set(false);
      return;
    }
    forkJoin({
      categories: this.categoriesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      drivers: this.employeesApi.lookup(branchId).pipe(catchError(() => of([] as EmployeeLookupItemDto[]))),
      shift: this.shiftsApi.getCurrent(branchId).pipe(
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 404) {
            this.toast.error(
              resolveSalesInvoiceError(err, this.i18n, 'salesPos.errors.shiftApiUnavailable'),
            );
          }
          return of(null);
        }),
      ),
      org: this.loadOrganization().pipe(catchError(() => of(null))),
      taxRates: this.taxRatesApi
        .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false })
        .pipe(catchError(() => of({ items: [] }))),
      customers: this.partnersApi
        .listPaged({ pageNumber: 1, pageSize: 1, partnerType: PartnerType.Customer })
        .pipe(catchError(() => of({ items: [] as PartnerListItemDto[], totalCount: 0, pageNumber: 1, pageSize: 20 }))),
      wallets: this.walletsApi.lookup().pipe(catchError(() => of([] as ElectronicWalletLedgerLookupDto[]))),
      settings: this.orgApi.getLookup().pipe(
        map((orgs) => orgs[0]?.publicId ?? ''),
        switchMap((orgId) =>
          orgId
            ? this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)))
            : of(null),
        ),
      ),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe(({ categories, drivers, shift, org, taxRates, customers, wallets, settings }) => {
        this.categories.set(categories);
        this.drivers.set(drivers);
        this.wallets.set(wallets);
        this.accountingSettings.set(settings);
        this.defaultTaxRate.set(resolveDefaultTaxRate(taxRates.items ?? []));
        if (shift) {
          this.applyShift(shift);
        } else {
          this.shift.set(null);
          this.warehousePublicId.set('');
          this.showShiftModal.set(true);
        }
        if (org?.defaultCurrencyPublicId) {
          this.currencyPublicId.set(org.defaultCurrencyPublicId);
          this.currencyCode.set(org.defaultCurrencyCode?.trim() ?? '');
        }
        if (customers.items[0]) {
          this.selectedCustomer.set(customers.items[0]);
          this.customerSearch.set(this.customerOptionLabel(customers.items[0]));
        }
        this.loadProducts('');
      });
  }

  private applyShift(shift: SalesPosShiftDto): void {
    this.shift.set(shift);
    this.warehousePublicId.set(shift.warehousePublicId?.trim() ?? '');
  }

  private loadProducts(search: string): void {
    const cat = this.selectedCategoryId();
    this.productsLoading.set(true);
    this.productsApi
      .listPaged({
        pageNumber: 1,
        pageSize: 48,
        search: search.trim() || null,
        includeInactive: false,
        categoryPublicId: cat === 'all' ? null : cat,
        includeSubcategoriesOfCategory: true,
      })
      .pipe(
        catchError(() => of({ items: [] as ProductListItemDto[], totalCount: 0, pageNumber: 1, pageSize: 48 })),
        finalize(() => this.productsLoading.set(false)),
      )
      .subscribe((res) => this.products.set(res.items));
  }

  private scanBarcode(code: string): void {
    const warehouseId = this.warehousePublicId();
    if (!warehouseId) {
      this.toast.error(this.i18n.translate('salesPos.errors.warehouseRequired'));
      return;
    }
    this.busy.set(true);
    this.posApi
      .scan(warehouseId, code)
      .pipe(
        finalize(() => this.busy.set(false)),
        catchError((err) => {
          this.toast.error(resolveSalesInvoiceError(err, this.i18n, 'salesPos.errors.scanFailed'));
          return EMPTY;
        }),
      )
      .subscribe((scan) => {
        this.barcode.set('');
        this.barcodeInput()?.nativeElement.focus();
        if (scan.requiresVariantSelection) {
          this.toast.error(this.i18n.translate('salesPos.errors.variantRequired'));
          return;
        }
        const qty = scanDefaultQty(scan);
        void this.addProduct(
          scan.productPublicId,
          scan.productVariantPublicId,
          scan.defaultUnitPublicId,
          0,
          qty,
          code,
          scan,
        );
      });
  }

  private async addProduct(
    productPublicId: string,
    productVariantPublicId: string | null | undefined,
    unitPublicId: string,
    fallbackPrice: number,
    qty: number,
    barcodeSnapshot?: string | null,
    scan?: ProductSaleScanResultDto,
  ): Promise<void> {
    if (!this.shift()) {
      this.toast.error(this.i18n.translate('salesPos.errors.shiftRequired'));
      return;
    }
    if (!this.warehousePublicId()) {
      this.toast.error(this.i18n.translate('salesPos.errors.warehouseRequired'));
      return;
    }
    if (scan?.trackInventory && !scan.isLinkedToWarehouse) {
      this.toast.error(this.i18n.translate('salesPos.errors.productNotInWarehouse'));
      return;
    }
    const detail = await this.fetchProductDetail(productPublicId);
    if (!detail) {
      this.toast.error(this.i18n.translate('salesPos.errors.productNotFound'));
      return;
    }
    const resolvedUnitId =
      unitPublicId?.trim() ||
      detail.salesUnitPublicId?.trim() ||
      detail.baseUnitPublicId?.trim() ||
      '';
    if (!resolvedUnitId) {
      this.toast.error(this.i18n.translate('salesPos.errors.productNotFound'));
      return;
    }
    const unitPrice = fallbackPrice > 0 ? fallbackPrice : detail.salePrice;
    const tracking: SalesLineTrackingProductInfo = {
      publicId: detail.publicId,
      code: detail.code,
      nameAr: detail.nameAr,
      nameEn: detail.nameEn,
      hasSerial: detail.hasSerial,
      hasBatch: detail.hasBatch,
      hasExpiry: detail.hasExpiry,
      trackInventory: detail.trackInventory,
      productVariantPublicId: productVariantPublicId ?? null,
    };
    let lineQty = detail.hasSerial ? 1 : qty;
    if (detail.trackInventory && !detail.hasSerial && !detail.hasBatch) {
      const capped = await this.applyStockCap(
        lineQty,
        productPublicId,
        productVariantPublicId ?? null,
        resolvedUnitId,
      );
      if (capped === null) return;
      lineQty = capped;
    }
    const pending: PendingAddContext = {
      productPublicId,
      productVariantPublicId,
      unitPublicId: resolvedUnitId,
      unitPrice,
      qty: lineQty,
      barcodeSnapshot,
      tracking,
    };
    if (detail.hasSerial || detail.hasBatch) {
      this.trackingContext.set(pending);
      return;
    }
    if (!detail.trackInventory) {
      this.commitAddLine(pending, { batchPublicId: null, serialNumbers: [] });
      return;
    }
    this.commitAddLine(pending, { batchPublicId: null, serialNumbers: [] });
  }

  private async applyLineQty(line: PosCartLine, requestedQty: number): Promise<void> {
    if (!line.trackInventory) {
      this.updateLocalLine(line.id, { qty: requestedQty });
      this.clearError();
      return;
    }
    const capped = await this.applyStockCap(
      requestedQty,
      line.productPublicId,
      line.productVariantPublicId,
      line.unitPublicId,
      line.id,
    );
    if (capped === null) return;
    this.updateLocalLine(line.id, { qty: capped });
  }

  private async applyStockCap(
    requestedQty: number,
    productPublicId: string,
    productVariantPublicId: string | null,
    unitPublicId: string,
    excludeLineId?: string,
  ): Promise<number | null> {
    const max = await this.resolveMaxQtyForLine(
      productPublicId,
      productVariantPublicId,
      unitPublicId,
      excludeLineId,
    );
    if (max === null) {
      this.clearError();
      return requestedQty;
    }
    if (max <= 0) {
      this.toast.error(this.i18n.translate('salesPos.errors.noStockAvailable'));
      return null;
    }
    if (requestedQty > max) {
      this.toast.error(this.i18n.translate('salesPos.errors.qtyCappedToAvailable', { available: max }));
      return max;
    }
    this.clearError();
    return requestedQty;
  }

  private async resolveMaxQtyForLine(
    productPublicId: string,
    productVariantPublicId: string | null,
    unitPublicId: string,
    excludeLineId?: string,
  ): Promise<number | null> {
    const warehouseId = this.warehousePublicId();
    if (!warehouseId) {
      this.toast.error(this.i18n.translate('salesPos.errors.warehouseRequired'));
      return 0;
    }
    try {
      const dto = await firstValueFrom(
        this.posApi.getLineAvailableQty(
          warehouseId,
          productPublicId,
          unitPublicId,
          productVariantPublicId,
        ),
      );
      if (!dto.trackInventory) return null;
      const used = this.cartQtyForProduct(productPublicId, productVariantPublicId, unitPublicId, excludeLineId);
      return Math.max(0, dto.availableQtyInUnit - used);
    } catch (err) {
      this.setError(err, 'salesPos.errors.addLineFailed');
      return null;
    }
  }

  private cartQtyForProduct(
    productPublicId: string,
    productVariantPublicId: string | null,
    unitPublicId: string,
    excludeLineId?: string,
  ): number {
    return this.cartLines()
      .filter(
        (l) =>
          l.id !== excludeLineId &&
          l.productPublicId === productPublicId &&
          (l.productVariantPublicId ?? null) === productVariantPublicId &&
          l.unitPublicId === unitPublicId,
      )
      .reduce((sum, l) => sum + l.qty, 0);
  }

  private commitAddLine(pending: PendingAddContext, tracking: SalesLineTrackingResult): void {
    if (
      pending.tracking.hasSerial &&
      tracking.serialNumbers.length > 0 &&
      !assertSerialsNotUsed(tracking.serialNumbers, this.cartLines())
    ) {
      this.toast.error(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
      return;
    }
    const qty = pending.tracking.hasSerial ? 1 : pending.qty;
    const amounts = this.calcLineAmountsWithCurrentTax(qty, pending.unitPrice);
    const line: PosCartLine = {
      id: `local-${crypto.randomUUID()}`,
      productPublicId: pending.productPublicId,
      productVariantPublicId: pending.productVariantPublicId ?? null,
      productCode: pending.tracking.code,
      productNameAr: pending.tracking.nameAr,
      productNameEn: pending.tracking.nameEn,
      unitPublicId: pending.unitPublicId,
      qty,
      unitPrice: pending.unitPrice,
      ...amounts,
      batchPublicId: tracking.batchPublicId ?? null,
      batchNo: tracking.batchNo ?? null,
      serialNumbers: tracking.serialNumbers,
      hasSerial: pending.tracking.hasSerial,
      hasBatch: pending.tracking.hasBatch,
      trackInventory: pending.tracking.trackInventory,
      barcodeSnapshot: pending.barcodeSnapshot ?? null,
    };
    this.cartLines.update((rows) => [...rows, line]);
    this.markDirty();
    this.clearError();
  }

  private updateLocalLine(lineId: string, patch: Partial<Pick<PosCartLine, 'qty' | 'unitPrice'>>): void {
    this.cartLines.update((rows) =>
      rows.map((line) => {
        if (line.id !== lineId) return line;
        const qty = patch.qty ?? line.qty;
        const unitPrice = patch.unitPrice ?? line.unitPrice;
        return { ...line, ...patch, ...this.calcLineAmountsWithCurrentTax(qty, unitPrice) };
      }),
    );
    this.markDirty();
  }

  private markDirty(): void {
    this.isDirty.set(true);
  }

  private resetSession(): void {
    this.draft.set(null);
    this.cartLines.set([]);
    this.isDirty.set(false);
    this.isDelivery.set(false);
    this.deliveryFee.set(0);
    this.deliveryDriverId.set('');
    this.settlementTerms.set(SalesSettlementTerms.Cash);
    this.paymentMethod.set(SalesInvoicePaymentMethod.Cash);
    this.paymentReferenceNo.set('');
    this.paymentElectronicWalletPublicId.set('');
    this.paidAmount.set(0);
    this.includeTax.set(false);
    this.headerDiscount.set(0);
    this.barcode.set('');
  }

  private completeSaveAndStartNew(invoicePublicId: string): void {
    const isDelivery = this.isDelivery();
    this.resetSession();
    this.toast.success(this.i18n.translate('salesPos.saveSuccess'));
    this.barcodeInput()?.nativeElement.focus();

    this.salesSettings
      .loadEffectiveSettings()
      .pipe(
        switchMap((settings) => {
          if (settings.effective.printBehavior === SalesPrintBehavior.None) {
            return of(undefined);
          }
          return this.printService.printInvoice(invoicePublicId, { isDelivery, layout: 'receipt' });
        }),
        catchError(() => of(undefined)),
      )
      .subscribe();
  }

  private validateForSave(): boolean {
    if (!this.selectedCustomer()) {
      this.toast.error(this.i18n.translate('salesPos.errors.customerRequired'));
      return false;
    }
    if (!this.cartLines().length) {
      this.toast.error(this.i18n.translate('salesPos.errors.emptyCart'));
      return false;
    }
    if (!this.warehousePublicId()) {
      this.toast.error(this.i18n.translate('salesPos.errors.warehouseRequired'));
      return false;
    }
    if (!this.currencyPublicId()) {
      this.toast.error(this.i18n.translate('salesPos.errors.currencyRequired'));
      return false;
    }
    if (this.includeTax() && !this.defaultTaxRate()) {
      this.toast.error(this.i18n.translate('salesInvoiceForm.validationTaxRequired'));
      return false;
    }
    if (this.isDelivery() && !this.deliveryDriverId().trim()) {
      this.toast.error(this.i18n.translate('salesPos.errors.driverRequired'));
      return false;
    }
    if (hasDuplicateSerialsInLines(this.cartLines())) {
      this.toast.error(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
      return false;
    }
    return true;
  }

  private canCommitTracking(pending: PendingAddContext, tracking: SalesLineTrackingResult): boolean {
    if (
      pending.tracking.hasSerial &&
      tracking.serialNumbers.length > 0 &&
      !assertSerialsNotUsed(tracking.serialNumbers, this.cartLines())
    ) {
      this.toast.error(this.i18n.translate('salesPos.trackingModal.serialDuplicate'));
      return false;
    }
    return true;
  }

  private persistCart(): Observable<string> {
    const customer = this.selectedCustomer()!;
    const existing = this.draft();
    const needNewDraft = !existing || existing.customerPartnerPublicId !== customer.publicId;
    const cancel$ = needNewDraft && existing ? this.posApi.cancel(existing.publicId) : of(undefined);

    return cancel$.pipe(
      switchMap(() => (needNewDraft ? this.createDraft$() : of(existing!.publicId))),
      switchMap((invoicePublicId) => this.syncLines$(invoicePublicId).pipe(switchMap(() => of(invoicePublicId)))),
      switchMap((invoicePublicId) =>
        this.updateHeader$(invoicePublicId).pipe(switchMap(() => of(invoicePublicId))),
      ),
    );
  }

  private createDraft$(): Observable<string> {
    const shift = this.shift();
    const branchId = this.branchPublicId();
    const customer = this.selectedCustomer();
    if (!shift || !branchId || !customer) {
      return EMPTY;
    }
    return this.posApi.createDraft({
      branchPublicId: branchId,
      warehousePublicId: this.warehousePublicId(),
      customerPartnerPublicId: customer.publicId,
      currencyPublicId: this.currencyPublicId(),
      shiftPublicId: shift.publicId,
      invoiceDate: new Date().toISOString(),
      exchangeRate: 1,
    });
  }

  private syncLines$(invoicePublicId: string): Observable<void> {
    const existing = this.draft();
    const serverLines = existing?.publicId === invoicePublicId ? [...existing.lines] : [];
    const delete$ =
      serverLines.length > 0
        ? forkJoin(serverLines.map((line) => this.posApi.deleteLine(invoicePublicId, line.publicId)))
        : of([]);

    return delete$.pipe(
      switchMap(() => {
        const cart = this.cartLines();
        if (!cart.length) return of(undefined);
        return from(cart).pipe(
          concatMap((line) => this.posApi.addLine(invoicePublicId, this.cartLineToPayload(line))),
          last(),
        );
      }),
      switchMap(() => of(undefined)),
    );
  }

  private updateHeader$(invoicePublicId: string): Observable<void> {
    const isDelivery = this.isDelivery();
    const paidAmount = this.isCashSettlement() ? this.totals().netTotal : this.paidAmount();
    const headerDiscount = this.headerDiscount();
    return this.posApi.updateDraftHeader(invoicePublicId, {
      isDelivery,
      extraAmount: isDelivery ? this.deliveryFee() : 0,
      deliveryDriverEmployeePublicId: isDelivery ? this.deliveryDriverId().trim() : null,
      paidAmount,
      discountAmount: headerDiscount,
      discountValue: headerDiscount,
    });
  }

  private recalcAllLines(): void {
    this.cartLines.update((rows) =>
      rows.map((line) => ({
        ...line,
        ...this.calcLineAmountsWithCurrentTax(line.qty, line.unitPrice),
      })),
    );
  }

  private calcLineAmountsWithCurrentTax(qty: number, unitPrice: number) {
    const base = calcLineAmounts(qty, unitPrice);
    const rate = this.includeTax() ? (this.defaultTaxRate()?.rate ?? 0) : 0;
    const taxAmount = rate > 0 ? roundMoney(base.lineTotal * (rate / 100)) : 0;
    return {
      ...base,
      taxAmount,
      netLineTotal: roundMoney(base.lineTotal + taxAmount),
    };
  }

  private cartLineToPayload(line: PosCartLine): PosLinePayload {
    return buildLinePayload(
      line.productPublicId,
      line.productVariantPublicId,
      line.unitPublicId,
      line.qty,
      line.unitPrice,
      {
        barcodeSnapshot: line.barcodeSnapshot,
        batchPublicId: line.batchPublicId,
        serialNumbers: line.serialNumbers,
      },
    );
  }

  private syncCartServerLineIds(detail: SalesInvoiceDetailDto): void {
    const serverLines = detail.lines;
    this.cartLines.update((cart) =>
      cart.map((line, index) => ({
        ...line,
        serverLinePublicId: serverLines[index]?.publicId ?? null,
      })),
    );
  }

  private loadOrganization() {
    return this.orgApi.getLookup().pipe(
      switchMap((items) => {
        const first = items[0]?.publicId?.trim();
        if (!first) return of(null as OrganizationDetailDto | null);
        return this.orgApi.getDetail(first);
      }),
    );
  }

  private fetchProductDetail(productPublicId: string): Promise<ProductDetailDto | null> {
    return new Promise((resolve) => {
      this.productsApi
        .getByPublicId(productPublicId)
        .pipe(catchError(() => of(null)))
        .subscribe((detail) => resolve(detail));
    });
  }
}
