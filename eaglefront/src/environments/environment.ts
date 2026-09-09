export const environment = {
  production: true,
  /** Show a fixed trial-version label across the app. Set false for production go-live. */
  trialVersion: true,
  /** Eagle API origin (no trailing slash). Requests use `/api/...` on this host. */
  //apiBaseUrl: 'http://41.32.83.124:5235',
  apiBaseUrl: 'https://eagleerpapi-001-site1.ctempurl.com',
  /** Paths are relative to `/api/` (docs/01 Auth-Identity, docs/02 Core). Services retry the alternate on HTTP 404. */
  apiPaths: {
    rolesList: 'identity/roles',
    branchesLookup: 'branches/lookup',
    organizationsLookup: 'organizations/lookup',
    currenciesLookup: 'currencies/lookup',
  },
};
