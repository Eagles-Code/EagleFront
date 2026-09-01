import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, startWith, switchMap } from 'rxjs';
import { CurrencyAmountPipe, CurrencyAmountOnlyPipe } from '../../../../core/currency';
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
  PenaltyType,
} from '../../../../core/models/legal-record.model';
import type { EmployeeLookupItemDto } from '../../../../core/models/employee.model';
import { HrPageHeaderComponent } from '../../design/hr-page-header/hr-page-header.component';
import { penaltyTypeLabelKey, resolveLegalRecordError } from '../legal-record.util';

@Component({
  selector: 'app-penalty-decision',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, HrPageHeaderComponent, FormFieldFooterComponent, AppDateInputComponent, CurrencyAmountPipe, CurrencyAmountOnlyPipe],
  templateUrl: './penalty-decision.component.html',
  styleUrl: './penalty-decision.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hr-theme--enterprise' },
})
export class PenaltyDecisionComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(HrLegalRecordsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly recordNo = signal('');
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly basicSalary = signal(0);
  protected readonly penaltyTypes = [PenaltyType.Deduction, PenaltyType.Suspension, PenaltyType.Termination];
  protected readonly selectedPenaltyType = signal(PenaltyType.Deduction);
  protected readonly deductionDays = signal(3);
  protected readonly penaltyTypeLabelKey = penaltyTypeLabelKey;
  protected readonly workflowSteps = signal<{ labelAr: string; completed: boolean }[]>([
    { labelAr: 'إرسال التحقيق', completed: true },
    { labelAr: 'مراجعة الشؤون القانونية', completed: true },
    { labelAr: 'اعتماد المدير التنفيذي', completed: false },
  ]);

  protected readonly form = this.fb.nonNullable.group({
    employeePublicId: ['', Validators.required],
    investigationNo: [''],
    suspensionDays: [3, [Validators.min(0)]],
    legalBasis: [''],
    activationDate: [''],
    signatoryName: [''],
    reason: ['', Validators.required],
    actionDate: [new Date().toISOString().slice(0, 10), Validators.required],
  });

  protected readonly dailyRate = computed(() => {
    const salary = this.basicSalary();
    return salary > 0 ? Math.round((salary / 30) * 100) / 100 : 0;
  });

  protected readonly appliesDayDeduction = computed(() => {
    const type = this.selectedPenaltyType();
    return type === PenaltyType.Deduction || type === PenaltyType.Suspension;
  });

  protected readonly penaltyDeduction = computed(() => {
    if (!this.appliesDayDeduction()) return 0;
    const rate = this.dailyRate();
    const days = this.deductionDays();
    if (!rate || !days) return 0;
    return Math.round(rate * days * 100) / 100;
  });

  protected readonly netSalary = computed(() => Math.max(0, this.basicSalary() - this.penaltyDeduction()));

  private editPublicId = signal<string | null>(null);

  constructor() {
    const id = this.route.snapshot.paramMap.get('publicId');
    if (id) {
      this.editPublicId.set(id);
      this.loadDetail(id);
    }
    this.loadEmployees();
    this.form.controls.suspensionDays.valueChanges
      .pipe(startWith(this.form.controls.suspensionDays.value), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.deductionDays.set(Math.max(0, Number(value) || 0)));
    this.form.controls.employeePublicId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((pid) => {
      if (pid) this.loadSalary(pid);
    });
  }

  protected selectPenaltyType(type: PenaltyType): void {
    this.selectedPenaltyType.set(type);
  }

  protected saveDraft(): void {
    this.persist(false);
  }

  protected approve(): void {
    this.persist(true);
  }

  private persist(approve: boolean): void {
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    const payload = {
      category: LegalRecordCategory.Penalty,
      employeePublicId: v.employeePublicId,
      actionDate: v.actionDate,
      reason: v.reason,
      status: approve ? LegalRecordStatus.PendingApproval : LegalRecordStatus.Draft,
      actionType: this.selectedPenaltyType(),
      investigationNo: v.investigationNo || undefined,
      suspensionDays: Number(v.suspensionDays),
      deductionAmount: this.penaltyDeduction(),
      legalBasis: v.legalBasis || undefined,
      activationDate: v.activationDate || undefined,
      signatoryName: v.signatoryName || undefined,
    };

    const req$ = this.editPublicId()
      ? this.api.update(this.editPublicId()!, payload).pipe(switchMap(() => of(this.editPublicId()!)))
      : this.api.create(payload);

    req$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((id) => {
          if (!approve) return of(id);
          return this.api.submit(id).pipe(switchMap(() => this.api.approve(id).pipe(switchMap(() => of(id)))));
        }),
        finalize(() => this.saving.set(false)),
        catchError((err) => {
          this.error.set(resolveLegalRecordError(err, this.i18n.lang()));
          return of(null);
        }),
      )
      .subscribe((id) => {
        if (id) void this.router.navigateByUrl('/app/hr/legal');
      });
  }

  private loadEmployees(): void {
    const branchId = localStorage.getItem('eagle.branchPublicId') ?? '';
    if (!branchId) return;
    this.employeesApi.lookup(branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.employees.set(items),
    });
  }

  private loadSalary(employeePublicId: string): void {
    this.api.employeeContext(employeePublicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (ctx) => this.basicSalary.set(ctx.basicSalary),
    });
  }

  private loadDetail(publicId: string): void {
    this.api.getByPublicId(publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (d) => {
        this.recordNo.set(d.recordNo);
        this.form.patchValue({
          employeePublicId: d.employeePublicId,
          investigationNo: d.investigationNo ?? '',
          suspensionDays: d.suspensionDays ?? 0,
          legalBasis: d.legalBasis ?? '',
          activationDate: d.activationDate?.slice(0, 10) ?? '',
          signatoryName: d.signatoryName ?? '',
          reason: d.reason,
          actionDate: d.actionDate.slice(0, 10),
        });
        if (d.actionType) this.selectedPenaltyType.set(d.actionType);
        this.basicSalary.set(d.basicSalary);
        this.deductionDays.set(Math.max(0, d.suspensionDays ?? 0));
      },
    });
  }
}
