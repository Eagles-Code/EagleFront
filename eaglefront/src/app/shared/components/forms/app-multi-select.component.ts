import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MultiSelect, type MultiSelectFilterEvent } from 'primeng/multiselect';
import type { AppSelectOption } from '../_base/models';
import { AppAsyncOptionsBase } from '../_base/app-async-options.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-multi-select',
  standalone: true,
  imports: [FormsModule, MultiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppMultiSelectComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-multi-select.component.scss',
  template: `
    <p-multiselect
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [options]="resolvedOptions()"
      [optionLabel]="optionLabel()"
      [optionValue]="optionValue()"
      [showClear]="showClear()"
      [filter]="filter() || !!optionsLoader()"
      [lazy]="!!optionsLoader()"
      [loading]="isBusy()"
      [disabled]="isInteractionBlocked()"
      [readonly]="readonly()"
      [invalid]="isInvalid()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (onFilter)="onFilter($event)"
      (onLazyLoad)="requestLoadMore()"
    >
      <ng-content />
    </p-multiselect>
  `,
})
export class AppMultiSelectComponent extends AppAsyncOptionsBase<unknown[], unknown> {
  readonly options = input<AppSelectOption[] | unknown[]>([]);
  readonly optionLabel = input<string | undefined>('label');
  readonly optionValue = input<string | undefined>('value');
  readonly showClear = input(false);
  readonly filter = input(false);

  protected readonly resolvedOptions = computed(() =>
    this.optionsLoader() ? this.asyncOptions() : this.options(),
  );

  onFilter(event: MultiSelectFilterEvent): void {
    if (this.optionsLoader()) {
      this.requestSearch(event.filter ?? '');
    }
  }
}
