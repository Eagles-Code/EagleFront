import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, switchMap } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import {
  SystemSettingsService,
  type SystemSettingLookupItem,
} from '../system-settings/system-settings.service';
import type { SalesPrintBehaviorValue, SalesPrinterTypeValue } from './sales-invoice.model';

export const SALES_ORG_PRINT_SETTING_KEYS = {
  printerType: 'Core.Sales.DefaultPrinterType',
  a4PrinterName: 'Core.Sales.DefaultA4PrinterName',
  thermalPrinterName: 'Core.Sales.DefaultThermalPrinterName',
  printBehavior: 'Core.Sales.DefaultPrintBehavior',
  invoicePrintCopies: 'Core.Sales.DefaultInvoicePrintCopies',
  deliveryInvoicePrintCopies: 'Core.Sales.DefaultDeliveryInvoicePrintCopies',
} as const;

export const SALES_DEVICE_OVERRIDE_ENABLED_KEY = 'Device.Sales.OverridesEnabled';

export const SALES_DEVICE_PRINT_SETTING_KEYS = {
  overridesEnabled: SALES_DEVICE_OVERRIDE_ENABLED_KEY,
  printerType: 'Device.Sales.PrinterType',
  a4PrinterName: 'Device.Sales.A4PrinterName',
  thermalPrinterName: 'Device.Sales.ThermalPrinterName',
  printBehavior: 'Device.Sales.PrintBehavior',
  invoicePrintCopies: 'Device.Sales.InvoicePrintCopies',
  deliveryInvoicePrintCopies: 'Device.Sales.DeliveryInvoicePrintCopies',
} as const;

export const SALES_DEVICE_PRINT_SETTING_KEY_LIST = Object.values(SALES_DEVICE_PRINT_SETTING_KEYS).filter(
  (key) => key !== SALES_DEVICE_OVERRIDE_ENABLED_KEY,
);

export interface SalesPrintSettingsForm {
  printerType: SalesPrinterTypeValue;
  a4PrinterName: string;
  thermalPrinterName: string;
  printBehavior: SalesPrintBehaviorValue;
  invoicePrintCopies: number;
  deliveryInvoicePrintCopies: number;
}

export interface SalesEffectivePrintSettings {
  organization: SalesPrintSettingsForm;
  device: SalesPrintSettingsForm;
  effective: SalesPrintSettingsForm;
  deviceOverridesEnabled: boolean;
}

export interface DeviceSettingItemInput {
  key: string;
  value: string | null;
  category?: string | null;
  dataType?: string;
}

const DEVICE_ID_STORAGE_KEY = 'eagle.deviceId';

