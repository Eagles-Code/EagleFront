import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult, ValidationFailure } from '../models/api-response.model';

function apiSucceeded(res: ApiResponse<unknown>): boolean {
  const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
  return r.succeeded === true || r.Succeeded === true;
}

function apiCode(res: ApiResponse<unknown>): string | null {
  const r = res as ApiResponse<unknown> & { Code?: string | null };
  const code = res.code ?? r.Code;
  return typeof code === 'string' && code.trim() ? code.trim() : null;
}

function apiMessage(res: ApiResponse<unknown>): string {
  const r = res as ApiResponse<unknown> & { Message?: string };
  const msg = res.message ?? r.Message;
  return typeof msg === 'string' && msg.trim() ? msg.trim() : 'Request failed';
}

function apiErrors(res: ApiResponse<unknown>): string[] | null {
  const r = res as ApiResponse<unknown> & { Errors?: string[] | null };
  const errs = res.errors ?? r.Errors;
  return Array.isArray(errs) ? errs : null;
}

function apiValidationErrors(
  res: ApiResponse<unknown>,
): Record<string, ValidationFailure[]> | null {
  const r = res as ApiResponse<unknown> & {
    ValidationErrors?: Record<string, ValidationFailure[]> | null;
  };
  return res.validationErrors ?? r.ValidationErrors ?? null;
}

function throwApiBusinessError(res: ApiResponse<unknown>): never {
  throw new ApiBusinessError(
    apiMessage(res),
    apiValidationErrors(res),
    apiErrors(res),
    apiCode(res),
  );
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
  throwApiBusinessError(res);
}

/** Throws `ApiBusinessError` when `succeeded` is false. Allows `data: null` on success. */
export function unwrapNullableApiResponse<T>(res: ApiResponse<T>): T | null {
  const data = apiData(res);
  if (apiSucceeded(res)) {
    return data ?? null;
  }
  throwApiBusinessError(res);
}

/** Throws `ApiBusinessError` when `succeeded` is false or `data` is null. */
export function unwrapApiResponse<T>(res: ApiResponse<T>): T {
  const data = apiData(res);
  if (apiSucceeded(res) && data !== undefined && data !== null) {
    return data;
  }
  throwApiBusinessError(res);
}

/**
 * List endpoints sometimes return `data: T[]` or `data: { items: T[] }` / `PagedResult<T>`.
 * Empty successful payloads become `[]`.
 */
export function extractApiList<T>(res: ApiResponse<unknown>): T[] {
  if (!apiSucceeded(res)) {
    throwApiBusinessError(res);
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
    apiMessage(res),
    apiValidationErrors(res),
    apiErrors(res),
    apiCode(res),
  );
}
