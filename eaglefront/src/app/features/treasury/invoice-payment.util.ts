import type { I18nService } from '../../core/i18n/i18n.service';
import {
  InvoicePaymentDisplayStatus,
  InvoicePaymentKind,
  type InvoicePaymentDisplayStatusValue,
  type InvoicePaymentKindValue,
  type InvoicePaymentListItemDto,
} from '../../core/models/invoice-payment.model';
import { PaymentMethod, type PaymentMethodValue } from '../../core/treasury/payment-method.util';
import { resolveTreasuryError } from '../../core/treasury/treasury-error.util';

export function resolveInvoicePaymentError(err: unknown, i18n: I18nService): string {
  return resolveTreasuryError(err, i18n);
}

export function formatInvoicePaymentDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function partnerDisplayName(row: InvoicePaymentListItemDto, lang: string): string {
  const ar = row.partnerNameAr?.trim();
  const en = row.partnerNameEn?.trim();
  if (lang === 'ar') return ar || en || '—';
  return en || ar || '—';
}

export function invoicePaymentStatusLabelKey(status: InvoicePaymentDisplayStatusValue): string {
  return status === InvoicePaymentDisplayStatus.PendingVerification
    ? 'invoicePaymentManagement.statusPendingVerification'
    : 'invoicePaymentManagement.statusCompleted';
}

export function invoicePaymentStatusBadgeClass(status: InvoicePaymentDisplayStatusValue): string {
  return status === InvoicePaymentDisplayStatus.PendingVerification
    ? 'tx-badge tx-badge--draft'
    : 'tx-badge tx-badge--posted';
}

export function invoicePaymentKindLabelKey(kind: InvoicePaymentKindValue): string {
  return kind === InvoicePaymentKind.Purchase
    ? 'invoicePaymentManagement.kindPurchase'
    : 'invoicePaymentManagement.kindSales';
}

export function paymentMethodLabelKey(method: PaymentMethodValue): string {
  switch (method) {
    case PaymentMethod.BankTransfer:
      return 'paymentMethod.bankTransfer';
    case PaymentMethod.Card:
      return 'salesInvoiceForm.paymentCard';
    case PaymentMethod.Wallet:
      return 'paymentMethod.wallet';
    case PaymentMethod.Cheque:
      return 'salesInvoiceForm.paymentCheque';
    case PaymentMethod.Instapay:
      return 'salesInvoiceForm.paymentInstapay';
    default:
      return 'salesInvoiceForm.paymentCash';
  }
}

export function paymentMethodIcon(method: PaymentMethodValue): string {
  switch (method) {
    case PaymentMethod.BankTransfer:
      return 'account_balance';
    case PaymentMethod.Card:
      return 'credit_card';
    case PaymentMethod.Wallet:
      return 'account_balance_wallet';
    case PaymentMethod.Cheque:
      return 'payments';
    case PaymentMethod.Instapay:
      return 'bolt';
    default:
      return 'payments';
  }
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
