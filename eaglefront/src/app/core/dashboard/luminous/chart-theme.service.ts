import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import type { ChartOptions } from 'chart.js';
import { I18nService } from '../../i18n/i18n.service';

@Injectable({ providedIn: 'root' })
export class ChartThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly i18n = inject(I18nService);

  palette(count = 5): string[] {
    const keys = ['--color-chart-1', '--color-chart-2', '--color-chart-3', '--color-chart-4', '--color-chart-5'];
    return keys.slice(0, count).map((k) => this.cssVar(k, '#4648d4'));
  }

  primary(): string {
    return this.cssVar('--color-primary', '#4648d4');
  }

  primaryMuted(alpha = 0.12): string {
    const primary = this.primary();
    if (primary.startsWith('#') && primary.length === 7) {
      const r = parseInt(primary.slice(1, 3), 16);
      const g = parseInt(primary.slice(3, 5), 16);
      const b = parseInt(primary.slice(5, 7), 16);
      return `rgb(${r} ${g} ${b} / ${alpha})`;
    }
    return primary;
  }

  secondary(): string {
    return this.cssVar('--color-secondary', '#5c5f61');
  }

  surfaceVariant(): string {
    return this.cssVar('--color-on-surface-variant', '#464554');
  }

  gridColor(): string {
    return this.cssVar('--color-outline-variant', '#c7c4d7');
  }

  isRtl(): boolean {
    return this.i18n.lang() === 'ar';
  }

  barOptions(extra: ChartOptions = {}): ChartOptions {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { color: this.gridColor() },
          ticks: { color: this.surfaceVariant() },
        },
        y: {
          beginAtZero: true,
          grid: { color: this.gridColor() },
          ticks: { color: this.surfaceVariant(), precision: 0 },
        },
      },
      ...extra,
    };
  }

  horizontalBarOptions(extra: ChartOptions = {}): ChartOptions {
    return this.barOptions({
      indexAxis: 'y',
      ...extra,
    });
  }

  stackedBarOptions(extra: ChartOptions = {}): ChartOptions {
    return this.barOptions({
      plugins: { legend: { position: 'bottom', rtl: this.isRtl() } },
      scales: {
        x: { stacked: true, grid: { color: this.gridColor() }, ticks: { color: this.surfaceVariant() } },
        y: { stacked: true, beginAtZero: true, grid: { color: this.gridColor() }, ticks: { color: this.surfaceVariant() } },
      },
      ...extra,
    });
  }

  doughnutOptions(extra: ChartOptions = {}): ChartOptions {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          rtl: this.isRtl(),
          labels: { color: this.surfaceVariant() },
        },
      },
      ...extra,
    };
  }

  lineOptions(extra: ChartOptions = {}): ChartOptions {
    return this.barOptions(extra);
  }

  lineDataset(data: number[], label?: string) {
    return {
      label: label ?? '',
      data,
      borderColor: this.primary(),
      backgroundColor: this.primaryMuted(),
      fill: true,
      tension: 0.35,
    };
  }

  barDataset(data: number[], colorIndex = 0, label?: string) {
    return {
      label: label ?? '',
      data,
      backgroundColor: this.palette(Math.max(data.length, colorIndex + 1))[colorIndex] ?? this.primary(),
      borderRadius: 6,
    };
  }

  multiBarDatasets(
    labels: string[],
    dataSets: number[][],
  ): { label: string; data: number[]; backgroundColor: string; borderRadius: number }[] {
    const colors = this.palette(dataSets.length);
    return dataSets.map((data, i) => ({
      label: labels[i] ?? '',
      data,
      backgroundColor: colors[i] ?? this.primary(),
      borderRadius: i === 0 ? 6 : 4,
    }));
  }

  doughnutDataset(data: number[]) {
    return {
      data,
      backgroundColor: this.palette(data.length),
      borderWidth: 0,
    };
  }

  private cssVar(name: string, fallback: string): string {
    if (!isPlatformBrowser(this.platformId)) {
      return fallback;
    }
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }
}
