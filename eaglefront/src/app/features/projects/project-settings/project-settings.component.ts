import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  ProjectCostCategoryListItemDto,
  ProjectTemplateListItemDto,
} from '../../../core/models/project.model';
import { ProjectBillingMethod } from '../../../core/models/project.model';
import { ProjectCostCategoriesService } from '../../../core/projects/project-cost-categories.service';
import { PROJECT_COST_CATEGORY_PERMISSIONS, authHasProjectPermission } from '../../../core/projects/project-permissions';
import { ProjectTemplatesService } from '../../../core/projects/project-templates.service';
import { bilingualName } from '../project-workspace/project-workspace-tab.util';
import { resolveProjectWorkspaceError } from '../project.util';
import { PROJECT_WORKSPACE_FIELD_ERRORS, requiredTrimmedTextValidator } from '../project-workspace/project-workspace-form.util';

type SettingsTab = 'templates' | 'billing' | 'categories';

@Component({
  selector: 'app-project-settings',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './project-settings.component.html',
  styleUrl: './project-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectSettingsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly categoriesApi = inject(ProjectCostCategoriesService);
  private readonly templatesApi = inject(ProjectTemplatesService);

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly activeTab = signal<SettingsTab>('templates');
  protected readonly categories = signal<ProjectCostCategoryListItemDto[]>([]);
  protected readonly templates = signal<ProjectTemplateListItemDto[]>([]);
  protected readonly showCategoryModal = signal(false);
  protected readonly showCategoryFieldErrors = signal(false);
  protected readonly editingCategoryId = signal<string | null>(null);

  protected readonly billingMethods = [
    { value: ProjectBillingMethod.FixedPrice, labelKey: 'projectForm.billingFixedPrice', icon: 'payments' },
    { value: ProjectBillingMethod.TimeAndMaterial, labelKey: 'projectForm.billingTimeAndMaterial', icon: 'schedule' },
    { value: ProjectBillingMethod.Milestone, labelKey: 'projectForm.billingMilestone', icon: 'flag' },
    {
      value: ProjectBillingMethod.PercentageOfCompletion,
      labelKey: 'projectForm.billingPercentageOfCompletion',
      icon: 'percent',
    },
  ] as const;

  protected readonly categoryForm = this.fb.nonNullable.group({
    nameAr: ['', requiredTrimmedTextValidator()],
    nameEn: ['', requiredTrimmedTextValidator()],
    sortOrder: [0, Validators.min(0)],
  });

  constructor() {
    this.load();
  }

  protected readonly lang = computed(() => this.i18n.lang());

  protected setTab(tab: SettingsTab): void {
    this.activeTab.set(tab);
  }

  protected categoryLabel(row: ProjectCostCategoryListItemDto): string {
    return bilingualName(this.lang(), row.nameAr, row.nameEn);
  }

  protected templateLabel(row: ProjectTemplateListItemDto): string {
    return bilingualName(this.lang(), row.nameAr, row.nameEn);
  }

  protected canEditCategories(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_COST_CATEGORY_PERMISSIONS.edit);
  }

  protected canCreateCategories(): boolean {
    return (
      authHasProjectPermission(this.auth, PROJECT_COST_CATEGORY_PERMISSIONS.create) ||
      authHasProjectPermission(this.auth, PROJECT_COST_CATEGORY_PERMISSIONS.edit)
    );
  }

  protected openCreateCategory(): void {
    this.editingCategoryId.set(null);
    clearFormValidationReveal(this.showCategoryFieldErrors);
    this.categoryForm.reset({ nameAr: '', nameEn: '', sortOrder: this.categories().length + 1 });
    this.showCategoryModal.set(true);
  }

  protected openEditCategory(row: ProjectCostCategoryListItemDto): void {
    this.editingCategoryId.set(row.publicId);
    clearFormValidationReveal(this.showCategoryFieldErrors);
    this.categoryForm.reset({ nameAr: row.nameAr, nameEn: row.nameEn, sortOrder: row.sortOrder });
    this.showCategoryModal.set(true);
  }

  protected saveCategory(): void {
    if (this.categoryForm.invalid) {
      revealFormValidationErrors(this.categoryForm, this.showCategoryFieldErrors);
      return;
    }
    const raw = this.categoryForm.getRawValue();
    const editId = this.editingCategoryId();
    const onDone = {
      next: () => {
        this.showCategoryModal.set(false);
        this.actionError.set(null);
        this.reloadCategories();
      },
      error: (err: unknown) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
    };
    if (editId) {
      this.categoriesApi
        .update(editId, raw)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(onDone);
    } else {
      this.categoriesApi
        .create(raw)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(onDone);
    }
  }

  protected toggleCategoryActive(row: ProjectCostCategoryListItemDto): void {
    const req$ = row.isActive
      ? this.categoriesApi.deactivate(row.publicId)
      : this.categoriesApi.activate(row.publicId);
    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.reloadCategories(),
      error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
    });
  }

  private load(): void {
    this.loading.set(true);
    forkJoin({
      categories: this.categoriesApi.listPaged({ pageNumber: 1, pageSize: 500 }),
      templates: this.templatesApi.listPaged({ pageNumber: 1, pageSize: 500, isActive: true }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ categories, templates }) => {
          this.categories.set(categories.items ?? []);
          this.templates.set(templates.items ?? []);
          this.loading.set(false);
        },
        error: (err) => {
          this.loadError.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private reloadCategories(): void {
    this.categoriesApi
      .listPaged({ pageNumber: 1, pageSize: 500 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => this.categories.set(result.items ?? []),
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }
}
