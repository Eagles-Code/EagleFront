import { Pipe, PipeTransform, inject } from '@angular/core';
import { CurrencyFormatService } from './currency-format.service';

@Pipe({
  name: 'currencyAmount',
  standalone: true,
})
export class CurrencyAmountPipe implements PipeTransform {
  private readonly currencyFormat = inject(CurrencyFormatService);

  transform(
    value: number | null | undefined,
    currencyCode?: string | null,
    fractionDigits = 2,
  ): string {
    return this.currencyFormat.format(value, currencyCode, fractionDigits);
  }
}
