import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { EMPTY, Observable, map, tap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import { I18nService } from '../i18n/i18n.service';
import { TokenStore } from './token-store.service';
import type { ApiResponse } from '../models/api-response.model';
import { permissionsMatch } from '../permissions/permission-catalog';
import { jwtHasRole } from './jwt-roles.util';
import { jwtHasPermission } from './jwt-permissions.util';
import { normalizeCurrentUser } from '../identity/normalize-current-user';
import { AppearanceService } from '../theme/appearance.service';
import type { CurrentUser, LoginRequest, LoginResponseData, PasswordResetRequest } from '../models/identity.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  /** Mirrors backend `SystemRoleCodes.SuperAdmin`; this role bypasses all permission checks server-side. */
  private static readonly SUPER_ADMIN_ROLE_CODE = 'SUPER_ADMIN';

  private readonly http = inject(HttpClient);
  private readonly tokenStore = inject(TokenStore);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly i18n = inject(I18nService);
  private readonly appearance = inject(AppearanceService);

  private readonly userSignal = signal<CurrentUser | null>(null);
  readonly user = this.userSignal.asReadonly();

  hasAccessToken(): boolean {
    return !!this.tokenStore.getAccessToken();
  }

  hydrateFromStorage(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const json = this.tokenStore.getUserSnapshotJson();
    if (!json) {
      return;
    }
    try {
      const user = normalizeCurrentUser(JSON.parse(json) as CurrentUser);
      this.userSignal.set(user);
      this.applyDocumentLocale(user);
      this.appearance.applyForUser(user.publicId, user.systemUiPreferences?.uiStyleVariant);
    } catch {
      this.tokenStore.clearSession();
      this.userSignal.set(null);
    }
  }

  login(body: LoginRequest): Observable<LoginResponseData> {
    return this.http.post<ApiResponse<LoginResponseData>>('identity/login', body).pipe(map(unwrapApiResponse));
  }

  persistSessionAfterLogin(data: LoginResponseData, loginBranchPublicId?: string | null): void {
    this.tokenStore.setAccessToken(data.accessToken);
    const branch = data.branchPublicId?.trim() || loginBranchPublicId?.trim() || null;
    this.tokenStore.setBranchPublicId(branch);
  }

  getSessionBranchPublicId(): string | null {
    return this.tokenStore.getBranchPublicId();
  }

  /**
   * Changes password for the user identified by the **JWT** (`Authorization: Bearer`).
   * Body: `{ currentPassword, newPassword }` only — no reset `token` in the payload.
   * Backend: `POST /api/identity/password/reset`.
   */
  resetPassword(body: PasswordResetRequest): Observable<void> {
    return this.http.post<ApiResponse<unknown>>('identity/password/reset', body).pipe(
      map((res) => {
        if (!res.succeeded) {
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }
        return undefined;
      }),
    );
  }

  loadCurrentUser(): Observable<CurrentUser> {
    if (!isPlatformBrowser(this.platformId)) {
      return EMPTY;
    }
    return this.http.get<ApiResponse<CurrentUser>>('identity/me').pipe(
      map(unwrapApiResponse),
      map((user) => normalizeCurrentUser(user)),
      tap((user) => {
        this.userSignal.set(user);
        this.tokenStore.setUserSnapshotJson(JSON.stringify(user));
        this.applyDocumentLocale(user);
        this.appearance.applyForUser(user.publicId, user.systemUiPreferences?.uiStyleVariant);
      }),
    );
  }

  clearSession(): void {
    this.tokenStore.clearSession();
    this.userSignal.set(null);
    this.i18n.applyStoredLocale();
  }

  /**
   * True when the signed-in user holds the `SUPER_ADMIN` role. The backend grants this role
   * every permission (see `PermissionAuthorizationSupport.IsGranted`), so the UI must mirror that
   * bypass — otherwise newly added modules whose codes aren't yet materialized for the role would
   * hide actions the API actually accepts.
   */
  isSuperAdmin(): boolean {
    const roles = this.userSignal()?.roles;
    if (roles?.length) {
      if (roles.some((r) => r.code?.trim().toUpperCase() === AuthService.SUPER_ADMIN_ROLE_CODE)) {
        return true;
      }
    }

    const token = this.tokenStore.getAccessToken();
    if (token?.trim()) {
      return jwtHasRole(token, AuthService.SUPER_ADMIN_ROLE_CODE);
    }

    return false;
  }

  hasPermission(permission: string): boolean {
    if (this.isSuperAdmin()) {
      return true;
    }
    const perms = this.userSignal()?.permissions;
    if (!perms?.length) {
      return false;
    }
    return perms.some((p) => permissionsMatch(permission, p));
  }

  /**
   * API permission check. Prefers JWT claims when present; otherwise — or when the token
   * carries only a partial permission set — falls back to `/identity/me` for this session.
   */
  tokenHasPermission(permission: string): boolean {
    const token = this.tokenStore.getAccessToken();
    if (!token?.trim()) {
      return false;
    }
    if (jwtHasPermission(token, permission)) {
      return true;
    }
    return this.hasPermission(permission);
  }

  /**
   * Stale-session hint when profile and token disagree and neither source grants access.
   * A profile grant from `/identity/me` is trusted for UI — re-login alone cannot fix a
   * token that omits permissions the API already resolves server-side.
   */
  needsReloginForApiPermission(permission: string): boolean {
    return this.hasPermission(permission) && !this.tokenHasPermission(permission);
  }

  private applyDocumentLocale(user: CurrentUser): void {
    if (this.i18n.hasStoredLocalePreference()) {
      return;
    }
    this.i18n.use(user.systemUiPreferences?.defaultLanguageCode ?? 'ar');
  }
}
