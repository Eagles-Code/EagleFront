import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, switchMap } from 'rxjs';
import { AppDateInputComponent } from '../../../../core/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { EmployeesService } from '../../../../core/hr/employees.service';
import { HrLegalRecordsService } from '../../../../core/hr/hr-legal-records.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import {
  LegalRecordCategory,
  LegalRecordStatus,
  ViolationType,
} from '../../../../core/models/legal-record.model';
import type { EmployeeLookupItemDto } from '../../../../core/models/employee.model';
import { HrPageHeaderComponent } from '../../design/hr-page-header/hr-page-header.component';
import { resolveLegalRecordError, violationTypeLabelKey } from '../legal-record.util';

@Component({
  selector: 'app-register-violation',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, HrPageHeaderComponent, FormFieldFooterComponent, AppDateInputComponent],
  templateUrl: './register-violation.component.html',
  styleUrl: './register-violation.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hr-theme--enterprise' },
})
export class RegisterViolationComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(HrLegalRecordsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly recordNo = signal('');
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly witnesses = signal<string[]>([]);
  protected readonly witnessInput = signal('');
  protected readonly attachments = signal<{ publicId: string; fileName: string }[]>([]);
  protected readonly violationTypes = Object.values(ViolationType).filter((v) => typeof v === 'number') as ViolationType[];
  protected readonly violationTypeLabelKey = violationTypeLabelKey;

  protected readonly form = this.fb.nonNullable.group({
    employeePublicId: ['', Validators.required],
    violationType: [ViolationType.FrequentLateness, Validators.required],
    actionDate: [new Date().toISOString().slice(0, 10), Validators.required],
    incidentTime: [''],
    reason: ['', [Validators.required, Validators.maxLength(1000)]],
    description: [''],
  });

  protected readonly editPublicId = signal<string | null>(null);

  constructor() {
    const id = this.route.snapshot.paramMap.get('publicId');
    if (id) {
      this.editPublicId.set(id);
      this.loadDetail(id);
    }
    this.loadEmployees();
  }

  protected addWitness(): void {
    const value = this.witnessInput().trim();
    if (!value) return;
    this.witnesses.update((w) => [...w, value]);
    this.witnessInput.set('');
  }

  protected removeWitness(index: number): void {
    this.witnesses.update((w) => w.filter((_, i) => i !== index));
  }

  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.editPublicId()) return;
    this.api.uploadAttachment(this.editPublicId()!, file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (a) => this.attachments.update((list) => [...list, { publicId: a.publicId, fileName: a.fileName }]),
    });
    input.value = '';
  }

  protected saveDraft(): void {
    this.persist(LegalRecordStatus.Draft, false);
  }

  protected submit(): void {
    this.persist(LegalRecordStatus.UnderInvestigation, true);
  }

  private loadEmployees(): void {
    const branchId = localStorage.getItem('eagle.branchPublicId') ?? '';
    if (!branchId) return;
    this.employeesApi.lookup(branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.employees.set(items),
    });
  }

  private loadDetail(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (d) => {
          this.recordNo.set(d.recordNo);
          this.form.patchValue({
            employeePublicId: d.employeePublicId,
            violationType: d.violationType ?? ViolationType.Other,
            actionDate: d.actionDate.slice(0, 10),
            incidentTime: d.incidentTime ?? '',
            reason: d.reason,
            description: d.description ?? '',
          });
          this.witnesses.set(d.witnesses ?? []);
          this.api.listAttachments(publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (files) => this.attachments.set(files.map((f) => ({ publicId: f.publicId, fileName: f.fileName }))),
          });
        },
      });
  }

  private persist(status: LegalRecordStatus, submitAfter: boolean): void {
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    const payload = {
      category: LegalRecordCategory.Violation,
      employeePublicId: v.employeePublicId,
      actionDate: v.actionDate,
      reason: v.reason,
      status,
      violationType: Number(v.violationType) as ViolationType,
      incidentTime: v.incidentTime || undefined,
      description: v.description || undefined,
      witnesses: this.witnesses(),
    };

    const req$ = this.editPublicId()
      ? this.api.update(this.editPublicId()!, payload).pipe(switchMap(() => of(this.editPublicId()!)))
      : this.api.create(payload);

    req$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((id) => (submitAfter ? this.api.submit(id).pipe(switchMap(() => of(id))) : of(id))),
        finalize(() => this.saving.set(false)),
        catchError((err) => {
          this.error.set(resolveLegalRecordError(err, this.i18n.lang()));
          return of(null);
        }),
      )
      .subscribe((id) => {
        if (!id) return;
        void this.router.navigateByUrl('/app/hr/legal');
      });
  }
}
