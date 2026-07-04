import type { PagedResult } from '../models/api-response.model';
import type {
  AttendanceDeviceListItemDto,
  AttendanceImportBatchDetailDto,
  AttendanceImportBatchListItemDto,
  AttendanceImportDocumentStatus,
  AttendanceImportLineDto,
  AttendanceImportLineStatus,
  AttendanceImportSource,
  AttendanceImportSummary,
  ZktAttendanceReadMethodDto,
  ZktAttendanceReadMode,
} from '../models/attendance-import.model';
import type { AttendanceStatus } from '../models/attendance.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v === null || v === undefined ? '' : String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeBatchListItem(raw: unknown): AttendanceImportBatchListItemDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')),
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')),
    source: num(o, 'source', 'Source', 1) as AttendanceImportSource,
    status: num(o, 'status', 'Status', 1) as AttendanceImportDocumentStatus,
    fromDate: str(o, 'fromDate', 'FromDate'),
    toDate: str(o, 'toDate', 'ToDate'),
    importedAt: str(o, 'importedAt', 'ImportedAt'),
    sourceFileName: strNull(o, 'sourceFileName', 'SourceFileName'),
    summaryJson: strNull(o, 'summaryJson', 'SummaryJson'),
    devicePublicId: strNull(o, 'devicePublicId', 'DevicePublicId')
      ? normalizeGuidString(strNull(o, 'devicePublicId', 'DevicePublicId')!)
      : null,
    deviceName: strNull(o, 'deviceName', 'DeviceName'),
  };
}

function normalizeLine(raw: unknown): AttendanceImportLineDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  const empPid = strNull(o, 'employeePublicId', 'EmployeePublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')),
    deviceUserId: str(o, 'deviceUserId', 'DeviceUserId'),
    employeePublicId: empPid ? normalizeGuidString(empPid) : null,
    employeeCode: strNull(o, 'employeeCode', 'EmployeeCode'),
    employeeNameAr: strNull(o, 'employeeNameAr', 'EmployeeNameAr'),
    employeeNameEn: strNull(o, 'employeeNameEn', 'EmployeeNameEn'),
    workDate: str(o, 'workDate', 'WorkDate'),
    checkInAt: strNull(o, 'checkInAt', 'CheckInAt'),
    checkOutAt: strNull(o, 'checkOutAt', 'CheckOutAt'),
    proposedStatus: num(o, 'proposedStatus', 'ProposedStatus', 1) as AttendanceStatus,
    lineStatus: num(o, 'lineStatus', 'LineStatus', 1) as AttendanceImportLineStatus,
    overwriteOnPost: o['overwriteOnPost'] === true || o['OverwriteOnPost'] === true,
    notes: strNull(o, 'notes', 'Notes'),
  };
}

export function normalizeAttendanceImportBatchDetail(raw: unknown): AttendanceImportBatchDetailDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map(normalizeLine) : [];
  const base = normalizeBatchListItem(raw);
  return { ...base, lines };
}

export function normalizePagedImportBatches(raw: unknown): PagedResult<AttendanceImportBatchListItemDto> {
  const o = (raw ?? {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeBatchListItem) : [];
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize: num(o, 'pageSize', 'PageSize', 10),
    totalCount: num(o, 'totalCount', 'TotalCount', items.length),
    totalPages: num(o, 'totalPages', 'TotalPages', 1),
  };
}

export function normalizeAttendanceDevice(raw: unknown): AttendanceDeviceListItemDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')),
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')),
    name: str(o, 'name', 'Name'),
    ipAddress: str(o, 'ipAddress', 'IpAddress'),
    port: num(o, 'port', 'Port', 4370),
    commKey: num(o, 'commKey', 'CommKey', 0),
    isActive: o['isActive'] === true || o['IsActive'] === true,
    lastSyncAt: strNull(o, 'lastSyncAt', 'LastSyncAt'),
    lastError: strNull(o, 'lastError', 'LastError'),
  };
}

export function normalizePagedDevices(raw: unknown): PagedResult<AttendanceDeviceListItemDto> {
  const o = (raw ?? {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeAttendanceDevice) : [];
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize: num(o, 'pageSize', 'PageSize', 10),
    totalCount: num(o, 'totalCount', 'TotalCount', items.length),
    totalPages: num(o, 'totalPages', 'TotalPages', 1),
  };
}

export function parseImportSummary(json: string | null): AttendanceImportSummary | null {
  if (!json?.trim()) {
    return null;
  }
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    return {
      matched: Number(o['matched'] ?? o['Matched'] ?? 0),
      unknown: Number(o['unknown'] ?? o['Unknown'] ?? 0),
      conflict: Number(o['conflict'] ?? o['Conflict'] ?? 0),
      skipped: Number(o['skipped'] ?? o['Skipped'] ?? 0),
      totalLines: Number(o['totalLines'] ?? o['TotalLines'] ?? 0),
    };
  } catch {
    return null;
  }
}

export function extractCreatedGuid(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw);
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const v = o['publicId'] ?? o['PublicId'] ?? o['value'] ?? o['Value'];
    if (typeof v === 'string' && v.trim()) {
      return normalizeGuidString(v);
    }
  }
  return null;
}

function normalizeReadMode(raw: string): ZktAttendanceReadMode {
  const m = raw.trim().toLowerCase();
  if (m === 'buffered' || m === 'buffer') {
    return 'buffered';
  }
  if (m === 'direct') {
    return 'direct';
  }
  return 'auto';
}

export function normalizeZktReadMethods(raw: unknown): ZktAttendanceReadMethodDto[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? (((raw as { items?: unknown; Items?: unknown }).items ??
          (raw as { Items?: unknown }).Items) as unknown[])
      : null;
  if (!Array.isArray(list)) {
    return [];
  }

  return list.map((item) => {
    const o = (item ?? {}) as Record<string, unknown>;
    const succeededRaw = o['succeeded'] ?? o['Succeeded'];
    return {
      mode: normalizeReadMode(str(o, 'mode', 'Mode') || 'auto'),
      succeeded: succeededRaw === true || succeededRaw === 'true',
      totalPunches: num(o, 'totalPunches', 'TotalPunches', 0),
      punchesInRange: num(o, 'punchesInRange', 'PunchesInRange', 0),
      minDate: strNull(o, 'minDate', 'MinDate'),
      maxDate: strNull(o, 'maxDate', 'MaxDate'),
      error: strNull(o, 'error', 'Error'),
    };
  });
}
