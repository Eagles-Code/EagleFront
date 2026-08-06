import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrAttendanceDeductionRulesService } from '../../../../core/hr/hr-attendance-deduction-rules.service';
import { HrAttendancePoliciesService } from '../../../../core/hr/hr-attendance-policies.service';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import {
  authHasDeductionRulePermission,
  authHasHrSettingsEdit,
  authHasHrSettingsView,
} from '../../../../core/hr/hr-settings-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  AttendanceDeductionActionType,
  AttendanceDeductionOccurrence,
  AttendanceDeductionReason,
  type AttendanceDeductionRuleDto,
  type AttendanceDeductionRulePayload,
  type HrAbsenceDeductionType,
  type HrAttendancePoliciesDto,
  type HrPayrollDeductionType,
} from '../../../../core/models/hr-settings.model';
import {
  HR_ATTENDANCE_EXTRA_KEYS,
  HR_EXTRA_SETTING_KEYS,
} from '../../../../core/system-settings/hr-extra-settings-keys';
import { SystemSettingsService } from '../../../../core/system-settings/system-settings.service';
import {
  loadSettingsByKeys,
  parseSettingInt,
  parseSettingString,
  saveChangedSettings,
  type SettingsValueMap,
} from '../../../../core/system-settings/system-settings-bulk.util';

const WEEK_DAYS: readonly { day: number; key: string }[] = [
  { day: 0, key: 'sun' },
  { day: 1, key: 'mon' },
  { day: 2, key: 'tue' },
  { day: 3, key: 'wed' },
  { day: 4, key: 'thu' },
  { day: 5, key: 'fri' },
  { day: 6, key: 'sat' },
];

