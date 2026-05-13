import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';

/** Throws `ApiBusinessError` when `succeeded` is false or `data` is null. */
export function unwrapApiResponse<T>(res: ApiResponse<T>): T {
  if (res.succeeded && res.data !== undefined && res.data !== null) {
    return res.data;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}

/**
 * List endpoints sometimes return `data: T[]` or `data: { items: T[] }` / `PagedResult<T>`.
 * Empty successful payloads become `[]`.
 */
export function extractApiList<T>(res: ApiResponse<unknown>): T[] {
  if (!res.succeeded) {
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
  if (res.data === null || res.data === undefined) {
    return [];
  }
  const d = res.data;
  if (Array.isArray(d)) {
    return d as T[];
  }
  if (typeof d === 'object') {
    const maybeItems = (d as { items?: unknown }).items;
    if (Array.isArray(maybeItems)) {
      return maybeItems as T[];
    }
    const paged = d as Partial<PagedResult<T>>;
    if (Array.isArray(paged.items)) {
      return paged.items;
    }
  }
  throw new ApiBusinessError(
    res.message ?? 'Unexpected list payload',
    res.validationErrors,
    res.errors,
  );
}
