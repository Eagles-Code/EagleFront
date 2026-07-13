import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
  output,
} from '@angular/core';
import { Step, StepList, Stepper } from 'primeng/stepper';
import type { AppStepItem } from '../../_base/models';

@Component({
  selector: 'app-step-wizard',
  imports: [Stepper, StepList, Step],
  template: `
    <p-stepper
      [(value)]="activeIndex"
      [linear]="linear()"
      class="app-step-wizard"
    >
      <p-step-list>
        @for (step of steps(); track trackStep($index, step); let i = $index) {
          <p-step [value]="i" [disabled]="step.disabled ?? false">
            <span class="app-step-wizard__step-label">{{ step.label }}</span>
            @if (step.description) {
              <span class="app-step-wizard__step-description">{{ step.description }}</span>
            }
          </p-step>
        }
      </p-step-list>

      <ng-content />
    </p-stepper>

    <div class="app-step-wizard__actions">
      <ng-content select="[wizardActions]" />
    </div>
  `,
  styleUrl: './app-step-wizard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-step-wizard-host',
  },
})
export class AppStepWizardComponent {
  readonly steps = input<AppStepItem[]>([]);
  readonly linear = input(false);
  readonly activeIndex = model(0);

  readonly next = output<void>();
  readonly back = output<void>();

  protected trackStep(index: number, step: AppStepItem): string {
    return `${index}-${step.label}`;
  }

  goNext(): void {
    const current = this.activeIndex();
    const max = this.steps().length - 1;

    if (current < max) {
      this.activeIndex.set(current + 1);
    }

    this.next.emit();
  }

  goBack(): void {
    const current = this.activeIndex();

    if (current > 0) {
      this.activeIndex.set(current - 1);
    }

    this.back.emit();
  }
}