function parseIntSetting(value: string | null | undefined, fallback: number): number {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parsePrinterType(value: string | null | undefined): SalesPrinterTypeValue {
  return value?.toLowerCase() === 'a4' ? 'a4' : 'thermal';
}

function parsePrintBehavior(value: string | null | undefined): SalesPrintBehaviorValue {
  const v = value?.toLowerCase();
  if (v === 'direct' || v === 'none') return v;
  return 'preview';
}

function formFromMap(map: Map<string, string | null>, prefix: 'org' | 'device'): SalesPrintSettingsForm {
  const keys =
    prefix === 'org' ? SALES_ORG_PRINT_SETTING_KEYS : SALES_DEVICE_PRINT_SETTING_KEYS;
  return {
    printerType: parsePrinterType(map.get(keys.printerType) ?? null),
    a4PrinterName: map.get(keys.a4PrinterName) ?? '',
    thermalPrinterName: map.get(keys.thermalPrinterName) ?? '',
    printBehavior: parsePrintBehavior(map.get(keys.printBehavior) ?? null),
    invoicePrintCopies: parseIntSetting(map.get(keys.invoicePrintCopies) ?? null, 1),
    deliveryInvoicePrintCopies: parseIntSetting(map.get(keys.deliveryInvoicePrintCopies) ?? null, 1),
  };
}

function mergeEffective(
  org: SalesPrintSettingsForm,
  device: SalesPrintSettingsForm,
  deviceOverrideKeys: ReadonlySet<string>,
  deviceOverridesEnabled: boolean,
): SalesPrintSettingsForm {
  if (!deviceOverridesEnabled) {
    return { ...org };
  }

  const deviceHas = (key: string) => deviceOverrideKeys.has(key);
  const pickString = (key: string, deviceValue: string, orgValue: string): string =>
    deviceHas(key) ? deviceValue : orgValue;
  const pickNumber = (key: string, deviceValue: number, orgValue: number): number =>
    deviceHas(key) ? deviceValue : orgValue;

  return {
    printerType: deviceHas(SALES_DEVICE_PRINT_SETTING_KEYS.printerType)
      ? device.printerType
      : org.printerType,
    a4PrinterName: pickString(
      SALES_DEVICE_PRINT_SETTING_KEYS.a4PrinterName,
      device.a4PrinterName,
      org.a4PrinterName,
    ),
    thermalPrinterName: pickString(
      SALES_DEVICE_PRINT_SETTING_KEYS.thermalPrinterName,
      device.thermalPrinterName,
      org.thermalPrinterName,
    ),
    printBehavior: deviceHas(SALES_DEVICE_PRINT_SETTING_KEYS.printBehavior)
      ? device.printBehavior
      : org.printBehavior,
    invoicePrintCopies: pickNumber(
      SALES_DEVICE_PRINT_SETTING_KEYS.invoicePrintCopies,
      device.invoicePrintCopies,
      org.invoicePrintCopies,
    ),
    deliveryInvoicePrintCopies: pickNumber(
      SALES_DEVICE_PRINT_SETTING_KEYS.deliveryInvoicePrintCopies,
      device.deliveryInvoicePrintCopies,
      org.deliveryInvoicePrintCopies,
    ),
  };
}

function parseDeviceOverridesEnabled(items: EffectiveDeviceSettingRow[]): boolean {
  const row = items.find(
    (item) =>
      item.key === SALES_DEVICE_OVERRIDE_ENABLED_KEY && item.scope.toLowerCase() === 'device',
  );
  return row?.value?.trim().toLowerCase() === 'true';
}

function deviceOnlyMap(items: EffectiveDeviceSettingRow[], keys: string[]): Map<string, string | null> {
  const map = new Map<string, string | null>();
  for (const key of keys) {
    const deviceRow = items.find((item) => item.key === key && item.scope.toLowerCase() === 'device');
    map.set(key, deviceRow?.value ?? null);
  }
  return map;
}

function deviceOverrideKeysFromEffective(items: EffectiveDeviceSettingRow[]): Set<string> {
  const keys = new Set<string>();
  for (const row of items) {
    if (row.scope.toLowerCase() === 'device' && row.key) {
      keys.add(row.key);
    }
  }
  return keys;
}

@Injectable({ providedIn: 'root' })
export class SalesSettingsService {
  private readonly http = inject(HttpClient);
  private readonly systemSettings = inject(SystemSettingsService);

  getOrCreateDeviceId(): string {
    if (typeof localStorage === 'undefined') {
      return 'browser';
    }
    let id = localStorage.getItem(DEVICE_ID_STORAGE_KEY)?.trim();
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    }
    return id;
  }

  loadEffectiveSettings(branchPublicId?: string | null): Observable<SalesEffectivePrintSettings> {
    const deviceId = this.getOrCreateDeviceId();
    return forkJoin({
      system: this.systemSettings.lookup(),
      device: this.fetchEffectiveDeviceSettings(branchPublicId, deviceId),
    }).pipe(
      map(({ system, device }) => {
        const orgMap = this.toKeyMap(system, Object.values(SALES_ORG_PRINT_SETTING_KEYS));
        const deviceMap = deviceOnlyMap(device, SALES_DEVICE_PRINT_SETTING_KEY_LIST);
        const organization = formFromMap(orgMap, 'org');
        const deviceStored = formFromMap(deviceMap, 'device');
        const deviceOverrideKeys = deviceOverrideKeysFromEffective(device);
        const deviceOverridesEnabled = parseDeviceOverridesEnabled(device);
        const deviceForm = deviceOverridesEnabled
          ? mergeEffective(organization, deviceStored, deviceOverrideKeys, true)
          : { ...organization };
        return {
          organization,
          device: deviceForm,
          effective: mergeEffective(organization, deviceStored, deviceOverrideKeys, deviceOverridesEnabled),
          deviceOverridesEnabled,
        };
      }),
    );
  }

  saveOrganizationSettings(form: SalesPrintSettingsForm): Observable<void> {
    const entries: Array<[string, string | null]> = [
      [SALES_ORG_PRINT_SETTING_KEYS.printerType, form.printerType],
      [SALES_ORG_PRINT_SETTING_KEYS.a4PrinterName, form.a4PrinterName.trim() || null],
      [SALES_ORG_PRINT_SETTING_KEYS.thermalPrinterName, form.thermalPrinterName.trim() || null],
      [SALES_ORG_PRINT_SETTING_KEYS.printBehavior, form.printBehavior],
      [SALES_ORG_PRINT_SETTING_KEYS.invoicePrintCopies, String(form.invoicePrintCopies)],
      [SALES_ORG_PRINT_SETTING_KEYS.deliveryInvoicePrintCopies, String(form.deliveryInvoicePrintCopies)],
    ];
    return this.systemSettings.lookup().pipe(
      switchMap((items) => {
        const updates = entries.map(([key, value]) => {
          const row = items.find((i) => i.key === key);
          if (!row?.publicId) {
            throw new Error(`Missing system setting: ${key}`);
          }
          return this.systemSettings.updateValue(row.publicId, key, value);
        });
        return forkJoin(updates).pipe(map(() => undefined));
      }),
    );
  }

  saveDeviceSettings(
    form: SalesPrintSettingsForm,
    branchPublicId: string | null | undefined,
    overridesEnabled: boolean,
  ): Observable<void> {
    const deviceId = this.getOrCreateDeviceId();
    const branch = branchPublicId?.trim() || null;
    const items: DeviceSettingItemInput[] = [
      {
        key: SALES_DEVICE_OVERRIDE_ENABLED_KEY,
        value: overridesEnabled ? 'true' : 'false',
        category: 'Sales',
        dataType: 'boolean',
      },
    ];

    if (overridesEnabled) {
      items.push(
        { key: SALES_DEVICE_PRINT_SETTING_KEYS.printerType, value: form.printerType, category: 'Sales' },
        {
          key: SALES_DEVICE_PRINT_SETTING_KEYS.a4PrinterName,
          value: form.a4PrinterName.trim() || null,
          category: 'Sales',
        },
        {
          key: SALES_DEVICE_PRINT_SETTING_KEYS.thermalPrinterName,
          value: form.thermalPrinterName.trim() || null,
          category: 'Sales',
        },
        { key: SALES_DEVICE_PRINT_SETTING_KEYS.printBehavior, value: form.printBehavior, category: 'Sales' },
        {
          key: SALES_DEVICE_PRINT_SETTING_KEYS.invoicePrintCopies,
          value: String(form.invoicePrintCopies),
          category: 'Sales',
          dataType: 'number',
        },
        {
          key: SALES_DEVICE_PRINT_SETTING_KEYS.deliveryInvoicePrintCopies,
          value: String(form.deliveryInvoicePrintCopies),
          category: 'Sales',
          dataType: 'number',
        },
      );
    }

    return this.http
      .put<ApiResponse<unknown>>('device-settings/device', {
        BranchPublicId: branch,
        branchPublicId: branch,
        DeviceId: deviceId,
        deviceId,
        Items: items.map((i) => ({
          Key: i.key,
          key: i.key,
          Value: i.value,
          value: i.value,
          Category: i.category ?? null,
          category: i.category ?? null,
          DataType: i.dataType ?? 'string',
          dataType: i.dataType ?? 'string',
        })),
        items,
      })
      .pipe(
        map((res) => {
          unwrapVoidApiResponse(res);
          return undefined;
        }),
      );
  }

  private fetchEffectiveDeviceSettings(
    branchPublicId: string | null | undefined,
    deviceId: string,
  ): Observable<EffectiveDeviceSettingRow[]> {
    let params = new HttpParams().set('deviceId', deviceId);
    if (branchPublicId?.trim()) {
      params = params.set('branchPublicId', branchPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>('device-settings/effective', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const items = o['items'] ?? o['Items'];
        if (!Array.isArray(items)) return [];
        return items.map((row) => {
          const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
          return {
            key: String(r['key'] ?? r['Key'] ?? ''),
            value:
              r['value'] === null || r['value'] === undefined
                ? r['Value'] === null || r['Value'] === undefined
                  ? null
                  : String(r['Value'])
                : String(r['value']),
            scope: String(r['scope'] ?? r['Scope'] ?? ''),
          };
        });
      }),
    );
  }

  private toKeyMap(items: SystemSettingLookupItem[], keys: string[]): Map<string, string | null> {
    const map = new Map<string, string | null>();
    for (const key of keys) {
      const row = items.find((i) => i.key === key);
      map.set(key, row?.value ?? null);
    }
    return map;
  }
}

interface EffectiveDeviceSettingRow {
  key: string;
  value: string | null;
  scope: string;
}
