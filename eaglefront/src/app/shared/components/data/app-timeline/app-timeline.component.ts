import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Timeline } from 'primeng/timeline';
import type { AppTimelineEvent } from '../../_base/models';

type AppTimelineAlign = 'left' | 'right' | 'alternate' | 'top' | 'bottom';

@Component({
  selector: 'app-timeline',
  imports: [Timeline],
  template: `
    <p-timeline
      [value]="events()"
      [align]="align()"
      styleClass="app-timeline"
    >
      <ng-template #marker let-event>
        @if (event.icon) {
          <span
            class="app-timeline__marker app-timeline__marker--icon"
            [style.color]="event.color ?? undefined"
          >
            <i [class]="event.icon" aria-hidden="true"></i>
          </span>
        } @else {
          <span
            class="app-timeline__marker"
            [style.background]="event.color ?? undefined"
          ></span>
        }
      </ng-template>

      <ng-template #content let-event>
        <div class="app-timeline__content">
          @if (event.date) {
            <time class="app-timeline__date">{{ event.date }}</time>
          }
          <div class="app-timeline__title">{{ event.title }}</div>
          @if (event.content) {
            <div class="app-timeline__body">{{ event.content }}</div>
          }
        </div>
      </ng-template>
    </p-timeline>
  `,
  styleUrl: './app-timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppTimelineComponent {
  readonly events = input<AppTimelineEvent[]>([]);
  readonly align = input<AppTimelineAlign>('left');
}
