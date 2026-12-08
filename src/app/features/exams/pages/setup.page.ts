import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, type Observable, of } from 'rxjs';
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
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { SETUP } from '../data-access/exams.perms';
import { RulesDrawer, type RulesDrawerData } from '../components/rules.drawer';
import { ScaleDrawer, type ScaleDrawerData } from '../components/scale.drawer';
import { ExamsApi } from '../data-access/exams.api';
import {
  ASSESSMENT_CODES,
  ASSESSMENT_LABEL,
  type AssessmentType,
  EXAM_ERRORS,
  type GradingScale,
  sortBands,
  type TypeInput,
} from '../data-access/exams.models';
import { type IdName, RULE_ERRORS, ruleSummary, type RuleSet } from '../data-access/rules.models';

/** `/exams/setup` — grading scales (percentage bands), result rules per class level and the kinds of assessment. */
@Component({
  selector: 'app-exams-setup-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    NgTemplateOutlet,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Grading setup"
      description="Grading scales, result rules and assessment types, shared by every branch."
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: 'Grading setup' }]"
    >
      <a uiButton variant="outline" icon="file-text" routerLink="/exams/report-card-design">
        Report card design
      </a>
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the setup" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!scales() || !types() || !rules()) {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
        <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
      </div>
    } @else {
      <section aria-labelledby="scales-h" class="mb-8">
        <div class="mb-3 flex items-center gap-3">
          <h2 id="scales-h" class="flex-1 text-base font-semibold text-fg">Grading scales</h2>
          <button
            uiButton
            variant="outline"
            size="sm"
            icon="plus"
            *hasPermission="setup"
            (click)="editScale(null)"
          >
            New scale
          </button>
        </div>
        <div class="grid gap-4 lg:grid-cols-2">
          @for (s of scales(); track s.id) {
            <ui-card>
              <div class="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 class="font-semibold text-fg">{{ s.name }}</h3>
                  <p class="mt-1 flex flex-wrap gap-1">
                    @if (s.is_default) {
                      <ui-badge tone="primary">Default</ui-badge>
                    }
                    <ui-badge>{{ s.type === 'gpa' ? 'Grades + GPA' : 'Grades' }}</ui-badge>
                    @if (s.in_use) {
                      <ui-badge tone="info">In use</ui-badge>
                    }
                  </p>
                </div>
                <span class="flex gap-1" *hasPermission="setup">
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="pencil"
                    [attr.aria-label]="'Edit ' + s.name"
                    (click)="editScale(s)"
                  ></button>
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [disabled]="s.is_default || s.in_use"
                    [attr.aria-label]="'Delete ' + s.name"
                    (click)="removeScale(s)"
                  ></button>
                </span>
              </div>
              <table class="w-full text-sm">
                <caption class="sr-only">
                  {{
                    s.name
                  }}
                  bands
                </caption>
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th scope="col" class="py-1.5 font-medium">Grade</th>
                    <th scope="col" class="py-1.5 font-medium">Percent</th>
                    @if (s.type === 'gpa') {
                      <th scope="col" class="py-1.5 text-right font-medium">Points</th>
                    }
                    <th scope="col" class="py-1.5 font-medium">Remark</th>
                  </tr>
                </thead>
                <tbody>
                  @for (b of sorted(s); track b.grade) {
                    <tr class="border-b border-border last:border-0">
                      <th
                        scope="row"
                        class="py-1.5 text-left font-semibold"
                        [class]="b.is_fail ? 'text-danger' : 'text-fg'"
                      >
                        {{ b.grade }}
                      </th>
                      <td class="py-1.5 tabular-nums text-fg-muted">
                        {{ b.min_percent }}–{{ b.max_percent }}
                      </td>
                      @if (s.type === 'gpa') {
                        <td class="py-1.5 text-right tabular-nums">{{ b.grade_point ?? '—' }}</td>
                      }
                      <td class="py-1.5 pl-3 text-fg-muted">{{ b.remark }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </ui-card>
          }
        </div>
      </section>

      <section aria-labelledby="rules-h" class="mb-8">
        <div class="mb-3 flex items-center gap-3">
          <div class="flex-1">
            <h2 id="rules-h" class="text-base font-semibold text-fg">Result rules</h2>
            <p class="text-sm text-fg-muted">
              How pass, compartment, grace and ranks are decided. Class levels not listed under a
              set use the default.
            </p>
          </div>
          <button
            uiButton
            variant="outline"
            size="sm"
            icon="plus"
            *hasPermission="setup"
            (click)="editRules(null)"
          >
            New rule set
          </button>
        </div>
        @if (!rules()!.length) {
          <ui-card>
            <ui-empty-state
              icon="clipboard"
              title="Using the standard rules"
              description="Every paper's own pass mark, every subject must pass, compartment as in the exam settings, no grace. Add a rule set to change any of it."
            >
              <button uiButton variant="outline" *hasPermission="setup" (click)="editRules(null)">
                Set up result rules
              </button>
            </ui-empty-state>
          </ui-card>
        } @else {
          <div class="grid gap-4 lg:grid-cols-2">
            @for (r of rules(); track r.id) {
              <ui-card>
                <div class="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 class="font-semibold text-fg">{{ r.name }}</h3>
                    <p class="mt-1 flex flex-wrap gap-1">
                      @if (r.is_default) {
                        <ui-badge tone="primary">Default</ui-badge>
                      }
                      @for (l of levelNames(r); track l) {
                        <ui-badge>{{ l }}</ui-badge>
                      }
                      @if (!r.is_default && !r.class_level_ids.length) {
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
                      [attr.aria-label]="'Edit ' + r.name"
                      (click)="editRules(r)"
                    ></button>
                    <button
                      uiButton
                      variant="ghost"
                      size="icon"
                      icon="trash"
                      [disabled]="r.is_default"
                      [attr.aria-label]="'Delete ' + r.name"
                      (click)="removeRules(r)"
                    ></button>
                  </span>
                </div>
                <ul class="space-y-1 text-sm text-fg-muted">
                  @for (line of summary(r); track $index) {
                    <li class="flex gap-2">
                      <span
                        aria-hidden="true"
                        class="mt-2 size-1 shrink-0 rounded-full bg-fg-muted"
                      ></span>
                      {{ line }}
                    </li>
                  }
                </ul>
              </ui-card>
            }
          </div>
        }
      </section>

      <section aria-labelledby="types-h">
        <div class="mb-3 flex items-center gap-3">
          <h2 id="types-h" class="flex-1 text-base font-semibold text-fg">Assessment types</h2>
          <button
            uiButton
            variant="outline"
            size="sm"
            icon="plus"
            *hasPermission="setup"
            [disabled]="editing() !== null"
            (click)="startType(null)"
          >
            New type
          </button>
        </div>
        <ui-card flush>
          <table class="w-full text-sm">
            <caption class="sr-only">
              Assessment types
            </caption>
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Name</th>
                <th scope="col" class="px-2 py-2 font-medium">Kind</th>
                <th scope="col" class="px-2 py-2 text-right font-medium">Default weight</th>
                <th scope="col" class="px-4 py-2 sm:pr-5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @if (editing() === 'new') {
                <ng-container *ngTemplateOutlet="row" />
              }
              @for (t of types(); track t.id) {
                @if (editing() === t.id) {
                  <ng-container *ngTemplateOutlet="row" />
                } @else {
                  <tr class="border-b border-border last:border-0">
                    <th scope="row" class="px-4 py-2.5 text-left font-medium text-fg sm:pl-5">
                      {{ t.name }}
                      @if (t.in_use) {
                        <ui-badge tone="info" class="ml-1">In use</ui-badge>
                      }
                    </th>
                    <td class="px-2 py-2.5 text-fg-muted">{{ codeLabel[t.code] }}</td>
                    <td class="px-2 py-2.5 text-right tabular-nums">
                      {{ t.default_weight != null ? t.default_weight + '%' : '—' }}
                    </td>
                    <td class="px-4 py-2.5 text-right whitespace-nowrap sm:pr-5">
                      <span *hasPermission="setup">
                        <button
                          uiButton
                          variant="ghost"
                          size="icon"
                          icon="pencil"
                          [disabled]="editing() !== null"
                          [attr.aria-label]="'Edit ' + t.name"
                          (click)="startType(t)"
                        ></button>
                        <button
                          uiButton
                          variant="ghost"
                          size="icon"
                          icon="trash"
                          [disabled]="t.in_use || editing() !== null"
                          [attr.aria-label]="'Delete ' + t.name"
                          (click)="removeType(t)"
                        ></button>
                      </span>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </ui-card>
      </section>
    }

    <ng-template #row>
      <tr class="border-b border-border bg-surface-2">
        <td class="px-4 py-2 sm:pl-5">
          <input
            uiInput
            aria-label="Name"
            maxlength="60"
            [ngModel]="draft().name"
            (ngModelChange)="patch({ name: $event })"
          />
        </td>
        <td class="px-2 py-2">
          <select
            uiSelect
            aria-label="Kind"
            [ngModel]="draft().code"
            (ngModelChange)="patch({ code: $event })"
          >
            @for (c of codes; track c) {
              <option [value]="c">{{ codeLabel[c] }}</option>
            }
          </select>
        </td>
        <td class="px-2 py-2">
          <input
            uiInput
            type="number"
            min="0"
            max="100"
            class="ml-auto w-24 text-right"
            aria-label="Default weight %"
            [ngModel]="draft().default_weight"
            (ngModelChange)="
              patch({ default_weight: $event === '' || $event == null ? null : +$event })
            "
          />
        </td>
        <td class="px-4 py-2 text-right whitespace-nowrap sm:pr-5">
          <button uiButton variant="ghost" size="sm" (click)="editing.set(null)">Cancel</button>
          <button
            uiButton
            size="sm"
            [loading]="savingType()"
            [disabled]="!draft().name.trim()"
            (click)="saveType()"
          >
            Save
          </button>
        </td>
      </tr>
    </ng-template>
  `,
})
export class ExamsSetupPage {
  private readonly api = inject(ExamsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly setup = SETUP;
  protected readonly codes = ASSESSMENT_CODES;
  protected readonly codeLabel = ASSESSMENT_LABEL;

  protected readonly scales = signal<GradingScale[] | null>(null);
  protected readonly types = signal<AssessmentType[] | null>(null);
  protected readonly rules = signal<RuleSet[] | null>(null);
  private readonly levels = signal<IdName[]>([]);
  private readonly subjects = signal<IdName[]>([]);
  protected readonly error = signal<string | null>(null);
  /** The type row being edited: its id, 'new', or null. */
  protected readonly editing = signal<string | null>(null);
  protected readonly draft = signal<TypeInput>({
    name: '',
    code: 'class_test',
    default_weight: null,
  });
  protected readonly savingType = signal(false);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.scales.set(null);
    this.types.set(null);
    this.rules.set(null);
    // Levels and subjects only label the rules; a role that can't list them still sees the page.
    const soft = <T>(o: Observable<T[]>) => firstValueFrom(o.pipe(catchError(() => of([] as T[]))));
    try {
      const [s, t, r, l, sub] = await Promise.all([
        firstValueFrom(this.api.scales()),
        firstValueFrom(this.api.types()),
        firstValueFrom(this.api.ruleSets()),
        soft(this.api.classLevels()),
        soft(this.api.subjects()),
      ]);
      this.scales.set(s);
      this.types.set(t);
      this.levels.set(l);
      this.subjects.set(sub);
      this.rules.set(sortRules(r));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected sorted = (s: GradingScale) => sortBands(s.bands);

  protected editScale(s: GradingScale | null): void {
    this.drawer
      .open<boolean, ScaleDrawerData, ScaleDrawer>(
        ScaleDrawer,
        {
          scale: s,
          save: async (input) => {
            await firstValueFrom(this.api.saveScale(s?.id ?? null, input));
            // The default may have moved: reload the list.
            this.scales.set(await firstValueFrom(this.api.scales()));
          },
        },
        '40rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success(s ? 'Scale saved' : 'Scale added'));
  }

  protected async removeScale(s: GradingScale): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${s.name}?`,
      message: 'Scales used by an exam can’t be deleted.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteScale(s.id));
      this.scales.update((l) => (l ?? []).filter((x) => x.id !== s.id));
      this.toast.success('Scale deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the scale", EXAM_ERRORS[p.code] ?? p.detail);
    }
  }

  protected summary = (r: RuleSet) => ruleSummary(r, this.subjects());

  protected levelNames(r: RuleSet): string[] {
    return r.class_level_ids.map(
      (id) => this.levels().find((l) => l.id === id)?.name ?? 'Class level',
    );
  }

  protected editRules(r: RuleSet | null): void {
    this.drawer
      .open<boolean, RulesDrawerData, RulesDrawer>(
        RulesDrawer,
        {
          set: r,
          sets: this.rules() ?? [],
          levels: this.levels(),
          subjects: this.subjects(),
          save: async (input) => {
            await firstValueFrom(this.api.saveRuleSet(r?.id ?? null, input));
            // The default and class levels may have moved between sets: reload them all.
            this.rules.set(sortRules(await firstValueFrom(this.api.ruleSets())));
          },
        },
        '40rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success(r ? 'Rules saved' : 'Rule set added'));
  }

  protected async removeRules(r: RuleSet): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${r.name}?`,
      message: 'Its class levels go back to the default rules the next time results are computed.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteRuleSet(r.id));
      this.rules.update((l) => (l ?? []).filter((x) => x.id !== r.id));
      this.toast.success('Rule set deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the rules", RULE_ERRORS[p.code] ?? p.detail);
    }
  }

  protected startType(t: AssessmentType | null): void {
    this.draft.set(
      t
        ? { name: t.name, code: t.code, default_weight: t.default_weight }
        : { name: '', code: 'class_test', default_weight: null },
    );
    this.editing.set(t?.id ?? 'new');
  }

  protected patch(x: Partial<TypeInput>): void {
    this.draft.update((d) => ({ ...d, ...x }));
  }

  protected async saveType(): Promise<void> {
    const id = this.editing();
    if (!id) return;
    this.savingType.set(true);
    try {
      const saved = await firstValueFrom(this.api.saveType(id === 'new' ? null : id, this.draft()));
      this.types.update((l) =>
        id === 'new' ? [...(l ?? []), saved] : (l ?? []).map((x) => (x.id === id ? saved : x)),
      );
      this.editing.set(null);
      this.toast.success(id === 'new' ? 'Type added' : 'Type saved');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save the type", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.savingType.set(false);
    }
  }

  protected async removeType(t: AssessmentType): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${t.name}?`,
      message: 'Types used by an exam can’t be deleted.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteType(t.id));
      this.types.update((l) => (l ?? []).filter((x) => x.id !== t.id));
      this.toast.success('Type deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the type", EXAM_ERRORS[p.code] ?? p.detail);
    }
  }
}

/** The default first, then by name. */
function sortRules(l: RuleSet[]): RuleSet[] {
  return [...l].sort((a, b) => +b.is_default - +a.is_default || a.name.localeCompare(b.name));
}
