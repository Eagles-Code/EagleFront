import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { CrmDashboardService } from '../../../core/crm/crm-dashboard.service';
import type { CrmDashboardDto } from '../../../core/crm/crm-activity.model';
import { CRM_DASHBOARD_PERMISSIONS } from '../../../core/crm/crm-lead-permissions';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { formatCrmMoney } from '../crm.util';

@Component({
  selector: 'app-crm-dashboard',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './crm-dashboard.component.html',
  styleUrl: './crm-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CrmDashboardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly dashboardApi = inject(CrmDashboardService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly data = signal<CrmDashboardDto | null>(null);

  protected readonly lang = computed(() => this.i18n.lang());

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.dashboard.noPermission'), 'crm-dashboard-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return this.can(CRM_DASHBOARD_PERMISSIONS.view);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected money(value: number | null | undefined): string {
    return formatCrmMoney(value, this.lang());
  }

  protected percent(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return '—';
    }
    return `${value.toFixed(1)}%`;
  }

  protected refresh(): void {
    this.load();
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    this.dashboardApi
      .getDashboard()
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (dto) => this.data.set(dto),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('crm.dashboard.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
