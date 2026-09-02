import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PermissionLookupItemDto, RoleDetailDto } from '../../../core/models/roles.model';
import {
  PERMISSION_ACTIONS,
  type PermissionAction,
  type ResourcePermissionDefinition,
  buildEaglePermissionCode,
  collapseDuplicatePermissionActionSuffix,
  groupCatalogByModule,
  listMatrixCatalogPermissionCodes,
  orderedModuleKeys,
  resolveLookupPublicIdForApiCode,
  resourceDisplayName,
  actionLabel,
} from '../../../core/permissions/permission-catalog';
import { RolesService } from '../../../core/roles/roles.service';

interface CellModel {
  resourceCode: string;
  action: PermissionAction;
  permissionPublicId: string | null;
  apiCode: string;
  /** No matching row in `GET roles/permissions/lookup` for this matrix cell. */
  missingInLookup: boolean;
}

@Component({
  selector: 'app-role-permissions',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './role-permissions.component.html',
  styleUrl: './role-permissions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RolePermissionsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly rolesApi = inject(RolesService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly rolePublicId = signal<string | null>(null);
  protected readonly role = signal<RoleDetailDto | null>(null);
  protected readonly lookup = signal<PermissionLookupItemDto[]>([]);
  /** Selected permission public ids (full replace payload). */
  protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  protected readonly filterText = signal('');

  protected readonly moduleKeys = signal<string[]>([]);
  protected readonly rowsByModule = signal<Map<string, ResourcePermissionDefinition[]>>(new Map());

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('rolePermissions.noViewPermission'), 'role-permissions-perm-0');
      }
      if (!this.hasEditPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('rolePermissions.noEditPermission'), 'role-permissions-perm-1');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((pm) => {
      const id = pm.get('publicId');
      this.rolePublicId.set(id);
      if (id) {
        this.load(id);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Role.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Role.Edit');
  }

  protected moduleTitle(key: string): string {
    const mk = `rolePermissions.modules.${key}`;
    const t = this.i18n.translate(mk);
    return t === mk ? key : t;
  }

  protected resourceLabel(def: ResourcePermissionDefinition): string {
    return resourceDisplayName(def, this.i18n.lang());
  }

  protected actionHead(action: PermissionAction): string {
    return actionLabel(action, this.i18n.lang());
  }

  protected cellsFor(def: ResourcePermissionDefinition): CellModel[] {
    const lookup = this.lookup();
    return PERMISSION_ACTIONS.map((action) => {
      const apiCode = buildEaglePermissionCode(def.resourceCode, action);
      const pid = resolveLookupPublicIdForApiCode(lookup, apiCode);
      return {
        resourceCode: def.resourceCode,
        action,
        permissionPublicId: pid,
        apiCode,
        missingInLookup: !pid,
      };
    });
  }

  protected isChecked(cell: CellModel): boolean {
    if (cell.permissionPublicId && this.selectedIds().has(cell.permissionPublicId)) {
      return true;
    }
    const want = cell.apiCode.trim().toLowerCase();
    const wantCollapsed = collapseDuplicatePermissionActionSuffix(cell.apiCode)?.toLowerCase() ?? null;
    for (const id of this.selectedIds()) {
      const row = this.lookup().find((l) => l.publicId === id);
      if (!row) {
        continue;
      }
      const c = row.code.trim().toLowerCase();
      if (c === want) {
        return true;
      }
      if (wantCollapsed && c === wantCollapsed) {
        return true;
      }
      const rowCol = collapseDuplicatePermissionActionSuffix(row.code)?.toLowerCase();
      if (rowCol && (rowCol === want || (wantCollapsed && rowCol === wantCollapsed))) {
        return true;
      }
    }
    return false;
  }

  protected isDisabled(cell: CellModel): boolean {
    return !this.hasEditPermission() || this.saving();
  }

  protected toggleCell(cell: CellModel, checked: boolean): void {
    if (cell.missingInLookup) {
      return;
    }
    const id = cell.permissionPublicId;
    if (!id) {
      return;
    }
    const next = new Set(this.selectedIds());
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selectedIds.set(next);
  }

  protected selectAllInModule(moduleKey: string, checked: boolean): void {
    const map = this.rowsByModule();
    const defs = map.get(moduleKey) ?? [];
    const next = new Set(this.selectedIds());
    for (const def of defs) {
      for (const cell of this.cellsFor(def)) {
        if (cell.missingInLookup) {
          continue;
        }
        const id = cell.permissionPublicId;
        if (!id) {
          continue;
        }
        if (checked) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
    }
    this.selectedIds.set(next);
  }

  protected allSelectedInModule(moduleKey: string): boolean {
    const defs = this.rowsByModule().get(moduleKey) ?? [];
    let anyResolvable = false;
    for (const def of defs) {
      for (const cell of this.cellsFor(def)) {
        if (cell.missingInLookup) {
          continue;
        }
        anyResolvable = true;
        if (!this.selectedIds().has(cell.permissionPublicId!)) {
          return false;
        }
      }
    }
    return anyResolvable;
  }

  protected someSelectedInModule(moduleKey: string): boolean {
    const defs = this.rowsByModule().get(moduleKey) ?? [];
    for (const def of defs) {
      for (const cell of this.cellsFor(def)) {
        if (this.isChecked(cell)) {
          return true;
        }
      }
    }
    return false;
  }

  protected filteredDefs(defs: ResourcePermissionDefinition[]): ResourcePermissionDefinition[] {
    const q = this.filterText().trim().toLowerCase();
    if (!q) {
      return defs;
    }
    return defs.filter(
      (d) =>
        d.resourceCode.toLowerCase().includes(q) ||
        d.nameAr.toLowerCase().includes(q) ||
        d.nameEn.toLowerCase().includes(q),
    );
  }

  protected readonly supplementalPermissions = computed(() => {
    const matrixCodes = listMatrixCatalogPermissionCodes();
    const q = this.filterText().trim().toLowerCase();
    return this.lookup().filter((row) => {
      const code = row.code.trim().toLowerCase();
      if (matrixCodes.has(code)) {
        return false;
      }
      if (!q) {
        return true;
      }
      const nameAr = (row.nameAr ?? '').toLowerCase();
      const nameEn = (row.nameEn ?? '').toLowerCase();
      return code.includes(q) || nameAr.includes(q) || nameEn.includes(q);
    });
  });

  protected supplementalLabel(row: PermissionLookupItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn || row.code : row.nameAr || row.code;
  }

  protected isSupplementalChecked(row: PermissionLookupItemDto): boolean {
    return this.selectedIds().has(row.publicId);
  }

  protected toggleSupplemental(row: PermissionLookupItemDto, checked: boolean): void {
    const next = new Set(this.selectedIds());
    if (checked) {
      next.add(row.publicId);
    } else {
      next.delete(row.publicId);
    }
    this.selectedIds.set(next);
  }

  protected cancel(): void {
    const id = this.rolePublicId();
    if (id) {
      void this.router.navigateByUrl(`/app/role-management/${id}`);
    } else {
      void this.router.navigateByUrl('/app/role-management');
    }
  }

  protected save(): void {
    const id = this.rolePublicId();
    if (!id || !this.hasEditPermission()) {
      return;
    }
    this.saving.set(true);
    this.rolesApi
      .replaceRolePermissions(id, { rolePublicId: id, permissionPublicIds: [...this.selectedIds()] })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl(`/app/role-management/${id}`),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected discard(): void {
    const id = this.rolePublicId();
    if (id) {
      this.load(id);
    }
  }

  protected readonly selectedCount = computed(() => this.selectedIds().size);

  protected modulesWithSelectionCount(): number {
    return this.moduleKeys().filter((k) => this.someSelectedInModule(k)).length;
  }

  protected readonly actionColumns = PERMISSION_ACTIONS;

  /**
   * Builds the set of permission public ids assigned to the role.
   * Supports API payloads that omit `permissionPublicId` (code-only rows), PascalCase JSON,
   * or a flat `string[]` of permission codes.
   */
  private buildInitialSelectedIds(
    permissions: RoleDetailDto['permissions'] | readonly unknown[] | null | undefined,
    lookup: PermissionLookupItemDto[],
  ): Set<string> {
    const out = new Set<string>();
    const codeToId = new Map<string, string>();
    for (const row of lookup) {
      const c = String(row.code ?? '').trim();
      if (!c) {
        continue;
      }
      codeToId.set(c, row.publicId);
      codeToId.set(c.toLowerCase(), row.publicId);
    }

    const list = Array.isArray(permissions) ? permissions : [];
    for (const raw of list) {
      if (typeof raw === 'string') {
        const s = raw.trim();
        const id =
          codeToId.get(s) ?? codeToId.get(s.toLowerCase()) ?? resolveLookupPublicIdForApiCode(lookup, s);
        if (id) {
          out.add(id);
        }
        continue;
      }
      if (!raw || typeof raw !== 'object') {
        continue;
      }
      const o = raw as Record<string, unknown>;
      const idRaw =
        o['permissionPublicId'] ??
        o['PermissionPublicId'] ??
        o['publicId'] ??
        o['PublicId'] ??
        o['permissionId'] ??
        o['PermissionId'];
      const id = idRaw != null ? String(idRaw).trim() : '';
      if (id && id !== 'undefined' && id !== 'null') {
        out.add(id);
        continue;
      }
      const codeRaw = o['code'] ?? o['Code'];
      const code = codeRaw != null ? String(codeRaw).trim() : '';
      if (code) {
        const resolved =
          codeToId.get(code) ?? codeToId.get(code.toLowerCase()) ?? resolveLookupPublicIdForApiCode(lookup, code);
        if (resolved) {
          out.add(resolved);
        }
      }
    }
    return out;
  }

  private load(id: string): void {
    if (!this.hasViewPermission()) {
      this.error.set(this.i18n.translate('rolePermissions.noViewPermission'));
      return;
    }
    this.loading.set(true);
    forkJoin({
      lookup: this.rolesApi.getPermissionsLookup(),
      role: this.rolesApi.getByPublicId(id),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ lookup, role }) => {
          this.lookup.set(lookup);
          this.role.set(role);
          this.selectedIds.set(this.buildInitialSelectedIds(role.permissions, lookup));
          const grouped = groupCatalogByModule();
          this.rowsByModule.set(grouped);
          this.moduleKeys.set(orderedModuleKeys(grouped));
        },
        error: (err: unknown) => {
          this.lookup.set([]);
          this.role.set(null);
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
        return this.i18n.translate('roleManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
