import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { GlobalSearchHit, GlobalSearchResult } from '../../../core/global-search/global-search.types';

@Component({
  selector: 'app-global-search-panel',
  imports: [TranslatePipe],
  templateUrl: './global-search-panel.component.html',
  styleUrl: './global-search-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'global-search-panel-host',
    '(document:keydown.escape)': 'onEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class GlobalSearchPanelComponent {
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly i18n = inject(I18nService);

  readonly open = input.required<boolean>();
  readonly query = input.required<string>();
  readonly loading = input.required<boolean>();
  readonly result = input.required<GlobalSearchResult | null>();
  readonly closed = output<void>();

  protected onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.open()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !this.host.nativeElement.contains(target)) {
      const searchInput = this.host.nativeElement
        .closest('.shell-toolbar__search-wrap')
        ?.querySelector('.shell-toolbar__search-input');
      if (searchInput?.contains(target)) {
        return;
      }
      this.closed.emit();
    }
  }

  protected onHitClick(hit: GlobalSearchHit): void {
    void this.router.navigate(hit.route);
    this.closed.emit();
  }

  protected trackHit(_index: number, hit: GlobalSearchHit): string {
    return `${hit.kind}:${hit.id}`;
  }

  protected trackSection(_index: number, section: { sectionKey: string }): string {
    return section.sectionKey;
  }
}
