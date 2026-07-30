import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  authHasManufacturingSettingsEditPermission,
  authHasManufacturingSettingsViewPermission,
} from '../../../core/manufacturing/manufacturing-settings-permissions';
import { ManufacturingSettingsService } from '../../../core/manufacturing/manufacturing-settings.service';
import {
  ManufacturingCostingMethod,
  WorkOrderSchedulingMode,
  type ManufacturingCostingMethodValue,
  type ManufacturingSettingsDto,
  type WorkOrderSchedulingModeValue,
} from '../../../core/manufacturing/manufacturing-settings.model';
import type { AccountLookupDto } from '../../../core/models/account.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { accountDisplayName } from '../../accounts/account-tree.util';

@Component({
  selector: 'app-manufacturing-settings',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './manufacturing-settings.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './manufacturing-settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManufacturingSettingsComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly settingsApi = inject(ManufacturingSettingsService);
  private readonly accountsApi = inject(AccountsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly ManufacturingCostingMethod = ManufacturingCostingMethod;
  protected readonly WorkOrderSchedulingMode = WorkOrderSchedulingMode;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly branchPublicId = signal('');
  private readonly snapshot = signal<ManufacturingSettingsDto | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    isBomManagementEnabled: [true],
    isWorkCentersEnabled: [true],
    workOrderSchedulingMode: [WorkOrderSchedulingMode.Automatic as WorkOrderSchedulingModeValue],
    costingMethod: [ManufacturingCostingMethod.Actual as ManufacturingCostingMethodValue],
    defaultWipAccountPublicId: [''],
    defaultProductionVarianceAccountPublicId: [''],
    defaultOverheadAbsorptionAccountPublicId: [''],
    defaultLaborClearingAccountPublicId: [''],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingSettings.noPermission'), 'manufacturing-settings-perm-0');
      }
      if (!this.hasEditPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingSettings.noEditPermission'), 'manufacturing-settings-perm-1');
      }
    });

    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: () => this.load(), error: () => this.load() });
    });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected hasViewPermission(): boolean {
    return authHasManufacturingSettingsViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasManufacturingSettingsEditPermission(this.auth);
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.lang() === 'ar' ? b.nameAr || b.nameEn : b.nameEn || b.nameAr;
  }

  protected accountLabel(a: AccountLookupDto): string {
    const name = accountDisplayName(a, this.lang());
    return a.code ? `${a.code} - ${name}` : name;
  }

  protected selectedAccountLabel(controlName: string): string {
    const id = normalizeGuidString(String(this.form.get(controlName)?.value ?? ''));
    if (!id) {
      return '';
    }
    const acc = this.accounts().find((a) => normalizeGuidString(a.publicId) === id);
    return acc ? this.accountLabel(acc) : '';
  }

  protected onBranchChange(branchPublicId: string): void {
    const branchId = normalizeGuidString(branchPublicId);
    if (!branchId || branchId === this.branchPublicId()) {
      return;
    }
    this.branchPublicId.set(branchId);
    this.loadSettings();
  }

  protected cancel(): void {
    const snap = this.snapshot();
    if (snap) {
      this.patchForm(snap);
    }
  }

  protected save(): void {
    if (!this.hasEditPermission()) {
      return;
    }
    const branchId = normalizeGuidString(this.branchPublicId());
    if (!branchId) {
      this.error.set(this.i18n.translate('manufacturingSettings.branchRequired'));
      return;
    }

    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.settingsApi
      .upsert({
        branchPublicId: branchId,
        defaultWipAccountPublicId: normalizeGuidString(raw.defaultWipAccountPublicId) || null,
        defaultProductionVarianceAccountPublicId:
          normalizeGuidString(raw.defaultProductionVarianceAccountPublicId) || null,
        defaultOverheadAbsorptionAccountPublicId:
          normalizeGuidString(raw.defaultOverheadAbsorptionAccountPublicId) || null,
        defaultLaborClearingAccountPublicId:
          normalizeGuidString(raw.defaultLaborClearingAccountPublicId) || null,
        costingMethod: raw.costingMethod,
        isBomManagementEnabled: raw.isBomManagementEnabled,
        isWorkCentersEnabled: raw.isWorkCentersEnabled,
        workOrderSchedulingMode: raw.workOrderSchedulingMode,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('manufacturingSettings.saveError'));
          return of(null);
        }),
      )
      .subscribe((settings) => {
        if (!settings) {
          return;
        }
        this.snapshot.set(settings);
        this.patchForm(settings);
        this.success.set(this.i18n.translate('manufacturingSettings.saved'));
      });
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    forkJoin({
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
      accounts: this.accountsApi.lookup(true, false).pipe(catchError(() => of([] as AccountLookupDto[]))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ branches, accounts }) => {
        this.branches.set(branches);
        this.accounts.set(accounts);

        const sessionBranch = normalizeGuidString(this.auth.getSessionBranchPublicId() ?? '');
        const branchId = sessionBranch || normalizeGuidString(branches[0]?.publicId ?? '');
        this.branchPublicId.set(branchId);
        if (branchId) {
          this.loadSettings();
        }
      });
  }

  private loadSettings(): void {
    const branchId = normalizeGuidString(this.branchPublicId());
    if (!branchId) {
      return;
    }

    this.loading.set(true);
    this.settingsApi
      .getByBranch(branchId)
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('manufacturingSettings.loadError'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((settings) => {
        if (!settings) {
          return;
        }
        this.snapshot.set(settings);
        this.patchForm(settings);
      });
  }

  private patchForm(settings: ManufacturingSettingsDto): void {
    this.form.patchValue({
      isBomManagementEnabled: settings.isBomManagementEnabled,
      isWorkCentersEnabled: settings.isWorkCentersEnabled,
      workOrderSchedulingMode: settings.workOrderSchedulingMode,
      costingMethod: settings.costingMethod,
      defaultWipAccountPublicId: settings.defaultWipAccountPublicId ?? '',
      defaultProductionVarianceAccountPublicId: settings.defaultProductionVarianceAccountPublicId ?? '',
      defaultOverheadAbsorptionAccountPublicId: settings.defaultOverheadAbsorptionAccountPublicId ?? '',
      defaultLaborClearingAccountPublicId: settings.defaultLaborClearingAccountPublicId ?? '',
    });

    if (!this.hasEditPermission()) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
    }
  }
}
