import { DestroyRef, Directive, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Subject,
  switchMap,
  of,
  from,
  catchError,
  tap,
  timer,
  map,
  type Observable,
} from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';
import { AppFormControlBase } from './app-form-control.base';
import type {
  AppOptionsLoader,
  AppOptionsLoadRequest,
  AppRemoteOptionsResult,
} from './app-remote-options.models';

/**
 * Shared async search / remote / debounce / infinite-scroll for option controls.
 * Extend this instead of re-implementing loaders per select widget.
 */
@Directive()
export abstract class AppAsyncOptionsBase<TValue, TOption = unknown> extends AppFormControlBase<TValue> {
  private readonly destroyRef = inject(DestroyRef);
  private readonly search$ = new Subject<string>();
  private readonly loadMore$ = new Subject<void>();
  private requestSeq = 0;

  readonly debounceMs = input(300);
  readonly pageSize = input(20);
  readonly optionsLoader = input<AppOptionsLoader<TOption> | null>(null);

  /** Emitted when no optionsLoader is set — parent handles search (e.g. local filter). */
  readonly search = output<string>();

  /** Flat / accumulated options for the panel. */
  protected readonly asyncOptions = signal<TOption[]>([]);
  protected readonly asyncLoading = signal(false);
  protected readonly hasMore = signal(false);
  protected readonly currentQuery = signal('');
  protected readonly currentPage = signal(1);

  constructor() {
    super();

    this.search$
      .pipe(
        switchMap((query) => timer(this.debounceMs()).pipe(map(() => query))),
        distinctUntilChanged(),
        switchMap((query) => this.runLoad(query, 1, false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.loadMore$
      .pipe(
        switchMap(() => {
          if (!this.hasMore() || this.asyncLoading()) {
            return of(null);
          }
          return this.runLoad(this.currentQuery(), this.currentPage() + 1, true);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  /** Trigger a debounced search (completeMethod / filter). */
  protected requestSearch(query: string): void {
    const loader = this.optionsLoader();
    if (!loader) {
      this.search.emit(query);
      return;
    }
    this.search$.next(query ?? '');
  }

  /** Append next page when the panel scrolls to the end. */
  protected requestLoadMore(): void {
    if (!this.optionsLoader()) {
      return;
    }
    this.loadMore$.next();
  }

  protected isBusy(): boolean {
    return this.loading() || this.asyncLoading();
  }

  protected override isInteractionBlocked(): boolean {
    return this.disabled() || this.formDisabled() || this.isBusy();
  }

  private runLoad(
    query: string,
    page: number,
    append: boolean,
  ): Observable<AppRemoteOptionsResult<TOption> | null> {
    const loader = this.optionsLoader();
    if (!loader) {
      return of(null);
    }

    const seq = ++this.requestSeq;
    const request: AppOptionsLoadRequest = {
      query,
      page,
      pageSize: this.pageSize(),
    };

    this.asyncLoading.set(true);

    return from(Promise.resolve(loader(request))).pipe(
      tap((result) => {
        if (seq !== this.requestSeq) {
          return;
        }
        const items = result.items ?? [];
        this.currentQuery.set(query);
        this.currentPage.set(page);
        this.asyncOptions.set(append ? [...this.asyncOptions(), ...items] : items);
        const hasMore =
          result.hasMore ??
          (result.total != null
            ? this.asyncOptions().length < result.total
            : items.length >= this.pageSize());
        this.hasMore.set(hasMore);
        this.asyncLoading.set(false);
      }),
      catchError(() => {
        if (seq === this.requestSeq) {
          if (!append) {
            this.asyncOptions.set([]);
          }
          this.hasMore.set(false);
          this.asyncLoading.set(false);
        }
        return of(null);
      }),
    );
  }
}
