import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, firstValueFrom, of } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { LayoutDrawer, type LayoutDrawerData } from '../components/layout.drawer';
import {
  bandLabel,
  bankErrors,
  type BankRemark,
  type BankRemarkInput,
  type Layout,
  LAYOUT_ERRORS,
  layoutSummary,
  REMARK_KIND,
  type RemarkKind,
} from '../data-access/cards.models';
import { ExamsApi } from '../data-access/exams.api';
import { SETUP } from '../data-access/exams.perms';
import type { IdName } from '../data-access/rules.models';

const EMPTY: BankRemarkInput = { body: '', kind: 'both', min_percent: 0, max_percent: 100 };

/** `/exams/report-card-design` — report card layouts per class level and the remarks bank (E7). */
@Component({
  selector: 'app-card-design-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Report card design"
      description="What each class level's report card prints, and ready-made remarks for teachers."
      [breadcrumbs]="[
        { label: 'Exams', link: '/exams' },
        { label: 'Grading setup', link: '/exams/setup' },
        { label: 'Report card design' },
      ]"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the design" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!layouts() || !bank()) {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card><ui-skeleton class="h-56 w-full" /></ui-card>
        <ui-card><ui-skeleton class="h-56 w-full" /></ui-card>
      </div>
    } @else {
      <section aria-labelledby="layouts-h" class="mb-8">
        <div class="mb-3 flex items-center gap-3">
          <div class="flex-1">
            <h2 id="layouts-h" class="text-base font-semibold text-fg">Layouts</h2>
            <p class="text-sm text-fg-muted">
              Class levels not listed under a layout print with the default.
            </p>
          </div>
          <button
            uiButton
            variant="outline"
            size="sm"
            icon="plus"
            *hasPermission="setup"
            (click)="editLayout(null)"
          >
            New layout
          </button>
        </div>
        @if (!layouts()!.length) {
          <ui-card>
            <ui-empty-state
              icon="file-text"
              title="Using the standard report card"
              description="Marks, summary with positions and attendance, graded subjects, co-scholastic, achievements, remarks and three signatures. Add a layout to change what prints."
            >
              <button uiButton variant="outline" *hasPermission="setup" (click)="editLayout(null)">
                Design a layout
              </button>
            </ui-empty-state>
          </ui-card>
        } @else {
          <div class="grid gap-4 lg:grid-cols-2">
            @for (l of layouts(); track l.id) {
              <ui-card>
                <div class="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <h3 class="font-semibold text-fg">{{ l.name }}</h3>
                    <p class="mt-1 flex flex-wrap gap-1">
                      @if (l.is_default) {
                        <ui-badge tone="primary">Default</ui-badge>
                      }
                      @for (n of levelNames(l); track n) {
                        <ui-badge>{{ n }}</ui-badge>
                      }
                      @if (!l.is_default && !l.class_level_ids.length) {
                        <ui-badge tone="warning">No class levels</ui-badge>
                      }
                    </p>
                  </div>
                  <span class="flex gap-1" *hasPermission="setup">
                    <button
                      uiButton
                      variant="ghost"
                      size="icon"
                      icon="pencil"
                      [attr.aria-label]="'Edit ' + l.name"
                      (click)="editLayout(l)"
                    ></button>
                    <button
                      uiButton
                      variant="ghost"
                      size="icon"
                      icon="trash"
                      [disabled]="l.is_default"
                      [attr.aria-label]="'Delete ' + l.name"
                      (click)="removeLayout(l)"
                    ></button>
                  </span>
                </div>
                <p class="text-sm text-fg-muted">{{ summary(l) }}</p>
                @if (l.heading || l.footer_note) {
                  <p class="mt-2 text-xs text-fg-muted">
                    @if (l.heading) {
                      Heading “{{ l.heading }}”.
                    }
                    @if (l.footer_note) {
                      Footer note set.
                    }
                  </p>
                }
              </ui-card>
            }
          </div>
        }
      </section>

      <section aria-labelledby="bank-h">
        <div class="mb-3 flex items-center gap-3">
          <div class="flex-1">
            <h2 id="bank-h" class="text-base font-semibold text-fg">Remarks bank</h2>
            <p class="text-sm text-fg-muted">
              Suggested when writing remarks for a student whose percentage falls in the band.
            </p>
          </div>
          <button
            uiButton
            variant="outline"
            size="sm"
            icon="plus"
            *hasPermission="setup"
            [disabled]="editing() !== null"
            (click)="startRemark(null)"
          >
            New remark
          </button>
        </div>

        @if (editing() !== null) {
          <ui-card class="mb-4">
            <form
              class="grid gap-4 sm:grid-cols-[1fr_12rem]"
              novalidate
              (submit)="$event.preventDefault(); saveRemark()"
            >
              <ui-form-field
                class="sm:col-span-2"
                label="Remark"
                for="rb-body"
                required
                [error]="rErr('body')"
              >
                <textarea
                  uiInput
                  id="rb-body"
                  name="body"
                  rows="2"
                  maxlength="300"
                  [ngModel]="draft().body"
                  (ngModelChange)="patch({ body: $event })"
                ></textarea>
              </ui-form-field>
              <ui-form-field label="For" for="rb-kind">
                <select
                  uiSelect
                  id="rb-kind"
                  name="kind"
                  [ngModel]="draft().kind"
                  (ngModelChange)="patch({ kind: $event })"
                >
                  @for (k of kinds; track k) {
                    <option [value]="k">{{ kindLabel[k] }}</option>
                  }
                </select>
              </ui-form-field>
              <div class="grid grid-cols-2 gap-2">
                <ui-form-field label="From %" for="rb-min" [error]="rErr('min_percent')">
                  <input
                    uiInput
                    id="rb-min"
                    name="min"
                    type="number"
                    min="0"
                    max="100"
                    [ngModel]="draft().min_percent"
                    (ngModelChange)="patch({ min_percent: num($event) })"
                  />
                </ui-form-field>
                <ui-form-field label="To %" for="rb-max" [error]="rErr('max_percent')">
                  <input
                    uiInput
                    id="rb-max"
                    name="max"
                    type="number"
                    min="0"
                    max="100"
                    [ngModel]="draft().max_percent"
                    (ngModelChange)="patch({ max_percent: num($event) })"
                  />
                </ui-form-field>
              </div>
              <div class="flex justify-end gap-2 sm:col-span-2">
                <button uiButton type="button" variant="ghost" (click)="editing.set(null)">
                  Cancel
                </button>
                <button uiButton type="submit" [loading]="savingRemark()">
                  {{ editing() === 'new' ? 'Add remark' : 'Save remark' }}
                </button>
              </div>
            </form>
          </ui-card>
        }

        @if (!bank()!.length) {
          <ui-card>
            <ui-empty-state
              icon="message-square"
              title="No ready-made remarks yet"
              description="Add a few remarks for each band, e.g. 90–100% “Outstanding work this term.”, so teachers can pick one and adjust it."
            />
          </ui-card>
        } @else {
          <ui-card flush>
            <table class="w-full text-sm">
              <caption class="sr-only">
                Remarks bank
              </caption>
              <thead>
                <tr class="border-b border-border text-left text-xs text-fg-muted">
                  <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Remark</th>
                  <th scope="col" class="px-2 py-2 font-medium whitespace-nowrap">Band</th>
                  <th scope="col" class="hidden px-2 py-2 font-medium sm:table-cell">For</th>
                  <th scope="col" class="px-4 py-2 sm:pr-5">
                    <span class="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (b of bank(); track b.id) {
                  <tr class="border-b border-border last:border-0">
                    <td class="px-4 py-2.5 text-fg sm:pl-5">{{ b.body }}</td>
                    <td class="px-2 py-2.5 tabular-nums whitespace-nowrap text-fg-muted">
                      {{ band(b) }}
                    </td>
                    <td class="hidden px-2 py-2.5 text-fg-muted sm:table-cell">
                      {{ kindLabel[b.kind] }}
                    </td>
                    <td class="px-4 py-2.5 text-right whitespace-nowrap sm:pr-5">
                      <span *hasPermission="setup">
                        <button
                          uiButton
                          variant="ghost"
                          size="icon"
                          icon="pencil"
                          [disabled]="editing() !== null"
                          [attr.aria-label]="'Edit remark: ' + b.body"
                          (click)="startRemark(b)"
                        ></button>
                        <button
                          uiButton
                          variant="ghost"
                          size="icon"
                          icon="trash"
                          [disabled]="editing() !== null"
                          [attr.aria-label]="'Delete remark: ' + b.body"
                          (click)="removeRemark(b)"
                        ></button>
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </ui-card>
          <p class="mt-2 text-xs text-fg-muted">{{ coverage() }}</p>
        }
      </section>
    }
  `,
})
export class CardDesignPage {
  private readonly api = inject(ExamsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly setup = SETUP;
  protected readonly kinds: RemarkKind[] = ['both', 'teacher', 'principal'];
  protected readonly kindLabel = REMARK_KIND;
  protected readonly band = bandLabel;
  protected readonly summary = layoutSummary;

  protected readonly layouts = signal<Layout[] | null>(null);
  protected readonly bank = signal<BankRemark[] | null>(null);
  private readonly levels = signal<IdName[]>([]);
  protected readonly error = signal<string | null>(null);
  /** The remark being edited: its id, 'new', or null. */
  protected readonly editing = signal<string | null>(null);
  protected readonly draft = signal<BankRemarkInput>({ ...EMPTY });
  protected readonly savingRemark = signal(false);
  private readonly triedRemark = signal(false);

  /** Percent ranges no remark covers, so the school sees gaps. */
  protected readonly coverage = computed(() => {
    const bank = this.bank() ?? [];
    const gaps: string[] = [];
    for (let lo = 0; lo < 100; lo += 10) {
      const hi = lo + 10;
      if (!bank.some((b) => b.min_percent < hi && b.max_percent >= lo)) gaps.push(`${lo}–${hi}%`);
    }
    return gaps.length
      ? `No remark yet for ${gaps.join(', ')}.`
      : `${bank.length} remark${bank.length === 1 ? '' : 's'} covering every band.`;
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.layouts.set(null);
    this.bank.set(null);
    try {
      const [l, b, lv] = await Promise.all([
        firstValueFrom(this.api.layouts()),
        firstValueFrom(this.api.remarkBank()),
        firstValueFrom(this.api.classLevels().pipe(catchError(() => of([] as IdName[])))),
      ]);
      this.levels.set(lv);
      this.layouts.set(sortLayouts(l));
      this.bank.set(b);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected levelNames(l: Layout): string[] {
    return l.class_level_ids.map(
      (id) => this.levels().find((x) => x.id === id)?.name ?? 'Class level',
    );
  }

  protected editLayout(l: Layout | null): void {
    this.drawer
      .open<boolean, LayoutDrawerData, LayoutDrawer>(
        LayoutDrawer,
        {
          layout: l,
          layouts: this.layouts() ?? [],
          levels: this.levels(),
          save: async (input) => {
            await firstValueFrom(this.api.saveLayout(l?.id ?? null, input));
            // The default and class levels may have moved between layouts: reload them all.
            this.layouts.set(sortLayouts(await firstValueFrom(this.api.layouts())));
          },
        },
        '44rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success(l ? 'Layout saved' : 'Layout added'));
  }

  protected async removeLayout(l: Layout): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${l.name}?`,
      message: 'Its class levels print with the default layout from now on.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteLayout(l.id));
      this.layouts.update((x) => (x ?? []).filter((y) => y.id !== l.id));
      this.toast.success('Layout deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the layout", LAYOUT_ERRORS[p.code] ?? p.detail);
    }
  }

  protected num(v: unknown): number {
    return v === '' || v == null ? NaN : +v;
  }

  protected rErr(k: keyof BankRemarkInput): string | null {
    return this.triedRemark() ? (bankErrors(this.draft())[k] ?? null) : null;
  }

  protected startRemark(b: BankRemark | null): void {
    this.triedRemark.set(false);
    this.draft.set(
      b
        ? { body: b.body, kind: b.kind, min_percent: b.min_percent, max_percent: b.max_percent }
        : { ...EMPTY },
    );
    this.editing.set(b?.id ?? 'new');
  }

  protected patch(x: Partial<BankRemarkInput>): void {
    this.draft.update((d) => ({ ...d, ...x }));
  }

  protected async saveRemark(): Promise<void> {
    const id = this.editing();
    if (!id) return;
    this.triedRemark.set(true);
    if (Object.keys(bankErrors(this.draft())).length) return;
    this.savingRemark.set(true);
    try {
      await firstValueFrom(this.api.saveBankRemark(id === 'new' ? null : id, this.draft()));
      this.bank.set(await firstValueFrom(this.api.remarkBank()));
      this.editing.set(null);
      this.toast.success(id === 'new' ? 'Remark added' : 'Remark saved');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save the remark", LAYOUT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.savingRemark.set(false);
    }
  }

  protected async removeRemark(b: BankRemark): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this remark?',
      message: 'Remarks already written on report cards stay as they are.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteBankRemark(b.id));
      this.bank.update((x) => (x ?? []).filter((y) => y.id !== b.id));
      this.toast.success('Remark deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the remark", LAYOUT_ERRORS[p.code] ?? p.detail);
    }
  }
}

function sortLayouts(l: Layout[]): Layout[] {
  return [...l].sort((a, b) => +b.is_default - +a.is_default || a.name.localeCompare(b.name));
}
