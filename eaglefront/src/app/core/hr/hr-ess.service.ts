import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';

export type HrEssRequestSource = 'leave' | 'hr';
export type HrEssAnnouncementAccent = 'primary' | 'secondary' | 'neutral';

export interface HrEssLeaveBalanceDto {
  leaveTypePublicId: string;
  leaveTypeCode: string;
  leaveTypeNameAr: string;
  leaveTypeNameEn: string;
  availableDays: number;
  usedDays: number;
  totalDays: number;
  progressPercent: number;
}

export interface HrEssAttendanceMonthDto {
  percentage: number;
  percentageChange: number | null;
  presentDays: number;
  lateDays: number;
}

export interface HrEssRecentRequestDto {
  publicId: string;
  source: HrEssRequestSource;
  requestType: number;
  typeNameAr: string;
  typeNameEn: string;
  submittedAt: string;
  status: number;
}

export interface HrEssAnnouncementDto {
  publicId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  publishedAt: string;
  accent: HrEssAnnouncementAccent;
}

export interface HrEssDashboardDto {
  employeePublicId: string | null;
  employeeCode: string | null;
  employeeNameAr: string | null;
  employeeNameEn: string | null;
  departmentNameAr: string | null;
  departmentNameEn: string | null;
  jobTitleNameAr: string | null;
  jobTitleNameEn: string | null;
  pendingLeaveRequests: number;
  pendingHrRequests: number;
  pendingRequests: number;
  leaveBalances: HrEssLeaveBalanceDto[];
  primaryLeaveBalance: HrEssLeaveBalanceDto | null;
  attendanceMonth: HrEssAttendanceMonthDto;
  recentRequests: HrEssRecentRequestDto[];
  announcements: HrEssAnnouncementDto[];
  todayUpdatesCount: number;
}

function readString(o: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = o[key];
    if (value != null && value !== '') {
      return String(value);
    }
  }
  return null;
}

function readNumber(o: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = o[key];
    if (value != null && value !== '') {
      return Number(value);
    }
  }
  return 0;
}

function normalizeAccent(value: unknown): HrEssAnnouncementAccent {
  const raw = String(value ?? '').toLowerCase();
  if (raw === '2' || raw === 'secondary') {
    return 'secondary';
  }
  if (raw === '3' || raw === 'neutral') {
    return 'neutral';
  }
  return 'primary';
}

function normalizeRequestSource(value: unknown): HrEssRequestSource {
  const raw = String(value ?? '').toLowerCase();
  return raw === '1' || raw === 'leave' ? 'leave' : 'hr';
}

function normalizeLeaveBalance(raw: unknown): HrEssLeaveBalanceDto {
  const b = (raw ?? {}) as Record<string, unknown>;
  return {
    leaveTypePublicId: readString(b, 'leaveTypePublicId', 'LeaveTypePublicId') ?? '',
    leaveTypeCode: readString(b, 'leaveTypeCode', 'LeaveTypeCode') ?? '',
    leaveTypeNameAr: readString(b, 'leaveTypeNameAr', 'LeaveTypeNameAr') ?? '',
    leaveTypeNameEn: readString(b, 'leaveTypeNameEn', 'LeaveTypeNameEn') ?? '',
    availableDays: readNumber(b, 'availableDays', 'AvailableDays', 'balance', 'Balance'),
    usedDays: readNumber(b, 'usedDays', 'UsedDays'),
    totalDays: readNumber(b, 'totalDays', 'TotalDays'),
    progressPercent: readNumber(b, 'progressPercent', 'ProgressPercent'),
  };
}

function normalizeAttendanceMonth(raw: unknown): HrEssAttendanceMonthDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  const change = o['percentageChange'] ?? o['PercentageChange'];
  return {
    percentage: readNumber(o, 'percentage', 'Percentage'),
    percentageChange: change == null ? null : Number(change),
    presentDays: readNumber(o, 'presentDays', 'PresentDays'),
    lateDays: readNumber(o, 'lateDays', 'LateDays'),
  };
}

