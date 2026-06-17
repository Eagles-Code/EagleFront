/** Shared print layout CSS for preview, print, and DOM measurement. */
export const PRINT_PREVIEW_LAYOUT_STYLES = `
  .print-page { display: flex; flex-direction: column; width: 210mm; min-height: 297mm; line-height: 1.45; box-sizing: border-box; }
  .print-header { flex: 0 0 auto; margin: 0 0 6px; padding: 0; }
  .print-page--anchored-footer { min-height: 297mm; }
  .print-page--anchored-footer .print-body { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; }
  .print-page--anchored-footer .print-footer { margin-top: auto; }
  .print-body { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; }
  .print-body__content { flex: 0 0 auto; display: flex; flex-direction: column; gap: 6px; padding: 8px; box-sizing: border-box; }
  .print-body__spacer { flex: 1 1 auto; min-height: 0; }
  .print-footer { flex: 0 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; margin: 0; border-top: 1px solid #d0d5dd; padding: 6px 8px 0; font-size: 0.75rem; color: #555; }
  .header-brand-row { display: flex; align-items: center; justify-content: flex-start; gap: 8px; margin: 0 0 6px; padding: 0 0 6px; border-bottom: 1px solid #d0d5dd; direction: ltr; }
  .header-brand-row__logo { display: flex; align-items: center; flex: 0 0 auto; max-width: 38%; line-height: 0; }
  .header-logo { display: block; max-width: 45mm; width: auto; height: auto; object-fit: contain; }
  .header-brand-row__company { flex: 0 1 auto; margin-left: auto; max-width: 58%; text-align: right; direction: rtl; }
  .company-name { font-weight: 700; font-size: 1.05rem; text-align: right; line-height: 1.3; }
  .company-meta { margin-top: 2px; font-size: 0.75rem; color: #555; text-align: right; }
  .header-title-block { text-align: center; margin: 4px 0 6px; }
  .report-title { margin: 0; font-size: 1.15rem; font-weight: 700; text-align: center; }
  .report-subtitle { margin: 3px 0 0; font-size: 0.82rem; color: #555; text-align: center; }
  .report-meta-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 10px; margin: 4px 0 2px; padding: 4px 6px; border-radius: 4px; background: #f4f6f9; font-size: 0.76rem; color: #444; }
  .report-meta-item--page { font-weight: 600; }
  .report-meta-sep { color: #aab; }
  .meta-label { font-weight: 600; color: #334; }
  .print-filters { flex: 0 0 auto; margin: 0 0 6px; padding: 6px 8px; border: 1px solid #e2e6ec; border-radius: 4px; background: #fafbfc; }
  .filters { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 0; font-size: 0.78rem; }
  .summary-cards { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
  .summary-card { flex: 1 1 8rem; border: 1px solid #d0d5dd; border-radius: 4px; padding: 6px 8px; background: #f8f9fb; }
  .summary-label { font-size: 0.72rem; color: #555; }
  .summary-value { font-weight: 700; margin-top: 2px; }
  .data-table { width: 100%; border-collapse: collapse; margin: 0; table-layout: fixed; flex: 0 0 auto; }
  .data-table tr { page-break-inside: avoid; break-inside: avoid; }
  .data-table th, .data-table td { border: 1px solid #d0d5dd; padding: 2px 6px; vertical-align: middle; text-align: center; word-break: break-word; line-height: 1.25; box-sizing: border-box; }
  .data-table tr { page-break-inside: avoid; break-inside: avoid; }
  .totals, .signatures, .summary-cards { page-break-inside: avoid; break-inside: avoid; }
  .report-printed-by, .company-branch, .footer-generated, .footer-confidential { font-size: 0.75rem; color: #555; }
  .data-table th[style*='text-align:right'], .data-table td[style*='text-align:right'] { text-align: right !important; }
  .data-table th { background: #f0f2f5; font-weight: 600; }
  .data-table tr.alt td { background: #fafbfc; }
  .data-table--footer-row { margin: 0; }
  .data-table--footer-row td { background: #e8f0fa; font-weight: 600; }
  .totals { margin: 0; margin-inline-start: auto; width: min(100%, 22rem); padding-top: 6px; border-top: 1px solid #d0d5dd; }
  .total-line { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; font-size: 0.85rem; }
  .total-line--emphasis { font-weight: 700; font-size: 0.92rem; padding-top: 4px; margin-top: 2px; border-top: 1px dashed #d0d5dd; }
  .notes { margin: 0; font-size: 0.8rem; color: #555; }
  .notes-body { display: block; margin-top: 4px; white-space: pre-wrap; line-height: 1.5; }
  .cell-product-image { display: block; margin: 0 auto; width: 20mm; height: 20mm; max-width: 20mm; max-height: 20mm; object-fit: contain; }
  .data-table td.cell-image { width: 24mm; max-width: 24mm; min-height: 0; height: auto; padding: 2px !important; }
  .signatures { display: flex; flex-wrap: wrap; gap: 12px; margin: 0; }
  .signature-line { width: 10rem; border-bottom: 1px solid #999; margin-bottom: 4px; height: 1.75rem; }
`;
