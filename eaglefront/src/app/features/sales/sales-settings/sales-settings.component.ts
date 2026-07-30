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
import { RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  SalesPrintBehavior,
  SalesPrinterType,
  type SalesPrintBehaviorValue,
  type SalesPrinterTypeValue,
} from '../../../core/sales/sales-invoice.model';
import { authHasSalesSettingsViewPermission } from '../../../core/sales/sales-invoice-permissions';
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
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly settingsApi = inject(SalesSettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly SalesPrinterType = SalesPrinterType;
  protected readonly SalesPrintBehavior = SalesPrintBehavior;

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
    return this.auth.hasPermission('Core.DeviceSettings.Edit') || this.auth.tokenHasPermission('core.device-settings.edit');
  }

  protected saveOrganization(): void {
    if (!this.hasEditPermission()) return;
    this.savingOrg.set(true);
    this.settingsApi
      .saveOrganizationSettings(this.orgForm.getRawValue() as SalesPrintSettingsForm)
      .pipe(
        finalize(() => this.savingOrg.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('salesSettings.saveError'));
          return of(undefined);
        }),
      )
      .subscribe(() => {
        if (!this.error()) {
          this.success.set(this.i18n.translate('salesSettings.orgSaved'));
        }
      });
  }

  protected saveDevice(): void {
    if (!this.hasEditPermission()) return;
    const raw = this.deviceForm.getRawValue();
    if (!raw.useDeviceOverrides) {
      this.success.set(this.i18n.translate('salesSettings.deviceOverridesDisabled'));
      return;
    }
    this.savingDevice.set(true);
    const { useDeviceOverrides: _skip, ...form } = raw;
    this.settingsApi
      .saveDeviceSettings(form as SalesPrintSettingsForm, this.branchPublicId())
      .pipe(
        finalize(() => this.savingDevice.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('salesSettings.saveError'));
          return of(undefined);
        }),
      )
      .subscribe(() => {
        if (!this.error()) {
          this.success.set(this.i18n.translate('salesSettings.deviceSaved'));
        }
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
          this.error.set(this.i18n.translate('salesSettings.loadError'));
          return of(null);
        }),
      )
      .subscribe((settings) => {
        if (!settings) return;
        this.orgForm.patchValue(settings.organization);
        this.deviceForm.patchValue({
          ...settings.device,
          useDeviceOverrides: this.deviceHasOverrides(settings.device, settings.organization),
        });
      });
  }

  private deviceHasOverrides(
    device: SalesPrintSettingsForm,
    org: SalesPrintSettingsForm,
  ): boolean {
    return (
      device.a4PrinterName.trim() !== '' ||
      device.thermalPrinterName.trim() !== '' ||
      device.printerType !== org.printerType ||
      device.printBehavior !== org.printBehavior ||
      device.invoicePrintCopies !== org.invoicePrintCopies ||
      device.deliveryInvoicePrintCopies !== org.deliveryInvoicePrintCopies
    );
  }
}
