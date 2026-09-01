import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../auth/auth.service';
import { I18nService } from '../i18n/i18n.service';
import { PARTNERS_PARTNER_PERMISSIONS } from '../partners/partners-permissions';
import { ProductsService } from '../products/products.service';
import { PartnersService } from '../partners/partners.service';
import { SalesInvoicesService } from '../sales/sales-invoices.service';
import { PurchaseInvoicesService } from '../purchases/purchase-invoices.service';
import { SALES_INVOICE_PERMISSIONS } from '../sales/sales-invoice-permissions';
import { PURCHASE_INVOICE_PERMISSIONS } from '../purchases/purchase-invoice-permissions';
import {
  SHELL_NAV_SECTIONS,
  type ShellNavItem,
} from '../../features/shell/shell-nav.config';
import type {
  GlobalSearchHit,
  GlobalSearchResult,
  GlobalSearchSection,
} from './global-search.types';

const ENTITY_PAGE_SIZE = 5;
const NAV_HIT_LIMIT = 8;
const MIN_ENTITY_QUERY_LENGTH = 2;

const PRODUCT_VIEW = 'catalog.product.view';

@Injectable({ providedIn: 'root' })
export class GlobalSearchService {
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly products = inject(ProductsService);
  private readonly partners = inject(PartnersService);
  private readonly salesInvoices = inject(SalesInvoicesService);
  private readonly purchaseInvoices = inject(PurchaseInvoicesService);

  search(query: string): Observable<GlobalSearchResult> {
    const term = query.trim();
    if (!term) {
      return of({ sections: [] });
    }

    const navHits = this.searchNav(term);
    if (term.length < MIN_ENTITY_QUERY_LENGTH) {
      return of(this.buildResult(navHits, [], [], [], []));
    }

    return forkJoin({
      products: this.searchProducts(term),
      partners: this.searchPartners(term),
      salesInvoices: this.searchSalesInvoices(term),
      purchaseInvoices: this.searchPurchaseInvoices(term),
    }).pipe(
      map(({ products, partners, salesInvoices, purchaseInvoices }) =>
        this.buildResult(navHits, products, partners, salesInvoices, purchaseInvoices),
      ),
    );
  }

  private searchNav(term: string): GlobalSearchHit[] {
    void this.auth.user();
    const q = term.toLowerCase();
    const hits: GlobalSearchHit[] = [];

    for (const section of SHELL_NAV_SECTIONS) {
      const sectionLabel = this.i18n.translate(section.labelKey).toLowerCase();
      for (const item of section.items) {
        if (!this.canShowNavItem(item)) {
          continue;
        }
        const label = this.i18n.translate(item.labelKey);
        if (!this.matchesNavQuery(q, label, sectionLabel, item.path)) {
          continue;
        }
        hits.push({
          kind: 'page',
          id: item.path,
          title: label,
          subtitle: this.i18n.translate(section.labelKey),
          route: [item.path],
          icon: item.icon,
          sectionKey: 'shell.search.sections.pages',
        });
        if (hits.length >= NAV_HIT_LIMIT) {
          return hits;
        }
      }
    }

    return hits;
  }

  private searchProducts(term: string): Observable<GlobalSearchHit[]> {
    if (!this.hasPermission(PRODUCT_VIEW)) {
      return of([]);
    }
    return this.products
      .listPaged({ pageNumber: 1, pageSize: ENTITY_PAGE_SIZE, search: term })
      .pipe(
        map((page) =>
          page.items.map((row) => ({
            kind: 'product' as const,
            id: row.publicId,
            title: this.localizedName(row.nameAr, row.nameEn),
            subtitle: [row.code, row.sku].filter(Boolean).join(' · ') || undefined,
            route: ['/app/products/products', row.publicId, 'edit'],
            icon: 'inventory_2',
            sectionKey: 'shell.search.sections.products',
          })),
        ),
        catchError(() => of([])),
      );
  }

