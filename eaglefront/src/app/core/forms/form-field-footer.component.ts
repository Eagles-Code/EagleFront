import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { merge, of, startWith, switchMap } from 'rxjs';
import {
  fieldValueLength,
  getVisibleFieldErrorKey,
  shouldShowFieldError,
} from './field-error.util';
import { TranslatePipe } from '../i18n/translate.pipe';

@Component({
  selector: 'app-form-field-footer',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    @if (maxLength() != null) {
      <p
        class="app-field-hint"
        [class.app-field-hint--warn]="nearLimit()"
        aria-live="polite"
      >
        {{ length() }} / {{ maxLength() }}
      </p>
    }
    @if (visibleErrorKey(); as key) {
      @if (errorMessageKey(key); as msgKey) {
        <p class="app-field-error" role="alert">{{ msgKey | translate: errorParams(key) }}</p>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormFieldFooterComponent {
  readonly control = input.required<AbstractControl | null>();
  readonly maxLength = input<number | null>(null);
  readonly errorKeys = input<Record<string, string>>({});
  /** When true (e.g. after Save), show errors even if the field is not yet dirty. */
  readonly forceShow = input(false);

  private readonly controlChanges = toSignal(
    toObservable(this.control).pipe(
      switchMap((c) => {
        if (!c) {
          return of(null);
        }
        return merge(c.valueChanges, c.statusChanges).pipe(startWith(null));
      }),
    ),
    { initialValue: null },
  );

  protected readonly length = computed(() => {
    this.controlChanges();
    return fieldValueLength(this.control());
  });

  protected readonly nearLimit = computed(() => {
    const max = this.maxLength();
    if (max == null || max <= 0) {
      return false;
    }
    return this.length() >= Math.floor(max * 0.9);
  });

  protected readonly visibleErrorKey = computed(() => {
    this.controlChanges();
    this.forceShow();
    const c = this.control();
    if (!c?.invalid) {
      return null;
    }
    if (this.forceShow() || shouldShowFieldError(c)) {
      return getVisibleFieldErrorKey(c);
    }
    return null;
  });

  protected errorMessageKey(key: string): string | null {
    return this.errorKeys()[key] ?? null;
  }

  protected errorParams(key: string): Record<string, string | number> | undefined {
    if (key !== 'maxlength') {
      return undefined;
    }
    const err = this.control()?.errors?.['maxlength'];
    const max =
      err && typeof err === 'object' && 'requiredLength' in err
        ? Number((err as { requiredLength: number }).requiredLength)
        : this.maxLength();
    return max != null ? { max } : undefined;
  }
}
