import { Directive, TemplateRef, input } from '@angular/core';
import type { AppTableColumn } from '../../_base/models';

export interface AppTableCellContext {
  $implicit: unknown;
  row: unknown;
  column: AppTableColumn;
  rowIndex: number;
}

export interface AppTableRowContext {
  $implicit: unknown;
  row: unknown;
  rowIndex: number;
}

@Directive({
  selector: 'ng-template[appTableCell]',
  standalone: true,
})
export class AppTableCellDirective {
  readonly field = input.required<string>({ alias: 'appTableCell' });
  constructor(readonly template: TemplateRef<AppTableCellContext>) {}
}

@Directive({
  selector: 'ng-template[appTableExpansion]',
  standalone: true,
})
export class AppTableExpansionDirective {
  constructor(readonly template: TemplateRef<AppTableRowContext>) {}
}

@Directive({
  selector: 'ng-template[appTableActions]',
  standalone: true,
})
export class AppTableActionsDirective {
  constructor(readonly template: TemplateRef<AppTableRowContext>) {}
}

@Directive({
  selector: 'ng-template[appTableToolbarStart]',
  standalone: true,
})
export class AppTableToolbarStartDirective {
  constructor(readonly template: TemplateRef<void>) {}
}

@Directive({
  selector: 'ng-template[appTableToolbarEnd]',
  standalone: true,
})
export class AppTableToolbarEndDirective {
  constructor(readonly template: TemplateRef<void>) {}
}

@Directive({
  selector: 'ng-template[appTableBulkActions]',
  standalone: true,
})
export class AppTableBulkActionsDirective {
  constructor(readonly template: TemplateRef<{ $implicit: unknown[] }>) {}
}

@Directive({
  selector: 'ng-template[appTableCaption]',
  standalone: true,
})
export class AppTableCaptionDirective {
  constructor(readonly template: TemplateRef<void>) {}
}
