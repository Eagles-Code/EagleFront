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
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { TimesheetEntrySaveService } from '../../../core/projects/timesheet-entry-save.service';
import { TimesheetTimerService } from '../../../core/projects/timesheet-timer.service';
import { ToastService } from '../../../core/ui/toast.service';
import { resolveMyTimesheetError } from '../project.util';

@Component({
  selector: 'app-timesheet-timer-float',
  imports: [TranslatePipe, RouterLink],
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
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);

  protected readonly saving = signal(false);
  protected readonly panelOpen = signal(false);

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

  protected stopAndSave(): void {
    const active = this.timer.active();
    if (!active || this.saving()) {
      return;
    }
    const hours = this.timer.stop();
    if (hours <= 0) {
      return;
    }

    this.saving.set(true);
    const today = this.formatLocalDate(new Date());
    this.saveApi
      .saveHours({
        projectPublicId: active.projectPublicId,
        taskPublicId: active.taskPublicId,
        employeePublicId: active.employeePublicId,
        workDate: today,
        hours,
        additive: true,
        autoSubmit: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.panelOpen.set(false);
          this.toast.show(
            this.i18n.translate('myTimesheet.timerSaved'),
            this.i18n.translate('myTimesheet.timerSubmitted'),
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

  protected cancelTimer(): void {
    this.timer.cancel();
    this.panelOpen.set(false);
  }

  private formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
