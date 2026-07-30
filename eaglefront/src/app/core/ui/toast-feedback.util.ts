import { resolveApiError } from '../api/resolve-api-error.util';
import type { I18nService } from '../i18n/i18n.service';
import type { ToastService } from './toast.service';

export function toastApiError(
  toast: ToastService,
  err: unknown,
  i18n: I18nService,
  opts?: { fallbackKey?: string },
): void {
  toast.error(resolveApiError(err, i18n, opts));
}

export function toastPermissionWarning(
  toast: ToastService,
  message: string,
  toastId: string,
  persistent = true,
): void {
  toast.showPermissionWarning(message, toastId, persistent);
}
