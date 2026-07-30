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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmLeadsService } from '../../../../core/crm/crm-leads.service';
import { CrmActivityPriority, LeadSourceType, type CrmActivityPriorityValue, type LeadSourceTypeValue } from '../../../../core/crm/crm-lead.model';
import { CRM_LEAD_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import {
  SalesRepresentativesService,
  type SalesRepresentativeListItemDto,
} from '../../../../core/sales/sales-representatives.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-add-edit-lead',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink],
  templateUrl: './add-edit-lead.component.html',
  styleUrl: './add-edit-lead.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditLeadComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly leadsApi = inject(CrmLeadsService);
  private readonly repsApi = inject(SalesRepresentativesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);  protected readonly reps = signal<SalesRepresentativeListItemDto[]>([]);
  protected readonly rowVersion = signal<string | null>(null);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId'));
  protected readonly isEdit = computed(() => !!this.publicId());
  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly LeadSourceType = LeadSourceType;
  protected readonly CrmActivityPriority = CrmActivityPriority;

  protected readonly form = this.fb.nonNullable.group({
    nameAr: ['', Validators.required],
    nameEn: ['', Validators.required],
    phone: [''],
    email: [''],
    sourceType: [LeadSourceType.Website as LeadSourceTypeValue, Validators.required],
    ownerSalesRepresentativePublicId: [''],
    expectedValue: [null as number | null],
    notes: [''],
    priority: [CrmActivityPriority.Medium as CrmActivityPriorityValue],
    tags: [''],
    nextFollowUpDate: [''],
  });

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.leads.noPermission'), 'add-edit-lead-perm-0');
      }
    });

    this.repsApi
      .list(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.reps.set(items), error: () => this.reps.set([]) });

    afterNextRender(() => {
      if (this.isEdit()) {
        this.load();
      }
    });
  }

  protected hasPermission(): boolean {
    const p = this.isEdit() ? CRM_LEAD_PERMISSIONS.edit : CRM_LEAD_PERMISSIONS.create;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  protected submit(): void {
    if (!this.hasPermission() || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);    const payload = {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      phone: v.phone?.trim() || null,
      email: v.email?.trim() || null,
      sourceType: v.sourceType,
      ownerSalesRepresentativePublicId: v.ownerSalesRepresentativePublicId?.trim() || null,
      expectedValue: v.expectedValue,
      notes: v.notes?.trim() || null,
      priority: v.priority,
      tags: v.tags?.trim() || null,
      nextFollowUpDate: v.nextFollowUpDate ? new Date(v.nextFollowUpDate).toISOString() : null,
    };

    if (this.isEdit()) {
      this.leadsApi
        .update(this.publicId()!, { ...payload, rowVersion: this.rowVersion() })
        .pipe(
          finalize(() => this.saving.set(false)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: () => void this.router.navigate(['/app/crm/leads', this.publicId()!]),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    this.leadsApi
      .create(payload)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (id: string) => void this.router.navigate(['/app/crm/leads', id]),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private load(): void {
    const id = this.publicId();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.leadsApi
      .getByPublicId(id)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (d) => {
          this.rowVersion.set(d.rowVersion);
          this.form.patchValue({
            nameAr: d.nameAr,
            nameEn: d.nameEn,
            phone: d.phone ?? '',
            email: d.email ?? '',
            sourceType: d.sourceType,
            ownerSalesRepresentativePublicId: d.ownerSalesRepresentativePublicId ?? '',
            expectedValue: d.expectedValue,
            notes: d.notes ?? '',
            priority: d.priority ?? CrmActivityPriority.Medium,
            tags: d.tags ?? '',
            nextFollowUpDate: d.nextFollowUpDate ? d.nextFollowUpDate.slice(0, 16) : '',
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
      return this.i18n.translate('crm.leads.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
