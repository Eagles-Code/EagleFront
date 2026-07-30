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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Subject, finalize, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { TeardownReasonCodeListItemDto } from '../../../core/mro/teardown-reason-code.model';
import { resolveTeardownReasonCodeError } from '../../../core/mro/teardown-reason-code-error.util';
import {
  authHasTeardownReasonCodeCreatePermission,
  authHasTeardownReasonCodeDeletePermission,
  authHasTeardownReasonCodeEditPermission,
  authHasTeardownReasonCodeViewPermission,
} from '../../../core/mro/teardown-reason-code-permissions';
import { TeardownReasonCodesService } from '../../../core/mro/teardown-reason-codes.service';

@Component({
  selector: 'app-teardown-reason-code-management',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './teardown-reason-code-management.component.html',
  styleUrls: ['./teardown-reason-code-management.component.scss', '../_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeardownReasonCodeManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TeardownReasonCodesService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly rows = signal<TeardownReasonCodeListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<TeardownReasonCodeListItemDto | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(64)]],
    nameAr: ['', [Validators.required, Validators.maxLength(250)]],
    nameEn: ['', [Validators.required, Validators.maxLength(250)]],
    description: ['', Validators.maxLength(2000)],
    isActive: [true],
  });

  protected readonly stats = computed(() => {
    const items = this.rows();
    const active = items.filter((x) => x.isActive).length;
    return { total: this.totalCount(), active };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('teardownReasonCodeManagement.noPermission'), 'teardown-reason-code-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive: true,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveTeardownReasonCodeError(err, this.i18n));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasTeardownReasonCodeViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasTeardownReasonCodeCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasTeardownReasonCodeEditPermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasTeardownReasonCodeDeletePermission(this.auth);
  }

  protected localizedName(nameAr: string, nameEn: string): string {
    return this.i18n.lang() === 'en' ? nameEn || nameAr : nameAr || nameEn;
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    this.editing.set(null);
    this.form.reset({ code: '', nameAr: '', nameEn: '', description: '', isActive: true });
    this.dialogOpen.set(true);
  }

  protected openEdit(row: TeardownReasonCodeListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    this.editing.set(row);
    this.form.reset({
      code: row.code,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      description: row.description ?? '',
      isActive: row.isActive,
    });
    this.dialogOpen.set(true);
  }

  protected closeDialog(): void {
    this.dialogOpen.set(false);
    this.editing.set(null);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const payload = {
      code: v.code.trim(),
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      description: v.description.trim() || null,
      isActive: v.isActive,
    };
    this.saving.set(true);
    const edit = this.editing();
    const done = () => {
      this.saving.set(false);
      this.closeDialog();
      this.refreshData();
    };
    const fail = (err: unknown) => {
      this.saving.set(false);
      this.error.set(resolveTeardownReasonCodeError(err, this.i18n));
    };

    if (edit) {
      this.api
        .update(edit.publicId, payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: done, error: fail });
    } else {
      this.api
        .create(payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: done, error: fail });
    }
  }

  protected confirmDelete(row: TeardownReasonCodeListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('teardownReasonCodeManagement.confirmDelete'))) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveTeardownReasonCodeError(err, this.i18n)),
      });
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(this.searchInput());
      this.pageIndex.set(0);
      this.requestListLoad();
    }, 350);
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  private ensureUserThenLoad(): void {
    const load = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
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

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }
}
