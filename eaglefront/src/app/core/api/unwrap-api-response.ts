import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';

/** Throws `ApiBusinessError` when `succeeded` is false or `data` is null. */
export function unwrapApiResponse<T>(res: ApiResponse<T>): T {
  if (res.succeeded && res.data !== undefined && res.data !== null) {
    return res.data;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}
