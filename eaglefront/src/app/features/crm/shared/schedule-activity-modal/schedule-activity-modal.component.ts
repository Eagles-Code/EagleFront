import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, effect, inject, input, output, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmActivitiesService } from '../../../../core/crm/crm-activities.service';
import { CrmActivityType, type ScheduleActivityPayload } from '../../../../core/crm/crm-activity.model';
import { CrmActivityPriority } from '../../../../core/crm/crm-lead.model';
import { CRM_ACTIVITY_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { resolveCrmError } from '../../crm.util';
import { EmployeesService } from '../../../../core/hr/employees.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { EmployeeLookupItemDto } from '../../../../core/models/employee.model';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';

@Component({
  selector: 'app-schedule-activity-modal',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './schedule-activity-modal.component.html',
  styleUrl: './schedule-activity-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScheduleActivityModalComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  readonly leadPublicId = input<string | null>(null);
  readonly opportunityPublicId = input<string | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly activitiesApi = inject(CrmActivitiesService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly saving = signal(false);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly CrmActivityType = CrmActivityType;
  protected readonly CrmActivityPriority = CrmActivityPriority;

  protected readonly form = this.fb.nonNullable.group({
    activityType: [CrmActivityType.Call, Validators.required],
    subject: ['', Validators.required],
    dueDate: [''],
    priority: [CrmActivityPriority.Medium, Validators.required],
    assignedToEmployeePublicId: [''],
    notes: [''],
    reminderDate: [''],
  });

  constructor() {
    effect(() => {
      const branchId = this.auth.getSessionBranchPublicId();
      if (!branchId) {
        this.employees.set([]);
        return;
      }
      this.employeesApi
        .lookup(branchId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (list) => this.employees.set(list), error: () => this.employees.set([]) });
    });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected employeeLabel(e: EmployeeLookupItemDto): string {
    return this.lang() === 'ar' ? e.displayNameAr || e.displayNameEn : e.displayNameEn || e.displayNameAr;
  }

  protected close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close();
  }

  protected submit(): void {
    if (!this.hasPermission()) {
      this.error.set(this.i18n.translate('crm.activities.noPermission'));
      return;
    }
    if (!this.leadPublicId() && !this.opportunityPublicId()) {
      this.error.set(this.i18n.translate('crm.errors.activityTargetRequired'));
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.activitiesApi
      .schedule({
        leadPublicId: this.leadPublicId(),
        opportunityPublicId: this.opportunityPublicId(),
        activityType: v.activityType as ScheduleActivityPayload['activityType'],
        subject: v.subject.trim(),
        dueDate: v.dueDate ? new Date(v.dueDate).toISOString() : null,
        priority: v.priority as ScheduleActivityPayload['priority'],
        assignedToEmployeePublicId: v.assignedToEmployeePublicId?.trim() || null,
        notes: v.notes?.trim() || null,
        reminderDate: v.reminderDate ? new Date(v.reminderDate).toISOString() : null,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.saved.emit(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private hasPermission(): boolean {
    const p = CRM_ACTIVITY_PERMISSIONS.create;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  private resolveError(err: unknown): string {
    return resolveCrmError(err, this.i18n, { forbiddenKey: 'crm.activities.noPermission' });
  }
}
