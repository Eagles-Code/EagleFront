import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, catchError, map } from 'rxjs';
import type { ApiResponse } from '../models/api-response.model';
import type { StyleVariantId } from '../theme/style-variant.constants';

export interface UiPreferencesPatch {
  uiStyleVariant: StyleVariantId;
}

@Injectable({ providedIn: 'root' })
export class UserUiPreferencesService {
  private readonly http = inject(HttpClient);

  /** Best-effort sync — ignores errors until backend ships the endpoint. */
  syncStyleVariant(variant: StyleVariantId): Observable<void> {
    return this.http
      .patch<ApiResponse<unknown>>('identity/me/ui-preferences', {
        uiStyleVariant: variant,
      } satisfies UiPreferencesPatch)
      .pipe(
        map(() => undefined),
        catchError(() => EMPTY),
      );
  }
}
