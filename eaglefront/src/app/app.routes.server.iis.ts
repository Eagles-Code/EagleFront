import { RenderMode, ServerRoute } from '@angular/ssr';

/** Client-only routes for static IIS hosting (no Node SSR). */
export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
