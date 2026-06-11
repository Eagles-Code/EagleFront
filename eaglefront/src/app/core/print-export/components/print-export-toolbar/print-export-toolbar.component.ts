import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { AuthService } from '../../../auth/auth.service';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { authCanPrintInventoryTransfer } from '../../../inventory/inventory-transfer-permissions';
import {
  authCanExportCsv,
  authCanExportExcel,
  authCanExportPdf,
  authCanPrintReport,
} from '../../print-export-permissions';

@Component({
  selector: 'app-print-export-toolbar',
  imports: [TranslatePipe],
  templateUrl: './print-export-toolbar.component.html',
  styleUrl: './print-export-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrintExportToolbarComponent {
  readonly resourceCode = input.required<string>();
  readonly disabled = input(false);
  /** Hide the print button (e.g. when the host page renders its own). */
  readonly hidePrint = input(false);

  readonly printClick = output<void>();
  readonly exportPdfClick = output<void>();
  readonly exportExcelClick = output<void>();
  readonly exportCsvClick = output<void>();

  private readonly auth = inject(AuthService);

  protected canPrint(): boolean {
    if (this.hidePrint()) {
      return false;
    }

    const code = this.resourceCode();
    if (code === 'inventory.transfer') {
      return authCanPrintInventoryTransfer(this.auth);
    }

    return authCanPrintReport(this.auth, code);
  }

  protected canExportPdf(): boolean {
    return authCanExportPdf(this.auth, this.resourceCode());
  }

  protected canExportExcel(): boolean {
    return authCanExportExcel(this.auth, this.resourceCode());
  }

  protected canExportCsv(): boolean {
    return authCanExportCsv(this.auth, this.resourceCode());
  }
}
