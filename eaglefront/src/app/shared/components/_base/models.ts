/** Generic select / autocomplete option. */
export interface AppSelectOption<T = unknown> {
  label: string;
  value: T;
  disabled?: boolean;
  icon?: string;
}

/** Generic breadcrumb / nav item. */
export interface AppNavItem {
  label: string;
  routerLink?: string | unknown[];
  url?: string;
  disabled?: boolean;
  icon?: string;
}

/** Generic table column definition. */
export interface AppTableColumn {
  field: string;
  header: string;
  sortable?: boolean;
  width?: string;
  minWidth?: string;
  align?: 'start' | 'center' | 'end';
  /** Column filter; `false` or omit disables filtering for the column. */
  filter?: false | 'text' | 'numeric' | 'date' | 'boolean' | 'select' | 'custom';
  /** Enable multi-rule (AND/OR) text filter popover. */
  advancedFilter?: boolean;
  filterOptions?: AppSelectOption[];
  matchMode?: string;
  placeholder?: string;
  resizable?: boolean;
  reorderable?: boolean;
  /** When false, column cannot be hidden via column toggle. Default true. */
  toggleable?: boolean;
  /** When false, excluded from export. Default true. */
  exportable?: boolean;
  frozen?: boolean;
  /** Built-in cell renderer hint. Prefer custom cell templates for rich cells. */
  cellType?: 'text' | 'tag' | 'currency' | 'date' | 'progress' | 'boolean';
  currency?: string;
  /** Hide from default visible set (still available in column toggle). */
  hidden?: boolean;
}

/** Generic timeline event. */
export interface AppTimelineEvent {
  date?: string;
  title: string;
  content?: string;
  icon?: string;
  color?: string;
}

/** Generic audit timeline event (still module-agnostic). */
export interface AppAuditTimelineEvent extends AppTimelineEvent {
  actor?: string;
  action?: string;
  changes?: string;
}

/** Generic wizard step. */
export interface AppStepItem {
  label: string;
  description?: string;
  disabled?: boolean;
}

/** Generic tab item. */
export interface AppTabItem {
  header: string;
  value?: string;
  disabled?: boolean;
  icon?: string;
}

/** Generic accordion panel config. */
export interface AppAccordionPanel {
  header: string;
  disabled?: boolean;
  value?: string;
}

/** Generic tree node for tree select. */
export interface AppTreeNode<T = unknown> {
  key: string;
  label: string;
  data?: T;
  children?: AppTreeNode<T>[];
  selectable?: boolean;
  expanded?: boolean;
}

/** Status badge severity (PrimeNG-aligned, domain-agnostic). */
export type AppSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' | 'primary';

/** Button visual variant. */
export type AppButtonSeverity = AppSeverity;

export type AppButtonVariant = 'solid' | 'outlined' | 'text' | 'link';
