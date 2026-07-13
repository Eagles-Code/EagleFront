import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Accordion } from 'primeng/accordion';

@Component({
  selector: 'app-accordion',
  imports: [Accordion],
  template: `
    <p-accordion
      [(value)]="value"
      [multiple]="multiple()"
      class="app-accordion"
    >
      <ng-content />
    </p-accordion>
  `,
  styleUrl: './app-accordion.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-accordion-host',
  },
})
export class AppAccordionComponent {
  readonly multiple = input(false);
  readonly value = model<string | number | string[] | number[] | null | undefined>(
    undefined,
  );
}
