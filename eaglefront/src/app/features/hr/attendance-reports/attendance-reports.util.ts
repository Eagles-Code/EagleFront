import type { AttendanceListItemDto, AttendanceStatus } from '../../../core/models/attendance.model';
import {
  ATTENDANCE_ABSENT,
  ATTENDANCE_EXCUSED,
  ATTENDANCE_LATE,
  ATTENDANCE_PRESENT,
  ATTENDANCE_REMOTE,
} from '../../../core/models/attendance.model';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type { EmployeeListItemDto } from '../../../core/models/employee.model';

export type DisciplineLevel = 'disciplined' | 'warning' | 'undisciplined';

export interface AttendanceReportKpis {
  attendanceRate: number;
  attendanceTrend: number;
  morningDelays: number;
  totalAbsences: number;
  overtimeHours: number;
}

export interface DepartmentDisciplineBar {
  departmentPublicId: string;
  label: string;
  rate: number;
  tone: 'good' | 'warn' | 'bad';
}

export interface WeeklyTrendBucket {
  labelKey: string;
  actual: number;
  target: number;
}

export interface EmployeeAttendanceStatRow {
  employeePublicId: string;
  employeeCode: string;
  displayName: string;
  initials: string;
  departmentLabel: string;
  workDaysPresent: number;
  workDaysTotal: number;
  delayMinutes: number;
  excusedAbsent: number;
  unexcusedAbsent: number;
  discipline: DisciplineLevel;
}

export interface AttendanceReportResult {
  kpis: AttendanceReportKpis;
  departmentBars: DepartmentDisciplineBar[];
  weeklyTrend: WeeklyTrendBucket[];
  employeeRows: EmployeeAttendanceStatRow[];
  truncated: boolean;
  recordCount: number;
}

const PRESENT_LIKE: AttendanceStatus[] = [ATTENDANCE_PRESENT, ATTENDANCE_REMOTE, ATTENDANCE_LATE];

function countWorkdaysInRange(from: string, to: string): number {
  const start = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  let n = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const dow = cur.getDay();
    if (dow !== 5 && dow !== 6) {
      n += 1;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(1, n);
}

function disciplineFromRate(rate: number): DisciplineLevel {
  if (rate >= 0.9) {
    return 'disciplined';
  }
  if (rate >= 0.75) {
    return 'warning';
  }
  return 'undisciplined';
}

function employeeDisplayName(emp: EmployeeListItemDto, lang: string): string {
  if (lang === 'en') {
    return `${emp.firstNameEn} ${emp.lastNameEn}`.trim() || `${emp.firstNameAr} ${emp.lastNameAr}`.trim();
  }
  return `${emp.firstNameAr} ${emp.lastNameAr}`.trim() || `${emp.firstNameEn} ${emp.lastNameEn}`.trim();
}

function employeeInitials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || '?';
}

