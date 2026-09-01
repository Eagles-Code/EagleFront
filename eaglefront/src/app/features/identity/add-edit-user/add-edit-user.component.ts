import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of, startWith } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { emailValidators } from '../../../core/forms/email.validators';
import { FORM_VALIDATION } from '../../../core/forms/form-validation.keys';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import {
  optionalArabicNameValidators,
  optionalEnglishNameValidators,
} from '../../../core/forms/locale-text.validators';
import { optionalPhoneValidators } from '../../../core/forms/phone.validators';
import { usernameValidators } from '../../../core/forms/username.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { LocaleId } from '../../../core/i18n/locale.util';
import type { RoleSummary } from '../../../core/models/identity.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { UserListItemDto } from '../../../core/models/users.model';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { RolesService } from '../../../core/roles/roles.service';
import { UsersService } from '../../../core/users/users.service';
import { mapUserListItemToRow } from '../user-management/user-list.mapper';

type UserFormValue = {
  userName: string;
  password: string;
  email: string;
  phone: string;
  fullNameAr: string;
  fullNameEn: string;
};

@Component({
  selector: 'app-add-edit-user',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-user.component.html',
  styleUrl: './add-edit-user.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditUserComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly usersApi = inject(UsersService);
  private readonly rolesApi = inject(RolesService);
  private readonly branchesApi = inject(BranchLookupService);

  protected readonly catalogLoading = signal(true);
  protected readonly userDetailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly rolesLoadFailed = signal(false);
  protected readonly branchesLoadFailed = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  /** Mirrors `form` values for templates that use `computed` / OnPush preview widgets. */
  protected readonly userFormUi = signal<UserFormValue>({
    userName: '',
    password: '',
    email: '',
    phone: '',
    fullNameAr: '',
    fullNameEn: '',
  });

  protected readonly isActive = signal(true);
  protected readonly isLocked = signal(false);
  protected readonly isSystemUser = signal(false);
  protected readonly availableRoles = signal<RoleSummary[]>([]);
  protected readonly selectedRoleIds = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedBranchIds = signal<ReadonlySet<string>>(new Set());

  protected readonly branchSearch = signal('');
  protected readonly branchPage = signal(0);
  protected readonly branchPageSize = 8;

  protected readonly usernameFieldErrorKeys = {
    required: 'userForm.validation.userNameRequired',
    usernameStartLetter: 'forms.validation.usernameStartLetter',
    maxlength: 'forms.validation.maxLength',
  };
  protected readonly emailFieldErrorKeys = {
    required: 'userForm.validation.emailRequired',
    email: 'userForm.validation.emailInvalid',
  };
  protected readonly phoneFieldErrorKeys = FORM_VALIDATION.phone;

  protected readonly form = this.fb.nonNullable.group({
    userName: ['', usernameValidators()],
    password: [''],
    email: ['', emailValidators()],
    phone: [''],
    fullNameAr: ['', optionalArabicNameValidators()],
    fullNameEn: ['', optionalEnglishNameValidators()],
  });

  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly branchFilterQuery = computed(() => this.branchSearch().trim().toLowerCase());

  protected readonly filteredBranches = computed(() => {
    const q = this.branchFilterQuery();
    const all = this.branches();
    if (!q) {
      return all;
    }
    return all.filter((b) => {
      const ar = b.nameAr.toLowerCase();
      const en = b.nameEn.toLowerCase();
      const code = b.code.toLowerCase();
      return ar.includes(q) || en.includes(q) || code.includes(q);
    });
  });

  protected readonly branchPageSlice = computed(() => {
    const list = this.filteredBranches();
    const page = this.branchPage();
    const size = this.branchPageSize;
    const start = page * size;
    return {
      items: list.slice(start, start + size),
      total: list.length,
      totalPages: Math.max(1, Math.ceil(list.length / size)),
      page,
    };
  });

  protected readonly securityPercent = computed(() => {
    const v = this.userFormUi();
    let n = 0;
    if (v.email.trim()) {
      n++;
    }
    if (v.phone.trim()) {
      n++;
    }
    if (this.isActive()) {
      n++;
    }
    return Math.round((n / 3) * 100);
  });

  protected readonly initialsPreview = computed(() => {
    const v = this.userFormUi();
    return this.initialsFrom(v.fullNameAr, v.fullNameEn, this.i18n.lang());
  });

  constructor() {
    effect(() => {
      const country = this.auth.user()?.systemUiPreferences?.defaultCountryCode;
      this.form.controls.phone.setValidators(optionalPhoneValidators(country));
      this.form.controls.phone.updateValueAndValidity({ emitEvent: false });
    });

    effect(() => {
      if (!this.hasSavePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('userForm.noCreatePermission'), 'add-edit-user-perm-0');
      }
      if (this.rolesLoadFailed()) {
        toastPermissionWarning(this.toast, this.i18n.translate('userForm.rolesLoadHint'), 'add-edit-user-perm-1');
      }
      if (this.branchesLoadFailed()) {
        toastPermissionWarning(this.toast, this.i18n.translate('userForm.branchesLoadHint'), 'add-edit-user-perm-2');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    this.publicId.set(pid);
    this.isCreate.set(!pid);

    if (!this.isCreate()) {
      this.form.controls.userName.disable({ emitEvent: false });
      this.form.controls.password.clearValidators();
      this.form.controls.password.updateValueAndValidity({ emitEvent: false });
    } else {
      this.form.controls.password.setValidators([Validators.required, Validators.minLength(6)]);
      this.form.controls.password.updateValueAndValidity({ emitEvent: false });
    }

    this.form.valueChanges
      .pipe(startWith(this.form.getRawValue()), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncFormUiSnapshot());

    forkJoin({
      roles: this.rolesApi.list().pipe(
        catchError(() => {
          this.rolesLoadFailed.set(true);
          return of([] as RoleSummary[]);
        }),
      ),
      branches: this.branchesApi.getLookup().pipe(
        catchError(() => {
          this.branchesLoadFailed.set(true);
          return of([] as BranchLookupItem[]);
        }),
      ),
    })
      .pipe(
        switchMap(({ roles, branches }) => {
          this.availableRoles.set(roles);
          this.branches.set(branches);
          this.catalogLoading.set(false);
          if (!pid || this.isCreate()) {
            return of(null as UserListItemDto | null);
          }
          this.userDetailLoading.set(true);
          return this.usersApi.getByPublicId(pid).pipe(
            catchError((err: unknown) => {
              this.error.set(this.resolveError(err));
              return of(null as UserListItemDto | null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (dto) => {
          this.userDetailLoading.set(false);
          if (dto) {
            this.applyDto(dto);
          }
        },
      });
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.User.Create')
      : this.auth.hasPermission('Core.User.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.User.Create')
      : this.auth.hasPermission('Core.User.View');
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected roleLabel(r: RoleSummary): string {
    return this.i18n.lang() === 'en' ? r.nameEn : r.nameAr;
  }

  protected toggleRole(id: string, checked: boolean): void {
    const next = new Set(this.selectedRoleIds());
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selectedRoleIds.set(next);
  }

  protected roleChecked(id: string): boolean {
    return this.selectedRoleIds().has(id);
  }

  protected toggleBranch(id: string, checked: boolean): void {
    const next = new Set(this.selectedBranchIds());
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selectedBranchIds.set(next);
  }

  protected branchChecked(id: string): boolean {
    return this.selectedBranchIds().has(id);
  }

  protected onBranchSearch(value: string): void {
    this.branchSearch.set(value);
    this.branchPage.set(0);
  }

  protected branchPrev(): void {
    this.branchPage.update((p) => Math.max(0, p - 1));
  }

  protected branchNext(): void {
    const max = this.branchPageSlice().totalPages - 1;
    this.branchPage.update((p) => Math.min(max, p + 1));
  }

  protected onIsActive(checked: boolean): void {
    if (this.isSystemUser() && !checked) {
      return;
    }
    this.isActive.set(checked);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/user-management');
  }

  protected submit(): void {
    if (!this.hasSavePermission()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const rolePublicIds = [...this.selectedRoleIds()];
    const branchPublicIds = [...this.selectedBranchIds()];
    this.saving.set(true);
    this.form.disable({ emitEvent: false });
    if (this.isCreate()) {
      this.usersApi
        .createUser({
          userName: raw.userName.trim(),
          password: raw.password,
          email: raw.email.trim(),
          phone: raw.phone.trim(),
          fullNameAr: raw.fullNameAr.trim(),
          fullNameEn: raw.fullNameEn.trim(),
          isActive: this.isActive(),
          rolePublicIds: rolePublicIds.length ? rolePublicIds : undefined,
        })
        .pipe(
          switchMap((createdId) => {
            if (!branchPublicIds.length) {
              return of(createdId);
            }
            return this.usersApi
              .setUserBranchAccess(createdId, branchPublicIds)
              .pipe(switchMap(() => of(createdId)));
          }),
          finalize(() => {
            this.saving.set(false);
            this.restoreFormAfterSave();
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (createdId) => {
            const dest = this.auth.hasPermission('Core.User.View')
              ? `/app/user-management/${createdId}`
              : '/app/user-management';
            void this.router.navigateByUrl(dest);
          },
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }
    const id = this.publicId();
    if (!id) {
      this.saving.set(false);
      this.restoreFormAfterSave();
      return;
    }
    this.usersApi
      .updateUser(id, {
        userName: raw.userName.trim(),
        fullNameAr: raw.fullNameAr.trim(),
        fullNameEn: raw.fullNameEn.trim(),
        phone: raw.phone.trim(),
        email: raw.email.trim(),
        isActive: this.isActive(),
        isLocked: this.isLocked(),
      })
      .pipe(
        switchMap(() =>
          forkJoin([
            this.usersApi.assignUserRoles(id, rolePublicIds),
            this.usersApi.setUserBranchAccess(id, branchPublicIds),
          ]),
        ),
        finalize(() => {
          this.saving.set(false);
          this.restoreFormAfterSave();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => void this.router.navigateByUrl(`/app/user-management/${id}`),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private syncFormUiSnapshot(): void {
    const v = this.form.getRawValue();
    this.userFormUi.set({
      userName: v.userName ?? '',
      password: v.password ?? '',
      email: v.email ?? '',
      phone: v.phone ?? '',
      fullNameAr: v.fullNameAr ?? '',
      fullNameEn: v.fullNameEn ?? '',
    });
  }

  private restoreFormAfterSave(): void {
    this.form.enable({ emitEvent: false });
    if (!this.isCreate()) {
      this.form.controls.userName.disable({ emitEvent: false });
    }
  }

  private applyDto(dto: UserListItemDto): void {
    const row = mapUserListItemToRow(dto);
    this.form.patchValue({
      userName: row.userName,
      email: row.email,
      phone: row.phone,
      fullNameAr: row.fullNameAr,
      fullNameEn: row.fullNameEn,
      password: '',
    });
    this.form.controls.userName.disable({ emitEvent: false });
    this.isActive.set(row.accountStatus !== 'inactive');
    this.isLocked.set(row.isLocked);
    this.isSystemUser.set(row.isSystemUser);
    this.selectedRoleIds.set(this.resolveSelectedRolePublicIds(dto));
    const branchIds = dto.branchPublicIds;
    if (Array.isArray(branchIds) && branchIds.length) {
      this.selectedBranchIds.set(new Set(branchIds.filter(Boolean)));
    } else {
      this.selectedBranchIds.set(new Set());
    }
    this.syncFormUiSnapshot();
  }

  private resolveSelectedRolePublicIds(dto: UserListItemDto): Set<string> {
    const available = this.availableRoles();
    const raw = dto.roles;
    if (!Array.isArray(raw) || !raw.length || !available.length) {
      return new Set();
    }
    const byCode = new Map(available.map((r) => [r.code.toLowerCase(), r.rolePublicId]));
    const byId = new Set(available.map((r) => r.rolePublicId));
    const ids = new Set<string>();
    for (const item of raw) {
      if (typeof item === 'string') {
        const s = item.trim();
        if (!s) {
          continue;
        }
        if (byId.has(s)) {
          ids.add(s);
        } else {
          const pid = byCode.get(s.toLowerCase());
          if (pid) {
            ids.add(pid);
          }
        }
      } else {
        const r = item;
        if (byId.has(r.rolePublicId)) {
          ids.add(r.rolePublicId);
        } else {
          const pid = byCode.get(r.code.toLowerCase());
          if (pid) {
            ids.add(pid);
          }
        }
      }
    }
    return ids;
  }

  private initialsFrom(ar: string, en: string, lang: LocaleId): string {
    const name = (lang === 'en' ? en : ar).trim();
    if (!name) {
      return '?';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0]!.slice(0, 2).toUpperCase();
    }
    return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      const fromBody = this.messageFromApiBody(err.error);
      if (fromBody) {
        return fromBody;
      }
      if (err.status === 403) {
        return this.i18n.translate(
          this.isCreate() ? 'userForm.errorForbiddenCreate' : 'userForm.errorForbiddenEdit',
        );
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private messageFromApiBody(body: unknown): string | null {
    if (!body || typeof body !== 'object') {
      return null;
    }
    const o = body as { message?: unknown; errors?: unknown };
    const message = typeof o.message === 'string' ? o.message.trim() : '';
    if (message) {
      return message;
    }
    if (Array.isArray(o.errors)) {
      const msgs = o.errors.map((x) => String(x).trim()).filter(Boolean);
      return msgs.length ? msgs.join(' ') : null;
    }
    return null;
  }
}
