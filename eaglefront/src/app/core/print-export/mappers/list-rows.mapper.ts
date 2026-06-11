import type { LocaleId } from '../../i18n/locale.util';
import { mapTabularReportToDocument, type TabularReportMapperInput } from './tabular-report.mapper';

export function mapListRowsToDocument(
  input: Omit<TabularReportMapperInput, 'locale'> & { locale: LocaleId },
) {
  return mapTabularReportToDocument(input);
}
