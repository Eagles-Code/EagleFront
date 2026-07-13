import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  contentChild,
  contentChildren,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, distinctUntilChanged, switchMap, timer, map, takeUntil } from 'rxjs';
import type { FilterMetadata } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { Popover, PopoverModule } from 'primeng/popover';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { Table, TableModule, type TableLazyLoadEvent, type TableRowSelectEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import { AppEmptyStateComponent } from '../../feedback/app-empty-state/app-empty-state.component';
import type { AppTableColumn } from '../../_base/models';
import { AppTableStateService } from '../../../services/app-table-state.service';
import {
  AppTableActionsDirective,
  AppTableBulkActionsDirective,
  AppTableCaptionDirective,
  AppTableCellDirective,
  AppTableExpansionDirective,
  AppTableToolbarEndDirective,
  AppTableToolbarStartDirective,
} from './app-table-templates';
import type {
  AppTableAction,
  AppTableAdvancedFilterModel,
  AppTableBulkActionEvent,
  AppTableExportEvent,
  AppTableExportFormat,
  AppTableLazyEvent,
  AppTableRowActionEvent,
  AppTableSortChange,
} from './app-table.types';

export type { AppTableSortChange } from './app-table.types';

@Component({
  selector: 'app-table',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    TableModule,
    ButtonModule,
    CheckboxModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    MultiSelectModule,
    PopoverModule,
    RadioButtonModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    TagModule,
    TranslatePipe,
    AppEmptyStateComponent,
    PrintExportToolbarComponent,
  ],
  templateUrl: './app-table.component.html',
  styleUrl: './app-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppTableComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly tableState = inject(AppTableStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchSubject = new Subject<string>();
  private readonly searchReset$ = new Subject<void>();

  readonly value = input<unknown[]>([]);
  readonly columns = input<AppTableColumn[]>([]);
  readonly totalRecords = input(0);
  readonly loading = input(false);
  readonly lazy = input(true);
  readonly paginator = input(true);
  readonly rows = input(10);
  readonly rowsPerPageOptions = input<number[]>([10, 25, 50]);
  readonly dataKey = input<string | null>('id');
  readonly selectionMode = input<'single' | 'multiple' | null>(null);
  readonly stateKey = input<string | null>(null);
  readonly resourceCode = input<string | null>(null);
  readonly globalFilterFields = input<string[]>([]);
  readonly rowActions = input<AppTableAction[]>([]);
  readonly bulkActions = input<AppTableAction[]>([]);
  readonly showColumnToggle = input(true);
  readonly showGlobalFilter = input(true);
  readonly showClearFilters = input(true);
  readonly exportable = input(false);
  readonly expandable = input(false);
  readonly virtualScroll = input(false);
  readonly scrollHeight = input('400px');
  readonly reorderableColumns = input(true);
  readonly resizableColumns = input(true);
  readonly showSkeleton = input(true);
  readonly skeletonRows = input(5);
  readonly emptyTitle = input<string | null>(null);
  readonly emptyDescription = input<string | null>(null);
  readonly emptyMessage = input<string | null>(null);
  readonly actionsHeader = input<string | null>(null);

  readonly selection = model<unknown | unknown[] | null>(null);
  readonly expandedRowKeys = model<Record<string, boolean>>({});

  readonly lazyLoad = output<AppTableLazyEvent>();
  readonly sortChange = output<AppTableSortChange>();
  readonly rowSelect = output<unknown>();
  readonly rowAction = output<AppTableRowActionEvent>();
  readonly bulkAction = output<AppTableBulkActionEvent>();
  readonly exportRequest = output<AppTableExportEvent>();
  readonly rowExpand = output<unknown>();

  protected readonly tableRef = viewChild<Table>('dt');
  protected readonly cellTemplates = contentChildren(AppTableCellDirective);
  protected readonly expansionTemplate = contentChild(AppTableExpansionDirective);
  protected readonly actionsTemplate = contentChild(AppTableActionsDirective);
  protected readonly toolbarStartTemplate = contentChild(AppTableToolbarStartDirective);
  protected readonly toolbarEndTemplate = contentChild(AppTableToolbarEndDirective);
  protected readonly bulkActionsTemplate = contentChild(AppTableBulkActionsDirective);
  protected readonly captionTemplate = contentChild(AppTableCaptionDirective);

  protected readonly searchValue = signal('');
  protected readonly first = signal(0);
  protected readonly pageRows = signal(10);
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortOrder = signal<number | null>(null);
  protected readonly tableFilters = signal<Record<string, FilterMetadata | FilterMetadata[]>>({});
  protected readonly visibleFieldKeys = signal<string[]>([]);
  protected readonly columnOrderKeys = signal<string[]>([]);
  protected readonly advancedModels = signal<Record<string, AppTableAdvancedFilterModel>>({});
  protected readonly advancedField = signal<string | null>(null);
  protected readonly advancedHeader = signal('');
  protected readonly advOp = viewChild<Popover>('advOp');

  protected readonly operatorOptions = computed(() => {
    this.i18n.lang();
    return [
      { label: this.i18n.translate('appTable.matchAll'), value: 'and' },
      { label: this.i18n.translate('appTable.matchAny'), value: 'or' },
    ];
  });

  protected readonly textMatchModes = computed(() => {
    this.i18n.lang();
    return [
      { label: this.i18n.translate('appTable.startsWith'), value: 'startsWith' },
      { label: this.i18n.translate('appTable.contains'), value: 'contains' },
      { label: this.i18n.translate('appTable.notContains'), value: 'notContains' },
      { label: this.i18n.translate('appTable.endsWith'), value: 'endsWith' },
      { label: this.i18n.translate('appTable.equals'), value: 'equals' },
      { label: this.i18n.translate('appTable.notEquals'), value: 'notEquals' },
    ];
  });

  protected readonly dateMatchModes = computed(() => {
    this.i18n.lang();
    return [
      { label: this.i18n.translate('appTable.dateIs'), value: 'dateIs' },
      { label: this.i18n.translate('appTable.dateIsNot'), value: 'dateIsNot' },
      { label: this.i18n.translate('appTable.dateBefore'), value: 'dateBefore' },
      { label: this.i18n.translate('appTable.dateAfter'), value: 'dateAfter' },
    ];
  });

  protected readonly numericMatchModes = computed(() => {
    this.i18n.lang();
    return [
      { label: this.i18n.translate('appTable.equals'), value: 'equals' },
      { label: this.i18n.translate('appTable.notEquals'), value: 'notEquals' },
      { label: this.i18n.translate('appTable.lt'), value: 'lt' },
      { label: this.i18n.translate('appTable.lte'), value: 'lte' },
      { label: this.i18n.translate('appTable.gt'), value: 'gt' },
      { label: this.i18n.translate('appTable.gte'), value: 'gte' },
    ];
  });

  protected readonly verifiedOptions = computed(() => {
    this.i18n.lang();
    return [
      { label: this.i18n.translate('appTable.booleanAll'), value: '' },
      { label: this.i18n.translate('appTable.booleanYes'), value: 'true' },
      { label: this.i18n.translate('appTable.booleanNo'), value: 'false' },
    ];
  });

  protected readonly resolvedEmptyTitle = computed(
    () => this.emptyTitle() || this.emptyMessage() || this.i18n.translate('appTable.emptyTitle'),
  );

  protected readonly resolvedActionsHeader = computed(
    () => this.actionsHeader() || this.i18n.translate('appTable.actions'),
  );

  protected readonly pageReportTemplate = computed(() => {
    this.i18n.lang();
    return this.i18n.translate('appTable.pageReport');
  });

  protected readonly filterOverlayPt = {
    filterOverlay: { class: 'app-table-filter-overlay' },
    pcFilterInputText: { root: { class: 'w-full' } },
    pcFilterInputNumber: { root: { class: 'w-full' }, pcInputText: { root: { class: 'w-full' } } },
    pcFilterDatePicker: { root: { class: 'w-full' }, pcInputText: { root: { class: 'w-full' } } },
  };

  protected readonly orderedColumns = computed(() => {
    const cols = this.columns();
    const order = this.columnOrderKeys();
    if (!order.length) {
      return cols;
    }
    const byField = new Map(cols.map((c) => [c.field, c]));
    const ordered: AppTableColumn[] = [];
    for (const key of order) {
      const col = byField.get(key);
      if (col) {
        ordered.push(col);
        byField.delete(key);
      }
    }
    for (const col of byField.values()) {
      ordered.push(col);
    }
    return ordered;
  });

  protected readonly visibleColumns = computed(() => {
    const visible = new Set(this.visibleFieldKeys());
    return this.orderedColumns().filter((c) => visible.has(c.field));
  });

  protected readonly toggleableColumns = computed(() =>
    this.columns().filter((c) => c.toggleable !== false),
  );

  protected readonly selectionList = computed(() => {
    const sel = this.selection();
    if (Array.isArray(sel)) {
      return sel;
    }
    if (sel == null) {
      return [];
    }
    return [sel];
  });

  protected readonly hasSelection = computed(() => this.selectionList().length > 0);

  protected readonly colspan = computed(() => {
    let n = this.visibleColumns().length;
    if (this.selectionMode() === 'multiple') {
      n += 1;
    }
    if (this.expandable()) {
      n += 1;
    }
    if (this.hasActionsColumn()) {
      n += 1;
    }
    return Math.max(n, 1);
  });

  protected readonly showPaginator = computed(
    () => this.paginator() && !this.virtualScroll(),
  );

  protected readonly skeletonPlaceholder = computed(() =>
    Array.from({ length: this.skeletonRows() }, (_, i) => ({
      __skeleton: true,
      [this.dataKey() || 'id']: `sk-${i}`,
    })),
  );

  protected readonly resolvedGlobalFilterFields = computed(() => {
    const explicit = this.globalFilterFields();
    if (explicit.length) {
      return explicit;
    }
    return this.columns().map((c) => c.field);
  });

  ngOnInit(): void {
    this.pageRows.set(this.rows());
    this.initializeColumnsFromConfig();
    this.restorePersistedState();

    this.searchSubject
      .pipe(
        switchMap((value) =>
          timer(300).pipe(
            map(() => value),
            takeUntil(this.searchReset$),
          ),
        ),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((value) => {
        this.searchValue.set(value);
        this.first.set(0);
        this.persistState();
        if (this.lazy()) {
          this.emitLazy();
        } else {
          this.tableRef()?.filterGlobal(value, 'contains');
        }
      });

    if (this.lazy()) {
      // Initial load after restore.
      queueMicrotask(() => this.emitLazy());
    }
  }

  protected hasActionsColumn(): boolean {
    return this.rowActions().length > 0 || !!this.actionsTemplate();
  }

  protected cellTemplateFor(field: string): AppTableCellDirective | undefined {
    return this.cellTemplates().find((t) => t.field() === field);
  }

  protected getCellValue(row: unknown, field: string): unknown {
    if (!row || typeof row !== 'object') {
      return undefined;
    }
    const parts = field.split('.');
    let cur: unknown = row;
    for (const part of parts) {
      if (cur == null || typeof cur !== 'object') {
        return undefined;
      }
      cur = (cur as Record<string, unknown>)[part];
    }
    return cur;
  }

  protected cellAlignClass(align: AppTableColumn['align']): string {
    if (!align) {
      return 'app-table__cell';
    }
    return `app-table__cell app-table__cell--${align}`;
  }

  protected onSelectionChange(value: unknown | unknown[] | null): void {
    if (this.selectionMode()) {
      this.selection.set(value);
    }
  }

  protected handleSort(event: {
    field?: string;
    order?: number;
    multisortmeta?: { field: string; order: number }[];
  }): void {
    if (event.field && event.order) {
      this.sortField.set(event.field);
      this.sortOrder.set(event.order);
      this.sortChange.emit({ field: event.field, order: event.order });
      return;
    }
    const meta = event.multisortmeta?.[0];
    if (meta?.field && meta.order) {
      this.sortField.set(meta.field);
      this.sortOrder.set(meta.order);
      this.sortChange.emit({ field: meta.field, order: meta.order });
    }
  }

  protected handleRowSelect(event: TableRowSelectEvent): void {
    if (event.data !== undefined) {
      this.rowSelect.emit(event.data);
    }
  }

  protected handleLazyLoad(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.pageRows.set(event.rows ?? this.pageRows());
    if (event.sortField) {
      this.sortField.set(Array.isArray(event.sortField) ? event.sortField[0] ?? null : event.sortField);
    }
    if (event.sortOrder != null) {
      this.sortOrder.set(event.sortOrder);
    }
    if (event.filters) {
      const cleaned: Record<string, FilterMetadata | FilterMetadata[]> = {};
      for (const [k, v] of Object.entries(event.filters)) {
        if (v !== undefined) {
          cleaned[k] = v as FilterMetadata | FilterMetadata[];
        }
      }
      this.tableFilters.set(cleaned);
    }
    this.persistState();
    this.emitLazyFromEvent(event);
  }

  protected onGlobalSearchInput(value: string): void {
    this.searchSubject.next(value ?? '');
  }

  protected clearFilters(): void {
    // Cancel any pending debounced search so it cannot re-apply after clear.
    this.searchReset$.next();
    this.searchValue.set('');
    this.tableFilters.set({});
    this.advancedModels.set({});
    this.advancedField.set(null);
    this.first.set(0);
    const table = this.tableRef();
    if (table) {
      table.clear();
      table.filters = {};
    }
    this.persistState();
    if (this.lazy()) {
      this.emitLazy();
    }
  }

  protected toggleAdvancedFilter(col: AppTableColumn, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.openAdvancedFilter(col.field);
    this.advancedField.set(col.field);
    this.advancedHeader.set(col.header);
    // Defer toggle so the popover content binds to the new field first.
    queueMicrotask(() => this.advOp()?.toggle(event));
  }

  protected onVisibleColumnsChange(fields: string[]): void {
    const locked = this.columns()
      .filter((c) => c.toggleable === false)
      .map((c) => c.field);
    const next = Array.from(new Set([...locked, ...fields]));
    this.visibleFieldKeys.set(next.length ? next : this.columns().map((c) => c.field));
    this.persistState();
  }

  protected onColReorder(event: { columns?: AppTableColumn[]; dragIndex?: number; dropIndex?: number }): void {
    const cols = event.columns;
    if (cols?.length) {
      this.columnOrderKeys.set(cols.map((c) => c.field));
      this.persistState();
      return;
    }
    // Fallback: reorder visible keys when PrimeNG only gives indices.
    const keys = [...this.visibleFieldKeys()];
    const from = event.dragIndex;
    const to = event.dropIndex;
    if (from == null || to == null || from === to || from < 0 || to < 0) {
      return;
    }
    const [moved] = keys.splice(from, 1);
    if (moved) {
      keys.splice(to, 0, moved);
      this.columnOrderKeys.set(keys);
      this.visibleFieldKeys.set(keys);
      this.persistState();
    }
  }

  protected openAdvancedFilter(field: string): void {
    const meta = this.tableFilters()[field];
    if (Array.isArray(meta) && meta.some((m) => m.value != null && m.value !== '')) {
      this.advancedModels.update((map) => ({
        ...map,
        [field]: {
          operator: ((meta[0] as FilterMetadata & { operator?: string }).operator as 'and' | 'or') ?? 'and',
          constraints: meta.map((m) => ({
            value: m.value,
            matchMode: m.matchMode ?? 'startsWith',
          })),
        },
      }));
    } else {
      this.advancedModels.update((map) => ({
        ...map,
        [field]: {
          operator: 'and',
          constraints: [{ value: null, matchMode: 'startsWith' }],
        },
      }));
    }
  }

  protected advancedModel(field: string): AppTableAdvancedFilterModel {
    return (
      this.advancedModels()[field] ?? {
        operator: 'and',
        constraints: [{ value: null, matchMode: 'startsWith' }],
      }
    );
  }

  protected isAdvancedActive(field: string): boolean {
    const meta = this.tableFilters()[field];
    return Array.isArray(meta) && meta.some((m) => m.value != null && m.value !== '');
  }

  protected addAdvancedRule(field: string): void {
    const model = this.advancedModel(field);
    if (model.constraints.length >= 3) {
      return;
    }
    this.advancedModels.update((map) => ({
      ...map,
      [field]: {
        ...model,
        constraints: [...model.constraints, { value: null, matchMode: 'startsWith' }],
      },
    }));
  }

  protected removeAdvancedRule(field: string, index: number): void {
    const model = this.advancedModel(field);
    if (model.constraints.length <= 1) {
      return;
    }
    this.advancedModels.update((map) => ({
      ...map,
      [field]: {
        ...model,
        constraints: model.constraints.filter((_, i) => i !== index),
      },
    }));
  }

  protected applyAdvancedFilter(field: string, op: Popover): void {
    const model = this.advancedModel(field);
    const fieldFilter: FilterMetadata[] = model.constraints.map((c) => ({
      value: c.value,
      matchMode: c.matchMode,
      operator: model.operator,
    }));
    const filters: Record<string, FilterMetadata | FilterMetadata[]> = {
      ...this.tableFilters(),
      [field]: fieldFilter,
    };
    this.tableFilters.set(filters);
    const table = this.tableRef();
    if (table) {
      table.filters = filters;
      if (!this.lazy()) {
        table._filter();
      }
    }
    this.first.set(0);
    this.persistState();
    this.emitLazy();
    op.hide();
  }

  protected clearAdvancedFilter(field: string, op: Popover): void {
    this.advancedModels.update((map) => ({
      ...map,
      [field]: {
        operator: 'and',
        constraints: [{ value: null, matchMode: 'startsWith' }],
      },
    }));
    const fieldFilter: FilterMetadata[] = [{ value: null, matchMode: 'startsWith', operator: 'and' }];
    const filters: Record<string, FilterMetadata | FilterMetadata[]> = {
      ...this.tableFilters(),
      [field]: fieldFilter,
    };
    this.tableFilters.set(filters);
    const table = this.tableRef();
    if (table) {
      table.filters = filters;
      if (!this.lazy()) {
        table._filter();
      }
    }
    this.persistState();
    this.emitLazy();
    op.hide();
  }

  protected updateAdvancedOperator(field: string, operator: 'and' | 'or'): void {
    const model = this.advancedModel(field);
    this.advancedModels.update((map) => ({
      ...map,
      [field]: { ...model, operator },
    }));
  }

  protected updateAdvancedRule(
    field: string,
    index: number,
    patch: Partial<{ value: unknown; matchMode: string }>,
  ): void {
    const model = this.advancedModel(field);
    const constraints = model.constraints.map((c, i) => (i === index ? { ...c, ...patch } : c));
    this.advancedModels.update((map) => ({
      ...map,
      [field]: { ...model, constraints },
    }));
  }

  protected canShowAction(action: AppTableAction, context: unknown): boolean {
    if (action.permission && !this.auth.hasPermission(action.permission)) {
      return false;
    }
    if (action.visible && !action.visible(context)) {
      return false;
    }
    return true;
  }

  protected isActionDisabled(action: AppTableAction, context: unknown): boolean {
    return !!action.disabled?.(context);
  }

  protected emitRowAction(actionId: string, row: unknown, event: Event): void {
    event.stopPropagation();
    this.rowAction.emit({ actionId, row });
  }

  protected emitBulkAction(actionId: string): void {
    this.bulkAction.emit({ actionId, selection: this.selectionList() });
  }

  protected onExport(format: AppTableExportFormat): void {
    const cols = this.visibleColumns().filter((c) => c.exportable !== false);
    this.exportRequest.emit({
      format,
      columns: cols.map((c) => c.field),
      rows: this.value(),
    });
  }

  protected onRowExpand(row: unknown): void {
    const key = this.dataKey();
    if (key && row && typeof row === 'object') {
      const id = String((row as Record<string, unknown>)[key] ?? '');
      if (id) {
        this.expandedRowKeys.update((m) => ({ ...m, [id]: true }));
      }
    }
    this.rowExpand.emit(row);
  }

  protected onRowCollapse(row: unknown): void {
    const key = this.dataKey();
    if (key && row && typeof row === 'object') {
      const id = String((row as Record<string, unknown>)[key] ?? '');
      if (id) {
        this.expandedRowKeys.update((m) => {
          const next = { ...m };
          delete next[id];
          return next;
        });
      }
    }
  }

  protected formatDate(value: unknown): string {
    if (!value) {
      return '';
    }
    const date = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const year = date.getFullYear();
    return `${month}/${day}/${year}`;
  }

  protected formatCurrency(value: unknown, currency = 'USD'): string {
    const n = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(n)) {
      return String(value ?? '');
    }
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n);
    } catch {
      return String(n);
    }
  }

  private initializeColumnsFromConfig(): void {
    const cols = this.columns();
    this.columnOrderKeys.set(cols.map((c) => c.field));
    this.visibleFieldKeys.set(cols.filter((c) => !c.hidden).map((c) => c.field));
  }

  private restorePersistedState(): void {
    const key = this.stateKey();
    if (!key) {
      return;
    }
    const state = this.tableState.load(key);
    if (!state) {
      return;
    }
    if (state.rows != null) {
      this.pageRows.set(state.rows);
    }
    if (state.first != null) {
      this.first.set(state.first);
    }
    if (state.globalFilter != null) {
      this.searchValue.set(state.globalFilter);
    }
    if (state.filters) {
      const cleaned: Record<string, FilterMetadata | FilterMetadata[]> = {};
      for (const [k, v] of Object.entries(state.filters)) {
        if (v !== undefined) {
          cleaned[k] = v;
        }
      }
      this.tableFilters.set(cleaned);
    }
    if (state.sortField !== undefined) {
      this.sortField.set(state.sortField);
    }
    if (state.sortOrder !== undefined) {
      this.sortOrder.set(state.sortOrder);
    }
    if (state.columnOrder?.length) {
      this.columnOrderKeys.set(state.columnOrder);
    }
    if (state.visibleColumns?.length) {
      this.visibleFieldKeys.set(state.visibleColumns);
    }
  }

  private persistState(): void {
    const key = this.stateKey();
    if (!key) {
      return;
    }
    this.tableState.save(key, {
      filters: this.tableFilters(),
      globalFilter: this.searchValue(),
      columnOrder: this.columnOrderKeys(),
      visibleColumns: this.visibleFieldKeys(),
      rows: this.pageRows(),
      first: this.first(),
      sortField: this.sortField(),
      sortOrder: this.sortOrder(),
    });
  }

  private emitLazy(): void {
    this.lazyLoad.emit({
      first: this.first(),
      rows: this.pageRows(),
      sortField: this.sortField(),
      sortOrder: this.sortOrder(),
      globalFilter: this.searchValue(),
      filters: this.tableFilters(),
    });
  }

  private emitLazyFromEvent(event: TableLazyLoadEvent): void {
    const sortField = event.sortField
      ? Array.isArray(event.sortField)
        ? event.sortField[0] ?? null
        : event.sortField
      : this.sortField();
    this.lazyLoad.emit({
      first: event.first ?? this.first(),
      rows: event.rows ?? this.pageRows(),
      sortField,
      sortOrder: event.sortOrder ?? this.sortOrder(),
      globalFilter: this.searchValue(),
      filters: (event.filters as Record<string, FilterMetadata | FilterMetadata[] | undefined>) ?? this.tableFilters(),
    });
  }
}
