import type { LocaleId } from '../../i18n/locale.util';
import { formatDecimalValue } from '../../format/display-format.util';

export interface LumChartBar {
  label: string;
  value: number;
}

export interface LumGroupedBar {
  label: string;
  values: number[];
}

/** Locale-aware numeric label for chart KPIs and axis values. */
export function lumFormatValue(value: number, decimalPlaces: number, lang: LocaleId): string {
  return formatDecimalValue(value, decimalPlaces, lang);
}

export function lumBarHeightPercent(bars: LumChartBar[], value: number): number {
  const max = Math.max(...bars.map((b) => b.value), 1);
  if (value <= 0) {
    return 4;
  }
  return Math.max(8, Math.round((value / max) * 100));
}

export function lumGroupedBarHeightPercent(bars: LumGroupedBar[], value: number): number {
  const max = Math.max(...bars.flatMap((b) => b.values), 1);
  if (value <= 0) {
    return 4;
  }
  return Math.max(8, Math.round((value / max) * 100));
}

export function lumLineChartPoints(bars: LumChartBar[]): string {
  if (!bars.length) {
    return '';
  }
  const w = 100;
  const h = 40;
  const max = Math.max(...bars.map((b) => b.value), 1);
  const step = bars.length > 1 ? w / (bars.length - 1) : 0;
  return bars
    .map((bar, i) => {
      const x = bars.length > 1 ? i * step : w / 2;
      const y = h - (bar.value / max) * (h - 4) - 2;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
}

export function lumLineChartAreaPoints(bars: LumChartBar[]): string {
  const line = lumLineChartPoints(bars);
  if (!line) {
    return '';
  }
  const w = 100;
  const h = 40;
  const lastX = bars.length > 1 ? w : w / 2;
  return `${line} L${lastX},${h} L0,${h} Z`;
}

export type LumKpiTone = 'purple' | 'teal' | 'indigo' | 'neutral';

export function lumKpiToneByIndex(index: number): LumKpiTone {
  const tones: LumKpiTone[] = ['purple', 'teal', 'indigo'];
  return tones[index % tones.length] ?? 'purple';
}

export function lumFinanceKpiToneByIndex(index: number): LumKpiTone {
  const map: LumKpiTone[] = ['neutral', 'purple', 'neutral', 'teal'];
  return map[index % map.length] ?? 'neutral';
}
