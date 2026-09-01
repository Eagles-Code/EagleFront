import { partsToIsoDate } from '../../format/display-format.util';

export interface CalendarDayCell {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  disabled: boolean;
}

const WEEKDAY_LABELS_AR = ['أ', 'إ', 'ث', 'أ', 'خ', 'ج', 'س'];
const WEEKDAY_LABELS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function weekdayLabels(lang: 'ar' | 'en', weekStartsOn: number): string[] {
  const base = lang === 'ar' ? WEEKDAY_LABELS_AR : WEEKDAY_LABELS_EN;
  return [...base.slice(weekStartsOn), ...base.slice(0, weekStartsOn)];
}

export function buildMonthGrid(
  year: number,
  month: number,
  weekStartsOn: number,
  selectedIso: string | null,
  minIso: string | null,
  maxIso: string | null,
  todayIso: string,
): CalendarDayCell[] {
  const first = new Date(year, month - 1, 1);
  const firstDow = first.getDay();
  const offset = (firstDow - weekStartsOn + 7) % 7;
  const start = new Date(year, month - 1, 1 - offset);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = partsToIsoDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
    const inMonth = d.getMonth() === month - 1;
    const disabled =
      (!!minIso && iso < minIso) || (!!maxIso && iso > maxIso);
    cells.push({
      iso,
      day: d.getDate(),
      inMonth,
      isToday: iso === todayIso,
      isSelected: !!selectedIso && iso === selectedIso,
      disabled,
    });
  }
  return cells;
}

export function todayIsoDate(): string {
  const now = new Date();
  return partsToIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function monthTitle(year: number, month: number, lang: 'ar' | 'en'): string {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'long', year: 'numeric' });
}
