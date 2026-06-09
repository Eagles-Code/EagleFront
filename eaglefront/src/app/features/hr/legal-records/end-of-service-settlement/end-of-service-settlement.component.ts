import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, switchMap } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { EmployeesService } from '../../../../core/hr/employees.service';
import { HrLegalRecordsService } from '../../../../core/hr/hr-legal-records.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  EndOfServiceLineItemDto,
  EndOfServicePreviewDto,
  LegalRecordCategory,
  LegalRecordStatus,
  LeavingReasonType,
} from '../../../../core/models/legal-record.model';
import type { EmployeeLookupItemDto } from '../../../../core/models/employee.model';
import { HrPageHeaderComponent } from '../../design/hr-page-header/hr-page-header.component';
import { leavingReasonLabelKey, resolveLegalRecordError } from '../legal-record.util';

@Component({
  selector: 'app-end-of-service-settlement',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, HrPageHeaderComponent, DecimalPipe, FormFieldFooterComponent],
  templateUrl: './end-of-service-settlement.component.html',
  styleUrl: './end-of-service-settlement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hr-theme--enterprise' },
})
export class EndOfServiceSettlementComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(HrLegalRecordsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);
  protected readonly recordNo = signal('');
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly preview = signal<EndOfServicePreviewDto | null>(null);
  protected readonly leavingReasons = Object.values(LeavingReasonType).filter((v) => typeof v === 'number') as LeavingReasonType[];
  protected readonly leavingReasonLabelKey = leavingReasonLabelKey;

  protected readonly form = this.fb.nonNullable.group({
    employeePublicId: ['', Validators.required],
    leavingReason: [LeavingReasonType.Resignation, Validators.required],
    endOfServiceDate: [new Date().toISOString().slice(0, 10), Validators.required],
    reason: ['End of service settlement', Validators.required],
  });

  private editPublicId = signal<string | null>(null);

  constructor() {
    const id = this.route.snapshot.paramMap.get('publicId');
    if (id) {
      this.editPublicId.set(id);
      this.loadDetail(id);
    }
    this.loadEmployees();
  }

  protected lineDescription(item: EndOfServiceLineItemDto): string {
    return this.i18n.lang() === 'en' ? item.descriptionEn : item.descriptionAr;
  }

  protected recalculate(): void {
    const v = this.form.getRawValue();
    if (!v.employeePublicId) return;
    this.api
      .previewEndOfService(v.employeePublicId, Number(v.leavingReason) as LeavingReasonType, v.endOfServiceDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (p) => this.preview.set(p) });
  }

  protected print(): void {
    window.print();
  }

  protected approve(): void {
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    const preview = this.preview();
    if (!preview) {
      this.recalculate();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    const payload = {
      category: LegalRecordCategory.EndOfService,
      employeePublicId: v.employeePublicId,
      actionDate: v.endOfServiceDate,
      reason: v.reason,
      status: LegalRecordStatus.PendingApproval,
      leavingReason: Number(v.leavingReason) as LeavingReasonType,
      endOfServiceDate: v.endOfServiceDate,
      lineItems: preview.lineItems,
    };

    const req$ = this.editPublicId()
      ? this.api.update(this.editPublicId()!, payload).pipe(switchMap(() => of(this.editPublicId()!)))
      : this.api.create(payload);

    req$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((id) => this.api.submit(id).pipe(switchMap(() => this.api.approve(id).pipe(switchMap(() => of(id)))))),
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

  private loadDetail(publicId: string): void {
    this.api.getByPublicId(publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (d) => {
        this.recordNo.set(d.recordNo);
        this.form.patchValue({
          employeePublicId: d.employeePublicId,
          leavingReason: d.leavingReason ?? LeavingReasonType.Resignation,
          endOfServiceDate: d.endOfServiceDate?.slice(0, 10) ?? d.actionDate.slice(0, 10),
          reason: d.reason,
        });
        this.preview.set({
          employeePublicId: d.employeePublicId,
          employeeNameAr: d.employeeNameAr,
          employeeNameEn: d.employeeNameEn,
          basicSalary: d.basicSalary,
          leavingReason: d.leavingReason ?? LeavingReasonType.Resignation,
          endOfServiceDate: d.endOfServiceDate ?? d.actionDate,
          serviceYears: d.serviceYears ?? 0,
          serviceMonths: d.serviceMonths ?? 0,
          serviceDays: d.serviceDays ?? 0,
          lineItems: d.lineItems,
          totalEntitlements: d.totalEntitlements ?? 0,
          totalDeductions: d.totalDeductions ?? 0,
          netAmount: d.netAmount ?? 0,
        });
      },
    });
  }
}
