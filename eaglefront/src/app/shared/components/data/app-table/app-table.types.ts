import type { FilterMetadata } from 'primeng/api';
import type { AppSelectOption, AppSeverity } from '../../_base/models';

/** Column filter kinds supported by AppTable. */
export type AppTableFilterType =
  | false
  | 'text'
  | 'numeric'
  | 'date'
  | 'boolean'
  | 'select'
  | 'custom';

/** Built-in cell render hints (custom templates override these). */
export type AppTableCellType =
  | 'text'
  | 'tag'
  | 'currency'
  | 'date'
  | 'progress'
  | 'boolean';

export interface AppTableSortChange {
  field: string;
  order: number;
}

/** Lazy-load payload emitted to parent screens for server-side lists. */
export interface AppTableLazyEvent {
  first: number;
  rows: number;
  sortField: string | null;
  sortOrder: number | null;
  globalFilter: string;
  filters: Record<string, FilterMetadata | FilterMetadata[] | undefined>;
}

/** Row or bulk action button config (permission-gated when `permission` is set). */
export interface AppTableAction {
  id: string;
  label: string;
  icon?: string;
  severity?: AppSeverity;
  permission?: string;
  /** Hide when returns false for the row (row actions) or selection (bulk). */
  visible?: (rowOrSelection: unknown) => boolean;
  disabled?: (rowOrSelection: unknown) => boolean;
}

export type AppTableBulkAction = AppTableAction;

export interface AppTableRowActionEvent {
  actionId: string;
  row: unknown;
}

export interface AppTableBulkActionEvent {
  actionId: string;
  selection: unknown[];
}

export type AppTableExportFormat = 'pdf' | 'excel' | 'csv' | 'print';

export interface AppTableExportEvent {
  format: AppTableExportFormat;
  columns: string[];
  rows: unknown[];
}

/** Persisted UI state for a table instance. */
export interface AppTablePersistedState {
  filters?: Record<string, FilterMetadata | FilterMetadata[] | undefined>;
  globalFilter?: string;
  columnOrder?: string[];
  visibleColumns?: string[];
  rows?: number;
  first?: number;
  sortField?: string | null;
  sortOrder?: number | null;
}

export interface AppTableMatchModeOption {
  label: string;
  value: string;
}

export interface AppTableAdvancedFilterRule {
  value: unknown;
  matchMode: string;
}

export interface AppTableAdvancedFilterModel {
  operator: 'and' | 'or';
  constraints: AppTableAdvancedFilterRule[];
}

/** Re-export for column filter option lists. */
export type AppTableFilterOption = AppSelectOption;
