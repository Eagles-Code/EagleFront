import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import type { PagedResult } from '../../../../core/models/api-response.model';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrLeavePoliciesService } from '../../../../core/hr/hr-leave-policies.service';
import { authHasHrSettingsEdit, authHasHrSettingsView } from '../../../../core/hr/hr-settings-permissions';
import { LEAVE_TYPE_PERMISSIONS, authHasLeaveTypePermission } from '../../../../core/hr/leave-type-permissions';
import { LeaveTypesService } from '../../../../core/hr/leave-types.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { LeaveTypeListItemDto } from '../../../../core/models/leave-type.model';
import type { HrLeavePoliciesDto } from '../../../../core/models/hr-settings.model';
import {
  HR_EXTRA_SETTING_KEYS,
  HR_LEAVE_EXTRA_KEYS,
} from '../../../../core/system-settings/hr-extra-settings-keys';
import { SystemSettingsService } from '../../../../core/system-settings/system-settings.service';
import {
  loadSettingsByKeys,
  parseSettingBool,
  saveChangedSettings,
  type SettingsValueMap,
} from '../../../../core/system-settings/system-settings-bulk.util';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';

@Component({
  selector: 'app-hr-settings-leave-tab',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './hr-settings-leave-tab.component.html',
  styleUrls: ['./hr-settings-leave-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrSettingsLeaveTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly policies = inject(HrLeavePoliciesService);
  private readonly leaveTypes = inject(LeaveTypesService);
  private readonly systemSettings = inject(SystemSettingsService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly leaveTypeChips = signal<LeaveTypeListItemDto[]>([]);
  protected readonly snapshot = signal<HrLeavePoliciesDto | null>(null);
  private extraInitial: SettingsValueMap = new Map();

  protected readonly form = this.fb.group({
    annualBalanceDays: [30],
    maxCarryOverDays: [10],
    balanceRenewalMode: ['jan1'],
    accrualDuringProbation: [true],
    minAdvanceNoticeDays: [3],
    maxConsecutiveDays: [14],
    colleagueOverlapMode: ['limited'],
    deductWeekends: [false],
    tier1Days: [30],
    tier1Pct: [100],
    tier2Days: [60],
    tier2Pct: [75],
    tier3Days: [30],
    tier3Pct: [0],
    medicalReportRequired: [true],
    medicalReportAfterDays: [3],
    encashmentEnabled: [true],
  });

  constructor() {
    if (!authHasHrSettingsView(this.auth)) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('hrSettingsHub.noPermission'));
      return;
    }

    const typesLoad$ = authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.view)
      ? this.leaveTypes.listPaged({ pageNumber: 1, pageSize: 50, includeInactive: false })
      : of({ items: [], pageNumber: 1, pageSize: 50, totalCount: 0, totalPages: 0 } satisfies PagedResult<LeaveTypeListItemDto>);

    forkJoin({
      policy: this.policies.get(),
      types: typesLoad$,
      extra: loadSettingsByKeys(this.systemSettings, HR_LEAVE_EXTRA_KEYS),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ policy, types, extra }) => {
          this.patchPolicy(policy);
          this.extraInitial = new Map(extra);
          this.form.patchValue({
            encashmentEnabled: parseSettingBool(extra.get(HR_EXTRA_SETTING_KEYS.leaveEncashmentEnabled), true),
          });
          this.snapshot.set(policy);
          if (authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.view)) {
            this.leaveTypeChips.set(types.items);
          }
          this.loading.set(false);
        },
        error: () => {
          this.error.set(this.i18n.translate('hrSettingsHub.policyLoadError'));
          this.loading.set(false);
        },
      });
  }

  protected canEdit(): boolean {
    return authHasHrSettingsEdit(this.auth);
  }

  protected canLeaveTypes(): boolean {
    return authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.view);
  }

  protected leaveLabel(item: LeaveTypeListItemDto): string {
    return this.i18n.lang() === 'ar' ? item.nameAr : item.nameEn;
  }

  protected save(): void {
    if (!this.canEdit()) return;
    const raw = this.form.getRawValue();
    const body: HrLeavePoliciesDto = {
      annualBalanceDays: raw.annualBalanceDays ?? 30,
      maxCarryOverDays: raw.maxCarryOverDays ?? 10,
      balanceRenewalMode: (raw.balanceRenewalMode ?? 'jan1') as HrLeavePoliciesDto['balanceRenewalMode'],
      accrualDuringProbation: raw.accrualDuringProbation ?? true,
      minAdvanceNoticeDays: raw.minAdvanceNoticeDays ?? 3,
      maxConsecutiveDays: raw.maxConsecutiveDays ?? 14,
      colleagueOverlapMode: (raw.colleagueOverlapMode ?? 'limited') as HrLeavePoliciesDto['colleagueOverlapMode'],
      deductWeekends: raw.deductWeekends ?? false,
      sickLeaveTiers: [
        { days: raw.tier1Days ?? 30, payPercent: raw.tier1Pct ?? 100 },
        { days: raw.tier2Days ?? 60, payPercent: raw.tier2Pct ?? 75 },
        { days: raw.tier3Days ?? 30, payPercent: raw.tier3Pct ?? 0 },
      ],
      medicalReportRequired: raw.medicalReportRequired ?? true,
      medicalReportAfterDays: raw.medicalReportAfterDays ?? 3,
    };

    this.saving.set(true);
    const extraCurrent: Record<string, string | null> = {
      [HR_EXTRA_SETTING_KEYS.leaveEncashmentEnabled]: raw.encashmentEnabled ? 'true' : 'false',
    };

    forkJoin([
      this.policies.save(body),
      saveChangedSettings(this.systemSettings, this.extraInitial, extraCurrent),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.snapshot.set(body);
          for (const [k, v] of Object.entries(extraCurrent)) {
            this.extraInitial.set(k, v);
          }
          this.toast.success(this.i18n.translate('hrSettingsHub.policySaved'));
          this.saved.set(true);
          this.saving.set(false);
        },
        error: () => {
          this.error.set(this.i18n.translate('hrSettingsHub.policySaveError'));
          this.saving.set(false);
        },
      });
  }

  protected cancel(): void {
    const snap = this.snapshot();
    if (snap) this.patchPolicy(snap);
    this.saved.set(false);
  }

  private patchPolicy(p: HrLeavePoliciesDto): void {
    const tiers = p.sickLeaveTiers;
    this.form.patchValue({
      annualBalanceDays: p.annualBalanceDays,
      maxCarryOverDays: p.maxCarryOverDays,
      balanceRenewalMode: p.balanceRenewalMode,
      accrualDuringProbation: p.accrualDuringProbation,
      minAdvanceNoticeDays: p.minAdvanceNoticeDays,
      maxConsecutiveDays: p.maxConsecutiveDays,
      colleagueOverlapMode: p.colleagueOverlapMode,
      deductWeekends: p.deductWeekends,
      tier1Days: tiers[0]?.days ?? 30,
      tier1Pct: tiers[0]?.payPercent ?? 100,
      tier2Days: tiers[1]?.days ?? 60,
      tier2Pct: tiers[1]?.payPercent ?? 75,
      tier3Days: tiers[2]?.days ?? 30,
      tier3Pct: tiers[2]?.payPercent ?? 0,
      medicalReportRequired: p.medicalReportRequired,
      medicalReportAfterDays: p.medicalReportAfterDays,
    });
  }
}
