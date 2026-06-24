export const environment = {
  production: true,
  /** Eagle API origin (no trailing slash). Requests use `/api/...` on this host. */
  apiBaseUrl: 'http://192.168.7.42:5235',
  /** Paths are relative to `/api/` (docs/01 Auth-Identity, docs/02 Core). Services retry the alternate on HTTP 404. */
  apiPaths: {
    rolesList: 'identity/roles',
    branchesLookup: 'branches/lookup',
    organizationsLookup: 'organizations/lookup',
    currenciesLookup: 'currencies/lookup',
  },
};
