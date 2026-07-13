import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  SequenceResetPolicy,
  type SequenceDetailDto,
  type SequenceEntityLookupItem,
} from '../../../core/models/sequence.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { buildSequencePreview, formatPaddingHint } from '../../../core/sequences/sequence-preview.util';
import { SequencesService } from '../../../core/sequences/sequences.service';
import { AppButtonComponent } from '../../../shared/components';
import { AppCardComponent } from '../../../shared/components';
import { AppConfirmDialogComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

@Component({
  selector: 'app-sequence-details',
  imports: [
    TranslatePipe,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppCardComponent,
    AppConfirmDialogComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './sequence-details.component.html',
  styleUrl: './sequence-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SequenceDetailsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly sequencesApi = inject(SequencesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly SequenceResetPolicy = SequenceResetPolicy;
  protected readonly lang = this.i18n.lang;

  protected readonly loading = signal(true);
  protected readonly deactivating = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly row = signal<SequenceDetailDto | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly entities = signal<SequenceEntityLookupItem[]>([]);
  protected readonly confirmVisible = signal(false);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly pageTitle = computed(() => {
    const r = this.row();
    return r ? this.primaryName(r) : this.i18n.translate('sequenceDetails.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const r = this.row();
    return r ? `${r.code} · ${this.entityLabel(r.entityName)}` : this.i18n.translate('sequenceDetails.pageSubtitle');
  });

  protected readonly previewText = computed(() => {
    const r = this.row();
    if (!r) {
      return '';
    }
    return buildSequencePreview({
      code: r.code,
      currentValue: r.currentValue,
      paddingLength: r.paddingLength,
      resetPolicy: r.resetPolicy,
      year: r.year,
      month: r.month,
    });
  });

  protected readonly previewYear = computed(() => {
    const r = this.row();
    return r?.year ?? new Date().getFullYear();
  });

  protected readonly previewMonth = computed(() => {
    const r = this.row();
    const m = r?.month ?? new Date().getMonth() + 1;
    return String(m).padStart(2, '0');
  });

  constructor() {
    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.branches.set(list));

    this.sequencesApi
      .getEntities()
      .pipe(catchError(() => of([] as SequenceEntityLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.entities.set(list));

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadDetail(),
      error: () => this.loadDetail(),
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Sequence.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Sequence.Edit');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Core.Sequence.Delete');
  }

  protected primaryName(r: SequenceDetailDto): string {
    return this.lang() === 'en' ? r.nameEn : r.nameAr;
  }

  protected entityLabel(entityName: string): string {
    const e = this.entities().find((x) => x.entityName === entityName);
    if (!e) {
      return entityName;
    }
    return this.lang() === 'en' ? e.nameEn : e.nameAr;
  }

  protected branchLabel(r: SequenceDetailDto): string {
    if (!r.branchPublicId?.trim()) {
      return this.i18n.translate('sequenceManagement.globalBranch');
    }
    const pid = normalizeGuidString(r.branchPublicId);
    const b = this.branches().find((x) => normalizeGuidString(x.publicId) === pid);
    if (b) {
      const name = this.lang() === 'en' ? b.nameEn : b.nameAr;
      return r.branchCode ? `${name} (${r.branchCode})` : name;
    }
    return r.branchCode || r.branchPublicId;
  }

  protected paddingDisplay(r: SequenceDetailDto): string {
    return this.i18n.translate('sequenceDetails.paddingDisplay', {
      length: r.paddingLength,
      sample: formatPaddingHint(r.paddingLength),
    });
  }

  protected formatValue(value: number): string {
    return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-US').format(value);
  }

  protected statusSeverity(r: SequenceDetailDto): 'success' | 'secondary' {
    return r.isActive ? 'success' : 'secondary';
  }

  protected backToList(): void {
    void this.router.navigateByUrl('/app/sequences');
  }

  protected openEdit(r: SequenceDetailDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/sequences', r.publicId, 'edit']);
  }

  protected confirmDeactivate(): void {
    const r = this.row();
    if (!r || !this.hasDeletePermission()) {
      return;
    }
    this.confirmVisible.set(true);
  }

  protected closeConfirm(): void {
    if (this.deactivating()) {
      return;
    }
    this.confirmVisible.set(false);
  }

  protected executeDeactivate(): void {
    const r = this.row();
    if (!r || !this.hasDeletePermission()) {
      return;
    }
    this.deactivating.set(true);
    this.sequencesApi
      .deactivate(r.publicId)
      .pipe(finalize(() => this.deactivating.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl('/app/sequences'),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(): void {
    const pid = this.publicId();
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.sequencesApi
      .getByPublicId(pid)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.row.set(d),
        error: (err: unknown) => {
          this.row.set(null);
          this.error.set(this.resolveError(err));
        },
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('sequenceDetails.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
