import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of, take } from 'rxjs';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { PrintDocumentKind } from '../../../../core/print-export/print-document-kinds';
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import {
  authCanExportExcel,
  authCanExportPdf,
  authCanPrintReport,
} from '../../../../core/print-export/print-export-permissions';
import { AuthService } from '../../../../core/auth/auth.service';
import { TemplateService } from '../../../../core/print-export/services/template.service';
import type { ProjectReportDto } from '../../../../core/models/project-report.model';
import type { PrintTemplateListItem } from '../../../../core/print-export/models/print-template.model';
import {
  ProjectReportsService,
  type ProjectReportType,
} from '../../../../core/projects/project-reports.service';
import {
  mapProjectReportToPrintDocument,
  projectReportFileName,
} from '../project-workspace-print.util';

@Component({
  selector: 'app-project-workspace-export-menu',
  imports: [TranslatePipe],
  templateUrl: './project-workspace-export-menu.component.html',
  styleUrl: './project-workspace-export-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectWorkspaceExportMenuComponent {
  readonly projectPublicId = input.required<string>();
  readonly projectCode = input('');
  readonly reportType = input.required<ProjectReportType>();
  readonly documentKind = input<PrintDocumentKind | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly disabled = input(false);
  readonly buttonClass = input('pws-btn pws-btn--outline');
  readonly menuLabelKey = input('projectWorkspace.actionExport');

  private readonly reportsApi = inject(ProjectReportsService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly templateService = inject(TemplateService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly menuRoot = viewChild<ElementRef<HTMLElement>>('menuRoot');

  protected readonly open = signal(false);
  protected readonly exporting = signal(false);
  protected readonly resourceCode = 'core.print-export';

  private defaultTemplatePublicId: string | null = null;

  protected canPrint(): boolean {
    return authCanPrintReport(this.auth, this.resourceCode);
  }

  protected canExportPdf(): boolean {
    return authCanExportPdf(this.auth, this.resourceCode);
  }

  protected canExportExcel(): boolean {
    return authCanExportExcel(this.auth, this.resourceCode);
  }

  protected hasAnyAction(): boolean {
    return this.canPrint() || this.canExportPdf() || this.canExportExcel();
  }

  protected toggleMenu(): void {
    if (this.disabled() || this.exporting() || !this.hasAnyAction()) {
      return;
    }
    this.open.update((value) => !value);
  }

  protected closeMenu(): void {
    this.open.set(false);
  }

  protected printReport(): void {
    this.runExport('print');
  }

  protected exportPdf(): void {
    this.runExport('pdf');
  }

  protected exportExcel(): void {
    this.runExport('excel');
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    const root = this.menuRoot()?.nativeElement;
    if (!root || root.contains(event.target as Node)) {
      return;
    }
    this.closeMenu();
  }

  private runExport(mode: 'print' | 'pdf' | 'excel'): void {
    const projectPublicId = this.projectPublicId().trim();
    if (!projectPublicId || this.exporting()) {
      return;
    }

    this.closeMenu();
    this.exporting.set(true);
    this.ensureDefaultTemplate();

    this.reportsApi
      .getReport(projectPublicId, this.reportType())
      .pipe(
        take(1),
        catchError(() => of(null)),
        finalize(() => this.exporting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((report: ProjectReportDto | null) => {
        if (!report) {
          return;
        }

        const document = mapProjectReportToPrintDocument({
          report,
          i18n: this.i18n,
          subtitle: this.subtitle(),
          documentKind: this.documentKind(),
        });
        const withTemplate = {
          ...document,
          templatePublicId: document.templatePublicId ?? this.defaultTemplatePublicId,
          documentKind: document.documentKind ?? this.documentKind(),
        };
        const options = {
          resourceCode: this.resourceCode,
          fileName: projectReportFileName(this.projectCode(), this.reportType()),
          templatePublicId: this.defaultTemplatePublicId,
          documentKind: this.documentKind(),
        };

        switch (mode) {
          case 'print':
            this.printExport.preview(withTemplate, options);
            break;
          case 'pdf':
            this.printExport.exportPdf(withTemplate, options);
            break;
          case 'excel':
            this.printExport.exportExcel(withTemplate, options);
            break;
        }
      });
  }

  private ensureDefaultTemplate(): void {
    if (this.defaultTemplatePublicId) {
      return;
    }

    this.templateService
      .listTemplates()
      .pipe(
        take(1),
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items: PrintTemplateListItem[]) => {
        const kind = this.documentKind();
        const defaultItem = kind
          ? items.find((t: PrintTemplateListItem) => t.documentKind === kind && t.isDefault)
            ?? items.find((t: PrintTemplateListItem) => t.documentKind === kind)
          : items.find((t: PrintTemplateListItem) => t.documentKind === 'tabular' && t.isDefault)
            ?? items.find((t: PrintTemplateListItem) => t.isDefault);
        this.defaultTemplatePublicId = defaultItem?.publicId ?? items[0]?.publicId ?? null;
      });
  }
}
