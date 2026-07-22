import {
  Component,
  computed,
  effect,
  input,
  signal,
} from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { merge } from 'rxjs';
import {
  fieldValueLength,
  getVisibleFieldErrorKey,
  shouldShowFieldError,
} from './field-error.util';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FORM_VALIDATION } from './form-validation.keys';

const DEFAULT_FIELD_ERROR_KEYS: Record<string, string> = {
  required: FORM_VALIDATION.requiredOnly.required,
  min: FORM_VALIDATION.minZero.min,
  max: FORM_VALIDATION.maxValue.max,
  maxlength: FORM_VALIDATION.maxLength.maxlength,
};

@Component({
  selector: 'app-form-field-footer',
  standalone: true,
  imports: [TranslatePipe],
  host: {
    class: 'app-form-field-footer-host',
  },
  template: `
    @if (hasContent()) {
      <div class="app-field-footer">
        @if (visibleErrorKey(); as key) {
          @if (errorMessageKey(key); as msgKey) {
            <p class="app-field-error" role="alert">{{ msgKey | translate: errorParams(key) }}</p>
          }
        }
        @if (hintText()) {
          <p class="app-field-hint app-field-hint--static">{{ hintText() }}</p>
        } @else if (hint(); as hintKey) {
          <p class="app-field-hint app-field-hint--static">{{ hintKey | translate }}</p>
        }
        @if (maxLength() != null) {
          <p
            class="app-field-hint"
            [class.app-field-hint--warn]="nearLimit()"
            aria-live="polite"
          >
            {{ length() }} / {{ maxLength() }}
          </p>
        }
      </div>
    }
  `,
})
export class FormFieldFooterComponent {
  readonly control = input.required<AbstractControl | null>();
  readonly maxLength = input<number | null>(null);
  readonly errorKeys = input<Record<string, string>>({});
  /** Static helper text i18n key shown below the control (above character counter). */
  readonly hint = input<string | null>(null);
  /** Pre-rendered helper text (no translation). */
  readonly hintText = input<string | null>(null);
  /** When true (e.g. after Save), show errors even if the field is not yet dirty. */
  readonly forceShow = input(false);

  /** Bumped on every control value/status change so the UI updates while typing. */
  private readonly controlRevision = signal(0);

  constructor() {
    effect((onCleanup) => {
      const c = this.control();
      if (!c) {
        return;
      }

      this.controlRevision.update((n) => n + 1);

      const sub = merge(c.valueChanges, c.statusChanges).subscribe(() => {
        this.controlRevision.update((n) => n + 1);
      });

      onCleanup(() => sub.unsubscribe());
    });
  }

  protected readonly hasContent = computed(
    () =>
      this.maxLength() != null ||
      this.hint() != null ||
      this.hintText() != null ||
      this.visibleErrorKey() != null,
  );

  protected readonly length = computed(() => {
    this.controlRevision();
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
    this.controlRevision();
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
    return this.errorKeys()[key] ?? DEFAULT_FIELD_ERROR_KEYS[key] ?? null;
  }

  protected errorParams(key: string): Record<string, string | number> | undefined {
    const err = this.control()?.errors?.[key];
    if (key === 'maxlength') {
      const max =
        err && typeof err === 'object' && 'requiredLength' in err
          ? Number((err as { requiredLength: number }).requiredLength)
          : this.maxLength();
      return max != null ? { max } : undefined;
    }
    if (key === 'max' && err && typeof err === 'object' && 'max' in err) {
      return { max: Number((err as { max: number }).max) };
    }
    if (key === 'min' && err && typeof err === 'object' && 'min' in err) {
      return { min: Number((err as { min: number }).min) };
    }
    return undefined;
  }
}
