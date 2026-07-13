import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { authHasHrRequestEdit, authHasHrRequestView } from '../../../core/hr/hr-request-permissions';
import { authHasHrRequestApproveForType } from '../../../core/permissions/document-action-permissions';
import { HrRequestsService } from '../../../core/hr/hr-requests.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { HR_REQUEST_STATUS, type HrRequestDetailDto } from '../../../core/models/hr-request.model';
import { formatHrRequestDate, hrRequestStatusBadgeClass, hrRequestStatusLabel, hrRequestTypeLabel, resolveHrRequestError } from '../hr-request.util';
import { AppButtonComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

@Component({
  selector: 'app-hr-request-details',
  imports: [AppDetailsPageComponent, AppButtonComponent, AppStatusBadgeComponent],
  templateUrl: './hr-request-details.component.html',
  styleUrl: './hr-request-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrRequestDetailsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(HrRequestsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<HrRequestDetailDto | null>(null);

  protected readonly displayName = computed(() => {
    const d = this.detail();
    if (!d) {
      return '';
    }
    return this.i18n.lang() === 'en' ? d.employeeNameEn || d.employeeNameAr || d.employeeCode : d.employeeNameAr || d.employeeNameEn || d.employeeCode;
  });

  protected readonly initials = computed(() => {
    const parts = this.displayName().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : this.displayName().slice(0, 2);
  });

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    const base = this.i18n.lang() === 'en' ? 'HR request details' : 'تفاصيل طلب الموارد البشرية';
    return d ? `${base} #${d.publicId.slice(0, 8)}` : base;
  });

  protected readonly pageDescription = computed(() => this.displayName() || null);

  protected breadcrumbLabel(): string {
    return this.i18n.lang() === 'en' ? 'Back to requests' : 'رجوع للطلبات';
  }

  protected editLabel(): string {
    return this.i18n.lang() === 'en' ? 'Edit' : 'تعديل';
  }

  protected loadingMessage(): string {
    return this.i18n.lang() === 'en' ? 'Loading...' : 'جاري التحميل...';
  }

  protected permissionTitle(): string {
    return this.i18n.lang() === 'en'
      ? 'You do not have permission to view HR requests.'
      : 'ليس لديك صلاحية عرض طلبات الموارد البشرية.';
  }

  constructor() {
    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasHrRequestView(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasHrRequestEdit(this.auth);
  }

  protected canApproveAct(): boolean {
    const detail = this.detail();
    return (
      !!detail &&
      authHasHrRequestApproveForType(this.auth, detail.requestType) &&
      detail.status === HR_REQUEST_STATUS.pendingApproval &&
      !this.actionBusy()
    );
  }

  protected canCancelAct(): boolean {
    return this.hasEditPermission() && this.detail()?.status === HR_REQUEST_STATUS.pendingApproval && !this.actionBusy();
  }

  protected typeLabel(d: HrRequestDetailDto): string {
    return hrRequestTypeLabel(d.requestType, this.i18n.lang());
  }

  protected statusLabel(d: HrRequestDetailDto): string {
    return hrRequestStatusLabel(d.status, this.i18n.lang());
  }

  protected statusClass(d: HrRequestDetailDto): string {
    return hrRequestStatusBadgeClass(d.status);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('approved') || className.includes('active') || className.includes('complete')) return 'success';
    if (className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('reject') || className.includes('cancel')) return 'danger';
    return 'secondary';
  }

  protected formatDate(value: string | null): string {
    return formatHrRequestDate(value, this.i18n.lang());
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/hr/requests');
  }

  protected edit(): void {
    const d = this.detail();
    if (d) {
      void this.router.navigate(['/app/hr/requests', d.publicId, 'edit']);
    }
  }

  protected approve(): void {
    this.runAction('approve');
  }

  protected reject(): void {
    this.runAction('reject');
  }

  protected cancel(): void {
    this.runAction('cancel');
  }

  private ensureUserThenLoad(): void {
    const user = this.auth.user();
    if (user?.permissions?.length) {
      this.load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => this.load(), error: () => this.load() });
  }

  private load(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId');
    if (!publicId || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.detail.set(detail),
        error: (err: unknown) => this.error.set(resolveHrRequestError(err, this.i18n)),
      });
  }

  private runAction(action: 'approve' | 'reject' | 'cancel'): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    if (action === 'cancel') {
      if (!this.canCancelAct()) {
        return;
      }
    } else if (!this.canApproveAct()) {
      return;
    }
    this.actionBusy.set(true);
    const req = action === 'approve' ? this.api.approve(d.publicId) : action === 'reject' ? this.api.reject(d.publicId) : this.api.cancel(d.publicId);
    req.pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.load(),
      error: (err: unknown) => this.error.set(resolveHrRequestError(err, this.i18n)),
    });
  }
}
