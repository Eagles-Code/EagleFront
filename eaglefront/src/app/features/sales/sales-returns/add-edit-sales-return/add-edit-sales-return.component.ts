import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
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
import { CostCentersService } from '../../../../core/accounting/cost-centers.service';
import type { CostCenterLookupDto } from '../../../../core/models/cost-center.model';
import {
  DocumentStatus,
  type SalesInvoiceDetailDto,
  type SalesInvoiceLineDto,
} from '../../../../core/sales/sales-invoice.model';
import { SalesInvoicesService } from '../../../../core/sales/sales-invoices.service';
import type { SalesReturnDetailDto, SalesReturnDraftPayload } from '../../../../core/sales/sales-return.model';
import {
  authHasSalesReturnCreatePermission,
  authHasSalesReturnEditPermission,
} from '../../../../core/sales/sales-return-permissions';
import { resolveSalesReturnError, isSalesReturnQtyExceededError } from '../../../../core/sales/sales-return-error.util';
import { SalesReturnsService } from '../../../../core/sales/sales-returns.service';
import {
  SALES_RETURN_REASON_KEYS,
  calcProportionalReturnLineAmounts,
  canEditSalesReturn,
  clampReturnQty,
  formatSalesReturnDate,
  formatSerialNumbersLabel,
  resolveReasonBilingual,
  resolveSalesInvoiceLineReturnable,
  roundMoney,
  salesReturnReasonLabelKey,
  type SalesReturnReasonKey,
} from '../sales-return.util';

const INVOICE_SEARCH_DEBOUNCE_MS = 300;

interface ReturnDraftLine {
  id: string;
  selected: boolean;
  originalSalesInvoiceItemPublicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  soldQty: number;
  returnableQty: number;
  returnQty: number;
  unitPrice: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  batchPublicId: string | null;
  serialNumbers: string[];
}

function newLocalLineId(): string {
  return `local-${crypto.randomUUID()}`;
}

function todayDateInput(): string {
  return new Date().toISOString().slice(0, 10);
}

