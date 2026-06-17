import { HttpErrorResponse } from '@angular/common/http';
import type { FormGroup } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import { getVisibleFieldErrorKey } from '../../core/forms/field-error.util';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { ProductListItemDto } from '../../core/models/product.model';
import { parsePriceValue } from '../../core/products/product-pricing.util';

export function productLogoSrc(logoUrl: string | null | undefined): string | null {
  const url = logoUrl?.trim();
  if (!url) {
    return null;
  }
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  const base = environment.apiBaseUrl.replace(/\/$/, '');
  const path = url.startsWith('/') ? url : `/${url}`;
  return `${base}${path}`;
}

/** Relative path for print cells so the server can render <img src="/uploads/...">. */
export function productLogoPrintPath(logoUrl: string | null | undefined): string | null {
  const url = logoUrl?.trim();
  if (!url) {
    return null;
  }
  if (url.startsWith('/')) {
    return url;
  }
  if (/^https?:\/\//i.test(url)) {
    try {
      return new URL(url).pathname;
    } catch {
      return null;
    }
  }
  return `/${url}`;
}

export function productDisplayName(
  row: Pick<ProductListItemDto, 'nameAr' | 'nameEn'>,
  lang: string,
): string {
  if (lang === 'ar') {
    return row.nameAr || row.nameEn;
  }
  return row.nameEn || row.nameAr;
}

export function localizedPair(ar: string | null | undefined, en: string | null | undefined, lang: string): string {
  const a = ar?.trim() ?? '';
  const e = en?.trim() ?? '';
  if (lang === 'ar') {
    return a || e || '—';
  }
  return e || a || '—';
}

export function bilingualLabel(ar: string, en: string, lang: string): string {
  if (lang === 'ar') {
    return ar || en;
  }
  return en || ar;
}

function apiErrorCodeFromBody(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const o = body as ApiResponse<unknown> & { Code?: string | null };
  const code = o.code ?? o.Code;
  return typeof code === 'string' && code.trim() ? code.trim() : null;
}

/** Resolves API error codes to `productForm.apiErrors.*` when available. */
export function resolveProductFormApiError(err: unknown, i18n: I18nService): string {
  let code: string | null = null;
  if (err instanceof ApiBusinessError) {
    code = err.message.includes('.') ? err.message : null;
    if (!code) {
      return err.message;
    }
  } else if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('productForm.errorForbidden');
    }
    code = apiErrorCodeFromBody(err.error);
    if (!code) {
      return i18n.translate('login.errors.network');
    }
  } else {
    return i18n.translate('login.errors.generic');
  }

  const key = `productForm.apiErrors.${code.replace(/\./g, '_')}`;
  const translated = i18n.translate(key);
  return translated !== key ? translated : code;
}

const BASIC_FIELD_ERROR_KEYS: Record<string, Record<string, string>> = {
  nameAr: { required: 'productForm.validation.nameArRequired', arabicOnly: 'forms.validation.arabicOnly' },
  nameEn: { required: 'productForm.validation.nameEnRequired', englishOnly: 'forms.validation.englishOnly' },
  categoryPublicId: { required: 'productForm.validation.categoryRequired' },
  baseUnitPublicId: { required: 'productForm.validation.baseUnitRequired' },
  currencyPublicId: { required: 'productForm.validation.currencyRequired' },
  purchasePrice: {
    required: 'productForm.validation.purchasePriceRequired',
    min: 'productForm.validation.priceMinZero',
  },
  salePrice: {
    required: 'productForm.validation.salePriceRequired',
    min: 'productForm.validation.priceMinZero',
  },
};

/** Lists first validation problem per invalid control (for save feedback). */
export function buildProductBasicFormValidationMessage(
  form: FormGroup,
  i18n: I18nService,
): string | null {
  const messages: string[] = [];

  for (const [name, errorKeys] of Object.entries(BASIC_FIELD_ERROR_KEYS)) {
    const control = form.get(name);
    if (!control?.invalid) {
      continue;
    }
    const errKey = getVisibleFieldErrorKey(control) ?? 'required';
    const msgKey = errorKeys[errKey] ?? errorKeys['required'];
    if (msgKey) {
      messages.push(i18n.translate(msgKey));
    }
  }

  if (messages.length === 0) {
    return null;
  }
  return messages.join(' · ');
}
