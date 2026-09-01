import { Pipe, PipeTransform, inject } from '@angular/core';
import { DisplayFormatService } from '../format/display-format.service';

@Pipe({
  name: 'decimalFormat',
  standalone: true,
  pure: false,
})
export class DecimalFormatPipe implements PipeTransform {
  private readonly displayFormat = inject(DisplayFormatService);

  transform(value: number | null | undefined): string {
    return this.displayFormat.formatDecimal(value);
  }
}