  private searchPartners(term: string): Observable<GlobalSearchHit[]> {
    if (!this.hasPermission(PARTNERS_PARTNER_PERMISSIONS.view)) {
      return of([]);
    }
    return this.partners
      .listPaged({ pageNumber: 1, pageSize: ENTITY_PAGE_SIZE, search: term })
      .pipe(
        map((page) =>
          page.items.map((row) => ({
            kind: 'partner' as const,
            id: row.publicId,
            title: this.localizedName(row.nameAr, row.nameEn),
            subtitle: row.code,
            route: ['/app/partners', row.publicId],
            icon: 'handshake',
            sectionKey: 'shell.search.sections.partners',
          })),
        ),
        catchError(() => of([])),
      );
  }

  private searchSalesInvoices(term: string): Observable<GlobalSearchHit[]> {
    if (!this.hasPermission(SALES_INVOICE_PERMISSIONS.view)) {
      return of([]);
    }
    return this.salesInvoices
      .listPaged({ pageNumber: 1, pageSize: ENTITY_PAGE_SIZE, search: term })
      .pipe(
        map((page) =>
          page.items.map((row) => ({
            kind: 'salesInvoice' as const,
            id: row.publicId,
            title: row.documentNo,
            subtitle: this.localizedName(row.customerNameAr, row.customerNameEn),
            route: ['/app/sales/invoices', row.publicId],
            icon: 'receipt_long',
            sectionKey: 'shell.search.sections.salesInvoices',
          })),
        ),
        catchError(() => of([])),
      );
  }

  private searchPurchaseInvoices(term: string): Observable<GlobalSearchHit[]> {
    if (!this.hasPermission(PURCHASE_INVOICE_PERMISSIONS.view)) {
      return of([]);
    }
    return this.purchaseInvoices
      .listPaged({ pageNumber: 1, pageSize: ENTITY_PAGE_SIZE, search: term })
      .pipe(
        map((page) =>
          page.items.map((row) => ({
            kind: 'purchaseInvoice' as const,
            id: row.publicId,
            title: row.documentNo,
            subtitle: this.localizedName(row.supplierNameAr, row.supplierNameEn),
            route: ['/app/purchases/invoices', row.publicId],
            icon: 'receipt',
            sectionKey: 'shell.search.sections.purchaseInvoices',
          })),
        ),
        catchError(() => of([])),
      );
  }

  private buildResult(
    navHits: GlobalSearchHit[],
    products: GlobalSearchHit[],
    partners: GlobalSearchHit[],
    salesInvoices: GlobalSearchHit[],
    purchaseInvoices: GlobalSearchHit[],
  ): GlobalSearchResult {
    const sections: GlobalSearchSection[] = [];
    if (navHits.length) {
      sections.push({ sectionKey: 'shell.search.sections.pages', hits: navHits });
    }
    if (products.length) {
      sections.push({ sectionKey: 'shell.search.sections.products', hits: products });
    }
    if (partners.length) {
      sections.push({ sectionKey: 'shell.search.sections.partners', hits: partners });
    }
    if (salesInvoices.length) {
      sections.push({ sectionKey: 'shell.search.sections.salesInvoices', hits: salesInvoices });
    }
    if (purchaseInvoices.length) {
      sections.push({ sectionKey: 'shell.search.sections.purchaseInvoices', hits: purchaseInvoices });
    }
    return { sections };
  }

  private matchesNavQuery(
    query: string,
    label: string,
    sectionLabel: string,
    path: string,
  ): boolean {
    const haystacks = [
      label.toLowerCase(),
      sectionLabel,
      path.replace(/^\/app\/?/, '').replace(/\//g, ' '),
    ];
    return haystacks.some((h) => h.includes(query));
  }

  private canShowNavItem(item: ShellNavItem): boolean {
    const aliases = item.viewPermissions?.filter((p) => p.trim().length > 0);
    if (aliases?.length) {
      return aliases.some((p) => this.hasPermission(p));
    }
    const perm = item.viewPermission?.trim();
    if (!perm) {
      return true;
    }
    return this.hasPermission(perm);
  }

  private hasPermission(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  private localizedName(nameAr: string, nameEn: string): string {
    return this.i18n.lang() === 'ar'
      ? nameAr?.trim() || nameEn?.trim() || ''
      : nameEn?.trim() || nameAr?.trim() || '';
  }
}
