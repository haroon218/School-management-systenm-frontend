import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toProblem } from '../../../core/http/api.models';
import { AuthService } from '../../../core/auth/auth.service';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiMenu,
  UiMenuItem,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { FeesNav } from '../components/fees-nav';
import { StructureDrawer, type StructureDrawerData } from '../components/structure.drawer';
import {
  FEES_ERRORS,
  FREQ_SHORT,
  type FeeStructure,
  normCategory,
} from '../data-access/fees.models';
import { StructuresStore, cellKey } from '../data-access/structures.store';

/** /fees/setup/structures — class × fee head amounts for the switcher year, plus category variants. */
@Component({
  selector: 'app-structures-page',
  imports: [
    CdkMenuTrigger,
    FeesNav,
    FormsModule,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiMenu,
    UiMenuItem,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  providers: [StructuresStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Fee setup"
      description="What each class pays this year. Amounts are per charge; open a class for frequency, months and installments."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Fee structures' }]"
    >
      @if (!store.readOnly() && store.otherYears().length && canManage) {
        <button
          uiButton
          variant="outline"
          icon="copy"
          [cdkMenuTriggerFor]="copyMenu"
          [loading]="copying()"
        >
          Copy from year
        </button>
        <ng-template #copyMenu>
          <ui-menu>
            @for (y of store.otherYears(); track y.id) {
              <button uiMenuItem (click)="copy(y.id, y.name)">{{ y.name }}</button>
            }
          </ui-menu>
        </ng-template>
      }
    </ui-page-header>
    <app-fees-nav />

    @if (store.readOnly()) {
      <div
        class="mb-4 flex gap-2 rounded-md bg-info-soft px-3 py-2.5 text-sm text-info"
        role="status"
      >
        <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />This academic year is closed, so
        its fee structures are read-only.
      </div>
    }

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load fee structures"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (store.loading() && !store.classes().length) {
      <ui-card><ui-skeleton class="h-64" /></ui-card>
    } @else if (!store.heads().length) {
      <ui-card>
        <ui-empty-state
          icon="receipt"
          title="No fee heads yet"
          description="Fee heads are what you charge for: tuition, admission, transport …"
        >
          <a uiButton routerLink="/fees/setup/heads">Set up fee heads</a>
        </ui-empty-state>
      </ui-card>
    } @else if (!store.classes().length) {
      <ui-card>
        <ui-empty-state
          icon="school"
          title="No classes yet"
          description="Add classes in Settings → Academics first."
        >
          <a uiButton variant="outline" routerLink="/settings/academics">Open academics</a>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full min-w-max border-collapse text-sm">
            <caption class="sr-only">
              Fee amounts by class and fee head
            </caption>
            <thead>
              <tr
                class="border-b border-border bg-surface-2 text-left text-xs font-medium text-fg-muted"
              >
                <th scope="col" class="sticky left-0 z-10 bg-surface-2 px-4 py-2.5">Fee head</th>
                @for (c of store.classes(); track c.id) {
                  <th scope="col" class="px-2 py-2.5 text-right">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 rounded px-1 hover:text-fg disabled:cursor-default disabled:hover:text-fg-muted"
                      [disabled]="!store.byClass().get(c.id)"
                      [attr.aria-label]="'Open ' + c.name + ' fee structure'"
                      (click)="openClass(c.id)"
                    >
                      {{ c.name }}
                      @if (store.byClass().get(c.id); as st) {
                        @if (st.installment_plans.length) {
                          <ui-icon name="calendar" [size]="12" />
                        }
                        @if (!st.is_active) {
                          <ui-badge>Off</ui-badge>
                        }
                      }
                      @if (store.dirtyClasses().has(c.id)) {
                        <span class="size-1.5 rounded-full bg-warning" aria-label="unsaved"></span>
                      }
                    </button>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (h of store.heads(); track h.id) {
                <tr class="border-b border-border last:border-0">
                  <th
                    scope="row"
                    class="sticky left-0 z-10 bg-surface px-4 py-1.5 text-left font-normal"
                  >
                    <span class="font-medium text-fg">{{ h.name }}</span>
                    <span class="ml-1 text-xs text-fg-subtle">{{ freqShort[h.frequency] }}</span>
                  </th>
                  @for (c of store.classes(); track c.id) {
                    <td class="px-1 py-1">
                      <div class="w-28">
                        <input
                          uiInput
                          inputmode="decimal"
                          class="text-right tabular-nums"
                          [class.ring-1]="isDirty(c.id, h.id)"
                          [class.ring-warning]="isDirty(c.id, h.id)"
                          [attr.aria-label]="h.name + ', ' + c.name"
                          [value]="display(c.id, h.id)"
                          [disabled]="store.readOnly() || !canManage"
                          placeholder="—"
                          (change)="edit(c.id, h.id, $any($event.target))"
                        />
                      </div>
                    </td>
                  }
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="border-t border-border bg-surface-2 text-xs">
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-surface-2 px-4 py-2.5 text-left font-medium text-fg-muted"
                >
                  Per year
                </th>
                @for (c of store.classes(); track c.id) {
                  <td class="px-3 py-2.5 text-right font-medium tabular-nums text-fg">
                    @if (store.dirtyClasses().has(c.id)) {
                      <span class="text-fg-subtle">unsaved</span>
                    } @else if (store.byClass().get(c.id); as st) {
                      {{ st.annual_total_minor | money }}
                    } @else {
                      <span class="text-fg-subtle">—</span>
                    }
                  </td>
                }
              </tr>
            </tfoot>
          </table>
        </div>
      </ui-card>

      <section class="mt-6" aria-labelledby="variants-h">
        <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="variants-h" class="text-base font-semibold text-fg">Category variants</h2>
            <p class="text-sm text-fg-muted">
              Different amounts for a student category in one class (e.g. staff children, boarders).
            </p>
          </div>
        </div>
        @if (!store.readOnly() && canManage && store.byClass().size) {
          <ui-card class="mb-3">
            <form
              class="grid gap-3 sm:grid-cols-[10rem_1fr_1fr_auto] sm:items-end"
              (submit)="$event.preventDefault(); addVariant()"
            >
              <ui-form-field label="Class" for="v-class">
                <select uiSelect id="v-class" [(ngModel)]="vClass" name="vClass">
                  <option value="" disabled [selected]="!vClass">Choose…</option>
                  @for (c of store.classes(); track c.id) {
                    @if (store.byClass().get(c.id)) {
                      <option [value]="c.id" [selected]="c.id === vClass">{{ c.name }}</option>
                    }
                  }
                </select>
              </ui-form-field>
              <ui-form-field label="Category" for="v-cat">
                <input
                  uiInput
                  id="v-cat"
                  [(ngModel)]="vCategory"
                  name="vCategory"
                  placeholder="e.g. boarder"
                />
              </ui-form-field>
              <ui-form-field label="Name" for="v-name">
                <input
                  uiInput
                  id="v-name"
                  [(ngModel)]="vName"
                  name="vName"
                  placeholder="Class 1 – staff children"
                />
              </ui-form-field>
              <button
                uiButton
                variant="outline"
                icon="plus"
                type="submit"
                [loading]="addingVariant()"
              >
                Add variant
              </button>
            </form>
            @if (variantError(); as ve) {
              <p class="mt-2 text-sm text-danger" role="alert">{{ ve }}</p>
            }
          </ui-card>
        }
        @if (store.variants().length) {
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (v of store.variants(); track v.id) {
              <li>
                <button
                  type="button"
                  class="w-full rounded-lg border border-border bg-surface p-4 text-left transition hover:border-primary-300"
                  (click)="openStructure(v)"
                >
                  <p class="font-medium text-fg">{{ v.name }}</p>
                  <p class="text-xs text-fg-muted">{{ v.class_name }} · {{ v.student_category }}</p>
                  <p class="mt-2 text-sm tabular-nums text-fg">
                    {{ v.annual_total_minor | money }} <span class="text-fg-subtle">a year</span>
                  </p>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="text-sm text-fg-subtle">
            No variants — every student in a class pays the class amounts.
          </p>
        }
      </section>

      @if (store.dirty()) {
        <div
          class="sticky bottom-4 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-lg"
          role="region"
          aria-label="Unsaved changes"
        >
          <p class="text-sm text-fg">
            Unsaved changes in {{ store.dirtyClasses().size }}
            {{ store.dirtyClasses().size === 1 ? 'class' : 'classes' }}
          </p>
          <div class="flex gap-2">
            <button uiButton variant="ghost" (click)="store.discard()">Discard</button>
            <button uiButton [loading]="store.saving()" (click)="save()">Save changes</button>
          </div>
        </div>
      }
    }
  `,
})
export class StructuresPage {
  protected readonly store = inject(StructuresStore);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly canManage = inject(AuthService).can('fees.setup.manage');

  protected readonly freqShort = FREQ_SHORT;
  protected readonly copying = signal(false);
  protected readonly addingVariant = signal(false);
  protected readonly variantError = signal<string | null>(null);
  protected vClass = '';
  protected vCategory = '';
  protected vName = '';

  protected display(classId: string, headId: string): string {
    const a = this.store.amount(classId, headId);
    return a === null ? '' : fromMinor(a);
  }

  protected isDirty(classId: string, headId: string): boolean {
    return cellKey(classId, headId) in this.store.edits();
  }

  protected edit(classId: string, headId: string, el: HTMLInputElement): void {
    const text = el.value.trim();
    if (text === '') {
      this.store.setCell(classId, headId, null);
      return;
    }
    const minor = toMinor(text);
    if (minor === null) {
      this.toast.error('Not an amount', `“${text}” — enter something like 4500 or 4500.50.`);
      el.value = this.display(classId, headId);
      return;
    }
    this.store.setCell(classId, headId, minor);
    el.value = fromMinor(minor);
  }

  protected async save(): Promise<void> {
    try {
      const n = await this.store.saveMatrix();
      this.toast.success('Fee structures saved', `${n} ${n === 1 ? 'class' : 'classes'} updated.`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Could not save', FEES_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail);
    }
  }

  protected async copy(yearId: string, yearName: string): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Copy fee structures from ${yearName}?`,
      message:
        'Classes that already have a structure this year are skipped. Installment plans are not copied (their dates belong to that year).',
      confirmText: 'Copy',
    });
    if (!ok) return;
    this.copying.set(true);
    try {
      const r = await this.store.copyFrom(yearId);
      this.toast.success(
        r.copied
          ? `Copied ${r.copied} ${r.copied === 1 ? 'structure' : 'structures'}`
          : 'Nothing to copy',
        r.skipped ? `${r.skipped} skipped — they already exist this year.` : undefined,
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Copy failed', FEES_ERRORS[p.code] ?? p.detail);
    } finally {
      this.copying.set(false);
    }
  }

  protected openClass(classId: string): void {
    const s = this.store.byClass().get(classId);
    if (s) this.openStructure(s);
  }

  protected async openStructure(s: FeeStructure): Promise<void> {
    if (this.store.dirtyClasses().has(s.class_id) && !s.student_category) {
      const ok = await this.dialogs.confirm({
        title: 'Discard unsaved amounts?',
        message: `${s.class_name} has unsaved matrix edits. Opening it shows the saved amounts.`,
        confirmText: 'Open anyway',
      });
      if (!ok) return;
    }
    this.drawers
      .open<FeeStructure | 'deleted', StructureDrawerData, StructureDrawer>(
        StructureDrawer,
        {
          structure: s,
          heads: this.store.heads(),
          readOnly: this.store.readOnly() || !this.canManage,
        },
        '40rem',
      )
      .closed.subscribe((r) => {
        if (r === 'deleted') {
          void this.store.load();
          this.toast.success('Structure deleted');
        } else if (r) {
          this.store.put(r);
        }
      });
  }

  protected async addVariant(): Promise<void> {
    const classId =
      this.vClass || this.store.classes().find((c) => this.store.byClass().get(c.id))?.id;
    const category = normCategory(this.vCategory);
    if (!classId || !category) {
      this.variantError.set('Pick a class and type a category.');
      return;
    }
    const cls = this.store.classes().find((c) => c.id === classId)!;
    this.addingVariant.set(true);
    this.variantError.set(null);
    try {
      const s = await this.store.createVariant(
        classId,
        category,
        this.vName.trim() || `${cls.name} – ${category.replace(/_/g, ' ')}`,
      );
      this.vCategory = '';
      this.vName = '';
      this.openStructure(s);
    } catch (e) {
      const p = toProblem(e);
      this.variantError.set(
        FEES_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail ?? 'Could not add the variant.',
      );
    } finally {
      this.addingVariant.set(false);
    }
  }
}
