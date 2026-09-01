import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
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
  EmployeeLegalContextDto,
  LegalRecordCategory,
  LegalRecordListItemDto,
  LegalRecordStatus,
  WarningLevel,
} from '../../../../core/models/legal-record.model';
import type { EmployeeLookupItemDto } from '../../../../core/models/employee.model';
import { HrPageHeaderComponent } from '../../design/hr-page-header/hr-page-header.component';
import { resolveLegalRecordError, warningLevelLabelKey } from '../legal-record.util';

@Component({
  selector: 'app-issue-warning',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, HrPageHeaderComponent, FormFieldFooterComponent, AppDateInputComponent],
  templateUrl: './issue-warning.component.html',
  styleUrl: './issue-warning.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hr-theme--enterprise' },
})
export class IssueWarningComponent {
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
  protected readonly incidents = signal<LegalRecordListItemDto[]>([]);
  protected readonly context = signal<EmployeeLegalContextDto | null>(null);
  protected readonly warningLevels = [WarningLevel.First, WarningLevel.Second, WarningLevel.Final];
  protected readonly warningLevelLabelKey = warningLevelLabelKey;
  protected readonly selectedLevel = signal(WarningLevel.First);
  protected readonly notifyEmail = signal(true);
  protected readonly notifyHand = signal(false);
  protected readonly notifySms = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    employeePublicId: ['', Validators.required],
    linkedRecordPublicId: [''],
    actionDate: [new Date().toISOString().slice(0, 10), Validators.required],
    reason: ['', Validators.required],
    letterText: [''],
  });

  protected readonly employeeName = computed(() => {
    const ctx = this.context();
    if (!ctx) return '';
    return this.i18n.lang() === 'en' ? ctx.fullNameEn : ctx.fullNameAr;
  });

  private editPublicId = signal<string | null>(null);

  constructor() {
    const id = this.route.snapshot.paramMap.get('publicId');
    if (id) {
      this.editPublicId.set(id);
      this.loadDetail(id);
    }
    this.loadEmployees();
    this.loadIncidents();
    this.form.controls.employeePublicId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((pid) => {
      if (pid) this.loadContext(pid);
    });
  }

  protected selectLevel(level: WarningLevel): void {
    this.selectedLevel.set(level);
  }

  protected save(submit: boolean): void {
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    const methods: string[] = [];
    if (this.notifyEmail()) methods.push('email');
    if (this.notifyHand()) methods.push('hand');
    if (this.notifySms()) methods.push('sms');

    const payload = {
      category: LegalRecordCategory.Warning,
      employeePublicId: v.employeePublicId,
      actionDate: v.actionDate,
      reason: v.reason,
      status: submit ? LegalRecordStatus.PendingApproval : LegalRecordStatus.Draft,
      linkedRecordPublicId: v.linkedRecordPublicId || undefined,
      warningLevel: this.selectedLevel(),
      letterText: v.letterText || undefined,
      notificationMethods: methods,
    };

    const req$ = this.editPublicId()
      ? this.api.update(this.editPublicId()!, payload).pipe(switchMap(() => of(this.editPublicId()!)))
      : this.api.create(payload);

    req$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((id) => (submit ? this.api.submit(id).pipe(switchMap(() => of(id))) : of(id))),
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

  private loadIncidents(): void {
    this.api.list(1, 100, LegalRecordCategory.Violation).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (p) => this.incidents.set(p.items ?? []),
    });
  }

  private loadContext(employeePublicId: string): void {
    this.api.employeeContext(employeePublicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (ctx) => this.context.set(ctx),
    });
  }

  private loadDetail(publicId: string): void {
    this.api.getByPublicId(publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (d) => {
        this.recordNo.set(d.recordNo);
        this.form.patchValue({
          employeePublicId: d.employeePublicId,
          linkedRecordPublicId: d.linkedRecordPublicId ?? '',
          actionDate: d.actionDate.slice(0, 10),
          reason: d.reason,
          letterText: d.letterText ?? '',
        });
        if (d.warningLevel) this.selectedLevel.set(d.warningLevel);
        this.loadContext(d.employeePublicId);
      },
    });
  }
}
