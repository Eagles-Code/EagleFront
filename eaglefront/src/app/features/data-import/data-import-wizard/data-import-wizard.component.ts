import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, map } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  DATA_IMPORT_ENTITIES,
  getDataImportEntityConfig,
  type DataImportEntityConfig,
} from '../../../core/master-data-imports/data-import-entity.config';
import { MasterDataImportsService } from '../../../core/master-data-imports/master-data-imports.service';
import { resolveMasterDataImportError } from '../data-import.util';

@Component({
  selector: 'app-data-import-wizard',
  imports: [TranslatePipe],
  templateUrl: './data-import-wizard.component.html',
  styleUrl: './data-import-wizard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataImportWizardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(MasterDataImportsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly templateBusy = signal(false);

  protected readonly entityRoute = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('entityType') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('entityType') ?? '' },
  );
  protected readonly entityConfig = computed((): DataImportEntityConfig | null =>
    getDataImportEntityConfig(this.entityRoute()),
  );

  protected readonly orderedEntities = DATA_IMPORT_ENTITIES;

  constructor() {
    effect(() => {
      const cfg = this.entityConfig();
      if (cfg && !this.hasImportPermission(cfg)) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('dataImport.noPermission'),
          `data-import-wizard-perm-${cfg.route}`,
        );
      }
    });

    effect(() => {
      this.entityRoute();
      this.selectedFile.set(null);
    });
  }

  protected hasImportPermission(cfg: DataImportEntityConfig): boolean {
    return this.auth.hasPermission(cfg.createPermission) || this.auth.tokenHasPermission(cfg.createPermission);
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile.set(input.files?.[0] ?? null);
  }

  protected downloadTemplate(): void {
    const cfg = this.entityConfig();
    if (!cfg || !this.hasImportPermission(cfg)) {
      return;
    }
    this.templateBusy.set(true);
    this.api.downloadTemplate(cfg.route).pipe(finalize(() => this.templateBusy.set(false))).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${cfg.route}-import-template.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err: unknown) => this.error.set(this.resolveError(err)),
    });
  }

  protected upload(): void {
    const cfg = this.entityConfig();
    const file = this.selectedFile();
    if (!cfg || !this.hasImportPermission(cfg)) {
      return;
    }
    if (!file) {
      this.error.set(this.i18n.translate('dataImport.fileRequired'));
      return;
    }
    this.busy.set(true);
    this.api
      .upload(cfg.route, file)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (batchPublicId) => {
          void this.router.navigate(['/app/data-import', cfg.route, batchPublicId]);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected navigateEntity(route: string): void {
    void this.router.navigate(['/app/data-import', route]);
  }

  private resolveError(err: unknown): string {
    if (err && typeof err === 'object' && 'message' in err) {
      const msg = String((err as { message?: string }).message ?? '');
      const code = 'code' in err ? String((err as { code?: string }).code ?? '') : null;
      return resolveMasterDataImportError(this.i18n, code, msg);
    }
    return this.i18n.translate('dataImport.errorGeneric');
  }
}
