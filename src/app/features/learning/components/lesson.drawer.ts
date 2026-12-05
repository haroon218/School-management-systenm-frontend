import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  PLAN_ERRORS,
  PLAN_STATUS,
  type LessonPlan,
  type PlanStatus,
} from '../data-access/plans.models';

export interface LessonData {
  plan: LessonPlan;
  canEdit: boolean;
  setStatus: (status: PlanStatus, reflection?: string) => Promise<LessonPlan>;
}

/** 'changed' after a status change, 'edit' to open the form, 'delete' to delete it. */
export type LessonAction = 'changed' | 'edit' | 'delete';

/** One lesson plan: what is planned, and marking it done (with a reflection) or skipped. */
@Component({
  selector: 'app-lesson-drawer',
  imports: [DatePipe, FormsModule, UiBadge, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = plan();
    <ui-drawer-shell
      [title]="p.title"
      [description]="p.class_name + ' ' + p.section_name + ' · ' + p.subject_name"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="mb-4 flex flex-wrap items-center gap-2" data-testid="lesson-status">
        <ui-badge [tone]="statuses[p.status].tone">{{ statuses[p.status].label }}</ui-badge>
        @if (p.overdue) {
          <ui-badge tone="danger">Overdue</ui-badge>
        }
        <span class="text-sm text-fg-muted">
          {{ p.planned_date | date: 'EEE d MMM y' }} · {{ p.periods }}
          {{ p.periods === 1 ? 'period' : 'periods' }}
        </span>
      </div>
      <dl class="flex flex-col gap-3 text-sm">
        <div>
          <dt class="text-xs font-medium text-fg-muted">Syllabus</dt>
          <dd class="text-fg">
            @if (p.unit_title) {
              {{ p.parent_unit_title ? p.parent_unit_title + ' › ' : '' }}{{ p.unit_title }}
            } @else {
              Not linked
            }
          </dd>
        </div>
        @for (f of fields; track f.key) {
          @if (p[f.key]; as v) {
            <div>
              <dt class="text-xs font-medium text-fg-muted">{{ f.label }}</dt>
              <dd class="whitespace-pre-line text-fg">{{ v }}</dd>
            </div>
          }
        }
        <div>
          <dt class="text-xs font-medium text-fg-muted">Planned by</dt>
          <dd class="text-fg">{{ p.created_by_name || '—' }}</dd>
        </div>
      </dl>

      @if (editable()) {
        <div class="mt-5 border-t border-border pt-4">
          <ui-form-field
            label="Reflection"
            for="ls-reflection"
            hint="How did it go? Saved when you mark the lesson done or skipped."
          >
            <textarea
              uiInput
              id="ls-reflection"
              name="reflection"
              rows="3"
              maxlength="4000"
              [(ngModel)]="reflection"
            ></textarea>
          </ui-form-field>
        </div>
      }

      <div drawer-footer>
        @if (editable()) {
          <button uiButton variant="ghost" type="button" (click)="ref.close('delete')">
            Delete
          </button>
          <button uiButton variant="outline" type="button" (click)="ref.close('edit')">Edit</button>
          @if (p.status === 'planned') {
            <button
              uiButton
              variant="outline"
              type="button"
              [loading]="busy() === 'skipped'"
              (click)="set('skipped')"
            >
              Skip
            </button>
            <button uiButton type="button" [loading]="busy() === 'done'" (click)="set('done')">
              Mark done
            </button>
          } @else {
            <button
              uiButton
              variant="outline"
              type="button"
              [loading]="busy() === 'planned'"
              (click)="set('planned')"
            >
              Plan again
            </button>
          }
        } @else {
          <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class LessonDrawer {
  protected readonly data = inject<LessonData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<LessonAction>>(DialogRef);
  protected readonly statuses = PLAN_STATUS;
  protected readonly plan = signal(this.data.plan);
  protected readonly editable = () => this.data.canEdit && this.plan().editable;
  protected reflection = this.data.plan.reflection ?? '';
  protected readonly busy = signal<PlanStatus | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly fields = [
    { key: 'objectives', label: 'Objectives' },
    { key: 'content', label: 'Activities' },
    { key: 'resources', label: 'Resources' },
    { key: 'reflection', label: 'Reflection' },
  ] as const;

  protected async set(status: PlanStatus): Promise<void> {
    if (this.busy()) return;
    this.error.set(null);
    this.busy.set(status);
    try {
      await this.data.setStatus(status, this.reflection);
      this.ref.close('changed');
    } catch (e) {
      const p = toProblem(e);
      this.error.set(PLAN_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save.');
    } finally {
      this.busy.set(null);
    }
  }
}
