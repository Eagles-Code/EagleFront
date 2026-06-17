import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';

function apiSucceeded(res: ApiResponse<unknown>): boolean {
  const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
  return r.succeeded === true || r.Succeeded === true;
}

function apiData<T>(res: ApiResponse<T>): T | null | undefined {
  const r = res as ApiResponse<T> & { Data?: T | null };
  return res.data !== undefined ? res.data : r.Data;
}

/** Throws `ApiBusinessError` when `succeeded` is false. Allows empty success payloads (void endpoints). */
export function unwrapVoidApiResponse(res: ApiResponse<unknown>): void {
  if (apiSucceeded(res)) {
    return;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}

/** Throws `ApiBusinessError` when `succeeded` is false. Allows `data: null` on success. */
export function unwrapNullableApiResponse<T>(res: ApiResponse<T>): T | null {
  const data = apiData(res);
  if (apiSucceeded(res)) {
    return data ?? null;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}

/** Throws `ApiBusinessError` when `succeeded` is false or `data` is null. */
export function unwrapApiResponse<T>(res: ApiResponse<T>): T {
  const data = apiData(res);
  if (apiSucceeded(res) && data !== undefined && data !== null) {
    return data;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}

/**
 * List endpoints sometimes return `data: T[]` or `data: { items: T[] }` / `PagedResult<T>`.
 * Empty successful payloads become `[]`.
 */
export function extractApiList<T>(res: ApiResponse<unknown>): T[] {
  if (!apiSucceeded(res)) {
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
  const d = apiData(res);
  if (d === null || d === undefined) {
    return [];
  }
  if (Array.isArray(d)) {
    return d as T[];
  }
  if (typeof d === 'object') {
    const o = d as { items?: unknown; Items?: unknown };
    const maybeItems = o.items ?? o.Items;
    if (Array.isArray(maybeItems)) {
      return maybeItems as T[];
    }
  }
  throw new ApiBusinessError(
    res.message ?? 'Unexpected list payload',
    res.validationErrors,
    res.errors,
  );
}
