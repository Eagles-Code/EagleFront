import { Pipe, PipeTransform, inject } from '@angular/core';
import { DisplayFormatService } from '../format/display-format.service';
import { CurrencyFormatService } from './currency-format.service';

@Pipe({
  name: 'currencyAmountOnly',
  standalone: true,
  pure: false,
})
export class CurrencyAmountOnlyPipe implements PipeTransform {
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly displayFormat = inject(DisplayFormatService);

  transform(value: number | null | undefined, fractionDigits?: number | null): string {
    const digits =
      fractionDigits === null || fractionDigits === undefined
        ? this.displayFormat.numberDecimalPlaces()
        : fractionDigits;
    return this.currencyFormat.formatAmount(value, digits);
  }
}
