import { Injectable, inject } from '@angular/core';
import { catchError, forkJoin, map, of, type Observable } from 'rxjs';
import { I18nService } from '../i18n/i18n.service';
import type { LocaleId } from '../i18n/locale.util';
import type { TransactionDetailDto } from '../models/transaction.model';
import { PartnersService } from '../partners/partners.service';
import { PrintExportFacade } from '../print-export/services/print-export-facade.service';
import type { PrintDocumentRequest } from '../print-export/models/print-document.model';
import { buildTransactionPrintDocument } from '../../features/treasury/transaction-print.util';
import {
  buildTransactionPartyLabelMaps,
  resolveTransactionPrintParties,
} from '../../features/treasury/transaction-print-parties.util';
import { BankAccountsLookupService } from './bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from './electronic-wallets-lookup.service';
import { SafesLookupService } from './safes-lookup.service';

@Injectable({ providedIn: 'root' })
export class TransactionPrintService {
  private readonly i18n = inject(I18nService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly partnersApi = inject(PartnersService);

  buildPrintDocument(detail: TransactionDetailDto): Observable<PrintDocumentRequest> {
    const lang = this.i18n.lang() as LocaleId;
    const branchId = detail.branchPublicId?.trim() || '';

    return forkJoin({
      safes: branchId
        ? this.safesApi.lookup(branchId).pipe(catchError(() => of([])))
        : of([]),
      banks: this.banksApi.lookup().pipe(catchError(() => of([]))),
      wallets: this.walletsApi.lookup().pipe(catchError(() => of([]))),
      partners: this.partnersApi.lookupParents({ includeInactive: true }).pipe(catchError(() => of([]))),
    }).pipe(
      map(({ safes, banks, wallets, partners }) => {
        const labelMaps = buildTransactionPartyLabelMaps(lang, safes, banks, wallets, partners);
        const parties = resolveTransactionPrintParties(detail, labelMaps, this.i18n);
        return buildTransactionPrintDocument(detail, this.i18n, parties);
      }),
    );
  }

  preview(detail: TransactionDetailDto): void {
    this.buildPrintDocument(detail).subscribe({
      next: (doc) => {
        const docNo = detail.documentNo?.trim() || detail.publicId;
        this.printExport.preview(doc, {
          resourceCode: 'treasury.transaction',
          fileName: `transaction-${docNo}`,
          documentKind: 'treasury-transaction',
        });
      },
    });
  }
}
