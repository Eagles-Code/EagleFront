import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface ReportTableColumn {
  key: string;
  header: string;
  align?: 'start' | 'center' | 'end';
}

@Component({
  selector: 'app-report-table',
  imports: [],
  template: `
    <div class="report-table-wrap">
      <table class="report-table">
        <thead>
          <tr>
            @for (col of columns(); track col.key) {
              <th [class.text-end]="col.align === 'end'" [class.text-center]="col.align === 'center'">
                {{ col.header }}
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track $index) {
            <tr>
              @for (col of columns(); track col.key) {
                <td [class.text-end]="col.align === 'end'" [class.text-center]="col.align === 'center'">
                  {{ cellValue(row, col.key) }}
                </td>
              }
            </tr>
          }
        </tbody>
        @if (footerCells()?.length) {
          <tfoot>
            <tr class="report-table__foot">
              @for (cell of footerCells()!; track $index) {
                <td
                  [class.text-end]="columns()[$index]?.align === 'end'"
                  [class.text-center]="columns()[$index]?.align === 'center'"
                >
                  {{ cell }}
                </td>
              }
            </tr>
          </tfoot>
        }
      </table>
    </div>
  `,
  styles: `
    .report-table-wrap {
      overflow: auto;
    }
    .report-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
    }
    .report-table th,
    .report-table td {
      border: 1px solid #d0d5dd;
      padding: 0.35rem 0.5rem;
      vertical-align: middle;
    }
    .report-table th {
      background: #f0f2f5;
      font-weight: 600;
    }
    .text-end {
      text-align: right;
    }
    .text-center {
      text-align: center;
    }
    .report-table__foot {
      background: var(--color-primary, #1565c0);
      color: var(--color-on-primary, #fff);
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportTableComponent {
  readonly columns = input<ReportTableColumn[]>([]);
  readonly rows = input<Record<string, string>[]>([]);
  readonly footerCells = input<string[] | null>(null);

  protected cellValue(row: Record<string, string>, key: string): string {
    return row[key] ?? '';
  }
}
