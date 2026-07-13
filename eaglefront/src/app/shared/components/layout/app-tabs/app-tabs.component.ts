import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Tab, TabList, Tabs } from 'primeng/tabs';
import type { AppTabItem } from '../../_base/models';

@Component({
  selector: 'app-tabs',
  imports: [Tabs, TabList, Tab],
  template: `
    <p-tabs [(value)]="activeIndex" class="app-tabs">
      <p-tablist>
        @for (tab of tabs(); track trackTab($index, tab); let i = $index) {
          <p-tab [value]="tabValueFor(tab, i)" [disabled]="tab.disabled ?? false">
            @if (tab.icon) {
              <i [class]="tab.icon" aria-hidden="true"></i>
            }
            {{ tab.header }}
          </p-tab>
        }
      </p-tablist>

      <ng-content />
    </p-tabs>
  `,
  styleUrl: './app-tabs.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-tabs-host',
  },
})
export class AppTabsComponent {
  readonly tabs = input<AppTabItem[]>([]);
  readonly activeIndex = model(0);

  protected trackTab(index: number, tab: AppTabItem): string | number {
    return tab.value ?? index;
  }

  protected tabValueFor(tab: AppTabItem, index: number): string | number {
    return tab.value ?? index;
  }
}
