import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { CurrencyAmountOnlyPipe } from '../../../../core/currency';
import { DecimalFormatPipe } from '../../../../core/currency';
import { CurrencyAmountPipe } from '../../../../core/currency';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewEncapsulation,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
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
} from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  downloadDocumentAttachment,
  mapAttachmentsFromDetail,
} from '../../../../core/document-attachment/document-attachment-actions.util';
import {
  DocumentAttachmentsSectionComponent,
  type DocumentAttachmentItem,
} from '../../../../core/document-attachment/document-attachments-section.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  DocumentStatus,
  PurchaseSettlementTerms,
  type PurchaseInvoiceDetailDto,
  type PurchaseInvoiceLineDto,
  type PurchaseSettlementTermsValue,
} from '../../../../core/purchases/purchase-invoice.model';
import { PurchaseInvoicesService } from '../../../../core/purchases/purchase-invoices.service';
import { CostCentersService } from '../../../../core/accounting/cost-centers.service';
import type { CostCenterLookupDto } from '../../../../core/models/cost-center.model';
import type { PurchaseReturnDetailDto, PurchaseReturnDraftPayload } from '../../../../core/purchases/purchase-return.model';
import {
  authHasPurchaseReturnCreatePermission,
  authHasPurchaseReturnEditPermission,
} from '../../../../core/purchases/purchase-return-permissions';
import { resolvePurchaseReturnError, isPurchaseReturnQtyExceededError } from '../../../../core/purchases/purchase-return-error.util';
import { PurchaseReturnsService } from '../../../../core/purchases/purchase-returns.service';
import {
  PURCHASE_RETURN_REASON_KEYS,
  calcProportionalReturnLineAmounts,
  canEditPurchaseReturn,
  clampReturnQty,
  computePurchaseReturnRefundAmount,
  formatPurchaseReturnDate,
  formatSerialNoLabel,
  purchaseReturnReasonLabelKey,
  resolvePurchaseInvoiceLineReturnable,
  resolveReasonBilingual,
  roundMoney,
  type PurchaseReturnReasonKey,
} from '../purchase-return.util';

const INVOICE_SEARCH_DEBOUNCE_MS = 300;

