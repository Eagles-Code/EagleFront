import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrMissionAllowanceTiersService } from '../../../../core/hr/hr-mission-allowance-tiers.service';
import { HrOvertimePoliciesService } from '../../../../core/hr/hr-overtime-policies.service';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import {
  authHasHrSettingsEdit,
  authHasHrSettingsView,
  authHasMissionTierPermission,
} from '../../../../core/hr/hr-settings-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { CurrencyFormatService } from '../../../../core/currency/currency-format.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  MissionLocationType,
  type HrOvertimePoliciesDto,
  type MissionAllowanceTierDto,
  type MissionAllowanceTierPayload,
} from '../../../../core/models/hr-settings.model';
import {
  HR_EXTRA_SETTING_KEYS,
  HR_OVERTIME_EXTRA_KEYS,
} from '../../../../core/system-settings/hr-extra-settings-keys';
import { SystemSettingsService } from '../../../../core/system-settings/system-settings.service';
import {
  loadSettingsByKeys,
  parseSettingBool,
  parseSettingInt,
  parseSettingString,
  saveChangedSettings,
  type SettingsValueMap,
} from '../../../../core/system-settings/system-settings-bulk.util';

@Component({
  selector: 'app-hr-settings-overtime-tab',
  imports: [DecimalPipe, ReactiveFormsModule, TranslatePipe],
  templateUrl: './hr-settings-overtime-tab.component.html',
  styleUrls: ['./hr-settings-overtime-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrSettingsOvertimeTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly overtime = inject(HrOvertimePoliciesService);
  private readonly systemSettings = inject(SystemSettingsService);
  private readonly tiers = inject(HrMissionAllowanceTiersService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly tierRows = signal<MissionAllowanceTierDto[]>([]);
  protected readonly showTierDialog = signal(false);
  protected readonly editingTier = signal<MissionAllowanceTierDto | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    rateWeekday: [1.5],
    rateWeekend: [2],
    ratePublicHoliday: [2.5],
    maxHoursPerDay: [4],
    maxHoursPerMonth: [60],
    overtimeMinMinutes: [30],
    overtimeApprovalRequired: [true],
    overtimeCalculationBase: ['basicsalary'],
  });

  protected readonly tierForm = this.fb.nonNullable.group({
    jobGradeLabelAr: [''],
    jobGradeLabelEn: [''],
    locationType: [MissionLocationType.Local],
    dailyAllowanceAmount: [0],
    accommodationTierAr: [''],
    accommodationTierEn: [''],
    isActive: [true],
    sortOrder: [0],
  });

  private otSnap: HrOvertimePoliciesDto | null = null;
  private extraInitial: SettingsValueMap = new Map();

  constructor() {
    if (!authHasHrSettingsView(this.auth)) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('hrSettingsHub.noPermission'));
      return;
    }

    const tierLoad$ = authHasMissionTierPermission(this.auth, 'view')
      ? this.tiers.list()
      : undefined;

    forkJoin({
      ot: this.overtime.get(),
      extra: loadSettingsByKeys(this.systemSettings, HR_OVERTIME_EXTRA_KEYS),
      tiers: tierLoad$ ?? of([] as MissionAllowanceTierDto[]),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ ot, extra, tiers }) => {
          this.otSnap = ot;
          this.extraInitial = new Map(extra);
          this.form.patchValue({
            rateWeekday: ot.rateWeekday,
            rateWeekend: ot.rateWeekend,
            ratePublicHoliday: ot.ratePublicHoliday,
            maxHoursPerDay: ot.maxHoursPerDay,
            maxHoursPerMonth: ot.maxHoursPerMonth,
            overtimeMinMinutes: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.overtimeMinMinutes), 30),
            overtimeApprovalRequired: parseSettingBool(extra.get(HR_EXTRA_SETTING_KEYS.overtimeApprovalRequired), true),
            overtimeCalculationBase: parseSettingString(extra.get(HR_EXTRA_SETTING_KEYS.overtimeCalculationBase), 'basicsalary'),
          });
          if (tierLoad$) {
            this.tierRows.set(tiers);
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

  protected canTier(action: 'view' | 'create' | 'edit' | 'delete'): boolean {
    return authHasMissionTierPermission(this.auth, action);
  }

  protected tierLabel(row: MissionAllowanceTierDto): string {
    return this.i18n.lang() === 'ar' ? row.jobGradeLabelAr : row.jobGradeLabelEn;
  }

  protected colAllowanceLabel(): string {
    return this.i18n.translate('hrSettingsOvertime.colAllowance', {
      currency: this.currencyFormat.defaultCurrencyCode() ?? '',
    });
  }

  protected accLabel(row: MissionAllowanceTierDto): string {
    return this.i18n.lang() === 'ar' ? row.accommodationTierAr : row.accommodationTierEn;
  }

  protected locationLabel(type: MissionLocationType): string {
    return type === MissionLocationType.International
      ? this.i18n.translate('hrSettingsOvertime.locationIntl')
      : this.i18n.translate('hrSettingsOvertime.locationLocal');
  }

  protected openAddTier(): void {
    this.editingTier.set(null);
    this.tierForm.reset({
      jobGradeLabelAr: '',
      jobGradeLabelEn: '',
      locationType: MissionLocationType.Local,
      dailyAllowanceAmount: 0,
      accommodationTierAr: '',
      accommodationTierEn: '',
      isActive: true,
      sortOrder: this.tierRows().length + 1,
    });
    this.showTierDialog.set(true);
  }

  protected openEditTier(row: MissionAllowanceTierDto): void {
    this.editingTier.set(row);
    this.tierForm.patchValue({
      jobGradeLabelAr: row.jobGradeLabelAr,
      jobGradeLabelEn: row.jobGradeLabelEn,
      locationType: row.locationType,
      dailyAllowanceAmount: row.dailyAllowanceAmount,
      accommodationTierAr: row.accommodationTierAr,
      accommodationTierEn: row.accommodationTierEn,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    });
    this.showTierDialog.set(true);
  }

  protected closeTierDialog(): void {
    this.showTierDialog.set(false);
  }

  protected saveTier(): void {
    const raw = this.tierForm.getRawValue();
    const payload: MissionAllowanceTierPayload = {
      ...raw,
      locationType: Number(raw.locationType) as MissionLocationType,
    };
    const edit = this.editingTier();
    const onOk = () => {
      this.reloadTiers();
      this.closeTierDialog();
    };
    const onErr = () => this.error.set(this.i18n.translate('hrSettingsHub.policySaveError'));

    if (edit) {
      this.tiers
        .update(edit.publicId, payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: onOk, error: onErr });
    } else {
      this.tiers
        .create(payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: onOk, error: onErr });
    }
  }

  protected deleteTier(row: MissionAllowanceTierDto): void {
    if (!this.canTier('delete')) return;
    this.tiers
      .delete(row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reloadTiers(),
        error: () => this.error.set(this.i18n.translate('hrSettingsHub.policySaveError')),
      });
  }

  protected save(): void {
    if (!this.canEdit()) return;
    const raw = this.form.getRawValue();
    this.saving.set(true);

    const extraCurrent: Record<string, string | null> = {
      [HR_EXTRA_SETTING_KEYS.overtimeMinMinutes]: String(raw.overtimeMinMinutes),
      [HR_EXTRA_SETTING_KEYS.overtimeApprovalRequired]: raw.overtimeApprovalRequired ? 'true' : 'false',
      [HR_EXTRA_SETTING_KEYS.overtimeCalculationBase]: raw.overtimeCalculationBase,
    };

    forkJoin([
      this.overtime.save({
        rateWeekday: raw.rateWeekday,
        rateWeekend: raw.rateWeekend,
        ratePublicHoliday: raw.ratePublicHoliday,
        maxHoursPerDay: raw.maxHoursPerDay,
        maxHoursPerMonth: raw.maxHoursPerMonth,
      }),
      saveChangedSettings(this.systemSettings, this.extraInitial, extraCurrent),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.success(this.i18n.translate('hrSettingsHub.policySaved'));
          this.saved.set(true);
          this.saving.set(false);
          for (const [k, v] of Object.entries(extraCurrent)) {
            this.extraInitial.set(k, v);
          }
        },
        error: () => {
          this.error.set(this.i18n.translate('hrSettingsHub.policySaveError'));
          this.saving.set(false);
        },
      });
  }

  protected cancel(): void {
    if (this.otSnap) {
      this.form.patchValue({
        rateWeekday: this.otSnap.rateWeekday,
        rateWeekend: this.otSnap.rateWeekend,
        ratePublicHoliday: this.otSnap.ratePublicHoliday,
        maxHoursPerDay: this.otSnap.maxHoursPerDay,
        maxHoursPerMonth: this.otSnap.maxHoursPerMonth,
      });
    }
    this.saved.set(false);
  }

  private reloadTiers(): void {
    this.tiers
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.tierRows.set(rows) });
  }
}
