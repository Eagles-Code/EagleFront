import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type {
  DocumentAccountingMappingDocumentTypeDto,
  DocumentAccountingMappingListItemDto,
} from '../../../core/models/document-accounting-mapping.model';
import {
  DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS,
  authHasDocumentAccountingMappingPermission,
} from '../../../core/accounting/document-accounting-mappings-permissions';
import { DocumentAccountingMappingsService } from '../../../core/accounting/document-accounting-mappings.service';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { resolveDocumentAccountingMappingError } from '../document-accounting-mapping.util';

export type DocumentMappingStatusFilter = 'all' | 'active' | 'inactive';

@Component({
  selector: 'app-document-accounting-mapping-management',
  imports: [TranslatePipe],
  templateUrl: './document-accounting-mapping-management.component.html',
  styleUrl: './document-accounting-mapping-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentAccountingMappingManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(DocumentAccountingMappingsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly documentTypeFilter = signal('');
  protected readonly branchFilter = signal('');
  protected readonly statusFilter = signal<DocumentMappingStatusFilter>('all');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly rows = signal<DocumentAccountingMappingListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly documentTypes = signal<DocumentAccountingMappingDocumentTypeDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    return n <= 0 ? [] : Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('documentAccountingMappingManagement.noPermission'), 'document-accounting-mapping-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const status = this.statusFilter();
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              documentType: this.documentTypeFilter() || null,
              branchPublicId: this.branchFilter() || null,
              includeInactive: status !== 'active',
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          let items = pr.items ?? [];
          const status = this.statusFilter();
          if (status === 'inactive') {
            items = items.filter((r) => !r.isActive);
          } else if (status === 'active') {
            items = items.filter((r) => r.isActive);
          }
          this.rows.set(items);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveDocumentAccountingMappingError(err, this.i18n));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasDocumentAccountingMappingPermission(
      this.auth,
      DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.view,
    );
  }

  protected hasEditPermission(): boolean {
    return authHasDocumentAccountingMappingPermission(
      this.auth,
      DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.edit,
    );
  }

  protected hasCreatePermission(): boolean {
    return authHasDocumentAccountingMappingPermission(
      this.auth,
      DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.create,
    );
  }

  protected hasDeletePermission(): boolean {
    return authHasDocumentAccountingMappingPermission(
      this.auth,
      DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.delete,
    );
  }

  protected documentTypeLabel(code: string): string {
    const dt = this.documentTypes().find((d) => d.code === code);
    if (!dt) {
      return code;
    }
    return this.i18n.lang() === 'en' ? dt.labelEn || code : dt.labelAr || code;
  }

  protected branchLabel(publicId: string | null): string {
    if (!publicId) {
      return this.i18n.translate('documentAccountingMappingManagement.branchGlobal');
    }
    const b = this.branches().find((x) => x.publicId === publicId);
    return b ? branchLookupLabel(b, this.i18n.lang()) : publicId;
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/document-accounting-mappings/new');
  }

  protected openEdit(row: DocumentAccountingMappingListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/document-accounting-mappings', row.publicId, 'edit']);
  }

  protected confirmDelete(row: DocumentAccountingMappingListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('documentAccountingMappingManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.requestListLoad(),
        error: (err: unknown) =>
          this.error.set(resolveDocumentAccountingMappingError(err, this.i18n)),
      });
  }

  protected onDocumentTypeChange(value: string): void {
    this.documentTypeFilter.set(value);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected onStatusChange(value: string): void {
    const v = value as DocumentMappingStatusFilter;
    this.statusFilter.set(v === 'active' || v === 'inactive' ? v : 'all');
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected refresh(): void {
    this.documentTypeFilter.set('');
    this.branchFilter.set('');
    this.statusFilter.set('all');
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  private ensureUserThenLoad(): void {
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.branches.set(items), error: () => this.branches.set([]) });

    const load = () => {
      if (!this.hasViewPermission()) {
        return;
      }
      this.api
        .listDocumentTypes()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (items) => this.documentTypes.set(items), error: () => this.documentTypes.set([]) });
      this.requestListLoad();
    };

    const u = this.auth.user();
    if (u?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: load,
      error: load,
    });
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }
}
