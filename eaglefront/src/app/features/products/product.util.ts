import { HttpErrorResponse } from '@angular/common/http';
import type { FormGroup } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { apiErrorCodeToSuffix } from '../../core/api/translate-api-error-code.util';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import { getVisibleFieldErrorKey } from '../../core/forms/field-error.util';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { ApiResponse, ValidationFailure } from '../../core/models/api-response.model';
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

function translateValidationFailureMessage(i18n: I18nService, failure: ValidationFailure): string {
  const code = failure.code?.trim();
  if (code) {
    const suffix = apiErrorCodeToSuffix(code);
    for (const key of [`forms.validation.${suffix}`, `productForm.validation.${suffix}`]) {
      const translated = i18n.translate(key);
      if (translated !== key) {
        return translated;
      }
    }
  }
  const msg = failure.message?.trim();
  return msg || code || i18n.translate('login.errors.generic');
}

function validationMessagesFromBusinessError(err: ApiBusinessError, i18n: I18nService): string | null {
  const ve = err.validationErrors;
  if (!ve) {
    return null;
  }
  const msgs = Object.values(ve)
    .flatMap((arr) => arr.map((failure) => translateValidationFailureMessage(i18n, failure)))
    .filter(Boolean);
  return msgs.length ? msgs.join(' · ') : null;
}

/** Resolves API error codes to `productForm.apiErrors.*` when available. */
export function resolveProductFormApiError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    const fromValidation = validationMessagesFromBusinessError(err, i18n);
    if (fromValidation) {
      return fromValidation;
    }
  } else if (err instanceof HttpErrorResponse) {
    const fromBody = validationMessagesFromHttpBody(err.error, i18n);
    if (fromBody) {
      return fromBody;
    }
  }

  return resolveApiError(err, i18n, {
    forbiddenKey: 'productForm.errorForbidden',
    fallbackKey: 'login.errors.generic',
  });
}

function validationMessagesFromHttpBody(body: unknown, i18n: I18nService): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const ve = (body as ApiResponse<unknown>).validationErrors;
  if (!ve || typeof ve !== 'object') {
    return null;
  }
  const msgs = Object.values(ve as Record<string, ValidationFailure[]>)
    .flatMap((arr) => (Array.isArray(arr) ? arr : []).map((f) => translateValidationFailureMessage(i18n, f)))
    .filter(Boolean);
  return msgs.length ? msgs.join(' · ') : null;
}

const BASIC_FIELD_ERROR_KEYS: Record<string, Record<string, string>> = {
  nameAr: {
    required: 'productForm.validation.nameArRequired',
    arabicOnly: 'forms.validation.arabicLatinMix',
    arabicStartLatin: 'forms.validation.arabicStartLatin',
  },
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
