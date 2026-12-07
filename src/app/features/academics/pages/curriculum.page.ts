import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  ToastService,
  UiButton,
  UiCard,
  UiCardHeader,
  UiCheckbox,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { AcademicsNav } from '../components/academics-nav';
import { ACADEMICS_ERRORS, parseMarks, type CurriculumRow } from '../data-access/academics.models';
import { CurriculumStore } from '../data-access/curriculum.store';

/** /academics/curriculum — a class's subjects for the year: periods, marks, optional/elective groups. */
@Component({
  selector: 'app-curriculum-page',
  imports: [
    AcademicsNav,
    UiButton,
    UiCard,
    UiCardHeader,
    UiCheckbox,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  providers: [CurriculumStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Academics"
      [description]="
        'Curriculum for ' +
        (ctx.academicYear()?.name ?? 'the year') +
        ': what each class studies and how it is marked.'
      "
      [breadcrumbs]="[{ label: 'Academics', link: '/academics' }, { label: 'Curriculum' }]"
    />
    <app-academics-nav />

    @if (store.error() && !store.classes().length) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the curriculum"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (store.loading() && !store.classes().length) {
      <div class="grid gap-4 lg:grid-cols-[13rem_1fr]">
        <ui-skeleton class="h-64" />
        <ui-skeleton class="h-80" />
      </div>
    } @else if (!store.classes().length) {
      <ui-card>
        <ui-empty-state
          icon="school"
          title="No classes yet"
          description="Add classes under Classes & sections first."
        />
      </ui-card>
    } @else {
      <div class="grid gap-4 lg:grid-cols-[13rem_1fr]">
        <!-- Class picker: list on desktop, select on mobile -->
        <div>
          <select
            uiSelect
            class="lg:hidden"
            aria-label="Class"
            (change)="pick($any($event.target).value)"
          >
            @for (c of store.classes(); track c.id) {
              <option [value]="c.id" [selected]="c.id === store.classId()">{{ c.name }}</option>
            }
          </select>
          <nav aria-label="Classes" class="hidden flex-col gap-0.5 lg:flex">
            @for (c of store.classes(); track c.id) {
              <button
                type="button"
                class="rounded-md px-3 py-2 text-left text-sm transition"
                [class]="
                  c.id === store.classId()
                    ? 'bg-primary-50 font-medium text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                    : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                "
                [attr.aria-current]="c.id === store.classId() ? 'true' : null"
                (click)="pick(c.id)"
              >
                {{ c.name }}
              </button>
            }
          </nav>
        </div>

        <div class="min-w-0">
          @if (store.readOnly()) {
            <div
              class="mb-4 flex gap-2 rounded-lg bg-info-soft px-4 py-3 text-sm text-info"
              role="status"
            >
              <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
              {{ ctx.academicYear()?.name }} is closed, so its curriculum is read-only.
            </div>
          }
          <ui-card flush>
            <ui-card-header
              class="px-5 pt-5"
              [title]="(store.cls()?.name ?? '') + ' subjects'"
              [subtitle]="
                store.rows().length + ' subjects · ' + store.totalPeriods() + ' periods a week'
              "
            >
              <div class="flex flex-wrap gap-2">
                @if (editable() && copySources().length) {
                  <select
                    uiSelect
                    class="w-48!"
                    aria-label="Copy subjects from another class"
                    [value]="''"
                    (change)="copy($any($event.target))"
                  >
                    <option value="">Copy from class…</option>
                    @for (c of copySources(); track c.id) {
                      <option [value]="c.id">{{ c.name }}</option>
                    }
                  </select>
                }
                @if (editable() && store.available().length) {
                  <select
                    uiSelect
                    class="w-48!"
                    aria-label="Add subject"
                    [value]="''"
                    (change)="add($any($event.target))"
                  >
                    <option value="">+ Add subject…</option>
                    @if (store.available().length > 1) {
                      <option value="__all">All remaining subjects</option>
                    }
                    @for (s of store.available(); track s.id) {
                      <option [value]="s.id">{{ s.name }} ({{ s.code }})</option>
                    }
                  </select>
                }
              </div>
            </ui-card-header>

            @if (store.loadingClass()) {
              <div class="space-y-2 p-5">
                @for (i of [1, 2, 3, 4]; track i) {
                  <ui-skeleton class="h-9" />
                }
              </div>
            } @else if (store.error()) {
              <ui-empty-state
                icon="circle-alert"
                title="Couldn't load this class"
                [description]="store.error()!"
              >
                <button uiButton variant="outline" (click)="store.loadClass()">Try again</button>
              </ui-empty-state>
            } @else if (!store.rows().length) {
              <ui-empty-state
                icon="book-open"
                title="No subjects yet"
                [description]="
                  editable()
                    ? 'Use “Add subject” (or copy another class) to build this class’s curriculum.'
                    : 'This class has no subjects this year.'
                "
              />
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full min-w-[46rem] text-sm">
                  <thead class="bg-surface-2 text-xs text-fg-muted">
                    <tr>
                      <th class="px-5 py-2 text-left font-medium">Subject</th>
                      <th class="w-24 px-2 py-2 text-left font-medium">Periods/wk</th>
                      <th class="w-24 px-2 py-2 text-left font-medium">Max marks</th>
                      <th class="w-24 px-2 py-2 text-left font-medium">Pass marks</th>
                      <th class="w-44 px-2 py-2 text-left font-medium">Elective group</th>
                      <th class="w-20 px-2 py-2 text-center font-medium">Optional</th>
                      @if (editable()) {
                        <th class="w-28 px-2 py-2"><span class="sr-only">Actions</span></th>
                      }
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (
                      r of store.rows();
                      track r.subject_id;
                      let i = $index, first = $first, last = $last
                    ) {
                      <tr>
                        <td class="px-5 py-2">
                          <span class="font-medium text-fg">{{ r.subject_name }}</span>
                          <span class="ml-1.5 text-xs text-fg-subtle">{{ r.subject_code }}</span>
                        </td>
                        <td class="px-2 py-2">
                          <input
                            uiInput
                            class="h-8! w-20"
                            inputmode="numeric"
                            [attr.aria-label]="r.subject_name + ' periods per week'"
                            [value]="r.periods"
                            [disabled]="!editable()"
                            (input)="set(i, 'periods', $event)"
                          />
                        </td>
                        <td class="px-2 py-2">
                          <input
                            uiInput
                            class="h-8! w-20"
                            inputmode="decimal"
                            [attr.aria-label]="r.subject_name + ' max marks'"
                            [attr.aria-invalid]="bad(r.max) || null"
                            [value]="r.max"
                            [disabled]="!editable()"
                            (input)="set(i, 'max', $event)"
                          />
                        </td>
                        <td class="px-2 py-2">
                          <input
                            uiInput
                            class="h-8! w-20"
                            inputmode="decimal"
                            [attr.aria-label]="r.subject_name + ' pass marks'"
                            [attr.aria-invalid]="bad(r.pass) || passOver(r) || null"
                            [value]="r.pass"
                            [disabled]="!editable()"
                            (input)="set(i, 'pass', $event)"
                          />
                        </td>
                        <td class="px-2 py-2">
                          <select
                            uiSelect
                            class="h-8!"
                            [attr.aria-label]="r.subject_name + ' elective group'"
                            [disabled]="!editable() || !store.groups().length"
                            (change)="store.updateRow(i, { group: $any($event.target).value })"
                          >
                            <option value="" [selected]="!r.group">None</option>
                            @for (g of store.groups(); track $index) {
                              <option [value]="g.name" [selected]="g.name === r.group">
                                {{ g.name }}
                              </option>
                            }
                          </select>
                        </td>
                        <td class="px-2 py-2 text-center">
                          <input
                            type="checkbox"
                            uiCheckbox
                            [attr.aria-label]="r.subject_name + ' optional'"
                            [checked]="r.optional || !!r.group"
                            [disabled]="!editable() || !!r.group"
                            (change)="store.updateRow(i, { optional: $any($event.target).checked })"
                          />
                        </td>
                        @if (editable()) {
                          <td class="px-2 py-2">
                            <div class="flex justify-end">
                              <button
                                uiButton
                                variant="ghost"
                                size="icon"
                                icon="arrow-up"
                                [disabled]="first"
                                [attr.aria-label]="'Move ' + r.subject_name + ' up'"
                                (click)="store.moveRow(i, -1)"
                              ></button>
                              <button
                                uiButton
                                variant="ghost"
                                size="icon"
                                icon="arrow-down"
                                [disabled]="last"
                                [attr.aria-label]="'Move ' + r.subject_name + ' down'"
                                (click)="store.moveRow(i, 1)"
                              ></button>
                              <button
                                uiButton
                                variant="ghost"
                                size="icon"
                                icon="trash"
                                [attr.aria-label]="'Remove ' + r.subject_name"
                                (click)="store.removeRow(i)"
                              ></button>
                            </div>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </ui-card>

          <!-- Elective groups -->
          @if (!store.loadingClass() && (store.groups().length || editable())) {
            <ui-card class="mt-4">
              <ui-card-header
                title="Elective groups"
                subtitle="Students choose between min and max subjects from a group."
              >
                @if (editable()) {
                  <button
                    uiButton
                    variant="outline"
                    size="sm"
                    icon="plus"
                    (click)="store.addGroup()"
                  >
                    Add group
                  </button>
                }
              </ui-card-header>
              @for (g of store.groups(); track $index; let i = $index) {
                <div
                  class="flex flex-wrap items-end gap-3 border-t border-border py-3 first-of-type:border-0"
                >
                  <label class="flex min-w-48 flex-1 flex-col gap-1 text-xs text-fg-muted">
                    Name
                    <input
                      uiInput
                      class="h-9!"
                      [value]="g.name"
                      [disabled]="!editable()"
                      (change)="store.updateGroup(i, { name: $any($event.target).value.trim() })"
                    />
                  </label>
                  <label class="flex w-24 flex-col gap-1 text-xs text-fg-muted">
                    Min
                    <input
                      uiInput
                      class="h-9!"
                      type="number"
                      min="0"
                      max="20"
                      [value]="g.min"
                      [disabled]="!editable()"
                      (input)="store.updateGroup(i, { min: +$any($event.target).value })"
                    />
                  </label>
                  <label class="flex w-24 flex-col gap-1 text-xs text-fg-muted">
                    Max
                    <input
                      uiInput
                      class="h-9!"
                      type="number"
                      min="1"
                      max="20"
                      [value]="g.max"
                      [disabled]="!editable()"
                      (input)="store.updateGroup(i, { max: +$any($event.target).value })"
                    />
                  </label>
                  <span class="pb-2 text-xs text-fg-muted">{{ members(g.name) }} subject(s)</span>
                  @if (editable()) {
                    <button
                      uiButton
                      variant="ghost"
                      size="icon"
                      icon="trash"
                      [attr.aria-label]="'Remove group ' + g.name"
                      (click)="store.removeGroup(i)"
                    ></button>
                  }
                </div>
              } @empty {
                <p class="text-sm text-fg-subtle">
                  No elective groups. Add one for “choose 1 of French / Computer” style options.
                </p>
              }
            </ui-card>
          }

          @if (store.dirty() && store.problems().length) {
            <div role="alert" class="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
              <p class="font-medium">Fix these before saving:</p>
              <ul class="mt-1 list-disc pl-5">
                @for (p of store.problems(); track p) {
                  <li>{{ p }}</li>
                }
              </ul>
            </div>
          }
          <div
            class="sticky bottom-0 z-10 -mx-4 mt-4 flex items-center justify-end gap-2 border-t border-border bg-bg/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
            [class.hidden]="!store.dirty()"
          >
            <span class="mr-auto text-sm text-fg-muted"
              >Unsaved changes to {{ store.cls()?.name }}</span
            >
            <button uiButton variant="ghost" (click)="store.discard()">Discard</button>
            <button
              uiButton
              icon="check"
              [loading]="saving()"
              [disabled]="store.problems().length > 0"
              (click)="save()"
            >
              Save curriculum
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class CurriculumPage {
  protected readonly store = inject(CurriculumStore);
  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);

  protected readonly saving = signal(false);
  protected readonly editable = computed(
    () => this.auth.can('academics.structure.manage') && !this.store.readOnly(),
  );

  protected bad(text: string): boolean {
    return parseMarks(text) === undefined;
  }

  protected passOver(r: CurriculumRow): boolean {
    const max = parseMarks(r.max);
    const pass = parseMarks(r.pass);
    return typeof max === 'number' && typeof pass === 'number' && pass > max;
  }

  protected members(group: string): number {
    return this.store.rows().filter((r) => r.group === group).length;
  }

  protected set(i: number, key: 'periods' | 'max' | 'pass', e: Event): void {
    this.store.updateRow(i, { [key]: (e.target as HTMLInputElement).value });
  }

  protected add(select: HTMLSelectElement): void {
    if (select.value === '__all') this.store.addSubjects(this.store.available().map((s) => s.id));
    else if (select.value) this.store.addSubjects([select.value]);
    select.value = '';
  }

  /** Other classes to copy from (the copy stays unsaved until “Save curriculum”). */
  protected readonly copySources = computed(() =>
    this.store.classes().filter((c) => c.id !== this.store.classId()),
  );

  protected async copy(select: HTMLSelectElement): Promise<void> {
    const id = select.value;
    select.value = '';
    if (!id) return;
    if (this.store.rows().length) {
      const ok = await this.dialogs.confirm({
        title: 'Replace this class’s subjects?',
        message:
          'The subjects below are replaced by the other class’s. Nothing is saved until you press Save curriculum.',
        confirmText: 'Replace',
      });
      if (!ok) return;
    }
    await this.store.copyFrom(id);
  }

  protected async pick(id: string): Promise<void> {
    if (id === this.store.classId()) return;
    if (this.store.dirty()) {
      const ok = await this.dialogs.confirm({
        title: 'Discard unsaved changes?',
        message: `Your changes to ${this.store.cls()?.name} haven’t been saved.`,
        confirmText: 'Discard',
        tone: 'danger',
      });
      if (!ok) return;
    }
    await this.store.selectClass(id);
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      await this.store.save();
      this.toast.success(`${this.store.cls()?.name} curriculum saved`);
    } catch (e) {
      const p = toProblem(e);
      const msg = p.errors?.length
        ? p.errors.map((x) => x.message).join(' ')
        : (ACADEMICS_ERRORS[p.code] ?? p.detail ?? 'Could not save the curriculum.');
      this.toast.error(msg);
    } finally {
      this.saving.set(false);
    }
  }
}
