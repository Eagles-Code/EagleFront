import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import type { AssetDashboardDto } from '../../../core/fixed-assets/fixed-asset.model';
import { authHasFixedAssetsAssetViewPermission } from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetReportsService } from '../../../core/fixed-assets/fixed-asset-reports.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { localizedName } from '../fixed-assets.util';
import { StyleVariantService } from '../../../core/theme/style-variant.service';
import { isModernDashboardStyle } from '../../../core/theme/appearance.util';
import { LumKpiCardComponent } from '../../../core/dashboard/luminous/lum-kpi-card.component';

@Component({
  selector: 'app-fixed-assets-dashboard',
  imports: [TranslatePipe, RouterLink, DecimalPipe, LumKpiCardComponent],
  templateUrl: './fixed-assets-dashboard.component.html',
  styleUrl: './fixed-assets-dashboard.component.scss',
})
export class FixedAssetsDashboardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(FixedAssetReportsService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly styleVariant = inject(StyleVariantService);

  protected readonly loading = signal(true);
  protected readonly dashboard = signal<AssetDashboardDto | null>(null);
  protected readonly isLuminous = computed(() => isModernDashboardStyle(this.styleVariant.variant()));

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'fixed-assets-dashboard-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasFixedAssetsAssetViewPermission(this.auth);
  }

  protected formatMoney(v: number): string {
    return this.currencyFormat.format(v);
  }

  protected categoryName(nameAr: string, nameEn: string): string {
    return localizedName(this.i18n, nameAr, nameEn);
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    const branchId = this.tokenStore.getBranchPublicId();
    this.reportsApi
      .getDashboard(branchId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.dashboard.set(d),
        error: (err: unknown) => {
          this.dashboard.set(null);
          this.error.set(this.resolveError(err));
        },
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.loadError');
  }
}
