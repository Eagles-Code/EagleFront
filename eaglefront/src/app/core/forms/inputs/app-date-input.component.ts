import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { Overlay, OverlayModule, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { DisplayFormatService } from '../../format/display-format.service';
import { I18nService } from '../../i18n/i18n.service';
import { isoDateToParts } from '../../format/display-format.util';
import {
  addMonths,
  buildMonthGrid,
  monthTitle,
  todayIsoDate,
  weekdayLabels,
  type CalendarDayCell,
} from './calendar.util';

@Component({
  selector: 'app-date-calendar-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app-date-calendar" role="dialog" aria-label="Calendar">
      <div class="app-date-calendar__header">
        <button type="button" class="app-date-calendar__nav" (click)="prevMonth()">
          <span class="material-symbols-outlined" translate="no">chevron_left</span>
        </button>
        <span class="app-date-calendar__title">{{ title() }}</span>
        <button type="button" class="app-date-calendar__nav" (click)="nextMonth()">
          <span class="material-symbols-outlined" translate="no">chevron_right</span>
        </button>
      </div>
      <div class="app-date-calendar__weekdays">
        @for (label of weekdays(); track label) {
          <span>{{ label }}</span>
        }
      </div>
      <div class="app-date-calendar__grid">
        @for (cell of cells(); track cell.iso) {
          <button
            type="button"
            class="app-date-calendar__day"
            [class.app-date-calendar__day--muted]="!cell.inMonth"
            [class.app-date-calendar__day--today]="cell.isToday"
            [class.app-date-calendar__day--selected]="cell.isSelected"
            [disabled]="cell.disabled"
            (click)="pick(cell)"
          >
            {{ cell.day }}
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './app-date-calendar-panel.component.scss',
})
export class AppDateCalendarPanelComponent {
  readonly selectedIso = input<string | null>(null);
  readonly minIso = input<string | null>(null);
  readonly maxIso = input<string | null>(null);
  readonly onPick = input<(iso: string) => void>(() => undefined);

  private readonly displayFormat = inject(DisplayFormatService);
  private readonly i18n = inject(I18nService);

  protected readonly viewYear = signal(new Date().getFullYear());
  protected readonly viewMonth = signal(new Date().getMonth() + 1);

  protected readonly title = signal('');
  protected readonly weekdays = signal<string[]>([]);
  protected readonly cells = signal<CalendarDayCell[]>([]);

  constructor() {
    effect(() => {
      this.syncViewFromSelected(this.selectedIso());
      this.rebuild();
    });
  }

  protected prevMonth(): void {
    const next = addMonths(this.viewYear(), this.viewMonth(), -1);
    this.viewYear.set(next.year);
    this.viewMonth.set(next.month);
    this.rebuild();
  }

  protected nextMonth(): void {
    const next = addMonths(this.viewYear(), this.viewMonth(), 1);
    this.viewYear.set(next.year);
    this.viewMonth.set(next.month);
    this.rebuild();
  }

  protected pick(cell: CalendarDayCell): void {
    if (cell.disabled) {
      return;
    }
    this.onPick()(cell.iso);
  }

  private syncViewFromSelected(iso: string | null | undefined): void {
    const parts = isoDateToParts(iso ?? '');
    if (parts) {
      this.viewYear.set(parts.y);
      this.viewMonth.set(parts.m);
      return;
    }
    const now = new Date();
    this.viewYear.set(now.getFullYear());
    this.viewMonth.set(now.getMonth() + 1);
  }

  private rebuild(): void {
    const lang = this.i18n.lang();
    this.title.set(monthTitle(this.viewYear(), this.viewMonth(), lang));
    this.weekdays.set(weekdayLabels(lang, this.displayFormat.weekStartsOn()));
    this.cells.set(
      buildMonthGrid(
        this.viewYear(),
        this.viewMonth(),
        this.displayFormat.weekStartsOn(),
        this.selectedIso(),
        this.minIso(),
        this.maxIso(),
        todayIsoDate(),
      ),
    );
  }
}

@Component({
  selector: 'app-date-input',
  standalone: true,
  imports: [FormsModule, OverlayModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AppDateInputComponent),
      multi: true,
    },
  ],
  template: `
    <div class="app-date-input" [class.app-date-input--compact]="compact()">
      <input
        #inputEl
        type="text"
        class="app-input"
        [class.app-input--compact]="compact()"
        [placeholder]="placeholder()"
        [disabled]="disabled()"
        [readOnly]="true"
        [value]="displayText()"
        (click)="openCalendar()"
        (keydown.enter)="openCalendar(); $event.preventDefault()"
      />
      <button
        type="button"
        class="app-date-input__trigger"
        [disabled]="disabled()"
        (click)="openCalendar()"
        [attr.aria-label]="placeholder()"
      >
        <span class="material-symbols-outlined" translate="no">calendar_today</span>
      </button>
    </div>
  `,
  styleUrl: './app-date-input.component.scss',
})
export class AppDateInputComponent implements ControlValueAccessor {
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  readonly compact = input(false);
  readonly placeholder = input('');

  private readonly displayFormat = inject(DisplayFormatService);
  private readonly overlay = inject(Overlay);
  private readonly inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  protected readonly displayText = signal('');
  protected disabled = signal(false);

  private valueIso = '';
  private overlayRef: OverlayRef | null = null;
  private onChange: (v: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.valueIso = (value ?? '').trim().slice(0, 10);
    this.displayText.set(
      this.valueIso ? this.displayFormat.formatDate(this.valueIso) : '',
    );
  }

  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected openCalendar(): void {
    if (this.disabled()) {
      return;
    }
    this.closeCalendar();
    const el = this.inputEl()?.nativeElement;
    if (!el) {
      return;
    }

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(el)
      .withPositions([
        { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
        { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
      ]);

    this.overlayRef = this.overlay.create({
      positionStrategy,
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      hasBackdrop: true,
      backdropClass: 'app-date-overlay-backdrop',
    });

    const portal = new ComponentPortal(AppDateCalendarPanelComponent);
    const ref = this.overlayRef.attach(portal);
    ref.setInput('selectedIso', this.valueIso || null);
    ref.setInput('minIso', this.min());
    ref.setInput('maxIso', this.max());
    ref.setInput('onPick', (iso: string) => {
      this.valueIso = iso;
      this.displayText.set(this.displayFormat.formatDate(iso));
      this.onChange(iso);
      this.onTouched();
      this.closeCalendar();
    });

    this.overlayRef.backdropClick().subscribe(() => {
      this.onTouched();
      this.closeCalendar();
    });
  }

  private closeCalendar(): void {
    this.overlayRef?.dispose();
    this.overlayRef = null;
  }
}
