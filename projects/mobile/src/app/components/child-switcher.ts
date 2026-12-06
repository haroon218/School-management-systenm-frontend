import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular';
import { Children } from '../core/children';

/** Switches between a family's children (hidden with only one). */
@Component({
  selector: 'm-child-switcher',
  imports: [IonLabel, IonSegment, IonSegmentButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if ((children.list()?.length ?? 0) > 1) {
      <ion-segment
        scrollable
        aria-label="Child"
        [value]="children.current()?.student_id"
        (ionChange)="children.select($any($event.detail.value))"
      >
        @for (c of children.list(); track c.student_id) {
          <ion-segment-button [value]="c.student_id">
            <ion-label>{{ first(c.full_name) }}</ion-label>
          </ion-segment-button>
        }
      </ion-segment>
    }
  `,
})
export class ChildSwitcher {
  protected readonly children = inject(Children);
  protected readonly first = (name: string) => name.split(' ')[0];
}
