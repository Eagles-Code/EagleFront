import type { ValidationFailure } from '../models/api-response.model';

export class ApiBusinessError extends Error {
  readonly code: string | null;
  readonly validationErrors: Record<string, ValidationFailure[]> | null;
  readonly errors: string[] | null;

  constructor(
    message: string,
    validationErrors: Record<string, ValidationFailure[]> | null,
    errors: string[] | null,
    code: string | null = null,
  ) {
    super(message);
    this.name = 'ApiBusinessError';
    this.code = code?.trim() || null;
    this.validationErrors = validationErrors;
    this.errors = errors;
  }
}
