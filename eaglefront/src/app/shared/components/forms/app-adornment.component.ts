import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';

/**
 * Shared prefix / suffix / icon shell for text-like controls.
 * Projects the control via default ng-content; optional icon classes or slots.
 */
@Component({
  selector: 'app-adornment',
  standalone: true,
  imports: [IconField, InputIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app-adornment.component.scss',
  template: `
    <p-iconfield [iconPosition]="iconPosition()">
      @if (prefixIcon()) {
        <p-inputicon [class]="prefixIcon()" />
      }
      <ng-content select="[adornmentPrefix]" />
      <ng-content />
      <ng-content select="[adornmentSuffix]" />
      @if (suffixIcon()) {
        <p-inputicon [class]="suffixIcon()" />
      }
    </p-iconfield>
  `,
})
export class AppAdornmentComponent {
  readonly prefixIcon = input<string | null>(null);
  readonly suffixIcon = input<string | null>(null);
  readonly iconPosition = input<'left' | 'right'>('left');
}