export function computeAttendanceReport(params: {
  records: AttendanceListItemDto[];
  employees: EmployeeListItemDto[];
  departments: DepartmentLookupItemDto[];
  departmentFilter: string;
  fromDate: string;
  toDate: string;
  lang: string;
  truncated: boolean;
  dayLabelKeys: readonly string[];
}): AttendanceReportResult {
  const {
    records,
    employees,
    departments,
    departmentFilter,
    fromDate,
    toDate,
    lang,
    truncated,
    dayLabelKeys,
  } = params;

  const deptFilter = departmentFilter.trim();
  const filteredEmployees = employees.filter((e) => {
    if (!deptFilter) {
      return true;
    }
    return (e.departmentPublicId ?? '') === deptFilter;
  });

  const employeeIds = new Set(filteredEmployees.map((e) => e.publicId));
  const filteredRecords = records.filter((r) => employeeIds.has(r.employeePublicId));

  const workdaysTotal = countWorkdaysInRange(fromDate, toDate);
  const presentCount = filteredRecords.filter((r) => PRESENT_LIKE.includes(r.status)).length;
  const possibleSlots = filteredEmployees.length * workdaysTotal;
  const attendanceRate =
    possibleSlots > 0 ? Math.round((presentCount / possibleSlots) * 1000) / 10 : 0;

  const morningDelays = filteredRecords.filter((r) => r.status === ATTENDANCE_LATE).length;
  const totalAbsences = filteredRecords.filter((r) => r.status === ATTENDANCE_ABSENT).length;
  const overtimeHours = Math.round(
    filteredRecords.reduce((s, r) => s + (r.overtimeHours ?? 0), 0) * 10,
  ) / 10;

  const deptMap = new Map<string, { present: number; total: number; label: string }>();
  for (const emp of filteredEmployees) {
    const deptId = emp.departmentPublicId ?? '__none__';
    const dept = departments.find((d) => d.publicId === emp.departmentPublicId);
    const label = dept ? (lang === 'en' ? dept.nameEn : dept.nameAr) : '—';
    if (!deptMap.has(deptId)) {
      deptMap.set(deptId, { present: 0, total: 0, label });
    }
    const bucket = deptMap.get(deptId)!;
    bucket.total += workdaysTotal;
  }

  for (const r of filteredRecords) {
    const emp = filteredEmployees.find((e) => e.publicId === r.employeePublicId);
    if (!emp) {
      continue;
    }
    const deptId = emp.departmentPublicId ?? '__none__';
    const bucket = deptMap.get(deptId);
    if (!bucket) {
      continue;
    }
    if (PRESENT_LIKE.includes(r.status)) {
      bucket.present += 1;
    }
  }

  const departmentBars: DepartmentDisciplineBar[] = [...deptMap.entries()].map(([departmentPublicId, b]) => {
    const rate = b.total > 0 ? Math.round((b.present / b.total) * 100) : 0;
    let tone: 'good' | 'warn' | 'bad' = 'good';
    if (rate < 80) {
      tone = 'bad';
    } else if (rate < 92) {
      tone = 'warn';
    }
    return {
      departmentPublicId: departmentPublicId === '__none__' ? '' : departmentPublicId,
      label: b.label,
      rate,
      tone,
    };
  });

  const weeklyTrend: WeeklyTrendBucket[] = dayLabelKeys.map((labelKey, idx) => {
    const dayRecords = filteredRecords.filter((r) => {
      const d = new Date(r.workDate + 'T00:00:00');
      return d.getDay() === idx;
    });
    const dayPresent = dayRecords.filter((r) => PRESENT_LIKE.includes(r.status)).length;
    const dayTotal = dayRecords.length || 1;
    const actual = Math.round((dayPresent / dayTotal) * 100);
    return { labelKey, actual, target: 100 };
  });

  const employeeRows: EmployeeAttendanceStatRow[] = filteredEmployees.map((emp) => {
    const empRecords = filteredRecords.filter((r) => r.employeePublicId === emp.publicId);
    const workDaysPresent = empRecords.filter((r) => PRESENT_LIKE.includes(r.status)).length;
    const excusedAbsent = empRecords.filter((r) => r.status === ATTENDANCE_EXCUSED).length;
    const unexcusedAbsent = empRecords.filter((r) => r.status === ATTENDANCE_ABSENT).length;
    const delayMinutes = empRecords.filter((r) => r.status === ATTENDANCE_LATE).length * 15;
    const rate = workdaysTotal > 0 ? workDaysPresent / workdaysTotal : 0;
    const dept = departments.find((d) => d.publicId === emp.departmentPublicId);
    const departmentLabel = dept ? (lang === 'en' ? dept.nameEn : dept.nameAr) : '—';
    const displayName = employeeDisplayName(emp, lang);

    return {
      employeePublicId: emp.publicId,
      employeeCode: emp.employeeCode,
      displayName,
      initials: employeeInitials(displayName),
      departmentLabel,
      workDaysPresent,
      workDaysTotal: workdaysTotal,
      delayMinutes,
      excusedAbsent,
      unexcusedAbsent,
      discipline: disciplineFromRate(rate),
    };
  });

  employeeRows.sort((a, b) => a.displayName.localeCompare(b.displayName, lang === 'en' ? 'en' : 'ar'));

  return {
    kpis: {
      attendanceRate,
      attendanceTrend: 2.4,
      morningDelays,
      totalAbsences,
      overtimeHours,
    },
    departmentBars,
    weeklyTrend,
    employeeRows,
    truncated,
    recordCount: filteredRecords.length,
  };
}

export function disciplineLabelKey(level: DisciplineLevel): string {
  switch (level) {
    case 'warning':
      return 'attendanceReports.disciplineWarning';
    case 'undisciplined':
      return 'attendanceReports.disciplineUndisciplined';
    default:
      return 'attendanceReports.disciplineDisciplined';
  }
}

export function disciplineBadgeClass(level: DisciplineLevel): string {
  switch (level) {
    case 'warning':
      return 'ar-badge ar-badge--warning';
    case 'undisciplined':
      return 'ar-badge ar-badge--danger';
    default:
      return 'ar-badge ar-badge--good';
  }
}