@Component({
  selector: 'app-hr-settings-attendance-tab',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './hr-settings-attendance-tab.component.html',
  styleUrls: ['./hr-settings-attendance-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrSettingsAttendanceTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly policies = inject(HrAttendancePoliciesService);
  private readonly rules = inject(HrAttendanceDeductionRulesService);
  private readonly systemSettings = inject(SystemSettingsService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly weekDays = WEEK_DAYS;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly ruleRows = signal<AttendanceDeductionRuleDto[]>([]);
  protected readonly weekendDays = signal<Set<number>>(new Set([5, 6]));
  protected readonly showRuleDialog = signal(false);
  protected readonly editingRule = signal<AttendanceDeductionRuleDto | null>(null);

  protected readonly form = this.fb.group({
    graceMinutes: [15],
    autoCheckoutEnabled: [true],
    autoCheckoutMode: ['shift_end'],
    autoCheckoutNotifyEmployee: [false],
    lateDeductionType: ['minutes' as HrPayrollDeductionType],
    lateDeductionValue: [0],
    absenceDeductionType: ['daymultiplier' as HrAbsenceDeductionType],
    absenceDeductionValue: [2],
    workStartTime: ['09:00'],
    workEndTime: ['17:00'],
    maxLateTimesBeforeWarning: [3],
    workingHoursPerDay: [8],
    maxAbsenceDaysBeforeTermination: [10],
    absenceNotificationDays: [2],
  });

  protected readonly ruleForm = this.fb.nonNullable.group({
    reason: [AttendanceDeductionReason.Late15To30],
    occurrence: [AttendanceDeductionOccurrence.First],
    actionType: [AttendanceDeductionActionType.OralWarning],
    actionValue: [null as number | null],
    isActive: [true],
    sortOrder: [0],
  });

  private policySnap: HrAttendancePoliciesDto | null = null;
  private extraInitial: SettingsValueMap = new Map();

  constructor() {
    if (!authHasHrSettingsView(this.auth)) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('hrSettingsHub.noPermission'));
      return;
    }

    forkJoin({
      policy: this.policies.get(),
      extra: loadSettingsByKeys(this.systemSettings, HR_ATTENDANCE_EXTRA_KEYS),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ policy: p, extra }) => {
          this.policySnap = p;
          this.extraInitial = new Map(extra);
          this.form.patchValue({
            graceMinutes: p.graceMinutes,
            autoCheckoutEnabled: p.autoCheckoutEnabled,
            autoCheckoutMode: p.autoCheckoutMode,
            autoCheckoutNotifyEmployee: p.autoCheckoutNotifyEmployee,
            lateDeductionType: p.lateDeductionType,
            lateDeductionValue: p.lateDeductionValue,
            absenceDeductionType: p.absenceDeductionType,
            absenceDeductionValue: p.absenceDeductionValue,
            workStartTime: parseSettingString(extra.get(HR_EXTRA_SETTING_KEYS.workStartTime), '09:00'),
            workEndTime: parseSettingString(extra.get(HR_EXTRA_SETTING_KEYS.workEndTime), '17:00'),
            maxLateTimesBeforeWarning: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.maxLateTimesBeforeWarning), 3),
            workingHoursPerDay: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.workingHoursPerDay), 8),
            maxAbsenceDaysBeforeTermination: parseSettingInt(
              extra.get(HR_EXTRA_SETTING_KEYS.maxAbsenceDaysBeforeTermination),
              10,
            ),
            absenceNotificationDays: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.absenceNotificationDays), 2),
          });
          const weekends = new Set<number>();
          for (const d of WEEK_DAYS) {
            if (!p.workingDays.includes(d.day)) weekends.add(d.day);
          }
          this.weekendDays.set(weekends);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(this.i18n.translate('hrSettingsHub.policyLoadError'));
          this.loading.set(false);
        },
      });

    if (authHasDeductionRulePermission(this.auth, 'view')) {
      this.reloadRules();
    }
  }

  protected canEdit(): boolean {
    return authHasHrSettingsEdit(this.auth);
  }

  protected canRule(action: 'view' | 'create' | 'edit' | 'delete'): boolean {
    return authHasDeductionRulePermission(this.auth, action);
  }

  protected isWeekend(day: number): boolean {
    return this.weekendDays().has(day);
  }

  protected toggleWeekend(day: number): void {
    if (!this.canEdit()) return;
    const next = new Set(this.weekendDays());
    if (next.has(day)) next.delete(day);
    else next.add(day);
    this.weekendDays.set(next);
  }

  protected reasonLabel(reason: AttendanceDeductionReason): string {
    return reason === AttendanceDeductionReason.AbsenceWithoutExcuse
      ? this.i18n.translate('hrSettingsAttendance.reasonAbsence')
      : this.i18n.translate('hrSettingsAttendance.reasonLate');
  }

  protected occurrenceLabel(o: AttendanceDeductionOccurrence): string {
    const map: Record<number, string> = {
      [AttendanceDeductionOccurrence.First]: 'hrSettingsAttendance.occFirst',
      [AttendanceDeductionOccurrence.Second]: 'hrSettingsAttendance.occSecond',
      [AttendanceDeductionOccurrence.Third]: 'hrSettingsAttendance.occThird',
    };
    return this.i18n.translate(map[o] ?? 'hrSettingsAttendance.occFirst');
  }

  protected actionLabel(row: AttendanceDeductionRuleDto): string {
    if (row.actionType === AttendanceDeductionActionType.OralWarning) {
      return this.i18n.translate('hrSettingsAttendance.actionOral');
    }
    if (row.actionType === AttendanceDeductionActionType.FullDayDeduction) {
      return this.i18n.translate('hrSettingsAttendance.actionFullDay');
    }
    return this.i18n.translate('hrSettingsAttendance.actionPercent', { pct: row.actionValue ?? 0 });
  }

  protected openAddRule(): void {
    this.editingRule.set(null);
    this.ruleForm.reset({
      reason: AttendanceDeductionReason.Late15To30,
      occurrence: AttendanceDeductionOccurrence.First,
      actionType: AttendanceDeductionActionType.OralWarning,
      actionValue: null,
      isActive: true,
      sortOrder: this.ruleRows().length + 1,
    });
    this.showRuleDialog.set(true);
  }

  protected openEditRule(row: AttendanceDeductionRuleDto): void {
    this.editingRule.set(row);
    this.ruleForm.patchValue({
      reason: row.reason,
      occurrence: row.occurrence,
      actionType: row.actionType,
      actionValue: row.actionValue,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    });
    this.showRuleDialog.set(true);
  }

  protected closeRuleDialog(): void {
    this.showRuleDialog.set(false);
  }

  protected saveRule(): void {
    const raw = this.ruleForm.getRawValue();
    const payload: AttendanceDeductionRulePayload = {
      reason: Number(raw.reason) as AttendanceDeductionReason,
      occurrence: Number(raw.occurrence) as AttendanceDeductionOccurrence,
      actionType: Number(raw.actionType) as AttendanceDeductionActionType,
      actionValue: raw.actionValue,
      isActive: raw.isActive,
      sortOrder: raw.sortOrder,
    };
    const edit = this.editingRule();
    const onOk = () => {
      this.reloadRules();
      this.closeRuleDialog();
    };
    const onErr = () => this.error.set(this.i18n.translate('hrSettingsHub.policySaveError'));

    if (edit) {
      this.rules
        .update(edit.publicId, payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: onOk, error: onErr });
    } else {
      this.rules
        .create(payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: onOk, error: onErr });
    }
  }

  protected deleteRule(row: AttendanceDeductionRuleDto): void {
    if (!this.canRule('delete')) return;
    this.rules
      .delete(row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reloadRules(),
        error: () => this.error.set(this.i18n.translate('hrSettingsHub.policySaveError')),
      });
  }

  protected deductionValueHint(control: 'lateDeductionType' | 'absenceDeductionType'): string {
    const type = this.form.controls[control].value;
    const key =
      type === 'fixedamount'
        ? 'hrSettingsAttendance.deductionHintFixed'
        : type === 'dailypercentage'
          ? 'hrSettingsAttendance.deductionHintPercent'
          : type === 'daymultiplier'
            ? 'hrSettingsAttendance.deductionHintMultiplier'
            : 'hrSettingsAttendance.deductionHintMinutes';
    return this.i18n.translate(key);
  }

  protected save(): void {
    if (!this.canEdit()) return;
    const raw = this.form.getRawValue();
    const weekends = this.weekendDays();
    const workingDays = WEEK_DAYS.filter((d) => !weekends.has(d.day)).map((d) => d.day);

    this.saving.set(true);
    const extraCurrent: Record<string, string | null> = {
      [HR_EXTRA_SETTING_KEYS.workStartTime]: raw.workStartTime ?? '09:00',
      [HR_EXTRA_SETTING_KEYS.workEndTime]: raw.workEndTime ?? '17:00',
      [HR_EXTRA_SETTING_KEYS.maxLateTimesBeforeWarning]: String(raw.maxLateTimesBeforeWarning ?? 3),
      [HR_EXTRA_SETTING_KEYS.workingHoursPerDay]: String(raw.workingHoursPerDay ?? 8),
      [HR_EXTRA_SETTING_KEYS.maxAbsenceDaysBeforeTermination]: String(raw.maxAbsenceDaysBeforeTermination ?? 10),
      [HR_EXTRA_SETTING_KEYS.absenceNotificationDays]: String(raw.absenceNotificationDays ?? 2),
    };

    forkJoin([
      this.policies.save({
        graceMinutes: raw.graceMinutes ?? 15,
        workingDays,
        autoCheckoutEnabled: raw.autoCheckoutEnabled ?? true,
        autoCheckoutMode: (raw.autoCheckoutMode ?? 'shift_end') as HrAttendancePoliciesDto['autoCheckoutMode'],
        autoCheckoutNotifyEmployee: raw.autoCheckoutNotifyEmployee ?? false,
        lateDeductionType: (raw.lateDeductionType ?? 'minutes') as HrPayrollDeductionType,
        lateDeductionValue: Number(raw.lateDeductionValue ?? 0),
        absenceDeductionType: (raw.absenceDeductionType ?? 'daymultiplier') as HrAbsenceDeductionType,
        absenceDeductionValue: Number(raw.absenceDeductionValue ?? 0),
      }),
      saveChangedSettings(this.systemSettings, this.extraInitial, extraCurrent),
    ])
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.success(this.i18n.translate('hrSettingsHub.policySaved'));
          this.saved.set(true);
          for (const [k, v] of Object.entries(extraCurrent)) {
            this.extraInitial.set(k, v);
          }
          this.reloadPolicies();
        },
        error: () => {
          this.error.set(this.i18n.translate('hrSettingsHub.policySaveError'));
        },
      });
  }

  private reloadPolicies(): void {
    this.policies
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.policySnap = p;
          this.form.patchValue({
            graceMinutes: p.graceMinutes,
            autoCheckoutEnabled: p.autoCheckoutEnabled,
            autoCheckoutMode: p.autoCheckoutMode,
            autoCheckoutNotifyEmployee: p.autoCheckoutNotifyEmployee,
            lateDeductionType: p.lateDeductionType,
            lateDeductionValue: p.lateDeductionValue,
            absenceDeductionType: p.absenceDeductionType,
            absenceDeductionValue: p.absenceDeductionValue,
          });
          const weekends = new Set<number>();
          for (const d of WEEK_DAYS) {
            if (!p.workingDays.includes(d.day)) weekends.add(d.day);
          }
          this.weekendDays.set(weekends);
        },
      });
  }

  protected cancel(): void {
    const snap = this.policySnap;
    if (!snap) return;
    this.form.patchValue({
      graceMinutes: snap.graceMinutes,
      autoCheckoutEnabled: snap.autoCheckoutEnabled,
      autoCheckoutMode: snap.autoCheckoutMode,
      autoCheckoutNotifyEmployee: snap.autoCheckoutNotifyEmployee,
      lateDeductionType: snap.lateDeductionType,
      lateDeductionValue: snap.lateDeductionValue,
      absenceDeductionType: snap.absenceDeductionType,
      absenceDeductionValue: snap.absenceDeductionValue,
    });
    const weekends = new Set<number>();
    for (const d of WEEK_DAYS) {
      if (!snap.workingDays.includes(d.day)) weekends.add(d.day);
    }
    this.weekendDays.set(weekends);
    this.saved.set(false);
  }

  private reloadRules(): void {
    this.rules
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.ruleRows.set(rows) });
  }
}
