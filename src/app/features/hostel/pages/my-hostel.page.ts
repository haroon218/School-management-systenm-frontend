import { DatePipe } from '@angular/common';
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
import { HostelApi } from '../data-access/hostel.api';
import { hsError, type Child, type MyStay } from '../data-access/hostel.models';

/** `/hostel/my` — where a family's child stays and who to call. */
@Component({
  selector: 'app-my-hostel-page',
  imports: [
    DatePipe,
    FormsModule,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Hostel" description="Where your child stays and who to contact.">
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
        <ui-empty-state icon="circle-alert" title="Couldn't load the hostel" [description]="err">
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
    } @else if (items(); as list) {
      @if (!list.length) {
        <ui-card>
          <ui-empty-state
            icon="home"
            title="Not in the hostel"
            description="Your child isn't placed in a school hostel."
          />
        </ui-card>
      } @else {
        <div class="grid gap-4 md:grid-cols-2">
          @for (s of list; track s.id) {
            <ui-card [attr.data-testid]="'my-stay-' + s.hostel_name">
              <h2 class="mb-2 font-semibold text-fg">{{ s.hostel_name }}</h2>
              <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt class="text-fg-muted">Room</dt>
                <dd>{{ s.room_no }} ({{ s.floor }}), bed {{ s.bed_no }}</dd>
                <dt class="text-fg-muted">From</dt>
                <dd>
                  {{ s.from_date | date: 'd MMM y' }}
                  @if (s.to_date) {
                    to {{ s.to_date | date: 'd MMM y' }}
                  }
                </dd>
                @if (s.warden_name) {
                  <dt class="text-fg-muted">Warden</dt>
                  <dd>
                    {{ s.warden_name }}
                    @if (s.warden_phone) {
                      ·
                      <a
                        class="text-primary-600 hover:underline"
                        [href]="'tel:' + s.warden_phone"
                        >{{ s.warden_phone }}</a
                      >
                    }
                  </dd>
                }
                @if (s.hostel_phone) {
                  <dt class="text-fg-muted">Hostel</dt>
                  <dd>
                    <a class="text-primary-600 hover:underline" [href]="'tel:' + s.hostel_phone">{{
                      s.hostel_phone
                    }}</a>
                  </dd>
                }
                @if (s.address) {
                  <dt class="text-fg-muted">Address</dt>
                  <dd>{{ s.address }}</dd>
                }
              </dl>
            </ui-card>
          }
        </div>
      }
    } @else {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    }
  `,
})
export class MyHostelPage {
  private readonly api = inject(HostelApi);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly items = signal<MyStay[] | null>(null);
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
    const id = this.childId();
    if (id) return this.load(id);
    try {
      const kids = await firstValueFrom(this.api.myChildren());
      this.children.set(kids);
      if (kids.length) this.childId.set(kids[0].student_id);
    } catch (e) {
      this.error.set(hsError(e));
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(this.api.mine(id));
      if (this.childId() === id) this.items.set(list);
    } catch (e) {
      this.error.set(hsError(e));
    }
  }
}
