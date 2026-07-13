import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Timeline } from 'primeng/timeline';
import type { AppAuditTimelineEvent } from '../../_base/models';

type AppAuditTimelineAlign = 'left' | 'right' | 'alternate' | 'top' | 'bottom';

@Component({
  selector: 'app-audit-timeline',
  imports: [Timeline],
  template: `
    <p-timeline
      [value]="events()"
      [align]="align()"
      styleClass="app-audit-timeline"
    >
      <ng-template #marker let-event>
        @if (event.icon) {
          <span
            class="app-audit-timeline__marker app-audit-timeline__marker--icon"
            [style.color]="event.color ?? undefined"
          >
            <i [class]="event.icon" aria-hidden="true"></i>
          </span>
        } @else {
          <span
            class="app-audit-timeline__marker"
            [style.background]="event.color ?? undefined"
          ></span>
        }
      </ng-template>

      <ng-template #content let-event>
        <div class="app-audit-timeline__content">
          @if (event.date) {
            <time class="app-audit-timeline__date">{{ event.date }}</time>
          }

          <div class="app-audit-timeline__title">{{ event.title }}</div>

          @if (event.actor || event.action) {
            <div class="app-audit-timeline__meta">
              @if (event.actor) {
                <span class="app-audit-timeline__actor">{{ event.actor }}</span>
              }
              @if (event.actor && event.action) {
                <span class="app-audit-timeline__separator" aria-hidden="true">·</span>
              }
              @if (event.action) {
                <span class="app-audit-timeline__action">{{ event.action }}</span>
              }
            </div>
          }

          @if (event.changes) {
            <div class="app-audit-timeline__changes">{{ event.changes }}</div>
          }

          @if (event.content) {
            <div class="app-audit-timeline__body">{{ event.content }}</div>
          }
        </div>
      </ng-template>
    </p-timeline>
  `,
  styleUrl: './app-audit-timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppAuditTimelineComponent {
  readonly events = input<AppAuditTimelineEvent[]>([]);
  readonly align = input<AppAuditTimelineAlign>('left');
}
