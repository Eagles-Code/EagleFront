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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppDateInputComponent } from '../../../../core/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmOpportunitiesService } from '../../../../core/crm/crm-opportunities.service';
import { CrmPipelineService } from '../../../../core/crm/crm-pipeline.service';
import type { PipelineStageListItemDto } from '../../../../core/crm/crm-opportunity.model';
import { CRM_OPPORTUNITY_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import {
  SalesRepresentativesService,
  type SalesRepresentativeListItemDto,
} from '../../../../core/sales/sales-representatives.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { CrmPartnerComboboxComponent } from '../../shared/partner-combobox/partner-combobox.component';

@Component({
  selector: 'app-add-edit-opportunity',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink, CrmPartnerComboboxComponent,
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-opportunity.component.html',
  styleUrl: './add-edit-opportunity.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditOpportunityComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly opportunitiesApi = inject(CrmOpportunitiesService);
  private readonly pipelineApi = inject(CrmPipelineService);
  private readonly repsApi = inject(SalesRepresentativesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);  protected readonly stages = signal<PipelineStageListItemDto[]>([]);
  protected readonly reps = signal<SalesRepresentativeListItemDto[]>([]);
  protected readonly rowVersion = signal<string | null>(null);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId'));
  protected readonly isEdit = computed(() => !!this.publicId());
  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly form = this.fb.nonNullable.group({
    title: ['', Validators.required],
    partnerPublicId: ['', Validators.required],
    pipelineStagePublicId: ['', Validators.required],
    ownerSalesRepresentativePublicId: [''],
    expectedCloseDate: [''],
    estimatedValue: [0, [Validators.required, Validators.min(0)]],
    probability: [null as number | null],
    notes: [''],
  });

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.opportunity.noPermission'), 'add-edit-opportunity-perm-0');
      }
    });

    this.repsApi
      .list(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.reps.set(items), error: () => this.reps.set([]) });

    this.pipelineApi
      .listStages()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stages) => {
          const active = stages.filter((s) => s.active && !s.isLostStage && !s.isWonStage);
          this.stages.set(active);
          if (!this.isEdit() && active.length > 0 && !this.form.controls.pipelineStagePublicId.value) {
            this.form.patchValue({ pipelineStagePublicId: active[0]!.publicId, probability: active[0]!.probabilityDefault });
          }
        },
        error: () => this.stages.set([]),
      });

    afterNextRender(() => {
      const prefillPartnerId = this.route.snapshot.queryParamMap.get('partnerId');
      if (prefillPartnerId && !this.isEdit()) {
        this.prefillPartner(prefillPartnerId);
      }
      if (this.isEdit()) {
        this.load();
      }
    });
  }

  protected hasPermission(): boolean {
    const p = this.isEdit() ? CRM_OPPORTUNITY_PERMISSIONS.edit : CRM_OPPORTUNITY_PERMISSIONS.create;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  protected stageLabel(s: PipelineStageListItemDto): string {
    return this.lang() === 'ar' ? s.nameAr || s.nameEn : s.nameEn || s.nameAr;
  }

  protected onStageChange(stageId: string): void {
    const stage = this.stages().find((s) => s.publicId === stageId);
    if (stage) {
      this.form.patchValue({ probability: stage.probabilityDefault });
    }
  }

  protected submit(): void {
    if (!this.hasPermission() || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const payload = {
      title: v.title.trim(),
      partnerPublicId: v.partnerPublicId.trim(),
      pipelineStagePublicId: v.pipelineStagePublicId.trim(),
      ownerSalesRepresentativePublicId: v.ownerSalesRepresentativePublicId?.trim() || null,
      expectedCloseDate: v.expectedCloseDate ? new Date(v.expectedCloseDate).toISOString() : null,
      estimatedValue: Number(v.estimatedValue),
      probability: v.probability,
      notes: v.notes?.trim() || null,
    };
    this.saving.set(true);    if (this.isEdit()) {
      this.opportunitiesApi
        .update(this.publicId()!, { ...payload, rowVersion: this.rowVersion() })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => void this.router.navigate(['/app/crm/opportunities', this.publicId()!]),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    this.opportunitiesApi
      .create(payload)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (id) => void this.router.navigate(['/app/crm/opportunities', id]),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private prefillPartner(publicId: string): void {
    this.form.patchValue({ partnerPublicId: publicId });
  }

  private load(): void {
    const id = this.publicId();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.opportunitiesApi
      .getByPublicId(id)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.rowVersion.set(d.rowVersion);
          this.form.patchValue({
            title: d.title,
            partnerPublicId: d.partnerPublicId,
            pipelineStagePublicId: d.pipelineStagePublicId,
            ownerSalesRepresentativePublicId: d.ownerSalesRepresentativePublicId ?? '',
            expectedCloseDate: d.expectedCloseDate ? d.expectedCloseDate.slice(0, 10) : '',
            estimatedValue: d.estimatedValue,
            probability: d.probability,
            notes: d.notes ?? '',
          });
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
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
