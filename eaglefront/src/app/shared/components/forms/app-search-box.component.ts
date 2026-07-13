import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { AppControlBase } from '../_base/app-control.base';
import { APP_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-search-box',
  standalone: true,
  imports: [FormsModule, IconField, InputIcon, InputText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: APP_CONTROL_HOST,
  styleUrl: './app-search-box.component.scss',
  template: `
    <p-iconfield>
      <p-inputicon class="pi pi-search" />
      <input
        pInputText
        type="search"
        class="app-search-box__input"
        [id]="inputId() ?? undefined"
        [attr.name]="name()"
        [placeholder]="placeholder()"
        [attr.autocomplete]="autocomplete() ?? 'off'"
        [attr.aria-label]="ariaLabel() || placeholder() || null"
        [disabled]="isInteractionBlocked()"
        [readonly]="readonly()"
        [ngModel]="query()"
        (ngModelChange)="onInput($event)"
      />
    </p-iconfield>
  `,
})
export class AppSearchBoxComponent extends AppControlBase {
  readonly query = model('');
  readonly debouncedQuery = output<string>();
  readonly debounceMs = input(300);
  readonly placeholder = input('');
  readonly name = input<string | null>(null);
  readonly autocomplete = input<string | null>(null);

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  onInput(value: string): void {
    this.query.set(value);

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      this.debouncedQuery.emit(value);
    }, this.debounceMs());
  }
}
