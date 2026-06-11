import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, of, switchMap, tap } from 'rxjs';
import { OrganizationService } from '../../organizations/organization.service';
import type { OrganizationDetailDto } from '../../models/organization.model';

@Injectable({ providedIn: 'root' })
export class OrganizationBrandingService {
  private readonly organizationService = inject(OrganizationService);
  private readonly brandingSignal = signal<OrganizationDetailDto | null>(null);

  readonly branding = this.brandingSignal.asReadonly();

  ensureLoaded(): Observable<OrganizationDetailDto | null> {
    const cached = this.brandingSignal();
    if (cached) {
      return of(cached);
    }

    return this.organizationService.getLookup().pipe(
      switchMap((items) => {
        const first = [...items].sort((a, b) => a.code.localeCompare(b.code))[0];
        if (!first?.publicId) {
          return of(null);
        }
        return this.organizationService.getDetail(first.publicId);
      }),
      tap((detail) => {
        if (detail) {
          this.brandingSignal.set(detail);
        }
      }),
      map((detail) => detail ?? null),
    );
  }

  clearCache(): void {
    this.brandingSignal.set(null);
  }
}
