import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { PrimeTemplate } from 'primeng/api';
import { Drawer } from 'primeng/drawer';
import { AppOverlayBase } from '../../_base/app-overlay.base';

type AppDrawerPosition =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'start'
  | 'end';

type PrimeDrawerPosition = 'left' | 'right' | 'top' | 'bottom';

@Component({
  selector: 'app-drawer',
  imports: [Drawer, PrimeTemplate],
  template: `
    <p-drawer
      class="app-drawer"
      [visible]="visible()"
      [header]="header()"
      [closable]="closable()"
      [modal]="modal()"
      [dismissible]="dismissableMask()"
      [styleClass]="resolvedStyleClass()"
      [position]="resolvedPosition()"
      (visibleChange)="onVisibleChange($event)"
      (onHide)="onDrawerHide()"
    >
      <ng-content />

      <ng-template pTemplate="footer">
        <ng-content select="[drawerFooter]" />
      </ng-template>
    </p-drawer>
  `,
  styleUrl: './app-drawer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-drawer-host',
  },
})
export class AppDrawerComponent extends AppOverlayBase {
  readonly position = input<AppDrawerPosition>('start');

  protected readonly resolvedPosition = computed<PrimeDrawerPosition>(() => {
    const value = this.position();

    if (value === 'start') {
      return 'left';
    }

    if (value === 'end') {
      return 'right';
    }

    return value;
  });

  protected readonly resolvedStyleClass = computed(() => {
    const classes = ['app-drawer-panel', this.styleClass()].filter(Boolean).join(' ');
    return classes;
  });

  protected onVisibleChange(value: boolean): void {
    this.visible.set(value);
  }

  protected onDrawerHide(): void {
    this.visible.set(false);
    this.closed.emit();
  }
}
