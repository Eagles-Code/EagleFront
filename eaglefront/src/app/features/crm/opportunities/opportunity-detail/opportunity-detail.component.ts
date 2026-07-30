import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { finalize, map } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { CrmOpportunitiesService } from '../../../../core/crm/crm-opportunities.service';
import { CrmPipelineService } from '../../../../core/crm/crm-pipeline.service';
import { OpportunityStatus } from '../../../../core/crm/crm-opportunity.model';
import type { OpportunityDetailDto, OpportunityTimelineDto, PipelineStageListItemDto } from '../../../../core/crm/crm-opportunity.model';
import type { CrmOpportunityStageHistoryItemDto } from '../../../../core/crm/crm-opportunity.model';
import { CRM_OPPORTUNITY_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { PartnersService } from '../../../../core/partners/partners.service';
import { ScheduleActivityModalComponent } from '../../shared/schedule-activity-modal/schedule-activity-modal.component';
import {
  activityTypeBadgeClass,
  activityTypeLabel,
  crmDisplayName,
  formatCrmDate,
  formatCrmMoney,
  opportunityStatusLabel,
} from '../../crm.util';

interface PipelineStepView {
  publicId: string;
  order: number;
  name: string;
  state: 'pending' | 'current' | 'done';
}

@Component({
  selector: 'app-opportunity-detail',
  imports: [TranslatePipe, RouterLink, ScheduleActivityModalComponent],
  templateUrl: './opportunity-detail.component.html',
  styleUrl: './opportunity-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpportunityDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly opportunitiesApi = inject(CrmOpportunitiesService);
  private readonly pipelineApi = inject(CrmPipelineService);
  private readonly partnersApi = inject(PartnersService);
  private readonly currenciesApi = inject(CurrencyLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);  protected readonly detail = signal<OpportunityDetailDto | null>(null);
  protected readonly timeline = signal<OpportunityTimelineDto | null>(null);
  protected readonly stages = signal<PipelineStageListItemDto[]>([]);
  protected readonly stageCatalog = signal<PipelineStageListItemDto[]>([]);
  protected readonly showScheduleModal = signal(false);
  protected readonly showLostModal = signal(false);
  protected readonly lostReasonInput = signal('');
  protected readonly OpportunityStatus = OpportunityStatus;

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly pipelineSteps = computed((): PipelineStepView[] => {
    const d = this.detail();
    const list = [...this.stages()].sort((a, b) => a.order - b.order);
    if (!d || list.length === 0) {
      return [];
    }
    const currentIdx = list.findIndex((s) => s.publicId === d.pipelineStagePublicId);
    return list.map((stage, idx) => ({
      publicId: stage.publicId,
      order: stage.order,
      name: this.stageName(stage),
      state: idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : 'pending',
    }));
  });

  protected readonly canConvertQuotation = computed(() => {
    const d = this.detail();
    if (!d || d.status !== OpportunityStatus.Open || d.convertedQuotationPublicId) {
      return false;
    }
    const stage = this.stages().find((s) => s.publicId === d.pipelineStagePublicId);
    return !!stage?.allowQuotationGeneration;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.opportunity.noPermission'), 'opportunity-detail-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return this.can(CRM_OPPORTUNITY_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.can(CRM_OPPORTUNITY_PERMISSIONS.edit);
  }

  protected hasApprovePermission(): boolean {
    return this.can(CRM_OPPORTUNITY_PERMISSIONS.approve);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected statusLabel(): string {
    const d = this.detail();
    return d ? opportunityStatusLabel(d.status, this.i18n) : '—';
  }

  protected stageName(stage: PipelineStageListItemDto): string {
    return crmDisplayName(stage, this.lang());
  }

  protected partnerLabel(d: OpportunityDetailDto): string {
    return crmDisplayName({ nameAr: d.partnerNameAr, nameEn: d.partnerNameEn }, this.lang());
  }

  protected ownerLabel(d: OpportunityDetailDto): string {
    if (!d.ownerSalesRepresentativePublicId) {
      return '—';
    }
    return crmDisplayName(
      {
        nameAr: d.ownerSalesRepresentativeNameAr ?? '',
        nameEn: d.ownerSalesRepresentativeNameEn ?? '',
      },
      this.lang(),
    );
  }

  protected stageLabel(): string {
    const d = this.detail();
    if (!d) {
      return '—';
    }
    const stage =
      this.stages().find((s) => s.publicId === d.pipelineStagePublicId) ??
      this.stageCatalog().find((s) => s.publicId === d.pipelineStagePublicId);
    if (stage) {
      return this.stageName(stage);
    }
    return crmDisplayName(
      { nameAr: d.pipelineStageNameAr, nameEn: d.pipelineStageNameEn },
      this.lang(),
    );
  }

  protected stageHistoryLabel(row: CrmOpportunityStageHistoryItemDto): string {
    const stage = this.stageCatalog().find((s) => s.publicId === row.pipelineStagePublicId);
    if (stage) {
      return this.stageName(stage);
    }
    return crmDisplayName(
      { nameAr: row.pipelineStageNameAr, nameEn: row.pipelineStageNameEn },
      this.lang(),
    );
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

  protected stageDuration(row: CrmOpportunityStageHistoryItemDto): string {
    const start = new Date(row.enteredAt);
    const end = row.exitedAt ? new Date(row.exitedAt) : new Date();
    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86_400_000));
    return this.i18n.translate('crm.opportunity.days', { count: days });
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

  protected changeStage(stageId: string): void {
    const id = this.publicId();
    const d = this.detail();
    if (!id || !d || !this.hasEditPermission() || stageId === d.pipelineStagePublicId) {
      return;
    }
    const stage = this.stages().find((s) => s.publicId === stageId);
    this.saving.set(true);
    this.opportunitiesApi
      .changeStage(id, { pipelineStagePublicId: stageId, probability: stage?.probabilityDefault ?? d.probability })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: (err) => this.error.set(this.resolveError(err)) });
  }

  protected convertToQuotation(): void {
    const id = this.publicId();
    const d = this.detail();
    const branchId = this.auth.getSessionBranchPublicId();
    if (!id || !d || !branchId || !this.hasApprovePermission()) {
      this.error.set(this.i18n.translate('crm.opportunity.convertQuotationMissingBranch'));
      return;
    }
    this.saving.set(true);
    this.currenciesApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (currencies) => {
          const currencyId = d.currencyPublicId || currencies[0]?.publicId;
          if (!currencyId) {
            this.saving.set(false);
            this.error.set(this.i18n.translate('crm.opportunity.convertQuotationMissingCurrency'));
            return;
          }
          this.opportunitiesApi
            .convertToQuotation(id, {
              branchPublicId: branchId,
              customerPartnerPublicId: d.partnerPublicId,
              currencyPublicId: currencyId,
              estimatedValue: d.estimatedValue,
              notes: d.notes,
            })
            .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (quotationId) => void this.router.navigate(['/app/sales/quotations', quotationId]),
              error: (err) => this.error.set(this.resolveError(err)),
            });
        },
        error: () => {
          this.saving.set(false);
          this.error.set(this.i18n.translate('login.errors.generic'));
        },
      });
  }

  protected openLostModal(): void {
    this.lostReasonInput.set('');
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
    this.opportunitiesApi
      .markLost(id, this.lostReasonInput().trim() || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showLostModal.set(false);
          this.load();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected markWon(): void {
    const id = this.publicId();
    if (!id || !this.hasApprovePermission()) {
      return;
    }
    this.opportunitiesApi
      .markWon(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: (err) => this.error.set(this.resolveError(err)) });
  }

  private load(): void {
    const id = this.publicId();
    if (!id || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.opportunitiesApi
      .getByPublicId(id)
      .pipe(
        switchMap((detail) =>
          forkJoin({
            detail: of(detail),
            timeline: this.opportunitiesApi.getTimeline(id),
            stages: this.pipelineApi.listStages(),
            partner: this.partnersApi.getByPublicId(detail.partnerPublicId).pipe(catchError(() => of(null))),
          }).pipe(map((bundle) => ({ ...bundle, detail: this.mergePartnerNames(bundle.detail, bundle.partner) }))),
        ),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ detail, timeline, stages }) => {
          this.detail.set(detail);
          this.timeline.set(timeline);
          this.stageCatalog.set(stages);
          this.stages.set(stages.filter((s) => s.active && !s.isLostStage && !s.isWonStage));
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private mergePartnerNames(
    detail: OpportunityDetailDto,
    partner: { nameAr: string; nameEn: string } | null,
  ): OpportunityDetailDto {
    if (!partner) {
      return detail;
    }
    return {
      ...detail,
      partnerNameAr: partner.nameAr?.trim() || detail.partnerNameAr,
      partnerNameEn: partner.nameEn?.trim() || detail.partnerNameEn,
    };
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('crm.opportunity.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
