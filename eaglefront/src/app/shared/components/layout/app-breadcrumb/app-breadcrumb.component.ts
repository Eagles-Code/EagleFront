import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import type { MenuItem } from 'primeng/api';
import type { BreadcrumbItemClickEvent } from 'primeng/types/breadcrumb';
import { Breadcrumb } from 'primeng/breadcrumb';
import type { AppNavItem } from '../../_base/models';

@Component({
  selector: 'app-breadcrumb',
  imports: [Breadcrumb],
  template: `
    <p-breadcrumb
      class="app-breadcrumb"
      [model]="menuItems()"
      [home]="homeItem()"
      (onItemClick)="handleItemClick($event)"
    />
  `,
  styleUrl: './app-breadcrumb.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-breadcrumb-host',
  },
})
export class AppBreadcrumbComponent {
  readonly items = input<AppNavItem[]>([]);
  readonly home = input<AppNavItem | null>(null);

  readonly itemClick = output<AppNavItem>();

  protected readonly menuItems = computed(() =>
    this.items().map((item) => this.toMenuItem(item)),
  );

  protected readonly homeItem = computed(() => {
    const home = this.home();

    if (!home) {
      return undefined;
    }

    return this.toMenuItem(home);
  });

  protected handleItemClick(event: BreadcrumbItemClickEvent): void {
    const clicked = event.item;
    const home = this.home();

    if (home && this.matchesItem(home, clicked)) {
      this.itemClick.emit(home);
      return;
    }

    const match = this.items().find((item) => this.matchesItem(item, clicked));

    if (match) {
      this.itemClick.emit(match);
    }
  }

  private toMenuItem(item: AppNavItem): MenuItem {
    return {
      label: item.label,
      routerLink: item.routerLink,
      url: item.url,
      disabled: item.disabled,
      icon: item.icon,
    };
  }

  private matchesItem(item: AppNavItem, menuItem: MenuItem): boolean {
    return (
      item.label === menuItem.label &&
      item.routerLink === menuItem.routerLink &&
      item.url === menuItem.url
    );
  }
}
