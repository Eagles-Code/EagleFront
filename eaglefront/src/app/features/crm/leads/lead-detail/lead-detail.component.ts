import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmActivityType } from '../../../../core/crm/crm-activity.model';
import { CrmLeadsService } from '../../../../core/crm/crm-leads.service';
import { LeadStatus, type LeadDetailDto, type LeadTimelineDto } from '../../../../core/crm/crm-lead.model';
import { CRM_LEAD_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  SalesRepresentativesService,
  type SalesRepresentativeListItemDto,
} from '../../../../core/sales/sales-representatives.service';
import { ScheduleActivityModalComponent } from '../../shared/schedule-activity-modal/schedule-activity-modal.component';
import {
  activityTypeBadgeClass,
  activityTypeLabel,
  computeLeadInterestScore,
  crmDisplayName,
  crmInitial,
  formatCrmDate,
  formatCrmMoney,
  leadCanConvert,
  leadCanQualify,
  leadSourceLabel,
  leadStatusBadgeClass,
  leadStatusLabel,
  resolveCrmError,
} from '../../crm.util';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-lead-detail',
  imports: [
    TranslatePipe,
    RouterLink,
    ScheduleActivityModalComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './lead-detail.component.html',
  styleUrl: './lead-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeadDetailComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly leadsApi = inject(CrmLeadsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly repsApi = inject(SalesRepresentativesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly detail = signal<LeadDetailDto | null>(null);
  protected readonly timeline = signal<LeadTimelineDto | null>(null);
  protected readonly activeTab = signal<'overview' | 'timeline' | 'notes'>('overview');
  protected readonly CrmActivityType = CrmActivityType;
  protected readonly LeadStatus = LeadStatus;
  protected readonly showScheduleModal = signal(false);
  protected readonly showLostModal = signal(false);
  protected readonly showAssignModal = signal(false);
  protected readonly lostReasonInput = signal('');
  protected readonly assignOwnerId = signal('');
  protected readonly reps = signal<SalesRepresentativeListItemDto[]>([]);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly pageTitle = computed(() => this.displayName() || this.i18n.translate('crm.leads.breadcrumb'));

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    if (!d) return null;
    const company = this.companyLabel();
    return company !== '—' ? company : d.code;
  });

  constructor() {
    this.repsApi
      .list(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.reps.set(items), error: () => this.reps.set([]) });
    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return this.can(CRM_LEAD_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.can(CRM_LEAD_PERMISSIONS.edit);
  }

  protected hasApprovePermission(): boolean {
    return this.can(CRM_LEAD_PERMISSIONS.approve);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected displayName(): string {
    const d = this.detail();
    return d ? crmDisplayName(d, this.lang()) : '—';
  }

  protected initial(): string {
    return crmInitial(this.displayName());
  }

  protected statusLabel(): string {
    const d = this.detail();
    return d ? leadStatusLabel(d.status, this.i18n) : '—';
  }

  protected statusClass(): string {
    const d = this.detail();
    return d ? leadStatusBadgeClass(d.status) : 'crm-badge';
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('won') || className.includes('qualified') || className.includes('converted')) return 'success';
    if (className.includes('new') || className.includes('open')) return 'info';
    if (className.includes('lost') || className.includes('reject')) return 'danger';
    return 'secondary';
  }

  protected companyLabel(): string {
    const d = this.detail();
    if (!d) {
      return '—';
    }
    return this.lang() === 'ar' ? d.nameEn?.trim() || '—' : d.nameAr?.trim() || '—';
  }

  protected interestScore(): number {
    const d = this.detail();
    return d ? computeLeadInterestScore(d.status, d.priority) : 0;
  }

  protected interestHint(): string {
    const score = this.interestScore();
    if (score >= 80) {
      return this.i18n.translate('crm.leadDetail.interestHigh');
    }
    if (score >= 55) {
      return this.i18n.translate('crm.leadDetail.interestMedium');
    }
    return this.i18n.translate('crm.leadDetail.interestLow');
  }

  protected activityCount(type: number): string {
    const count = (this.timeline()?.activities ?? []).filter((a) => a.activityType === type).length;
    return String(count).padStart(2, '0');
  }

  protected activeDays(): string {
    const d = this.detail();
    if (!d?.createdAt) {
      return '0';
    }
    const created = new Date(d.createdAt);
    const now = new Date();
    const days = Math.max(1, Math.ceil((now.getTime() - created.getTime()) / 86_400_000));
    return String(days);
  }
  protected sourceLabel(): string {
    const d = this.detail();
    return d ? leadSourceLabel(d.sourceType, this.i18n) : '—';
  }

  protected dateLabel(value: string | null | undefined): string {
    return formatCrmDate(value, this.lang());
  }

  protected money(value: number | null | undefined): string {
    return formatCrmMoney(value, this.lang());
  }

  protected activityTypeLabel(type: number): string {
    return activityTypeLabel(type, this.i18n);
  }

  protected activityTypeClass(type: number): string {
    return activityTypeBadgeClass(type);
  }

  protected canConvert(): boolean {
    const d = this.detail();
    return !!d && this.hasApprovePermission() && leadCanConvert(d);
  }

  protected openSchedule(): void {
    this.showScheduleModal.set(true);
  }

  protected closeSchedule(): void {
    this.showScheduleModal.set(false);
  }

  protected onActivitySaved(): void {
    this.showScheduleModal.set(false);
    this.load();
  }

  protected openLostModal(): void {
    this.lostReasonInput.set(this.detail()?.lostReason ?? '');
    this.showLostModal.set(true);
  }

  protected closeLostModal(): void {
    this.showLostModal.set(false);
  }

  protected confirmMarkLost(): void {
    const id = this.publicId();
    if (!id || !this.hasEditPermission()) {
      return;
    }
    this.leadsApi
      .markLost(id, this.lostReasonInput().trim() || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showLostModal.set(false);
          this.load();
        },
        error: (err) => this.actionError.set(resolveCrmError(err, this.i18n)),
      });
  }

  protected openAssignModal(): void {
    this.assignOwnerId.set(this.detail()?.ownerSalesRepresentativePublicId ?? '');
    this.showAssignModal.set(true);
  }

  protected closeAssignModal(): void {
    this.showAssignModal.set(false);
  }

  protected confirmAssign(): void {
    const id = this.publicId();
    if (!id || !this.hasEditPermission()) {
      return;
    }
    this.leadsApi
      .assign(id, this.assignOwnerId().trim() || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showAssignModal.set(false);
          this.load();
        },
        error: (err) => this.actionError.set(resolveCrmError(err, this.i18n)),
      });
  }

  protected canMarkLost(): boolean {
    const d = this.detail();
    return !!d && this.hasEditPermission() && d.status !== LeadStatus.Converted && d.status !== LeadStatus.Lost;
  }

  protected canQualify(): boolean {
    const d = this.detail();
    return !!d && this.hasEditPermission() && leadCanQualify(d);
  }

  protected openEdit(): void {
    void this.router.navigate(['/app/crm/leads', this.publicId(), 'edit']);
  }

  protected openConvert(): void {
    void this.router.navigate(['/app/crm/leads', this.publicId(), 'convert']);
  }

  protected qualify(): void {
    const id = this.publicId();
    if (!id || !this.canQualify()) {
      return;
    }
    this.actionError.set(null);
    this.leadsApi
      .qualify(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const current = this.detail();
          if (current) {
            this.detail.set({ ...current, status: LeadStatus.Qualified });
          }
          this.load();
        },
        error: (err) => this.actionError.set(resolveCrmError(err, this.i18n)),
      });
  }

  protected setTab(tab: 'overview' | 'timeline' | 'notes'): void {
    this.activeTab.set(tab);
  }

  private load(): void {
    const id = this.publicId();
    if (!id || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    forkJoin({
      detail: this.leadsApi.getByPublicId(id),
      timeline: this.leadsApi.getTimeline(id),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ detail, timeline }) => {
          this.detail.set(detail);
          this.timeline.set(timeline);
        },
        error: (err: unknown) => this.error.set(resolveCrmError(err, this.i18n)),
      });
  }
}
