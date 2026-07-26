import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { ProjectTimesheetApprovalStatus } from '../models/project.model';
import { MyTimesheetsService } from './my-timesheets.service';
import { ProjectTimesheetsService } from './project-timesheets.service';
import { roundHoursToNearestMinute } from './timesheet-hours.util';

export interface SaveTimesheetHoursOptions {
  projectPublicId: string;
  taskPublicId: string;
  employeePublicId: string;
  workDate: string;
  hours: number;
  /** When true, add to an existing draft instead of replacing the cell total. */
  additive?: boolean;
  /** Submit for approval immediately after save (default true). */
  autoSubmit?: boolean;
}

@Injectable({ providedIn: 'root' })
export class TimesheetEntrySaveService {
  private readonly myTimesheetsApi = inject(MyTimesheetsService);
  private readonly timesheetsApi = inject(ProjectTimesheetsService);

  saveHours(options: SaveTimesheetHoursOptions): Observable<string> {
    const {
      projectPublicId,
      taskPublicId,
      employeePublicId,
      workDate,
      hours,
      additive = false,
      autoSubmit = true,
    } = options;

    if (hours <= 0) {
      throw new Error('Hours must be greater than zero');
    }

    const roundedHours = roundHoursToNearestMinute(hours);
    if (roundedHours <= 0) {
      throw new Error('Hours must be greater than zero');
    }

    const weekStart = this.startOfWorkWeekIso(workDate);
    return this.myTimesheetsApi.listWeek({ weekStart }).pipe(
      switchMap((week) => {
        const normalizedDate = this.normalizeDate(workDate);
        const cellEntries = week.entries.filter(
          (e) =>
            e.taskPublicId === taskPublicId && this.normalizeDate(e.workDate) === normalizedDate,
        );
        const draft = cellEntries.find(
          (e) =>
            e.approvalStatus === ProjectTimesheetApprovalStatus.Draft ||
            e.approvalStatus === ProjectTimesheetApprovalStatus.Rejected,
        );
        const nextHours =
          additive && draft
            ? Math.min(24, roundHoursToNearestMinute(draft.hours + roundedHours))
            : roundedHours;

        if (draft) {
          return this.timesheetsApi
            .update(projectPublicId, draft.publicId, this.updatePayload(taskPublicId, normalizedDate, nextHours))
            .pipe(map(() => draft.publicId));
        }

        return this.timesheetsApi.create(projectPublicId, {
          taskPublicId,
          employeePublicId,
          workDate: normalizedDate,
          hours: nextHours,
          overtimeHours: 0,
          costRate: 0,
          billingRate: 0,
          isBillable: true,
        });
      }),
      switchMap((publicId) => {
        if (!autoSubmit) {
          return new Observable<string>((subscriber) => {
            subscriber.next(publicId);
            subscriber.complete();
          });
        }
        return this.timesheetsApi.submit(projectPublicId, publicId).pipe(map(() => publicId));
      }),
    );
  }

  private updatePayload(taskPublicId: string, workDate: string, hours: number) {
    return {
      taskPublicId,
      workDate,
      hours,
      overtimeHours: 0,
      costRate: 0,
      billingRate: 0,
      isBillable: true,
    };
  }

  private normalizeDate(value: string): string {
    return value?.trim().slice(0, 10) ?? '';
  }

  private startOfWorkWeekIso(isoDate: string): string {
    const d = new Date(`${this.normalizeDate(isoDate)}T00:00:00`);
    d.setDate(d.getDate() - d.getDay());
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
