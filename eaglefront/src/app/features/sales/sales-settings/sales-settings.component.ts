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
import { RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, EMPTY, of } from 'rxjs';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  SalesPrintBehavior,
  SalesPrinterType,
  SALES_PRINT_BEHAVIOR_OPTIONS,
  type SalesPrintBehaviorValue,
  type SalesPrinterTypeValue,
} from '../../../core/sales/sales-invoice.model';
import {
  authHasSalesSettingsViewPermission,
  authHasSalesOrgSettingsEditPermission,
  authHasSalesDeviceSettingsEditPermission,
} from '../../../core/sales/sales-invoice-permissions';
import {
  SalesSettingsService,
  type SalesPrintSettingsForm,
} from '../../../core/sales/sales-settings.service';

@Component({
  selector: 'app-sales-settings',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './sales-settings.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './sales-settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesSettingsComponent {
  private static readonly FEEDBACK_TOAST_ID = 'sales-settings-feedback';

  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly settingsApi = inject(SalesSettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly SalesPrinterType = SalesPrinterType;
  protected readonly SalesPrintBehavior = SalesPrintBehavior;
  protected readonly printBehaviorOptions = SALES_PRINT_BEHAVIOR_OPTIONS;

  protected readonly loading = signal(true);
  protected readonly savingOrg = signal(false);
  protected readonly savingDevice = signal(false);
  protected readonly branchPublicId = signal('');

  protected readonly orgForm = this.fb.nonNullable.group({
    printerType: [SalesPrinterType.Thermal as SalesPrinterTypeValue],
    a4PrinterName: [''],
    thermalPrinterName: [''],
    printBehavior: [SalesPrintBehavior.Preview as SalesPrintBehaviorValue],
    invoicePrintCopies: [1],
    deliveryInvoicePrintCopies: [1],
  });

  protected readonly deviceForm = this.fb.nonNullable.group({
    useDeviceOverrides: [false],
    printerType: [SalesPrinterType.Thermal as SalesPrinterTypeValue],
    a4PrinterName: [''],
    thermalPrinterName: [''],
    printBehavior: [SalesPrintBehavior.Preview as SalesPrintBehaviorValue],
    invoicePrintCopies: [1],
    deliveryInvoicePrintCopies: [1],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesSettings.noPermission'), 'sales-settings-perm-0');
      }
    });

    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: () => this.load(), error: () => this.load() });
    });
  }

  protected hasViewPermission(): boolean {
    return authHasSalesSettingsViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return this.hasOrgEditPermission() || this.hasDeviceEditPermission();
  }

  protected hasOrgEditPermission(): boolean {
    return authHasSalesOrgSettingsEditPermission(this.auth);
  }

  protected hasDeviceEditPermission(): boolean {
    return authHasSalesDeviceSettingsEditPermission(this.auth);
  }

  protected deviceOverridesEnabled(): boolean {
    return this.deviceForm.controls.useDeviceOverrides.value;
  }

  protected selectOrgPrintBehavior(value: SalesPrintBehaviorValue): void {
    if (!this.hasOrgEditPermission()) return;
    this.orgForm.controls.printBehavior.setValue(value);
  }

  protected selectDevicePrintBehavior(value: SalesPrintBehaviorValue): void {
    if (!this.hasDeviceEditPermission() || !this.deviceOverridesEnabled()) return;
    this.deviceForm.controls.printBehavior.setValue(value);
  }

  protected saveOrganization(): void {
    if (!this.hasOrgEditPermission()) return;
    this.savingOrg.set(true);
    this.settingsApi
      .saveOrganizationSettings(this.orgForm.getRawValue() as SalesPrintSettingsForm)
      .pipe(
        finalize(() => this.savingOrg.set(false)),
        catchError((err) => {
          this.notifyError(err, 'salesSettings.saveError');
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.notifySuccess(this.i18n.translate('salesSettings.orgSaved'));
        this.reloadSettingsQuietly();
      });
  }

  protected saveDevice(): void {
    if (!this.hasDeviceEditPermission()) return;
    const raw = this.deviceForm.getRawValue();
    const { useDeviceOverrides, ...form } = raw;
    this.savingDevice.set(true);
    this.settingsApi
      .saveDeviceSettings(form as SalesPrintSettingsForm, this.branchPublicId(), useDeviceOverrides)
      .pipe(
        finalize(() => this.savingDevice.set(false)),
        catchError((err) => {
          this.notifyError(err, 'salesSettings.saveError');
          return EMPTY;
        }),
      )
      .subscribe(() => {
        this.notifySuccess(
          this.i18n.translate(
            useDeviceOverrides ? 'salesSettings.deviceSaved' : 'salesSettings.deviceOverridesDisabled',
          ),
        );
        this.reloadSettingsQuietly();
      });
  }

  private notifySuccess(message: string): void {
    this.toast.dismiss(SalesSettingsComponent.FEEDBACK_TOAST_ID);
    this.toast.success(message, { id: SalesSettingsComponent.FEEDBACK_TOAST_ID });
  }

  private notifyError(err: unknown, fallbackKey: string): void {
    this.toast.dismiss(SalesSettingsComponent.FEEDBACK_TOAST_ID);
    this.toast.error(resolveApiError(err, this.i18n, { fallbackKey }), {
      id: SalesSettingsComponent.FEEDBACK_TOAST_ID,
    });
  }

  private reloadSettingsQuietly(): void {
    const branchId = this.branchPublicId() || null;
    this.settingsApi
      .loadEffectiveSettings(branchId)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((settings) => {
        if (!settings) return;
        this.orgForm.patchValue(settings.organization);
        this.deviceForm.patchValue({
          ...settings.device,
          useDeviceOverrides: settings.deviceOverridesEnabled,
        });
      });
  }

  private load(): void {
    const branchId = this.auth.getSessionBranchPublicId()?.trim() ?? '';
    this.branchPublicId.set(branchId);
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.settingsApi
      .loadEffectiveSettings(branchId || null)
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError(() => {
          this.toast.dismiss();
          this.toast.error(this.i18n.translate('salesSettings.loadError'), {
            id: SalesSettingsComponent.FEEDBACK_TOAST_ID,
          });
          return of(null);
        }),
      )
      .subscribe((settings) => {
        if (!settings) return;
        this.orgForm.patchValue(settings.organization);
        this.deviceForm.patchValue({
          ...settings.device,
          useDeviceOverrides: settings.deviceOverridesEnabled,
        });
      });
  }
}
