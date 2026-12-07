import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import type { Target } from '../data-access/homework.models';
import {
  PLAN_ERRORS,
  unitOptions,
  type LessonPlan,
  type LessonPlanInput,
  type SyllabusUnit,
} from '../data-access/plans.models';
import { problemMessage } from '../../../core/http/problem';

export interface PlanFormData {
  targets: Target[];
  plan?: LessonPlan;
  date?: string;
  units: (classId: string, subjectId: string) => Promise<SyllabusUnit[]>;
  save: (input: LessonPlanInput) => Promise<LessonPlan>;
}

/** Plan a lesson, or edit one: section subject, date, syllabus unit and what will be taught. */
@Component({
  selector: 'app-plan-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="p ? 'Edit lesson plan' : 'Plan a lesson'"
      description="Link it to the syllabus so finished lessons count towards coverage."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault()">
        <ui-form-field label="Class and subject" for="lp-target" required>
          <select
            uiSelect
            id="lp-target"
            name="target"
            [ngModel]="targetKey()"
            (ngModelChange)="pickTarget($event)"
          >
            <option value="" disabled>Choose a section and subject</option>
            @for (t of targets; track key(t)) {
              <option [value]="key(t)">
                {{ t.class_name }} {{ t.section_name }} · {{ t.subject_name }}
              </option>
            }
          </select>
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Date" for="lp-date" required>
            <ui-date-picker id="lp-date" name="date" [(ngModel)]="date" />
          </ui-form-field>
          <ui-form-field label="Periods" for="lp-periods" required>
            <input
              uiInput
              id="lp-periods"
              name="periods"
              type="number"
              min="1"
              max="10"
              [(ngModel)]="periods"
            />
          </ui-form-field>
        </div>
        <ui-form-field
          label="Syllabus unit"
          for="lp-unit"
          [hint]="
            unitsLoading()
              ? 'Loading the syllabus…'
              : units().length
                ? ''
                : 'No syllabus yet for this subject.'
          "
        >
          <select
            uiSelect
            id="lp-unit"
            name="unit"
            [(ngModel)]="unitId"
            [disabled]="!units().length"
          >
            <option value="">Not linked</option>
            @for (u of unitChoices(); track u.id) {
              <option [value]="u.id">{{ u.label }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Title" for="lp-title" required>
          <input uiInput id="lp-title" name="title" maxlength="200" [(ngModel)]="title" />
        </ui-form-field>
        <ui-form-field label="Objectives" for="lp-obj">
          <textarea
            uiInput
            id="lp-obj"
            name="obj"
            rows="3"
            maxlength="4000"
            [(ngModel)]="objectives"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Activities" for="lp-content">
          <textarea
            uiInput
            id="lp-content"
            name="content"
            rows="5"
            maxlength="10000"
            [(ngModel)]="content"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Resources" for="lp-res">
          <input uiInput id="lp-res" name="res" maxlength="2000" [(ngModel)]="resources" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class PlanDrawer {
  protected readonly data = inject<PlanFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<LessonPlan>>(DialogRef);
  protected readonly p = this.data.plan;
  protected readonly targets = [...this.data.targets];
  protected readonly targetKey = signal(this.p ? `${this.p.section_id}|${this.p.subject_id}` : '');
  protected readonly units = signal<SyllabusUnit[]>([]);
  protected readonly unitsLoading = signal(false);
  protected readonly unitChoices = computed(() => unitOptions(this.units()));
  protected date: string | null = this.p?.planned_date ?? this.data.date ?? null;
  protected periods = this.p?.periods ?? 1;
  protected unitId = this.p?.syllabus_unit_id ?? '';
  protected title = this.p?.title ?? '';
  protected objectives = this.p?.objectives ?? '';
  protected content = this.p?.content ?? '';
  protected resources = this.p?.resources ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    const p = this.p;
    if (
      p &&
      !this.targets.some((t) => t.section_id === p.section_id && t.subject_id === p.subject_id)
    )
      this.targets.unshift({
        section_id: p.section_id,
        section_name: p.section_name,
        class_id: p.class_id,
        class_name: p.class_name,
        branch_id: p.branch_id,
        subject_id: p.subject_id,
        subject_name: p.subject_name,
      });
    if (!p && this.targets.length === 1) this.targetKey.set(this.key(this.targets[0]));
    void this.loadUnits();
  }

  protected key(t: Target): string {
    return `${t.section_id}|${t.subject_id}`;
  }

  private target(): Target | undefined {
    return this.targets.find((t) => this.key(t) === this.targetKey());
  }

  protected pickTarget(k: string): void {
    const before = this.target();
    this.targetKey.set(k);
    const t = this.target();
    if (before?.class_id !== t?.class_id || before?.subject_id !== t?.subject_id) {
      this.unitId = '';
      void this.loadUnits();
    }
  }

  private async loadUnits(): Promise<void> {
    const t = this.target();
    const mine = ++this.seq;
    this.units.set([]);
    if (!t) return;
    this.unitsLoading.set(true);
    try {
      const u = await this.data.units(t.class_id, t.subject_id);
      if (mine === this.seq) this.units.set(u);
    } catch {
      // The syllabus is optional; the plan can still be saved without a unit.
    } finally {
      if (mine === this.seq) this.unitsLoading.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const t = this.target();
    if (!t) return this.error.set('Choose a section and subject.');
    if (!this.date) return this.error.set('Choose the date.');
    const periods = Number(this.periods);
    if (!Number.isInteger(periods) || periods < 1 || periods > 10)
      return this.error.set('Periods must be a whole number from 1 to 10.');
    if (!this.title.trim()) return this.error.set('Enter a title.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          section_id: t.section_id,
          subject_id: t.subject_id,
          syllabus_unit_id: this.unitId || undefined,
          planned_date: this.date,
          periods,
          title: this.title.trim(),
          objectives: this.objectives.trim() || undefined,
          content: this.content.trim() || undefined,
          resources: this.resources.trim() || undefined,
        }),
      );
    } catch (e) {
      const pr = toProblem(e);
      this.error.set(problemMessage(pr, { codes: PLAN_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
