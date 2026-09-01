import type { LocaleId } from '../i18n/locale.util';
import { formatMoneyAmountOnly, formatMoneyWithCurrency, type MoneyFormatContext } from '../currency/currency.util';

export interface PrintMoneyOptions {
  fractionDigits?: number;
}

export function printMoneyCtx(
  lang: LocaleId,
  currencyCode: string | null | undefined,
  options?: PrintMoneyOptions,
): MoneyFormatContext {
  return {
    lang,
    currencyCode,
    fractionDigits: options?.fractionDigits ?? 2,
  };
}

export function formatPrintCellAmount(value: number, lang: LocaleId, options?: PrintMoneyOptions): string {
  return formatMoneyAmountOnly(value, { lang, fractionDigits: options?.fractionDigits ?? 2 });
}

export function formatPrintTotalAmount(
  value: number,
  currencyCode: string,
  lang: LocaleId,
  options?: PrintMoneyOptions,
): string {
  return formatMoneyWithCurrency(value, printMoneyCtx(lang, currencyCode, options));
}

export interface ProductionCostFormatContext {
  lang: LocaleId;
  currencyCode: string | null;
  fractionDigits: number;
}

export function formatProductionCostAmount(value: number, ctx: ProductionCostFormatContext): string {
  return formatMoneyWithCurrency(value, ctx);
}

export function formatProductionCostVarianceAmount(value: number, ctx: ProductionCostFormatContext): string {
  const prefix = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${prefix}${formatProductionCostAmount(Math.abs(value), ctx)}`;
}