interface ReturnDraftLine {
  id: string;
  selected: boolean;
  originalPurchaseInvoiceItemPublicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  receivedQty: number;
  returnableQty: number;
  returnQty: number;
  unitCost: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  batchPublicId: string | null;
  serialNo: string | null;
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

function todayDateInput(): string {
  return new Date().toISOString().slice(0, 10);
}

@Component({
  selector: 'app-add-edit-purchase-return',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe, DocumentAttachmentsSectionComponent,
    CurrencyAmountPipe,
  
    DecimalFormatPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './add-edit-purchase-return.component.html',
  styleUrls: [
    '../../../inventory/inventory-transfers/_inventory-document-form.scss',
    './add-edit-purchase-return.component.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPurchaseReturnComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly reasonKeys = PURCHASE_RETURN_REASON_KEYS;
  protected readonly PurchaseSettlementTerms = PurchaseSettlementTerms;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly returnsApi = inject(PurchaseReturnsService);
  private readonly invoicesApi = inject(PurchaseInvoicesService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly http = inject(HttpClient);
  private readonly invoiceSearchRequest = new Subject<string>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly invoiceSearchLoading = signal(false);  protected readonly isCreate = signal(true);
  protected readonly returnPublicId = signal<string | null>(null);
  protected readonly documentNo = signal('');
  protected readonly rowVersion = signal<string | null>(null);
  protected readonly lines = signal<ReturnDraftLine[]>([]);
  protected readonly attachments = signal<DocumentAttachmentItem[]>([]);
  protected readonly attachmentUploadBusy = signal(false);
  protected readonly attachmentDownloadBusyId = signal<string | null>(null);

  protected readonly invoiceSearch = signal('');
  protected readonly invoicePickerOpen = signal(false);
  protected readonly invoiceOptions = signal<{ publicId: string; documentNo: string; supplierName: string }[]>([]);
  protected readonly selectedInvoice = signal<PurchaseInvoiceDetailDto | null>(null);

  protected readonly selectedReasonKey = signal<PurchaseReturnReasonKey | ''>('');
  protected readonly notes = signal('');
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    returnDate: [todayDateInput()],
    costCenterPublicId: [''],
  });

  protected readonly activeLines = computed(() => this.lines().filter((l) => l.returnQty > 0));

  protected readonly settlementTerms = computed(
    (): PurchaseSettlementTermsValue =>
      this.selectedInvoice()?.settlementTerms ?? PurchaseSettlementTerms.Credit,
  );

  protected readonly totals = computed(() => {
    const active = this.activeLines();
    const subTotal = roundMoney(active.reduce((s, l) => s + l.lineTotal, 0));
    const discountAmount = roundMoney(active.reduce((s, l) => s + l.discountAmount, 0));
    const taxAmount = roundMoney(active.reduce((s, l) => s + l.taxAmount, 0));
    const netTotal = roundMoney(active.reduce((s, l) => s + l.netLineTotal, 0));
    const refundAmount = computePurchaseReturnRefundAmount(netTotal, this.settlementTerms());
    return { subTotal, discountAmount, taxAmount, netTotal, refundAmount };
  });

  protected readonly currencyCode = computed(() => this.selectedInvoice()?.currencyCode ?? '');

  protected readonly isCashSettlement = computed(
    () => this.settlementTerms() === PurchaseSettlementTerms.Cash,
  );
  protected readonly canUploadAttachments = computed(() => Boolean(this.returnPublicId() && !this.isCreate()));

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseReturnForm.noPermission'), 'add-edit-purchase-return-perm-0');
      }
    });

    this.invoiceSearchRequest
      .pipe(
        debounceTime(INVOICE_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.invoiceOptions.set([]);
            return EMPTY;
          }
          this.invoiceSearchLoading.set(true);
          return this.invoicesApi
            .listPaged({
              pageNumber: 1,
              pageSize: 20,
              search: trimmed,
              status: DocumentStatus.Posted,
            })
            .pipe(
              map((page) =>
                (page.items ?? []).map((row) => ({
                  publicId: row.publicId,
                  documentNo: row.documentNo,
                  supplierName:
                    this.i18n.lang() === 'en'
                      ? row.supplierNameEn || row.supplierNameAr
                      : row.supplierNameAr || row.supplierNameEn,
                })),
              ),
              catchError(() => of([])),
              finalize(() => this.invoiceSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.invoiceOptions.set(items));

    this.costCentersApi
      .lookup(false)
      .pipe(catchError(() => of([] as CostCenterLookupDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.costCenters.set(list));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.bootstrap());
  }

  protected costCenterLabel(c: CostCenterLookupDto): string {
    const name = this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
    return c.code ? `${name} (${c.code})` : name;
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasPurchaseReturnCreatePermission(this.auth)
      : authHasPurchaseReturnEditPermission(this.auth);
  }

  protected reasonLabel(key: PurchaseReturnReasonKey): string {
    return this.i18n.translate(purchaseReturnReasonLabelKey(key));
  }

  protected supplierName(invoice: PurchaseInvoiceDetailDto): string {
    const ar = invoice.supplierNameAr?.trim();
    const en = invoice.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected settlementTermsLabel(terms: PurchaseSettlementTermsValue): string {
    return terms === PurchaseSettlementTerms.Cash
      ? this.i18n.translate('purchaseReturnForm.settlementCash')
      : this.i18n.translate('purchaseReturnForm.settlementCredit');
  }

  protected lineProductName(line: ReturnDraftLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: ReturnDraftLine): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected lineSerialLabel(line: ReturnDraftLine): string | null {
    return formatSerialNoLabel(line.serialNo);
  }

  protected formatDate = formatPurchaseReturnDate;

  protected onInvoiceSearchInput(value: string): void {
    this.invoiceSearch.set(value);
    this.invoicePickerOpen.set(true);
    this.invoiceSearchRequest.next(value);
  }

  protected selectInvoiceOption(option: { publicId: string; documentNo: string }): void {
    this.invoiceSearch.set(`#${option.documentNo}`);
    this.invoicePickerOpen.set(false);
    this.loadInvoiceDetail(option.publicId);
  }

  protected clearInvoice(): void {
    this.selectedInvoice.set(null);
    this.invoiceSearch.set('');
    this.lines.set([]);
  }

  protected onLineSelectedChange(lineId: string, checked: boolean): void {
    const invoice = this.selectedInvoice();
    this.lines.update((rows) =>
      rows.map((line) => {
        if (line.id !== lineId) return line;
        if (!checked) {
          return {
            ...line,
            selected: false,
            returnQty: 0,
            lineTotal: 0,
            discountAmount: 0,
            taxAmount: 0,
            netLineTotal: 0,
          };
        }
        return this.applyReturnQty(line, line.returnableQty, invoice);
      }),
    );
  }

  protected onReturnQtyChange(lineId: string, raw: string): void {
    const invoice = this.selectedInvoice();
    this.lines.update((rows) =>
      rows.map((line) => {
        if (line.id !== lineId) return line;
        const returnQty = clampReturnQty(Number(raw) || 0, line.returnableQty);
        return this.applyReturnQty(line, returnQty, invoice);
      }),
    );
  }

  private applyReturnQty(
    line: ReturnDraftLine,
    returnQty: number,
    invoice: PurchaseInvoiceDetailDto | null,
  ): ReturnDraftLine {
    const qty = clampReturnQty(returnQty, line.returnableQty);
    const sourceLine = invoice?.lines.find((l) => l.publicId === line.originalPurchaseInvoiceItemPublicId);
    const baseQty = sourceLine
      ? resolvePurchaseInvoiceLineReturnable(sourceLine).receivedQty
      : line.receivedQty;
    const scaled =
      sourceLine != null && qty > 0
        ? calcProportionalReturnLineAmounts(baseQty, qty, sourceLine)
        : { lineTotal: 0, discountAmount: 0, taxAmount: 0, netLineTotal: 0 };
    return {
      ...line,
      selected: qty > 0,
      returnQty: qty,
      lineTotal: scaled.lineTotal,
      discountAmount: scaled.discountAmount,
      taxAmount: scaled.taxAmount,
      netLineTotal: scaled.netLineTotal,
    };
  }

  protected saveDraft(): void {
    this.persist(false);
  }

  protected saveAndPost(): void {
    this.persist(true);
  }

  protected cancel(): void {
    void this.router.navigate(['/app/purchases/returns']);
  }

  protected onAttachmentUpload(file: File): void {
    const pid = this.returnPublicId();
    if (!pid || !this.canUploadAttachments()) return;
    this.attachmentUploadBusy.set(true);    this.returnsApi
      .uploadAttachment(pid, file, file.name)
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.reloadAttachments(pid),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onAttachmentDelete(attachmentPublicId: string): void {
    const pid = this.returnPublicId();
    if (!pid || !this.canUploadAttachments()) return;
    this.attachmentUploadBusy.set(true);    this.returnsApi
      .deleteAttachment(pid, attachmentPublicId)
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.reloadAttachments(pid),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onAttachmentDownload(item: DocumentAttachmentItem): void {
    const pid = this.returnPublicId();
    if (!pid) return;
    this.attachmentDownloadBusyId.set(item.publicId);
    downloadDocumentAttachment(
      this.http,
      this.returnsApi.attachmentDownloadPath(pid, item.publicId),
      item.fileName,
    )
      .pipe(
        finalize(() => this.attachmentDownloadBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private bootstrap(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId');
    this.isCreate.set(!publicId);
    if (!this.canAccessPage()) {
      this.loading.set(false);
      return;
    }
    if (publicId) {
      this.loadReturn(publicId);
      return;
    }
    this.loading.set(false);
  }

  private loadReturn(publicId: string): void {
    this.loading.set(true);    this.returnsApi
      .getByPublicId(publicId)
      .pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((detail) => {
        if (!detail) return;
        if (!canEditPurchaseReturn(detail.status)) {
          void this.router.navigate(['/app/purchases/returns', publicId]);
          return;
        }
        this.hydrateFromReturn(detail);
      });
  }

  private hydrateFromReturn(detail: PurchaseReturnDetailDto): void {
    this.returnPublicId.set(detail.publicId);
    this.documentNo.set(detail.documentNo);
    this.rowVersion.set(detail.rowVersion ?? null);
    this.form.patchValue({
      returnDate: detail.returnDate?.slice(0, 10) || todayDateInput(),
      costCenterPublicId: detail.costCenterPublicId ?? '',
    });
    this.notes.set(this.i18n.lang() === 'en' ? detail.reasonEn ?? '' : detail.reasonAr ?? '');
    this.selectedReasonKey.set(this.matchReasonKey(detail.reasonAr, detail.reasonEn));

    this.lines.set(
      detail.lines.map((line) => {
        const { receivedQty, returnableQty } = resolvePurchaseInvoiceLineReturnable({
          qty: line.qty,
          receivedQty: line.receivedQty ?? undefined,
          returnedQty: undefined,
          returnableQty: line.returnableQty ?? undefined,
        });
        const qty = line.qty;
        return {
          id: line.publicId || newLocalLineId(),
          selected: qty > 0,
          originalPurchaseInvoiceItemPublicId: line.originalPurchaseInvoiceItemPublicId ?? '',
          productPublicId: line.productPublicId,
          productCode: line.productCode,
          productNameAr: line.productNameAr,
          productNameEn: line.productNameEn,
          productVariantPublicId: line.productVariantPublicId ?? null,
          unitPublicId: line.unitPublicId,
          unitNameAr: line.unitNameAr,
          unitNameEn: line.unitNameEn,
          receivedQty,
          returnableQty,
          returnQty: qty,
          unitCost: line.unitCost,
          lineTotal: roundMoney(line.unitCost * qty),
          discountAmount: line.discountAmount,
          taxAmount: line.taxAmount,
          netLineTotal: line.netLineTotal,
          batchPublicId: line.batchPublicId ?? null,
          serialNo: null,
        };
      }),
    );

    this.attachments.set(mapAttachmentsFromDetail(detail.attachments ?? []));

    if (detail.originalPurchaseInvoicePublicId) {
      this.invoicesApi
        .getByPublicId(detail.originalPurchaseInvoicePublicId)
        .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
        .subscribe((invoice) => {
          if (!invoice) return;
          this.selectedInvoice.set(invoice);
          this.invoiceSearch.set(`#${invoice.documentNo}`);
          this.mergeReturnableQtyFromInvoice(invoice);
        });
    }
  }

  private mergeReturnableQtyFromInvoice(invoice: PurchaseInvoiceDetailDto): void {
    const invoiceRef = invoice;
    this.lines.update((rows) =>
      rows.map((line) => {
        const src = invoiceRef.lines.find((l) => l.publicId === line.originalPurchaseInvoiceItemPublicId);
        if (!src) return line;
        const { receivedQty, returnableQty } = resolvePurchaseInvoiceLineReturnable(src);
        const returnQty = clampReturnQty(line.returnQty, returnableQty);
        return {
          ...line,
          receivedQty,
          returnableQty,
          returnQty,
          selected: returnQty > 0,
          serialNo: src.serialNo ?? null,
        };
      }),
    );
  }

  private matchReasonKey(reasonAr?: string | null, reasonEn?: string | null): PurchaseReturnReasonKey | '' {
    for (const key of PURCHASE_RETURN_REASON_KEYS) {
      const bilingual = resolveReasonBilingual(key, 'ar');
      if (bilingual.reasonAr === reasonAr?.trim() || bilingual.reasonEn === reasonEn?.trim()) {
        return key;
      }
    }
    return '';
  }

  private loadInvoiceDetail(publicId: string): void {
    this.loading.set(true);    this.invoicesApi
      .getByPublicId(publicId)
      .pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((invoice) => {
        if (!invoice) return;
        if (invoice.status !== DocumentStatus.Posted) {
          this.error.set(this.i18n.translate('purchaseReturnForm.validationInvoiceNotPosted'));
          return;
        }
        this.selectedInvoice.set(invoice);
        if (!this.form.controls.costCenterPublicId.value?.trim()) {
          this.form.patchValue({ costCenterPublicId: invoice.costCenterPublicId ?? '' });
        }
        this.seedLinesFromInvoice(invoice);
      });
  }

  private seedLinesFromInvoice(invoice: PurchaseInvoiceDetailDto): void {
    this.lines.set(
      invoice.lines
        .map((line) => this.mapInvoiceLine(line))
        .filter((line) => line.returnableQty > 0),
    );
  }

  private mapInvoiceLine(line: PurchaseInvoiceLineDto): ReturnDraftLine {
    const { receivedQty, returnableQty } = resolvePurchaseInvoiceLineReturnable(line);
    return {
      id: newLocalLineId(),
      selected: false,
      originalPurchaseInvoiceItemPublicId: line.publicId,
      productPublicId: line.productPublicId,
      productCode: line.productCode,
      productNameAr: line.productNameAr,
      productNameEn: line.productNameEn,
      productVariantPublicId: line.productVariantPublicId ?? null,
      unitPublicId: line.unitPublicId,
      unitNameAr: line.unitNameAr,
      unitNameEn: line.unitNameEn,
      receivedQty,
      returnableQty,
      returnQty: 0,
      unitCost: line.unitCost,
      lineTotal: 0,
      discountAmount: 0,
      taxAmount: 0,
      netLineTotal: 0,
      batchPublicId: line.batchPublicId ?? null,
      serialNo: line.serialNo ?? null,
    };
  }

  private persist(_goPost: boolean): void {
    if (!this.canAccessPage()) return;
    const invoice = this.selectedInvoice();
    if (!invoice) {
      this.error.set(this.i18n.translate('purchaseReturnForm.validationInvoiceRequired'));
      return;
    }
    const reasonKey = this.selectedReasonKey();
    if (!reasonKey) {
      this.error.set(this.i18n.translate('purchaseReturnForm.validationReasonRequired'));
      return;
    }
    const active = this.activeLines();
    if (active.length === 0) {
      this.error.set(this.i18n.translate('purchaseReturnForm.needsLines'));
      return;
    }
    if (active.some((line) => line.returnQty > line.returnableQty + 0.0001)) {
      this.error.set(this.i18n.translate('purchaseReturnForm.validationQtyExceeded'));
      return;
    }

    const bilingual = resolveReasonBilingual(reasonKey, this.i18n.lang());
    const notes = this.notes().trim();
    const totals = this.totals();
    const settlementTerms = invoice.settlementTerms;

    const payload: PurchaseReturnDraftPayload = {
      branchPublicId: invoice.branchPublicId,
      warehousePublicId: invoice.warehousePublicId,
      supplierPartnerPublicId: invoice.supplierPartnerPublicId,
      originalPurchaseInvoicePublicId: invoice.publicId,
      settlementTerms,
      returnDate: `${this.form.controls.returnDate.value}T00:00:00Z`,
      reasonAr: notes || bilingual.reasonAr,
      reasonEn: notes || bilingual.reasonEn,
      subTotal: totals.subTotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      netTotal: totals.netTotal,
      refundAmount: totals.refundAmount,
      costCenterPublicId: this.form.controls.costCenterPublicId.value?.trim() || null,
      rowVersion: this.rowVersion(),
      lines: active.map((line) => ({
        productPublicId: line.productPublicId,
        productVariantPublicId: line.productVariantPublicId,
        unitPublicId: line.unitPublicId,
        qty: line.returnQty,
        unitCost: line.unitCost,
        discountAmount: line.discountAmount,
        taxAmount: line.taxAmount,
        netLineTotal: line.netLineTotal,
        originalPurchaseInvoiceItemPublicId: line.originalPurchaseInvoiceItemPublicId,
        batchPublicId: line.batchPublicId,
      })),
    };

    this.saving.set(true);    const afterSave = (publicId: string) => {
      this.returnPublicId.set(publicId);
      this.isCreate.set(false);
      void this.router.navigate(['/app/purchases/returns', publicId, 'post']);
    };

    const onError = (err: unknown) => {
      if (isPurchaseReturnQtyExceededError(err)) {
        const invoiceDetail = this.selectedInvoice();
        if (invoiceDetail) this.mergeReturnableQtyFromInvoice(invoiceDetail);
      }
      this.error.set(this.resolveError(err));
    };

    if (this.isCreate()) {
      this.returnsApi
        .createDraft(payload)
        .pipe(finalize(() => this.saving.set(false)))
        .subscribe({
          next: afterSave,
          error: onError,
        });
      return;
    }

    const pid = this.returnPublicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.returnsApi
      .updateDraft(pid, payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => afterSave(pid),
        error: onError,
      });
  }

  private reloadAttachments(publicId: string): void {
    this.returnsApi
      .getByPublicId(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.attachments.set(mapAttachmentsFromDetail(detail.attachments ?? [])),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    return resolvePurchaseReturnError(err, this.i18n, 'purchaseReturnForm.actionFailed');
  }
}
