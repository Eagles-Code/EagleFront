import { ToastService } from '../../../core/ui/toast.service';
import { CurrencyAmountPipe } from '../../../core/currency';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, of } from 'rxjs';
import type { PagedResult } from '../../../core/models/api-response.model';
import type { PurchaseInvoiceListItemDto } from '../../../core/purchases/purchase-invoice.model';
import type { SalesInvoiceListItemDto } from '../../../core/sales/sales-invoice.model';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { DocumentStatus as SalesDocumentStatus } from '../../../core/sales/sales-invoice.model';
import { SalesInvoicesService } from '../../../core/sales/sales-invoices.service';
import {
  DocumentStatus as PurchaseDocumentStatus,
} from '../../../core/purchases/purchase-invoice.model';
import { PurchaseInvoicesService } from '../../../core/purchases/purchase-invoices.service';
import { resolveInvoicePaymentError } from '../invoice-payment.util';

interface PickerRow {
  publicId: string;
  documentNo: string;
  partnerName: string;
  remainingAmount: number;
  currencyCode: string;
  kind: 'sales' | 'purchase';
}

@Component({
  selector: 'app-invoice-payment-picker-modal',
  imports: [FormsModule, TranslatePipe, DecimalPipe,
    CurrencyAmountPipe,
  ],
  templateUrl: './invoice-payment-picker-modal.component.html',
  styleUrl: './invoice-payment-picker-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoicePaymentPickerModalComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  readonly open = input(false);
  readonly picked = output<{ kind: 'sales' | 'purchase'; publicId: string }>();
  readonly closed = output<void>();

  protected readonly i18n = inject(I18nService);
  private readonly salesApi = inject(SalesInvoicesService);
  private readonly purchasesApi = inject(PurchaseInvoicesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly kind = signal<'sales' | 'purchase'>('sales');
  protected readonly search = signal('');
  protected readonly loading = signal(false);
  protected readonly rows = signal<PickerRow[]>([]);

  constructor() {
    effect(() => {
      if (this.open()) {
        this.load();
      }
    });
  }

  protected setKind(value: 'sales' | 'purchase'): void {
    this.kind.set(value);
    this.load();
  }

  protected onSearchChange(value: string): void {
    this.search.set(value);
    this.load();
  }

  protected select(row: PickerRow): void {
    this.picked.emit({ kind: row.kind, publicId: row.publicId });
  }

  protected close(): void {
    this.closed.emit();
  }

  protected load(): void {
    this.loading.set(true);
    const query = {
      pageNumber: 1,
      pageSize: 20,
      search: this.search().trim() || null,
    };

    const request$ =
      this.kind() === 'sales'
        ? this.salesApi.listPaged({ ...query, status: SalesDocumentStatus.Posted })
        : this.purchasesApi.listPaged({ ...query, status: PurchaseDocumentStatus.Posted });

    (request$ as import('rxjs').Observable<PagedResult<SalesInvoiceListItemDto | PurchaseInvoiceListItemDto>>)
      .pipe(
        catchError((err) => {
          this.error.set(resolveInvoicePaymentError(err, this.i18n));
          return of({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 1 });
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        const kind = this.kind();
        const rows = page.items
          .map((item) => ({
            ...item,
            remainingAmount: Math.max(0, item.netTotal - item.paidAmount),
          }))
          .filter((item) => item.remainingAmount > 0)
          .map((item) => {
            const partnerAr = 'customerNameAr' in item ? item.customerNameAr : item.supplierNameAr;
            const partnerEn = 'customerNameEn' in item ? item.customerNameEn : item.supplierNameEn;
            return {
              publicId: item.publicId,
              documentNo: item.documentNo,
              partnerName: this.i18n.lang() === 'ar' ? partnerAr || partnerEn : partnerEn || partnerAr,
              remainingAmount: item.remainingAmount,
              currencyCode: item.currencyCode,
              kind,
            };
          });
        this.rows.set(rows);
      });
  }
}
