import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { HsError } from '../components/error-alert';
import { HostelApi } from '../data-access/hostel.api';
import {
  MEALS,
  WEEKDAYS,
  hsError,
  served,
  type Hostel,
  type Meal,
  type MenuItem,
} from '../data-access/hostel.models';
import { MANAGE } from '../data-access/hostel.perms';

/** `/hostel/:id/menu` — the week's meals; wardens with hostel.manage edit it in place. */
@Component({
  selector: 'app-hostel-menu-page',
  imports: [
    FormsModule,
    HsError,
    RouterLink,
    UiButton,
    UiCard,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="hostel() ? hostel()!.name + ' · Mess menu' : 'Mess menu'"
      description="What is served each day of the week."
    >
      <a uiButton variant="ghost" icon="arrow-left" [routerLink]="['/hostel', id()]">Rooms</a>
      @if (canEdit() && grid()) {
        <button uiButton [loading]="saving()" (click)="save()">Save menu</button>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the menu" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (grid(); as g) {
      <app-hs-error [message]="saveError()" />
      @if (!canEdit() && !hasAny()) {
        <ui-card>
          <ui-empty-state
            icon="calendar"
            title="No menu yet"
            description="The warden hasn't set this week's meals."
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="border-b border-border text-left text-xs text-fg-muted">
                <tr>
                  <th class="px-4 py-2 font-medium">Day</th>
                  @for (m of meals; track m[0]) {
                    <th class="px-4 py-2 font-medium">{{ m[1] }}</th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (d of days; track d[0]; let i = $index) {
                  <tr>
                    <th scope="row" class="px-4 py-2 text-left font-medium text-fg">{{ d[1] }}</th>
                    @for (m of meals; track m[0]; let j = $index) {
                      <td class="min-w-40 px-2 py-1.5 align-top">
                        @if (canEdit()) {
                          <input
                            uiInput
                            maxlength="300"
                            [attr.aria-label]="d[1] + ' ' + m[1]"
                            [ngModel]="g[i][j]"
                            (ngModelChange)="g[i][j] = $event"
                          />
                        } @else {
                          <span class="block px-2 py-1" [class.text-fg-muted]="!g[i][j]">{{
                            g[i][j] || '—'
                          }}</span>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </ui-card>
      }
    } @else {
      <ui-card><ui-skeleton class="h-64" /></ui-card>
    }
  `,
})
export class MenuPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(HostelApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly days = WEEKDAYS;
  protected readonly meals = MEALS;
  protected readonly hostel = signal<Hostel | null>(null);
  /** grid[day][meal] in WEEKDAYS × MEALS order. */
  protected readonly grid = signal<string[][] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly canEdit = computed(() => this.auth.canAny(MANAGE));

  ngOnInit(): void {
    void this.load();
  }

  protected hasAny(): boolean {
    return !!this.grid()?.some((r) => r.some(Boolean));
  }

  private toGrid(menu: MenuItem[]): string[][] {
    return WEEKDAYS.map(([d]) => MEALS.map(([m]) => served(menu, d, m)));
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.grid.set(null);
    try {
      const [h, menu] = await Promise.all([
        firstValueFrom(this.api.get(this.id())),
        firstValueFrom(this.api.menu(this.id())),
      ]);
      this.hostel.set(h);
      this.grid.set(this.toGrid(menu));
    } catch (e) {
      this.error.set(hsError(e));
    }
  }

  protected async save(): Promise<void> {
    const g = this.grid();
    if (!g || this.saving()) return;
    this.saveError.set(null);
    const items: MenuItem[] = [];
    WEEKDAYS.forEach(([d], i) =>
      MEALS.forEach(([m], j) => {
        const v = g[i][j]?.trim();
        if (v) items.push({ weekday: d, meal: m as Meal, items: v });
      }),
    );
    this.saving.set(true);
    try {
      this.grid.set(this.toGrid(await firstValueFrom(this.api.setMenu(this.id(), items))));
      this.toast.success('Menu saved');
    } catch (e) {
      this.saveError.set(hsError(e, 'Couldn’t save the menu.'));
    } finally {
      this.saving.set(false);
    }
  }
}
