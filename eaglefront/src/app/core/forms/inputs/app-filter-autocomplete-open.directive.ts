import { Directive, HostListener, input } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import { scheduleCloseFilterAutocomplete } from './filter-autocomplete.util';

/** Opens/closes filter autocomplete lists on input focus and blur. */
@Directive({
  selector: 'input[appFilterAutocompleteOpen]',
})
export class AppFilterAutocompleteOpenDirective {
  readonly appFilterAutocompleteOpen = input.required<WritableSignal<boolean>>();

  @HostListener('focus')
  onFocus(): void {
    this.appFilterAutocompleteOpen().set(true);
  }

  @HostListener('blur')
  onBlur(): void {
    scheduleCloseFilterAutocomplete(this.appFilterAutocompleteOpen());
  }
}
