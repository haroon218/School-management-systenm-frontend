import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { HealthRecord } from '../components/health-record';
import { HealthApi } from '../data-access/health.api';
import { hError, type Child, type Health } from '../data-access/health.models';

/** `/health/my` — a family's read-only view of their child's health record and recent sick-bay visits. */
@Component({
  selector: 'app-my-health-page',
  imports: [
    FormsModule,
    HealthRecord,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Health"
      description="What the school has on record, and visits to the sick bay in the last 90 days."
    >
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="mh-child">Child</label>
        <select
          uiSelect
          id="mh-child"
          class="w-48"
          [ngModel]="childId()"
          (ngModelChange)="childId.set($event)"
        >
          @for (c of children(); track c.student_id) {
            <option [value]="c.student_id">{{ c.full_name }}</option>
          }
        </select>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the record" [description]="err">
          <button uiButton variant="outline" (click)="reload()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (children() !== null && !children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school office to link your account to your child."
        />
      </ui-card>
    } @else if (health(); as h) {
      <app-health-record [health]="h" visitsTitle="Sick-bay visits (last 90 days)" />
      <p class="mt-4 text-sm text-fg-muted">
        Something out of date? Tell the school office so they can update the record.
      </p>
    } @else {
      <div class="flex flex-col gap-4">
        <ui-skeleton class="h-48" />
        <ui-skeleton class="h-40" />
      </div>
    }
  `,
})
export class MyHealthPage {
  private readonly api = inject(HealthApi);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly health = signal<Health | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.reload();
    effect(() => {
      const id = this.childId();
      if (id) untracked(() => void this.load(id));
    });
  }

  async reload(): Promise<void> {
    this.error.set(null);
    if (this.children() === null || !this.childId()) {
      try {
        const kids = await firstValueFrom(this.api.myChildren());
        this.children.set(kids);
        if (kids.length) this.childId.set(kids[0].student_id);
      } catch (e) {
        this.error.set(hError(e));
      }
    } else {
      void this.load(this.childId()!);
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.health.set(null);
    try {
      const h = await firstValueFrom(this.api.myHealth(id));
      if (this.childId() === id) this.health.set(h);
    } catch (e) {
      this.error.set(hError(e));
    }
  }
}
