import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { AppAsyncOptionsBase } from '../_base/app-async-options.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-autocomplete',
  standalone: true,
  imports: [FormsModule, AutoComplete],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppAutocompleteComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-autocomplete.component.scss',
  template: `
    <p-autocomplete
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [suggestions]="resolvedSuggestions()"
      [optionLabel]="optionLabel()"
      [dropdown]="dropdown()"
      [lazy]="!!optionsLoader()"
      [disabled]="isInteractionBlocked()"
      [readonly]="readonly()"
      [invalid]="isInvalid()"
      [forceSelection]="forceSelection()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (completeMethod)="onComplete($event)"
      (onLazyLoad)="requestLoadMore()"
    >
      <ng-content />
    </p-autocomplete>
  `,
})
export class AppAutocompleteComponent extends AppAsyncOptionsBase<unknown, unknown> {
  readonly suggestions = input<unknown[]>([]);
  readonly optionLabel = input<string | undefined>(undefined);
  readonly dropdown = input(false);
  readonly forceSelection = input(false);

  /** Local-search alias of `(search)` for callers that predate optionsLoader. */
  readonly complete = output<string>();

  protected readonly resolvedSuggestions = computed(() =>
    this.optionsLoader() ? this.asyncOptions() : this.suggestions(),
  );

  onComplete(event: AutoCompleteCompleteEvent): void {
    this.complete.emit(event.query);
    this.requestSearch(event.query);
  }
}