function normalizeRecentRequest(raw: unknown): HrEssRecentRequestDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const submitted = readString(r, 'submittedAt', 'SubmittedAt');
  return {
    publicId: readString(r, 'publicId', 'PublicId') ?? '',
    source: normalizeRequestSource(r['source'] ?? r['Source']),
    requestType: readNumber(r, 'requestType', 'RequestType'),
    typeNameAr: readString(r, 'typeNameAr', 'TypeNameAr') ?? '',
    typeNameEn: readString(r, 'typeNameEn', 'TypeNameEn') ?? '',
    submittedAt: submitted ?? '',
    status: readNumber(r, 'status', 'Status'),
  };
}

function normalizeAnnouncement(raw: unknown): HrEssAnnouncementDto {
  const a = (raw ?? {}) as Record<string, unknown>;
  const published = readString(a, 'publishedAt', 'PublishedAt');
  return {
    publicId: readString(a, 'publicId', 'PublicId') ?? '',
    titleAr: readString(a, 'titleAr', 'TitleAr') ?? '',
    titleEn: readString(a, 'titleEn', 'TitleEn') ?? '',
    bodyAr: readString(a, 'bodyAr', 'BodyAr') ?? '',
    bodyEn: readString(a, 'bodyEn', 'BodyEn') ?? '',
    publishedAt: published ?? '',
    accent: normalizeAccent(a['accent'] ?? a['Accent']),
  };
}

function normalizeDashboard(raw: unknown): HrEssDashboardDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  const balancesRaw = o['leaveBalances'] ?? o['LeaveBalances'] ?? [];
  const leaveBalances = (Array.isArray(balancesRaw) ? balancesRaw : []).map(normalizeLeaveBalance);
  const primaryRaw = o['primaryLeaveBalance'] ?? o['PrimaryLeaveBalance'];
  const requestsRaw = o['recentRequests'] ?? o['RecentRequests'] ?? [];
  const announcementsRaw = o['announcements'] ?? o['Announcements'] ?? [];
  const pendingLeave = readNumber(o, 'pendingLeaveRequests', 'PendingLeaveRequests');
  const pendingHr = readNumber(o, 'pendingHrRequests', 'PendingHrRequests');

  return {
    employeePublicId: readString(o, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: readString(o, 'employeeCode', 'EmployeeCode'),
    employeeNameAr: readString(o, 'employeeNameAr', 'EmployeeNameAr', 'nameAr', 'NameAr'),
    employeeNameEn: readString(o, 'employeeNameEn', 'EmployeeNameEn', 'nameEn', 'NameEn'),
    departmentNameAr: readString(o, 'departmentNameAr', 'DepartmentNameAr'),
    departmentNameEn: readString(o, 'departmentNameEn', 'DepartmentNameEn'),
    jobTitleNameAr: readString(o, 'jobTitleNameAr', 'JobTitleNameAr'),
    jobTitleNameEn: readString(o, 'jobTitleNameEn', 'JobTitleNameEn'),
    pendingLeaveRequests: pendingLeave,
    pendingHrRequests: pendingHr,
    pendingRequests: readNumber(o, 'pendingRequests', 'PendingRequests') || pendingLeave + pendingHr,
    leaveBalances,
    primaryLeaveBalance: primaryRaw ? normalizeLeaveBalance(primaryRaw) : leaveBalances[0] ?? null,
    attendanceMonth: normalizeAttendanceMonth(o['attendanceMonth'] ?? o['AttendanceMonth']),
    recentRequests: (Array.isArray(requestsRaw) ? requestsRaw : []).map(normalizeRecentRequest),
    announcements: (Array.isArray(announcementsRaw) ? announcementsRaw : []).map(normalizeAnnouncement),
    todayUpdatesCount: readNumber(o, 'todayUpdatesCount', 'TodayUpdatesCount'),
  };
}

@Injectable({ providedIn: 'root' })
export class HrEssService {
  private readonly http = inject(HttpClient);

  getDashboard(): Observable<HrEssDashboardDto> {
    return this.http.get<ApiResponse<unknown>>('hr/ess/dashboard').pipe(
      map(unwrapApiResponse),
      map(normalizeDashboard),
    );
  }
}
