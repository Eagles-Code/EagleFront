import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmLeadsService } from '../../../../core/crm/crm-leads.service';
import type { LeadDetailDto } from '../../../../core/crm/crm-lead.model';
import { CRM_LEAD_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { PartnerType } from '../../../../core/models/partner.model';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { crmDisplayName } from '../../crm.util';
import { CrmPartnerComboboxComponent } from '../../shared/partner-combobox/partner-combobox.component';

@Component({
  selector: 'app-convert-lead-wizard',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink, CrmPartnerComboboxComponent],
  templateUrl: './convert-lead-wizard.component.html',
  styleUrl: './convert-lead-wizard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConvertLeadWizardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly leadsApi = inject(CrmLeadsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly step = signal(1);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly lead = signal<LeadDetailDto | null>(null);
  protected readonly mode = signal<'new' | 'existing'>('new');

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');
  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly PartnerType = PartnerType;

  protected readonly existingForm = this.fb.nonNullable.group({
    existingPartnerPublicId: ['', Validators.required],
  });

  protected readonly newPartnerForm = this.fb.nonNullable.group({
    partnerType: [PartnerType.Customer, Validators.required],
    nameAr: ['', Validators.required],
    nameEn: ['', Validators.required],
    creditLimit: [0],
    openingBalance: [0],
  });

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.leads.noPermission'), 'convert-lead-wizard-perm-0');
      }
    });

    afterNextRender(() => this.loadLead());
  }

  protected hasPermission(): boolean {
    return this.auth.hasPermission(CRM_LEAD_PERMISSIONS.approve) || this.auth.tokenHasPermission(CRM_LEAD_PERMISSIONS.approve);
  }

  protected leadName(): string {
    const l = this.lead();
    return l ? crmDisplayName(l, this.lang()) : '—';
  }

  protected leadEmail(): string {
    return this.lead()?.email?.trim() || '—';
  }

  protected setMode(mode: 'new' | 'existing'): void {
    this.mode.set(mode);
  }

  protected nextStep(): void {
    if (this.step() === 1) {
      this.step.set(2);
      const l = this.lead();
      if (l && this.mode() === 'new') {
        this.newPartnerForm.patchValue({ nameAr: l.nameAr, nameEn: l.nameEn });
      }
      return;
    }
    if (this.step() === 2) {
      const valid = this.mode() === 'new' ? this.newPartnerForm.valid : this.existingForm.valid;
      if (!valid) {
        if (this.mode() === 'new') {
          this.newPartnerForm.markAllAsTouched();
        } else {
          this.existingForm.markAllAsTouched();
        }
        return;
      }
      this.step.set(3);
    }
  }

  protected prevStep(): void {
    this.step.update((s) => Math.max(1, s - 1));
  }

  protected submit(): void {
    const id = this.publicId();
    if (!id || !this.hasPermission()) {
      return;
    }
    this.saving.set(true);
    const createNew = this.mode() === 'new';
    const newV = this.newPartnerForm.getRawValue();
    const existV = this.existingForm.getRawValue();

    this.leadsApi
      .convert(id, {
        createNewPartner: createNew,
        existingPartnerPublicId: createNew ? null : existV.existingPartnerPublicId.trim(),
        partnerType: createNew ? Number(newV.partnerType) : null,
        nameAr: createNew ? newV.nameAr.trim() : null,
        nameEn: createNew ? newV.nameEn.trim() : null,
        creditLimit: createNew ? newV.creditLimit : null,
        openingBalance: createNew ? newV.openingBalance : null,
        openingBalanceType: createNew ? 1 : null,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (partnerId) => {
          void this.router.navigate(['/app/crm/opportunities/new'], {
            queryParams: { partnerId },
          });
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadLead(): void {
    const id = this.publicId();
    if (!id) {
      return;
    }
    this.leadsApi
      .getByPublicId(id)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (d) => this.lead.set(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('crm.leads.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
