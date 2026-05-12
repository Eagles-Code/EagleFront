import type { ValidationFailure } from '../models/api-response.model';

export class ApiBusinessError extends Error {
  readonly validationErrors: Record<string, ValidationFailure[]> | null;
  readonly errors: string[] | null;

  constructor(
    message: string,
    validationErrors: Record<string, ValidationFailure[]> | null,
    errors: string[] | null,
  ) {
    super(message);
    this.name = 'ApiBusinessError';
    this.validationErrors = validationErrors;
    this.errors = errors;
  }
}