@Component({
  selector: 'app-add-edit-sales-return',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe, DocumentAttachmentsSectionComponent,
    CurrencyAmountPipe,
  ],
  templateUrl: './add-edit-sales-return.component.html',
  styleUrls: [
    '../../../inventory/inventory-transfers/_inventory-document-form.scss',
    '../../_sales-document-form.scss',
    '../../_sales-badges.scss',
    './add-edit-sales-return.component.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditSalesReturnComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly reasonKeys = SALES_RETURN_REASON_KEYS;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly returnsApi = inject(SalesReturnsService);
  private readonly invoicesApi = inject(SalesInvoicesService);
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
  protected readonly invoiceOptions = signal<{ publicId: string; documentNo: string; customerName: string }[]>([]);
  protected readonly selectedInvoice = signal<SalesInvoiceDetailDto | null>(null);

  protected readonly selectedReasonKey = signal<SalesReturnReasonKey | ''>('');
  protected readonly notes = signal('');
  protected readonly costCenterOptions = signal<CostCenterLookupDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    returnDate: [todayDateInput()],
    costCenterPublicId: [''],
  });

  protected readonly activeLines = computed(() => this.lines().filter((l) => l.returnQty > 0));

  protected readonly totals = computed(() => {
    const active = this.activeLines();
    const subTotal = roundMoney(active.reduce((s, l) => s + l.lineTotal, 0));
    const discountAmount = roundMoney(active.reduce((s, l) => s + l.discountAmount, 0));
    const taxAmount = roundMoney(active.reduce((s, l) => s + l.taxAmount, 0));
    const netTotal = roundMoney(active.reduce((s, l) => s + l.netLineTotal, 0));
    return { subTotal, discountAmount, taxAmount, netTotal, refundAmount: netTotal };
  });

  protected readonly currencyCode = computed(() => this.selectedInvoice()?.currencyCode ?? '');
  protected readonly canUploadAttachments = computed(() => Boolean(this.returnPublicId() && !this.isCreate()));

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesReturnForm.noPermission'), 'add-edit-sales-return-perm-0');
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
                  customerName:
                    this.i18n.lang() === 'en'
                      ? row.customerNameEn || row.customerNameAr
                      : row.customerNameAr || row.customerNameEn,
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
      .lookup()
      .pipe(catchError(() => of([] as CostCenterLookupDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.costCenterOptions.set(items));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.bootstrap());
  }

  protected canAccessPage(): boolean {
    return this.isCreate() ? authHasSalesReturnCreatePermission(this.auth) : authHasSalesReturnEditPermission(this.auth);
  }

  protected reasonLabel(key: SalesReturnReasonKey): string {
    return this.i18n.translate(salesReturnReasonLabelKey(key));
  }

  protected customerName(invoice: SalesInvoiceDetailDto): string {
    const ar = invoice.customerNameAr?.trim();
    const en = invoice.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected lineProductName(line: ReturnDraftLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: ReturnDraftLine): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected lineSerialLabel(line: ReturnDraftLine): string | null {
    return formatSerialNumbersLabel(line.serialNumbers);
  }

  protected formatDate = formatSalesReturnDate;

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
    invoice: SalesInvoiceDetailDto | null,
  ): ReturnDraftLine {
    const qty = clampReturnQty(returnQty, line.returnableQty);
    const sourceLine = invoice?.lines.find((l) => l.publicId === line.originalSalesInvoiceItemPublicId);
    const baseQty = sourceLine ? resolveSalesInvoiceLineReturnable(sourceLine).soldQty : line.soldQty;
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
    void this.router.navigate(['/app/sales/returns']);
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
        if (!canEditSalesReturn(detail.status)) {
          void this.router.navigate(['/app/sales/returns', publicId]);
          return;
        }
        this.hydrateFromReturn(detail);
      });
  }

  private hydrateFromReturn(detail: SalesReturnDetailDto): void {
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
        const { soldQty, returnableQty } = resolveSalesInvoiceLineReturnable({
          qty: line.qty,
          deliveredQty: line.soldQty ?? undefined,
          returnedQty: undefined,
          returnableQty: line.returnableQty ?? undefined,
        });
        const qty = line.qty;
        return {
          id: line.publicId || newLocalLineId(),
          selected: qty > 0,
          originalSalesInvoiceItemPublicId: line.originalSalesInvoiceItemPublicId ?? '',
          productPublicId: line.productPublicId,
          productCode: line.productCode,
          productNameAr: line.productNameAr,
          productNameEn: line.productNameEn,
          productVariantPublicId: line.productVariantPublicId ?? null,
          unitPublicId: line.unitPublicId,
          unitNameAr: line.unitNameAr,
          unitNameEn: line.unitNameEn,
          soldQty,
          returnableQty,
          returnQty: qty,
          unitPrice: line.unitPrice,
          lineTotal: roundMoney(line.unitPrice * qty),
          discountAmount: line.discountAmount,
          taxAmount: line.taxAmount,
          netLineTotal: line.netLineTotal,
          batchPublicId: line.batchPublicId ?? null,
          serialNumbers: [],
        };
      }),
    );

    this.attachments.set(mapAttachmentsFromDetail(detail.attachments ?? []));

    if (detail.originalSalesInvoicePublicId) {
      this.invoicesApi
        .getByPublicId(detail.originalSalesInvoicePublicId)
        .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
        .subscribe((invoice) => {
          if (!invoice) return;
          this.selectedInvoice.set(invoice);
          this.invoiceSearch.set(`#${invoice.documentNo}`);
          this.mergeReturnableQtyFromInvoice(invoice);
        });
    }
  }

  private mergeReturnableQtyFromInvoice(invoice: SalesInvoiceDetailDto): void {
    this.lines.update((rows) =>
      rows.map((line) => {
        const src = invoice.lines.find((l) => l.publicId === line.originalSalesInvoiceItemPublicId);
        if (!src) return line;
        const { soldQty, returnableQty } = resolveSalesInvoiceLineReturnable(src);
        const returnQty = clampReturnQty(line.returnQty, returnableQty);
        return {
          ...line,
          soldQty,
          returnableQty,
          returnQty,
          selected: returnQty > 0,
          serialNumbers: src.serialNumbers ?? [],
        };
      }),
    );
  }

  private matchReasonKey(reasonAr?: string | null, reasonEn?: string | null): SalesReturnReasonKey | '' {
    for (const key of SALES_RETURN_REASON_KEYS) {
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
          this.error.set(this.i18n.translate('salesReturnForm.validationInvoiceNotPosted'));
          return;
        }
        this.selectedInvoice.set(invoice);
        this.seedLinesFromInvoice(invoice);
      });
  }

  private seedLinesFromInvoice(invoice: SalesInvoiceDetailDto): void {
    this.lines.set(
      invoice.lines
        .map((line) => this.mapInvoiceLine(line))
        .filter((line) => line.returnableQty > 0),
    );
  }

  private mapInvoiceLine(line: SalesInvoiceLineDto): ReturnDraftLine {
    const { soldQty, returnableQty } = resolveSalesInvoiceLineReturnable(line);
    return {
      id: newLocalLineId(),
      selected: false,
      originalSalesInvoiceItemPublicId: line.publicId,
      productPublicId: line.productPublicId,
      productCode: line.productCode,
      productNameAr: line.productNameAr,
      productNameEn: line.productNameEn,
      productVariantPublicId: line.productVariantPublicId ?? null,
      unitPublicId: line.unitPublicId,
      unitNameAr: line.unitNameAr,
      unitNameEn: line.unitNameEn,
      soldQty,
      returnableQty,
      returnQty: 0,
      unitPrice: line.unitPrice,
      lineTotal: 0,
      discountAmount: 0,
      taxAmount: 0,
      netLineTotal: 0,
      batchPublicId: line.batchPublicId ?? null,
      serialNumbers: line.serialNumbers ?? [],
    };
  }

  private persist(_goPost: boolean): void {
    if (!this.canAccessPage()) return;
    const invoice = this.selectedInvoice();
    if (!invoice) {
      this.error.set(this.i18n.translate('salesReturnForm.validationInvoiceRequired'));
      return;
    }
    const reasonKey = this.selectedReasonKey();
    if (!reasonKey) {
      this.error.set(this.i18n.translate('salesReturnForm.validationReasonRequired'));
      return;
    }
    const active = this.activeLines();
    if (active.length === 0) {
      this.error.set(this.i18n.translate('salesReturnForm.needsLines'));
      return;
    }
    if (active.some((line) => line.returnQty > line.returnableQty + 0.0001)) {
      this.error.set(this.i18n.translate('salesReturnForm.validationQtyExceeded'));
      return;
    }

    const bilingual = resolveReasonBilingual(reasonKey, this.i18n.lang());
    const notes = this.notes().trim();
    const totals = this.totals();

    const payload: SalesReturnDraftPayload = {
      branchPublicId: invoice.branchPublicId,
      warehousePublicId: invoice.warehousePublicId,
      customerPartnerPublicId: invoice.customerPartnerPublicId,
      originalSalesInvoicePublicId: invoice.publicId,
      costCenterPublicId: this.form.controls.costCenterPublicId.value?.trim() || null,
      returnDate: `${this.form.controls.returnDate.value}T00:00:00Z`,
      reasonAr: notes || bilingual.reasonAr,
      reasonEn: notes || bilingual.reasonEn,
      subTotal: totals.subTotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      netTotal: totals.netTotal,
      refundAmount: totals.refundAmount,
      rowVersion: this.rowVersion(),
      lines: active.map((line) => ({
        productPublicId: line.productPublicId,
        productVariantPublicId: line.productVariantPublicId,
        unitPublicId: line.unitPublicId,
        qty: line.returnQty,
        unitPrice: line.unitPrice,
        discountAmount: line.discountAmount,
        taxAmount: line.taxAmount,
        netLineTotal: line.netLineTotal,
        originalSalesInvoiceItemPublicId: line.originalSalesInvoiceItemPublicId,
        batchPublicId: line.batchPublicId,
      })),
    };

    this.saving.set(true);    const afterSave = (publicId: string) => {
      this.returnPublicId.set(publicId);
      this.isCreate.set(false);
      void this.router.navigate(['/app/sales/returns', publicId, 'post']);
    };

    const onError = (err: unknown) => {
      if (isSalesReturnQtyExceededError(err)) {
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
    return resolveSalesReturnError(err, this.i18n, 'salesReturnForm.actionFailed');
  }
}
