import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';
import { EXAM_ERRORS } from '../data-access/exams.models';
import {
  type IdName,
  RULE_ERRORS,
  ruleErrors,
  type RuleSet,
  type RuleSetInput,
  toRuleInput,
} from '../data-access/rules.models';

export interface RulesDrawerData {
  set: RuleSet | null;
  sets: RuleSet[];
  levels: IdName[];
  subjects: IdName[];
  save: (input: RuleSetInput) => Promise<unknown>;
}

/** Create or edit a result rule set: how passing, compartment, grace, absence and ranks work for some class levels. */
@Component({
  selector: 'app-rules-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.set ? 'Edit ' + data.set.name : 'New result rules'"
      description="Changes apply the next time results are computed. Published results stay as they are until recomputed."
    >
      @if (serverError(); as msg) {
        <p
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ msg }}
        </p>
      }
      <form class="flex flex-col gap-6" novalidate (submit)="$event.preventDefault(); submit()">
        <fieldset class="flex flex-col gap-4">
          <legend class="mb-2 text-sm font-semibold text-fg">Applies to</legend>
          <ui-form-field label="Name" for="rr-name" required [error]="err('name')">
            <input
              uiInput
              id="rr-name"
              name="name"
              maxlength="60"
              placeholder="e.g. Board classes"
              [ngModel]="f().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </ui-form-field>
          <ui-switch
            name="default"
            [ngModel]="f().is_default"
            (ngModelChange)="patch({ is_default: $event })"
            [disabled]="!!data.set?.is_default"
            description="Used by every class level that isn't listed under another set."
          >
            Default rules
          </ui-switch>
          @if (data.levels.length) {
            <div>
              <p class="mb-1.5 text-sm font-medium text-fg">Class levels</p>
              <ul class="grid gap-1.5 sm:grid-cols-2">
                @for (l of data.levels; track l.id) {
                  <li>
                    <label class="flex items-start gap-2 text-sm text-fg">
                      <input
                        type="checkbox"
                        uiCheckbox
                        class="mt-0.5"
                        [checked]="f().class_level_ids.includes(l.id)"
                        (change)="toggle('class_level_ids', l.id)"
                      />
                      <span>
                        {{ l.name }}
                        @if (ownerOf(l.id); as other) {
                          <span class="block text-xs text-fg-muted">
                            {{ f().class_level_ids.includes(l.id) ? 'Moves from' : 'Uses' }}
                            {{ other }}
                          </span>
                        }
                      </span>
                    </label>
                  </li>
                }
              </ul>
            </div>
          } @else {
            <p class="text-sm text-fg-muted">
              Add class levels under Academics to give different levels their own rules.
            </p>
          }
        </fieldset>

        <fieldset class="flex flex-col gap-4 border-t border-border pt-5">
          <legend class="mb-2 text-sm font-semibold text-fg">Passing a subject</legend>
          <div class="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <ui-form-field label="Pass mark" for="rr-mode">
              <select
                uiSelect
                id="rr-mode"
                name="pass_mode"
                [ngModel]="f().pass_mode"
                (ngModelChange)="patch({ pass_mode: $event })"
              >
                <option value="paper">Each paper's own pass mark</option>
                <option value="percent">A percentage of the paper's marks</option>
              </select>
            </ui-form-field>
            @if (f().pass_mode === 'percent') {
              <ui-form-field label="Pass %" for="rr-pct" [error]="err('pass_percent')">
                <input
                  uiInput
                  id="rr-pct"
                  name="pass_percent"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  [ngModel]="f().pass_percent"
                  (ngModelChange)="patch({ pass_percent: num($event) ?? 0 })"
                />
              </ui-form-field>
            }
          </div>
          <ui-form-field
            label="Subjects that decide the result"
            for="rr-subj"
            hint="Other subjects still show marks and grades but can't fail the student."
          >
            <select
              uiSelect
              id="rr-subj"
              name="pass_subjects"
              [ngModel]="f().pass_subjects"
              (ngModelChange)="patch({ pass_subjects: $event })"
            >
              <option value="all">Every subject</option>
              <option value="selected">Only the subjects I pick</option>
            </select>
          </ui-form-field>
          @if (f().pass_subjects === 'selected') {
            <div>
              <ul class="grid gap-1.5 sm:grid-cols-2" aria-label="Subjects a student must pass">
                @for (s of data.subjects; track s.id) {
                  <li>
                    <label class="flex items-center gap-2 text-sm text-fg">
                      <input
                        type="checkbox"
                        uiCheckbox
                        [checked]="f().pass_subject_ids.includes(s.id)"
                        (change)="toggle('pass_subject_ids', s.id)"
                      />
                      {{ s.name }}
                    </label>
                  </li>
                }
              </ul>
              @if (err('pass_subject_ids'); as m) {
                <p class="mt-1.5 text-xs text-danger">{{ m }}</p>
              }
            </div>
          }
        </fieldset>

        <fieldset class="flex flex-col gap-4 border-t border-border pt-5">
          <legend class="mb-2 text-sm font-semibold text-fg">The overall result</legend>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field
              label="Overall minimum %"
              for="rr-agg"
              hint="Leave empty for none."
              [error]="err('aggregate_min_percent')"
            >
              <input
                uiInput
                id="rr-agg"
                name="aggregate_min_percent"
                type="number"
                min="0"
                max="100"
                step="0.5"
                [ngModel]="f().aggregate_min_percent"
                (ngModelChange)="patch({ aggregate_min_percent: num($event) })"
              />
            </ui-form-field>
            <ui-form-field
              label="Compartment allowed in"
              for="rr-sup"
              [error]="err('supplementary_max')"
            >
              <select
                uiSelect
                id="rr-sup"
                name="supplementary_max"
                [ngModel]="f().supplementary_max ?? ''"
                (ngModelChange)="patch({ supplementary_max: num($event) })"
              >
                <option value="">The exam setting</option>
                <option value="0">No subjects (fail)</option>
                @for (n of supOptions; track n) {
                  <option [value]="n">Up to {{ n }} {{ n === 1 ? 'subject' : 'subjects' }}</option>
                }
              </select>
            </ui-form-field>
          </div>
        </fieldset>

        <fieldset class="flex flex-col gap-4 border-t border-border pt-5">
          <legend class="mb-2 text-sm font-semibold text-fg">Grace marks</legend>
          <ui-switch
            name="grace"
            [ngModel]="f().grace_enabled"
            (ngModelChange)="patch({ grace_enabled: $event })"
            description="Lifts a near miss to the pass mark. The result shows how much was given."
          >
            Give grace marks
          </ui-switch>
          @if (f().grace_enabled) {
            <div class="grid gap-4 sm:grid-cols-2">
              <ui-form-field
                label="Up to % of a subject's marks"
                for="rr-gp"
                [error]="err('grace_max_percent')"
              >
                <input
                  uiInput
                  id="rr-gp"
                  name="grace_max_percent"
                  type="number"
                  min="0"
                  max="20"
                  step="0.5"
                  [ngModel]="f().grace_max_percent"
                  (ngModelChange)="patch({ grace_max_percent: num($event) ?? 0 })"
                />
              </ui-form-field>
              <ui-form-field
                label="In up to (subjects)"
                for="rr-gs"
                [error]="err('grace_max_subjects')"
              >
                <input
                  uiInput
                  id="rr-gs"
                  name="grace_max_subjects"
                  type="number"
                  min="1"
                  max="10"
                  [ngModel]="f().grace_max_subjects"
                  (ngModelChange)="patch({ grace_max_subjects: num($event) ?? 1 })"
                />
              </ui-form-field>
            </div>
          }
        </fieldset>

        <fieldset class="flex flex-col gap-4 border-t border-border pt-5">
          <legend class="mb-2 text-sm font-semibold text-fg">Absence, rounding and ranks</legend>
          <ui-form-field label="Medical absence" for="rr-med">
            <select
              uiSelect
              id="rr-med"
              name="medical_policy"
              [ngModel]="f().medical_policy"
              (ngModelChange)="patch({ medical_policy: $event })"
            >
              <option value="fail">Counts as absent (fails the subject)</option>
              <option value="exempt">Left out of the result</option>
            </select>
          </ui-form-field>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="Round marks" for="rr-round">
              <select
                uiSelect
                id="rr-round"
                name="round_marks"
                [ngModel]="f().round_marks"
                (ngModelChange)="patch({ round_marks: $event })"
              >
                <option value="none">Keep decimals</option>
                <option value="nearest">To the nearest whole mark</option>
                <option value="up">Up to the next whole mark</option>
              </select>
            </ui-form-field>
            <ui-form-field label="Tied ranks" for="rr-rank">
              <select
                uiSelect
                id="rr-rank"
                name="rank_method"
                [ngModel]="f().rank_method"
                (ngModelChange)="patch({ rank_method: $event })"
              >
                <option value="competition">1, 1, 3 (skip the next)</option>
                <option value="dense">1, 1, 2 (no gaps)</option>
              </select>
            </ui-form-field>
          </div>
          <ui-switch
            name="rank_passed_only"
            [ngModel]="f().rank_passed_only"
            (ngModelChange)="patch({ rank_passed_only: $event })"
            description="Failed and compartment students get no position."
          >
            Rank passed students only
          </ui-switch>
        </fieldset>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save rules</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RulesDrawer {
  protected readonly data = inject<RulesDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly f = signal<RuleSetInput>(toRuleInput(this.data.set));
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly serverError = signal<string | null>(null);
  private readonly fieldErrors = signal<Record<string, string>>({});
  protected readonly supOptions = [1, 2, 3, 4, 5];
  private readonly errors = computed(() => ({ ...ruleErrors(this.f()), ...this.fieldErrors() }));

  protected err(k: keyof RuleSetInput): string | null {
    return this.tried() ? ((this.errors() as Record<string, string>)[k] ?? null) : null;
  }

  /** The other set a class level currently belongs to. */
  protected ownerOf(levelId: string): string | null {
    const s = this.data.sets.find(
      (x) => x.id !== this.data.set?.id && x.class_level_ids.includes(levelId),
    );
    return s?.name ?? null;
  }

  protected num(v: unknown): number | null {
    return v === '' || v == null || Number.isNaN(+v) ? null : +v;
  }

  protected patch(x: Partial<RuleSetInput>): void {
    this.serverError.set(null);
    this.fieldErrors.set({});
    this.f.update((f) => ({ ...f, ...x }));
  }

  protected toggle(k: 'class_level_ids' | 'pass_subject_ids', id: string): void {
    const cur = this.f()[k];
    this.patch({ [k]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (Object.keys(this.errors()).length) return;
    this.saving.set(true);
    try {
      await this.data.save({ ...this.f(), name: this.f().name.trim() });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const fields: Record<string, string> = {};
      for (const fe of p.errors ?? []) fields[fe.field] = fe.message;
      this.fieldErrors.set(fields);
      this.serverError.set(
        RULE_ERRORS[p.code] ?? EXAM_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
