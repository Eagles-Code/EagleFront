/** AttendanceStatus: Present=1, Absent=2, Late=3, Excused=4, Remote=5, Holiday=6 */
export type AttendanceStatus = 1 | 2 | 3 | 4 | 5 | 6;

export const ATTENDANCE_PRESENT: AttendanceStatus = 1;
export const ATTENDANCE_ABSENT: AttendanceStatus = 2;
export const ATTENDANCE_LATE: AttendanceStatus = 3;
export const ATTENDANCE_EXCUSED: AttendanceStatus = 4;
export const ATTENDANCE_REMOTE: AttendanceStatus = 5;
export const ATTENDANCE_HOLIDAY: AttendanceStatus = 6;

/** `GET /api/hr/attendance-records` row */
export interface AttendanceListItemDto {
  publicId: string;
  employeePublicId: string;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: AttendanceStatus;
  overtimeHours: number | null;
  notes: string | null;
  employeeCode?: string | null;
  firstNameAr?: string | null;
  firstNameEn?: string | null;
  lastNameAr?: string | null;
  lastNameEn?: string | null;
  jobTitlePublicId?: string | null;
  departmentPublicId?: string | null;
  branchPublicId?: string | null;
}

/** `GET /api/hr/attendance-records/{publicId}` */
export interface AttendanceDetailDto {
  publicId: string;
  employeePublicId: string;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: AttendanceStatus;
  overtimeHours: number | null;
  notes: string | null;
}

export interface AttendanceRecordsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  sortBy?: string | null;
  descending?: boolean;
}

export interface AttendanceCreatePayload {
  employeePublicId: string;
  workDate: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  status?: AttendanceStatus;
  overtimeHours?: number | null;
  notes?: string | null;
}

export interface AttendanceUpdatePayload {
  employeePublicId: string;
  workDate: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  status?: AttendanceStatus;
  overtimeHours?: number | null;
  notes?: string | null;
}
