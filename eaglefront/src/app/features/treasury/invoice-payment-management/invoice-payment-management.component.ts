import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  InvoicePaymentKindFilter,
  type InvoicePaymentAlertDto,
  type InvoicePaymentListItemDto,
  type InvoicePaymentSummaryDto,
} from '../../../core/models/invoice-payment.model';
import { PaymentMethod, type PaymentMethodValue } from '../../../core/treasury/payment-method.util';
import {
  INVOICE_PAYMENT_PERMISSIONS,
  authHasInvoicePaymentPermission,
} from '../../../core/treasury/invoice-payments-permissions';
import { InvoicePaymentsService } from '../../../core/treasury/invoice-payments.service';
import { formatMoney } from '../../partners/partner.util';
import {
  formatInvoicePaymentDate,
  invoicePaymentStatusBadgeClass,
  invoicePaymentStatusLabelKey,
  partnerDisplayName,
  paymentMethodIcon,
  paymentMethodLabelKey,
  resolveInvoicePaymentError,
} from '../invoice-payment.util';
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { InvoicePaymentPickerModalComponent } from './invoice-payment-picker-modal.component';

@Component({
  selector: 'app-invoice-payment-management',
  imports: [TranslatePipe, DecimalPipe, FormsModule, AppDateInputComponent, InvoicePaymentPickerModalComponent,
    AppPaginationNavComponent,
  ],
  templateUrl: './invoice-payment-management.component.html',
  styleUrl: './invoice-payment-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoicePaymentManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly PaymentMethod = PaymentMethod;
  protected readonly paymentMethodFilters: PaymentMethodValue[] = [
    PaymentMethod.Cash,
    PaymentMethod.BankTransfer,
    PaymentMethod.Card,
    PaymentMethod.Wallet,
    PaymentMethod.Cheque,
    PaymentMethod.Instapay,
  ];
  protected readonly invoicePaymentStatusBadgeClass = invoicePaymentStatusBadgeClass;
  protected readonly invoicePaymentStatusLabelKey = invoicePaymentStatusLabelKey;
  protected readonly paymentMethodLabelKey = paymentMethodLabelKey;
  protected readonly paymentMethodIcon = paymentMethodIcon;
  protected readonly formatInvoicePaymentDate = formatInvoicePaymentDate;
  protected readonly formatMoney = formatMoney;
  protected readonly partnerDisplayName = partnerDisplayName;

  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(InvoicePaymentsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private readonly summaryRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly branchFilter = signal('');
  protected readonly paymentMethodFilter = signal<PaymentMethodValue | ''>('');
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly pageIndex = signal(0);
  protected readonly pickerOpen = signal(false);

  protected readonly loading = signal(false);
  protected readonly summaryLoading = signal(false);
  protected readonly exportBusy = signal(false);
  protected readonly rows = signal<InvoicePaymentListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<InvoicePaymentSummaryDto | null>(null);
  protected readonly alerts = signal<InvoicePaymentAlertDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly hasViewPermission = computed(() =>
    authHasInvoicePaymentPermission(this.auth, INVOICE_PAYMENT_PERMISSIONS.view),
  );
  protected readonly hasCreatePermission = computed(() =>
    authHasInvoicePaymentPermission(this.auth, INVOICE_PAYMENT_PERMISSIONS.create),
  );
  protected readonly hasExportPermission = computed(() =>
    authHasInvoicePaymentPermission(this.auth, INVOICE_PAYMENT_PERMISSIONS.export),
  );

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * this.pageSize + 1;
    const to = Math.min(total, (idx + 1) * this.pageSize);
    return { from, to, idx, slice };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('invoicePaymentManagement.noPermission'), 'invoice-payment-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          return this.api.listPaged(this.currentQuery()).pipe(
            catchError((err) => {
              this.error.set(resolveInvoicePaymentError(err, this.i18n));
              return of({ items: [], pageNumber: 1, pageSize: this.pageSize, totalCount: 0, totalPages: 1 });
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.rows.set(page.items);
        this.totalCount.set(page.totalCount);
        this.totalPages.set(Math.max(1, Math.ceil(page.totalCount / this.pageSize)));
      });

    this.summaryRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.summaryLoading.set(true);
          const branch = this.branchFilter() || null;
          return forkJoin({
            summary: this.api.summary(branch, this.dateFrom() || null, this.dateTo() || null).pipe(catchError(() => of(null))),
            alerts: this.api.alerts(branch).pipe(catchError(() => of([]))),
          }).pipe(finalize(() => this.summaryLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ summary, alerts }) => {
        if (summary) this.summary.set(summary);
        this.alerts.set(alerts);
      });

    afterNextRender(() => {
      this.branchLookup
        .getLookup()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((items: BranchLookupItem[]) => this.branches.set(items));
      this.reload();
    });
  }

  protected reload(): void {
    this.listRequest.next();
    this.summaryRequest.next();
  }

  protected resetFilters(): void {
    this.paymentMethodFilter.set('');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.pageIndex.set(0);
    this.reload();
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.reload();
  }

  protected onPaymentMethodChange(value: string): void {
    this.paymentMethodFilter.set(value ? (Number(value) as PaymentMethodValue) : '');
    this.pageIndex.set(0);
    this.reload();
  }

  protected openPicker(): void {
    this.pickerOpen.set(true);
  }

  protected closePicker(): void {
    this.pickerOpen.set(false);
  }

  protected onInvoicePicked(event: { kind: 'sales' | 'purchase'; publicId: string }): void {
    this.pickerOpen.set(false);
    const segment = event.kind === 'purchase' ? 'purchases' : 'sales';
    void this.router.navigate(['/app/treasury/invoice-payments', segment, event.publicId]);
  }

  protected exportReport(): void {
    if (!this.hasExportPermission()) return;
    this.exportBusy.set(true);
    this.api
      .exportCsv(this.currentQuery())
      .pipe(
        finalize(() => this.exportBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `invoice-payments-${new Date().toISOString().slice(0, 10)}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err) => this.error.set(resolveInvoicePaymentError(err, this.i18n)),
      });
  }

  protected goToPage(pageNumber: number): void {
    const index = pageNumber - 1;
    if (index < 0 || index >= this.totalPages()) return;
    this.pageIndex.set(index);
    this.listRequest.next();
  }

  protected branchOptionLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
  }

  protected statAmountDisplay(value: number | null | undefined): string {
    if (value == null) return '—';
    return this.money(value);
  }

  protected money(value: number, code?: string): string {
    const formatted = formatMoney(value, this.i18n.lang());
    return code ? `${formatted} ${code}` : formatted;
  }

  protected alertTitle(alert: InvoicePaymentAlertDto): string {
    return this.i18n.lang() === 'ar' ? alert.titleAr : alert.titleEn;
  }

  protected alertMessage(alert: InvoicePaymentAlertDto): string {
    return this.i18n.lang() === 'ar' ? alert.messageAr : alert.messageEn;
  }

  private currentQuery() {
    return {
      pageNumber: this.pageIndex() + 1,
      pageSize: this.pageSize,
      branchPublicId: this.branchFilter() || null,
      from: this.dateFrom() || null,
      to: this.dateTo() || null,
      paymentMethod: this.paymentMethodFilter() || null,
      invoiceKind: InvoicePaymentKindFilter.All,
    };
  }
}
