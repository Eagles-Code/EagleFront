import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { RoleDetailDto } from '../../../core/models/roles.model';
import { RolesService } from '../../../core/roles/roles.service';
import { AppButtonComponent } from '../../../shared/components';
import { AppCardComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

@Component({
  selector: 'app-role-details',
  imports: [
    TranslatePipe,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppCardComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './role-details.component.html',
  styleUrl: './role-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleDetailsComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly rolesApi = inject(RolesService);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly role = signal<RoleDetailDto | null>(null);
  protected readonly pageTitle = computed(() => {
    const role = this.role();
    return role ? this.displayName(role) : this.i18n.translate('roleDetails.crumbCurrent');
  });

  protected readonly pageDescription = computed(() => {
    const role = this.role();
    return role ? `${role.nameAr} / ${role.nameEn}` : null;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((pm) => {
      const id = pm.get('publicId');
      if (!id) {
        this.error.set(this.i18n.translate('roleDetails.errorNoId'));
        return;
      }
      this.load(id);
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Role.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Role.Edit');
  }

  protected displayName(dto: RoleDetailDto): string {
    return this.i18n.lang() === 'en' ? dto.nameEn : dto.nameAr;
  }

  protected statusSeverity(dto: RoleDetailDto): 'success' | 'secondary' {
    return dto.isActive ? 'success' : 'secondary';
  }

  protected edit(): void {
    const id = this.role()?.publicId;
    if (!id || !this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/role-management', id, 'edit']);
  }

  protected openPermissions(): void {
    const id = this.role()?.publicId;
    if (!id || !this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/role-management', id, 'permissions']);
  }

  private load(id: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.rolesApi
      .getByPublicId(id)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dto) => this.role.set(dto),
        error: (err: unknown) => {
          this.role.set(null);
          this.error.set(this.resolveError(err));
        },
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('roleManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
