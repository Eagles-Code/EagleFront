import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { buildEaglePermissionCode } from '../../../core/permissions/permission-catalog';
import { SystemSettingsService } from '../../../core/system-settings/system-settings.service';
import {
  BARCODE_SCANNER_MODE_OPTIONS,
  OFFLINE_QUEUE_POLICY_OPTIONS,
  PAPER_WIDTH_OPTIONS,
  POS_SETTING_KEYS,
  POS_SETTING_KEY_LIST,
  RECEIPT_TEMPLATE_OPTIONS,
  SCALE_BARCODE_PREFIX_OPTIONS,
  SCALE_VALUE_TYPE_OPTIONS,
  formatScaleBarcodePrefixesCsv,
  parseScaleBarcodePrefixesCsv,
  scaleBarcodePrefixOptionsIncluding,
} from '../../../core/system-settings/pos-settings-keys';
import {
  loadSettingsByKeys,
  parseSettingBool,
  parseSettingInt,
  parseSettingString,
  saveChangedSettings,
  type SettingsValueMap,
} from '../../../core/system-settings/system-settings-bulk.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';

@Component({
  selector: 'app-pos-settings',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './pos-settings.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './pos-settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PosSettingsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly settingsApi = inject(SystemSettingsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);

  protected readonly receiptTemplates = RECEIPT_TEMPLATE_OPTIONS;
  protected readonly paperWidths = PAPER_WIDTH_OPTIONS;
  protected readonly scannerModes = BARCODE_SCANNER_MODE_OPTIONS;
  protected readonly scaleValueTypes = SCALE_VALUE_TYPE_OPTIONS;
  protected readonly offlinePolicies = OFFLINE_QUEUE_POLICY_OPTIONS;
  protected readonly printBehaviors = [
    { value: 'direct', labelKey: 'posSettings.printDirect' },
    { value: 'preview', labelKey: 'posSettings.printPreview' },
    { value: 'none', labelKey: 'posSettings.printNone' },
  ] as const;
  protected readonly scalePrefixOptions = signal<string[]>([...SCALE_BARCODE_PREFIX_OPTIONS]);
  protected readonly selectedScalePrefixes = signal<Set<string>>(new Set());

  private initialMap: SettingsValueMap = new Map();

  protected readonly form = this.fb.nonNullable.group({
    defaultWarehousePublicId: [''],
    defaultReceiptTemplate: ['standard'],
    defaultReceiptPrinterName: [''],
    defaultReceiptPaperWidth: ['80'],
    defaultAutoPrintInvoice: [false],
    defaultInvoicePrintCopies: [1],
    defaultBarcodeScannerMode: ['keyboard'],
    defaultCashDrawerEnabled: [false],
    defaultCashDrawerCommand: ['epson-escpos'],
    defaultOfflineQueuePolicy: ['best-effort'],
    inventoryReservationTtlMinutes: [15],
    scaleBarcodeEnabled: [true],
    scaleBarcodeTotalLength: [13],
    scaleBarcodeItemCodeStart: [3],
    scaleBarcodeItemCodeLength: [5],
    scaleBarcodeValueStart: [8],
    scaleBarcodeValueLength: [5],
    scaleBarcodeValueType: ['weight'],
    scaleBarcodeDecimalPlaces: [3],
    scaleBarcodeCheckDigitEnabled: [true],
    scaleBarcodeAllowFallbackToStandard: [true],
    scaleBarcodeTrimItemCodeLeadingZeros: [true],
    scanNormalizeArabicIndicDigits: [true],
    scanStandardAllowedLengths: ['8,12,13,14'],
    scanEnforceStandardAllowedLengths: [false],
    inventoryNegativeStockAllow: [false],
    salesCreditEnforceLimit: [true],
    salesCreditLimitDefault: [0],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('posSettings.noPermission'), 'pos-settings-perm');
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
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'View'));
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission(buildEaglePermissionCode('core.settings', 'Edit'));
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    return this.i18n.lang() === 'en' ? w.nameEn || w.nameAr : w.nameAr || w.nameEn;
  }

  protected isScalePrefixSelected(prefix: string): boolean {
    return this.selectedScalePrefixes().has(prefix);
  }

  protected toggleScalePrefix(prefix: string): void {
    if (!this.hasEditPermission()) {
      return;
    }
    const next = new Set(this.selectedScalePrefixes());
    if (next.has(prefix)) {
      next.delete(prefix);
    } else {
      next.add(prefix);
    }
    this.selectedScalePrefixes.set(next);
  }

  protected cancel(): void {
    this.patchFromMap(this.initialMap);
  }

  protected save(): void {
    if (!this.hasEditPermission()) return;
    const raw = this.form.getRawValue();
    const k = POS_SETTING_KEYS;
    const boolStr = (v: boolean) => (v ? 'true' : 'false');
    const current: Record<string, string | null> = {
      [k.defaultWarehousePublicId]: raw.defaultWarehousePublicId.trim() || null,
      [k.defaultReceiptTemplate]: raw.defaultReceiptTemplate,
      [k.defaultReceiptPrinterName]: raw.defaultReceiptPrinterName.trim() || null,
      [k.defaultReceiptPaperWidth]: raw.defaultReceiptPaperWidth,
      [k.defaultAutoPrintInvoice]: boolStr(raw.defaultAutoPrintInvoice),
      [k.defaultInvoicePrintCopies]: String(raw.defaultInvoicePrintCopies),
      [k.defaultBarcodeScannerMode]: raw.defaultBarcodeScannerMode,
      [k.defaultCashDrawerEnabled]: boolStr(raw.defaultCashDrawerEnabled),
      [k.defaultCashDrawerCommand]: raw.defaultCashDrawerCommand,
      [k.defaultOfflineQueuePolicy]: raw.defaultOfflineQueuePolicy,
      [k.inventoryReservationTtlMinutes]: String(raw.inventoryReservationTtlMinutes),
      [k.scaleBarcodeEnabled]: boolStr(raw.scaleBarcodeEnabled),
      [k.scaleBarcodePrefixes]: formatScaleBarcodePrefixesCsv(this.selectedScalePrefixes()),
      [k.scaleBarcodeTotalLength]: String(raw.scaleBarcodeTotalLength),
      [k.scaleBarcodeItemCodeStart]: String(raw.scaleBarcodeItemCodeStart),
      [k.scaleBarcodeItemCodeLength]: String(raw.scaleBarcodeItemCodeLength),
      [k.scaleBarcodeValueStart]: String(raw.scaleBarcodeValueStart),
      [k.scaleBarcodeValueLength]: String(raw.scaleBarcodeValueLength),
      [k.scaleBarcodeValueType]: raw.scaleBarcodeValueType,
      [k.scaleBarcodeDecimalPlaces]: String(raw.scaleBarcodeDecimalPlaces),
      [k.scaleBarcodeCheckDigitEnabled]: boolStr(raw.scaleBarcodeCheckDigitEnabled),
      [k.scaleBarcodeAllowFallbackToStandard]: boolStr(raw.scaleBarcodeAllowFallbackToStandard),
      [k.scaleBarcodeTrimItemCodeLeadingZeros]: boolStr(raw.scaleBarcodeTrimItemCodeLeadingZeros),
      [k.scanNormalizeArabicIndicDigits]: boolStr(raw.scanNormalizeArabicIndicDigits),
      [k.scanStandardAllowedLengths]: raw.scanStandardAllowedLengths,
      [k.scanEnforceStandardAllowedLengths]: boolStr(raw.scanEnforceStandardAllowedLengths),
      [k.inventoryNegativeStockAllow]: boolStr(raw.inventoryNegativeStockAllow),
      [k.salesCreditEnforceLimit]: boolStr(raw.salesCreditEnforceLimit),
      [k.salesCreditLimitDefault]: String(raw.salesCreditLimitDefault),
    };

    this.saving.set(true);
    saveChangedSettings(this.settingsApi, this.initialMap, current)
      .pipe(
        finalize(() => this.saving.set(false)),
        catchError((err) => {
          this.error.set(err?.message ?? this.i18n.translate('posSettings.saveError'));
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (!this.error()) {
          this.toast.success(this.i18n.translate('posSettings.saved'));
          loadSettingsByKeys(this.settingsApi, POS_SETTING_KEY_LIST)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((map) => {
              this.initialMap = new Map(map);
            });
        }
      });
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    forkJoin({
      settings: loadSettingsByKeys(this.settingsApi, POS_SETTING_KEY_LIST),
      warehouses: this.warehousesApi.lookup().pipe(catchError(() => of([] as WarehouseLookupItem[]))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('posSettings.loadError'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result) return;
        this.initialMap = new Map(result.settings);
        this.warehouses.set(result.warehouses);
        this.patchFromMap(result.settings);
      });
  }

  private patchFromMap(map: SettingsValueMap): void {
    const k = POS_SETTING_KEYS;
    const selectedPrefixes = parseScaleBarcodePrefixesCsv(
      map.get(k.scaleBarcodePrefixes) ?? '20,21,22,23,24,25,26,27,28,29',
    );
    this.selectedScalePrefixes.set(selectedPrefixes);
    this.scalePrefixOptions.set(scaleBarcodePrefixOptionsIncluding(selectedPrefixes));
    this.form.patchValue({
      defaultWarehousePublicId: normalizeGuidString(map.get(k.defaultWarehousePublicId) ?? '') || '',
      defaultReceiptTemplate: parseSettingString(map.get(k.defaultReceiptTemplate), 'standard'),
      defaultReceiptPrinterName: parseSettingString(map.get(k.defaultReceiptPrinterName)),
      defaultReceiptPaperWidth: parseSettingString(map.get(k.defaultReceiptPaperWidth), '80'),
      defaultAutoPrintInvoice: parseSettingBool(map.get(k.defaultAutoPrintInvoice)),
      defaultInvoicePrintCopies: parseSettingInt(map.get(k.defaultInvoicePrintCopies), 1),
      defaultBarcodeScannerMode: parseSettingString(map.get(k.defaultBarcodeScannerMode), 'keyboard'),
      defaultCashDrawerEnabled: parseSettingBool(map.get(k.defaultCashDrawerEnabled)),
      defaultCashDrawerCommand: parseSettingString(map.get(k.defaultCashDrawerCommand), 'epson-escpos'),
      defaultOfflineQueuePolicy: parseSettingString(map.get(k.defaultOfflineQueuePolicy), 'best-effort'),
      inventoryReservationTtlMinutes: parseSettingInt(map.get(k.inventoryReservationTtlMinutes), 15),
      scaleBarcodeEnabled: parseSettingBool(map.get(k.scaleBarcodeEnabled), true),
      scaleBarcodeTotalLength: parseSettingInt(map.get(k.scaleBarcodeTotalLength), 13),
      scaleBarcodeItemCodeStart: parseSettingInt(map.get(k.scaleBarcodeItemCodeStart), 3),
      scaleBarcodeItemCodeLength: parseSettingInt(map.get(k.scaleBarcodeItemCodeLength), 5),
      scaleBarcodeValueStart: parseSettingInt(map.get(k.scaleBarcodeValueStart), 8),
      scaleBarcodeValueLength: parseSettingInt(map.get(k.scaleBarcodeValueLength), 5),
      scaleBarcodeValueType: parseSettingString(map.get(k.scaleBarcodeValueType), 'weight'),
      scaleBarcodeDecimalPlaces: parseSettingInt(map.get(k.scaleBarcodeDecimalPlaces), 3),
      scaleBarcodeCheckDigitEnabled: parseSettingBool(map.get(k.scaleBarcodeCheckDigitEnabled), true),
      scaleBarcodeAllowFallbackToStandard: parseSettingBool(map.get(k.scaleBarcodeAllowFallbackToStandard), true),
      scaleBarcodeTrimItemCodeLeadingZeros: parseSettingBool(map.get(k.scaleBarcodeTrimItemCodeLeadingZeros), true),
      scanNormalizeArabicIndicDigits: parseSettingBool(map.get(k.scanNormalizeArabicIndicDigits), true),
      scanStandardAllowedLengths: parseSettingString(map.get(k.scanStandardAllowedLengths), '8,12,13,14'),
      scanEnforceStandardAllowedLengths: parseSettingBool(map.get(k.scanEnforceStandardAllowedLengths)),
      inventoryNegativeStockAllow: parseSettingBool(map.get(k.inventoryNegativeStockAllow)),
      salesCreditEnforceLimit: parseSettingBool(map.get(k.salesCreditEnforceLimit), true),
      salesCreditLimitDefault: parseSettingInt(map.get(k.salesCreditLimitDefault), 0),
    });
  }
}
