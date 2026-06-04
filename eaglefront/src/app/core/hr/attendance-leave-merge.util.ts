import { normalizeDateOnlyField } from './attendance-dto-normalize';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  ATTENDANCE_ABSENT,
  ATTENDANCE_EXCUSED,
  type AttendanceListItemDto,
} from '../models/attendance.model';
import {
  LEAVE_REQUEST_APPROVED,
  type LeaveRequestListItemDto,
} from '../models/leave-request.model';

/** Synthetic rows are client-only until the API creates real attendance records. */
export const SYNTHETIC_LEAVE_ATTENDANCE_ID_PREFIX = 'leave-sync:';

export function isSyntheticLeaveAttendanceRecord(publicId: string): boolean {
  return publicId.startsWith(SYNTHETIC_LEAVE_ATTENDANCE_ID_PREFIX);
}

function attendanceRecordKey(employeePublicId: string, workDate: string): string {
  const emp = (normalizeGuidString(employeePublicId) || employeePublicId).trim().toLowerCase();
  const day = normalizeDateOnlyField(workDate);
  return `${emp}|${day}`;
}

function parseDateOnly(value: string): Date | null {
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Inclusive calendar dates between bounds, clipped to filter range. */
export function datesInLeaveRange(
  leaveFrom: string,
  leaveTo: string,
  clipFrom: string,
  clipTo: string,
): string[] {
  const start = parseDateOnly(leaveFrom);
  const end = parseDateOnly(leaveTo);
  const clipStart = parseDateOnly(clipFrom);
  const clipEnd = parseDateOnly(clipTo);
  if (!start || !end || !clipStart || !clipEnd || end < start) {
    return [];
  }
  const from = start > clipStart ? start : clipStart;
  const to = end < clipEnd ? end : clipEnd;
  if (to < from) {
    return [];
  }
  const out: string[] = [];
  const cur = new Date(from);
  while (cur <= to) {
    out.push(formatDateOnly(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

function splitEmployeeName(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { first: '', last: '' };
  }
  if (parts.length === 1) {
    return { first: parts[0], last: '' };
  }
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

function syntheticLeaveRecord(
  leave: LeaveRequestListItemDto,
  workDate: string,
  notes: string,
): AttendanceListItemDto {
  const ar = splitEmployeeName(leave.employeeNameAr);
  const en = splitEmployeeName(leave.employeeNameEn);
  return {
    publicId: `${SYNTHETIC_LEAVE_ATTENDANCE_ID_PREFIX}${leave.publicId}:${workDate}`,
    employeePublicId: leave.employeePublicId,
    workDate,
    checkInAt: null,
    checkOutAt: null,
    status: ATTENDANCE_EXCUSED,
    overtimeHours: null,
    notes,
    employeeCode: leave.employeeCode,
    firstNameAr: ar.first || leave.employeeNameAr,
    lastNameAr: ar.last,
    firstNameEn: en.first || leave.employeeNameEn,
    lastNameEn: en.last,
    departmentPublicId: leave.departmentPublicId,
  };
}

/**
 * Merges approved leave requests into attendance rows for display and reports.
 * Missing days become excused absence; existing "absent" rows on leave days become excused.
 */
export function mergeApprovedLeaveIntoAttendanceRecords(
  records: AttendanceListItemDto[],
  approvedLeaves: LeaveRequestListItemDto[],
  options: {
    rangeFrom: string;
    rangeTo: string;
    noteForLeave: (leave: LeaveRequestListItemDto) => string;
  },
): AttendanceListItemDto[] {
  const merged = records.map((r) => ({
    ...r,
    workDate: normalizeDateOnlyField(r.workDate),
  }));
  const indexByKey = new Map<string, number>();
  for (let i = 0; i < merged.length; i += 1) {
    indexByKey.set(attendanceRecordKey(merged[i].employeePublicId, merged[i].workDate), i);
  }

  const approved = approvedLeaves.filter((l) => l.status === LEAVE_REQUEST_APPROVED);

  for (const leave of approved) {
    const note = options.noteForLeave(leave);
    const dates = datesInLeaveRange(leave.fromDate, leave.toDate, options.rangeFrom, options.rangeTo);
    for (const workDate of dates) {
      const key = attendanceRecordKey(leave.employeePublicId, workDate);
      const idx = indexByKey.get(key);
      if (idx !== undefined) {
        const row = merged[idx];
        if (row.status === ATTENDANCE_ABSENT) {
          merged[idx] = {
            ...row,
            status: ATTENDANCE_EXCUSED,
            notes: row.notes?.trim() ? `${row.notes}; ${note}` : note,
          };
        }
        continue;
      }
      const synthetic = syntheticLeaveRecord(leave, workDate, note);
      indexByKey.set(key, merged.length);
      merged.push(synthetic);
    }
  }

  merged.sort((a, b) => {
    const dateCmp = b.workDate.localeCompare(a.workDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const nameA = (a.firstNameAr || a.firstNameEn || a.employeeCode || '').localeCompare(
      b.firstNameAr || b.firstNameEn || b.employeeCode || '',
    );
    return nameA;
  });

  return merged;
}

export function countSyntheticLeaveRows(records: AttendanceListItemDto[]): number {
  return records.filter((r) => isSyntheticLeaveAttendanceRecord(r.publicId)).length;
}
