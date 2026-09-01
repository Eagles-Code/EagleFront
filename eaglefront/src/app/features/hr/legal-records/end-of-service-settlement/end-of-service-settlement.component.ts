import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, switchMap } from 'rxjs';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { EmployeesService } from '../../../../core/hr/employees.service';
import { HrLegalRecordsService } from '../../../../core/hr/hr-legal-records.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { mapTabularReportToDocument } from '../../../../core/print-export/mappers/tabular-report.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import { CurrencyFormatService } from '../../../../core/currency/currency-format.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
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
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, HrPageHeaderComponent, FormFieldFooterComponent, PrintExportToolbarComponent, AppDateInputComponent],
  templateUrl: './end-of-service-settlement.component.html',
  styleUrl: './end-of-service-settlement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hr-theme--enterprise' },
})
export class EndOfServiceSettlementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(HrLegalRecordsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly currencyFormat = inject(CurrencyFormatService);

  protected override readonly resourceCode = 'hr.disciplinary';

  protected override get reportFileName(): string {
    return 'end-of-service-settlement';
  }

  protected readonly saving = signal(false);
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
    super();
    this.ensureDefaultTemplate();
    const id = this.route.snapshot.paramMap.get('publicId');
    if (id) {
      this.editPublicId.set(id);
      this.loadDetail(id);
    }
    this.loadEmployees();
    this.form.controls.endOfServiceDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recalculate());
  }

  protected lineDescription(item: EndOfServiceLineItemDto): string {
    return this.i18n.lang() === 'en' ? item.descriptionEn : item.descriptionAr;
  }

  protected formatMoney(value: number): string {
    return this.currencyFormat.format(value);
  }

  protected amountColumnHeader(): string {
    return this.i18n.translate('legal.eos.colAmount', {
      currency: this.currencyFormat.defaultCurrencyCode() ?? '',
    });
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
    if (!this.preview()) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (!this.preview()) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (!this.preview()) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (!this.preview()) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const preview = this.preview()!;
    const employee = this.employees().find((e) => e.publicId === this.form.controls.employeePublicId.value);
    const employeeLabel = employee
      ? `${employee.employeeCode} — ${this.i18n.lang() === 'en' ? employee.displayNameEn : employee.displayNameAr}`
      : '—';
    return mapTabularReportToDocument({
      title: this.i18n.translate('legal.eos.title'),
      filters: [
        { label: this.i18n.translate('legal.eos.employee'), value: employeeLabel },
        { label: this.i18n.translate('legal.eos.leavingReason'), value: this.i18n.translate(this.leavingReasonLabelKey(Number(this.form.controls.leavingReason.value))) },
        { label: this.i18n.translate('legal.eos.endDate'), value: this.form.controls.endOfServiceDate.value },
        { label: this.i18n.translate('legal.eos.netDue'), value: this.formatMoney(preview.netAmount) },
      ],
      columns: [
        { key: 'description', header: this.i18n.translate('legal.eos.colDescription'), order: 0, visible: true },
        { key: 'amount', header: this.amountColumnHeader(), order: 1, visible: true, align: 'end' },
      ],
      rows: preview.lineItems.map((item) => ({
        cells: [
          this.lineDescription(item),
          `${item.isDeduction ? '(' : ''}${this.currencyFormat.formatAmount(item.amount)}${item.isDeduction ? ')' : ''}`,
        ],
      })),
      totals: [
        { label: this.i18n.translate('legal.eos.totalEntitlements'), value: this.currencyFormat.formatAmount(preview.totalEntitlements) },
        { label: this.i18n.translate('legal.eos.totalDeductions'), value: this.currencyFormat.formatAmount(preview.totalDeductions) },
        { label: this.i18n.translate('legal.eos.netDue'), value: this.currencyFormat.formatAmount(preview.netAmount), emphasize: true },
      ],
      locale: this.i18n.lang(),
    });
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
