import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { switchMap } from 'rxjs';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { MyTimesheetsService } from '../../../core/projects/my-timesheets.service';
import { TimesheetEntrySaveService } from '../../../core/projects/timesheet-entry-save.service';
import { formatHoursAsHhMm, roundHoursToNearestMinute } from '../../../core/projects/timesheet-hours.util';
import { TimesheetTimerService } from '../../../core/projects/timesheet-timer.service';
import { ProjectTimesheetsService } from '../../../core/projects/project-timesheets.service';
import { ToastService } from '../../../core/ui/toast.service';
import { resolveMyTimesheetError } from '../project.util';

@Component({
  selector: 'app-timesheet-timer-float',
  imports: [TranslatePipe, RouterLink, FormsModule],
  templateUrl: './timesheet-timer-float.component.html',
  styleUrl: './timesheet-timer-float.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class TimesheetTimerFloatComponent {
  protected readonly timer = inject(TimesheetTimerService);
  private readonly saveApi = inject(TimesheetEntrySaveService);
  private readonly myTimesheetsApi = inject(MyTimesheetsService);
  private readonly timesheetsApi = inject(ProjectTimesheetsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);

  protected readonly saving = signal(false);
  protected readonly panelOpen = signal(!!this.timer.pendingReview());

  protected togglePanel(): void {
    this.panelOpen.update((open) => !open);
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.panelOpen()) {
      return;
    }
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) {
      return;
    }
    this.panelOpen.set(false);
  }

  protected stopAndReview(): void {
    if (this.timer.stop()) {
      this.panelOpen.set(true);
    }
  }

  protected confirmReview(): void {
    const review = this.timer.pendingReview();
    if (!review || this.saving()) {
      return;
    }
    const hours = this.timer.reviewHours();
    if (hours <= 0) {
      this.toast.show(
        this.i18n.translate('myTimesheet.errorGeneric'),
        this.i18n.translate('myTimesheet.errorInvalidTimeRange'),
      );
      return;
    }

    this.saving.set(true);

    if (review.savedEntryPublicId && review.lastSavedHours != null) {
      const weekStart = this.startOfWorkWeekIso(review.workDate);
      this.myTimesheetsApi
        .listWeek({ weekStart })
        .pipe(
          switchMap((week) => {
            const entry = week.entries.find((e) => e.publicId === review.savedEntryPublicId);
            const currentHours = entry?.hours ?? review.lastSavedHours!;
            const nextHours = roundHoursToNearestMinute(
              Math.min(24, currentHours - review.lastSavedHours! + hours),
            );
            if (nextHours <= 0) {
              throw new Error('invalid-hours');
            }
            return this.timesheetsApi
              .update(review.projectPublicId, review.savedEntryPublicId!, {
                taskPublicId: review.taskPublicId,
                workDate: review.workDate,
                hours: nextHours,
                overtimeHours: 0,
                costRate: 0,
                billingRate: 0,
                isBillable: true,
              })
              .pipe(
                switchMap(() =>
                  this.timesheetsApi.submit(review.projectPublicId, review.savedEntryPublicId!),
                ),
              );
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: () => {
            this.saving.set(false);
            this.timer.markReviewSaved(review.savedEntryPublicId!, hours);
            this.toast.show(
              this.i18n.translate('myTimesheet.timerSavedCanEdit'),
              this.i18n.translate('myTimesheet.timerUpdate'),
            );
          },
          error: (err) => {
            this.saving.set(false);
            this.toast.show(
              this.i18n.translate('myTimesheet.errorGeneric'),
              err instanceof Error && err.message === 'invalid-hours'
                ? this.i18n.translate('myTimesheet.errorInvalidTimeRange')
                : resolveMyTimesheetError(err, this.i18n),
            );
          },
        });
      return;
    }

    this.saveApi
      .saveHours({
        projectPublicId: review.projectPublicId,
        taskPublicId: review.taskPublicId,
        employeePublicId: review.employeePublicId,
        workDate: review.workDate,
        hours,
        additive: true,
        autoSubmit: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (publicId) => {
          this.saving.set(false);
          this.timer.markReviewSaved(publicId, hours);
          this.toast.show(
            this.i18n.translate('myTimesheet.timerSavedCanEdit'),
            this.i18n.translate('myTimesheet.timerConfirmSave'),
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.toast.show(
            this.i18n.translate('myTimesheet.errorGeneric'),
            resolveMyTimesheetError(err, this.i18n),
          );
        },
      });
  }

  protected discardReview(): void {
    this.timer.clearReview();
    this.panelOpen.set(false);
  }

  protected reviewHoursLabel(): string {
    return formatHoursAsHhMm(this.timer.reviewHours(), this.i18n.lang());
  }

  protected reviewSaveLabel(): string {
    return this.i18n.translate(
      this.timer.isReviewSaved() ? 'myTimesheet.timerUpdate' : 'myTimesheet.timerConfirmSave',
    );
  }

  protected reviewDiscardLabel(): string {
    return this.i18n.translate(
      this.timer.isReviewSaved() ? 'myTimesheet.timerDone' : 'myTimesheet.timerDiscard',
    );
  }

  protected cancelTimer(): void {
    this.timer.cancel();
    this.panelOpen.set(false);
  }

  private startOfWorkWeekIso(isoDate: string): string {
    const normalized = isoDate.trim().slice(0, 10);
    const d = new Date(`${normalized}T00:00:00`);
    d.setDate(d.getDate() - d.getDay());
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
