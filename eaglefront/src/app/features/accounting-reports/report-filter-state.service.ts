import { Injectable } from '@angular/core';

export interface ReportFilterState {
  branchPublicId: string;
  from: string;
  to: string;
  costCenterPublicId: string;
}

const STORAGE_KEY = 'eagle.accountingReports.filters';
const LAST_REPORT_KEY = 'eagle.accountingReports.lastReport';

@Injectable({ providedIn: 'root' })
export class ReportFilterStateService {
  read(): ReportFilterState | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as ReportFilterState;
    } catch {
      return null;
    }
  }

  write(state: ReportFilterState): void {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore quota */
    }
  }

  recordLastReport(reportKey: string, labelAr: string, labelEn: string): void {
    try {
      sessionStorage.setItem(
        LAST_REPORT_KEY,
        JSON.stringify({ reportKey, labelAr, labelEn, at: new Date().toISOString() }),
      );
    } catch {
      /* ignore */
    }
  }

  readLastReport(): { reportKey: string; labelAr: string; labelEn: string; at: string } | null {
    try {
      const raw = sessionStorage.getItem(LAST_REPORT_KEY);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as { reportKey: string; labelAr: string; labelEn: string; at: string };
    } catch {
      return null;
    }
  }
}
