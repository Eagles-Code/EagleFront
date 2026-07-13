import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { Paginator, type PaginatorState } from 'primeng/paginator';

@Component({
  selector: 'app-paginator',
  imports: [Paginator],
  template: `
    <p-paginator
      [first]="first()"
      [rows]="pageSize()"
      [totalRecords]="totalRecords()"
      [rowsPerPageOptions]="rowsPerPageOptions()"
      (onPageChange)="handlePageChange($event)"
      styleClass="app-paginator"
    />
  `,
  styleUrl: './app-paginator.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppPaginatorComponent {
  readonly page = model(1);
  readonly pageSize = model(10);
  readonly totalRecords = input(0);
  readonly rowsPerPageOptions = input<number[]>([10, 25, 50]);

  protected readonly first = computed(() => (this.page() - 1) * this.pageSize());

  protected handlePageChange(state: PaginatorState): void {
    if (state.rows !== undefined && state.rows !== this.pageSize()) {
      this.pageSize.set(state.rows);
    }

    if (state.first !== undefined) {
      const rows = state.rows ?? this.pageSize();
      this.page.set(Math.floor(state.first / rows) + 1);
      return;
    }

    if (state.page !== undefined) {
      this.page.set(state.page + 1);
    }
  }
}
