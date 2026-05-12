/** Matches Eagle API `ApiResponse<T>` wrapper (see docs/00-OVERVIEW). */
export interface ApiResponse<T> {
  succeeded: boolean;
  code: string | null;
  message: string;
  data: T | null;
  errors: string[] | null;
  validationErrors: Record<string, ValidationFailure[]> | null;
}

export interface ValidationFailure {
  code: string;
  message: string;
}

/** Paginated list payload inside `data` (docs/00-OVERVIEW). */
export interface PagedResult<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
