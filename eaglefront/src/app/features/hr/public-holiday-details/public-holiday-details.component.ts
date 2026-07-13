import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import {
  PUBLIC_HOLIDAY_PERMISSIONS,
  authHasPublicHolidayPermission,
} from '../../../core/hr/public-holiday-permissions';
import { PublicHolidaysService } from '../../../core/hr/public-holidays.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PublicHolidayDetailDto } from '../../../core/models/public-holiday.model';
import {
  publicHolidayDisplayName,
  publicHolidayPeriodLabel,
  publicHolidayScopeLabel,
  resolvePublicHolidayDetailsError,
} from '../public-holiday.util';
import { AppButtonComponent } from '../../../shared/components';
import { AppCardComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

@Component({
  selector: 'app-public-holiday-details',
  imports: [
    TranslatePipe,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppCardComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './public-holiday-details.component.html',
  styleUrl: './public-holiday-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicHolidayDetailsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PublicHolidaysService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<PublicHolidayDetailDto | null>(null);
  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d ? this.displayName(d) : this.i18n.translate('publicHolidayDetails.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    return d ? `${d.nameAr} / ${d.nameEn}` : null;
  });

  constructor() {
    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.edit);
  }

  protected displayName(d: PublicHolidayDetailDto): string {
    return publicHolidayDisplayName(d, this.i18n.lang());
  }

  protected periodLabel(d: PublicHolidayDetailDto): string {
    return publicHolidayPeriodLabel(d, this.i18n.lang());
  }

  protected scopeLabel(d: PublicHolidayDetailDto): string {
    return publicHolidayScopeLabel(d, this.i18n);
  }

  protected paidLabel(d: PublicHolidayDetailDto): string {
    return d.isPaid
      ? this.i18n.translate('publicHolidayManagement.paidYes')
      : this.i18n.translate('publicHolidayManagement.paidNo');
  }

  protected activeLabel(d: PublicHolidayDetailDto): string {
    return d.isActive
      ? this.i18n.translate('publicHolidayManagement.activeYes')
      : this.i18n.translate('publicHolidayManagement.activeNo');
  }

  protected statusSeverity(d: PublicHolidayDetailDto): 'success' | 'secondary' {
    return d.isActive ? 'success' : 'secondary';
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/hr/public-holidays');
  }

  protected openEdit(): void {
    const d = this.detail();
    if (!d || !this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/public-holidays', d.publicId, 'edit']);
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    const publicId = this.route.snapshot.paramMap.get('publicId');
    if (!publicId) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('publicHolidayDetails.errorGeneric'));
      return;
    }
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.detail.set(d),
        error: (err: unknown) => this.error.set(resolvePublicHolidayDetailsError(err, this.i18n)),
      });
  }
}
