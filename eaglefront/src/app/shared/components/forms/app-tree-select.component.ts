import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { TreeNode } from 'primeng/api';
import { TreeSelect } from 'primeng/treeselect';
import type { TreeFilterEvent } from 'primeng/tree';
import type { AppTreeNode } from '../_base/models';
import { AppAsyncOptionsBase } from '../_base/app-async-options.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';
import { toPrimeTreeNodes } from './_tree-node.util';

@Component({
  selector: 'app-tree-select',
  standalone: true,
  imports: [FormsModule, TreeSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppTreeSelectComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-tree-select.component.scss',
  template: `
    <p-treeselect
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [options]="treeOptions()"
      [filter]="filter() || !!optionsLoader()"
      [loading]="isBusy()"
      [disabled]="isInteractionBlocked()"
      [invalid]="isInvalid()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (onFilter)="onTreeFilter($event)"
    >
      <ng-content />
    </p-treeselect>
  `,
})
export class AppTreeSelectComponent extends AppAsyncOptionsBase<unknown, AppTreeNode | TreeNode> {
  readonly options = input<Array<AppTreeNode | TreeNode>>([]);
  readonly filter = input(false);

  protected readonly treeOptions = computed(() => {
    const source = this.optionsLoader() ? this.asyncOptions() : this.options();
    return toPrimeTreeNodes(source);
  });

  onTreeFilter(event: TreeFilterEvent): void {
    if (this.optionsLoader()) {
      this.requestSearch(event.filter ?? '');
    }
  }
}
