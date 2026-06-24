import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import {
  NoteInstrumentDirection,
  NoteInstrumentStatus,
  type NoteInstrumentStatusValue,
  type NoteInstrumentDirectionValue,
} from '../../core/models/cheque.model';

export function resolveChequeError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('chequeManagement.errorForbidden');
    }
    return i18n.translate('login.errors.network');
  }
  return i18n.translate('login.errors.generic');
}

export function chequeStatusLabelKey(status: NoteInstrumentStatusValue | string): string {
  const map: Record<string, string> = {
    [NoteInstrumentStatus.Outstanding]: 'chequeManagement.statusOutstanding',
    [NoteInstrumentStatus.Deposited]: 'chequeManagement.statusDeposited',
    [NoteInstrumentStatus.Collected]: 'chequeManagement.statusCollected',
    [NoteInstrumentStatus.Paid]: 'chequeManagement.statusPaid',
    [NoteInstrumentStatus.Cancelled]: 'chequeManagement.statusCancelled',
    [NoteInstrumentStatus.Bounced]: 'chequeManagement.statusBounced',
    Outstanding: 'chequeManagement.statusOutstanding',
    Deposited: 'chequeManagement.statusDeposited',
    Collected: 'chequeManagement.statusCollected',
    Paid: 'chequeManagement.statusPaid',
    Cancelled: 'chequeManagement.statusCancelled',
    Bounced: 'chequeManagement.statusBounced',
  };
  return map[String(status)] ?? 'chequeManagement.statusOther';
}

export function canDepositCheque(direction: NoteInstrumentDirectionValue | string, status: NoteInstrumentStatusValue | string): boolean {
  const dir = String(direction);
  const st = String(status);
  return (
    (dir === String(NoteInstrumentDirection.Receivable) || dir === 'Receivable') &&
    (st === String(NoteInstrumentStatus.Outstanding) || st === 'Outstanding')
  );
}

export function canClearCheque(direction: NoteInstrumentDirectionValue | string, status: NoteInstrumentStatusValue | string): boolean {
  const dir = String(direction);
  const st = String(status);
  return (
    (dir === String(NoteInstrumentDirection.Payable) || dir === 'Payable') &&
    (st === String(NoteInstrumentStatus.Outstanding) || st === 'Outstanding')
  );
}

export function chequeStatusPillClass(status: NoteInstrumentStatusValue | string): string {
  const st = String(status);
  if (st === String(NoteInstrumentStatus.Outstanding) || st === 'Outstanding') {
    return 'bm-pill bm-pill--active';
  }
  if (
    st === String(NoteInstrumentStatus.Deposited) ||
    st === 'Deposited' ||
    st === String(NoteInstrumentStatus.Collected) ||
    st === 'Collected' ||
    st === String(NoteInstrumentStatus.Paid) ||
    st === 'Paid'
  ) {
    return 'bm-pill bm-pill--active';
  }
  return 'bm-pill bm-pill--inactive';
}

export function formatChequeDate(value: string | null | undefined, lang: string): string {
  if (!value?.trim()) {
    return '—';
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
