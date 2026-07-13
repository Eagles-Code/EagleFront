/** Request payload for remote / paginated option loading. */
export interface AppOptionsLoadRequest {
  query: string;
  page: number;
  pageSize: number;
}

/** Result of a remote options load. */
export interface AppRemoteOptionsResult<T = unknown> {
  items: T[];
  total?: number;
  hasMore?: boolean;
}

/**
 * Loader used by searchable select controls.
 * May return a Promise or Observable-like thenable.
 */
export type AppOptionsLoader<T = unknown> = (
  request: AppOptionsLoadRequest,
) => Promise<AppRemoteOptionsResult<T>> | AppRemoteOptionsResult<T>;
