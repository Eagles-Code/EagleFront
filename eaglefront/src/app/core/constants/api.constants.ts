/** Relative to `/api` — used by HttpClient before base-URL interceptor. */
export const ANONYMOUS_API_RELATIVE_PATHS = [
  'identity/login',
  'identity/password/forgot',
  'identity/password/reset',
  'branches/lookup',
  'core/branches/lookup',
] as const;

export const STORAGE_ACCESS_TOKEN = 'eagle.accessToken';
