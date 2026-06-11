import type { LocaleId } from '../../i18n/locale.util';
import type { PrintDocumentRequest, PrintFilterEntry } from '../models/print-document.model';

export interface DocumentDetailField {
  label: string;
  value: string;
}

export function mapDocumentDetailToDocument(options: {
  title: string;
  subtitle?: string | null;
  fields: DocumentDetailField[];
  locale: LocaleId;
  templatePublicId?: string | null;
  notes?: string | null;
}): PrintDocumentRequest {
  const filters: PrintFilterEntry[] = options.fields.map((f) => ({
    label: f.label,
    value: f.value,
  }));

  return {
    title: options.title,
    subtitle: options.subtitle ?? null,
    filters,
    columns: [
      { key: 'label', header: 'Field', order: 0, visible: true },
      { key: 'value', header: 'Value', order: 1, visible: true },
    ],
    rows: options.fields.map((f) => ({ cells: [f.label, f.value] })),
    locale: options.locale,
    direction: options.locale === 'en' ? 'ltr' : 'rtl',
    templatePublicId: options.templatePublicId ?? null,
    notes: options.notes ?? null,
  };
}
