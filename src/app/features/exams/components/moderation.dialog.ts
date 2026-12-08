import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDialogShell, UiFormField, UiInput, UiSelect } from '../../../shared/ui';
import {
  EXAM_ERRORS,
  type MarkSheet,
  type Moderation,
  type ModerationInput,
  type ModerationMethod,
  type ModerationResult,
  moderationErrors,
  moderationLabel,
} from '../data-access/exams.models';

export interface ModerationDialogData {
  sheet: MarkSheet;
  history: Moderation[];
  run: (input: ModerationInput, preview: boolean) => Promise<ModerationResult>;
  undo: () => Promise<ModerationResult>;
}

/**
 * Moderate a paper's marks: add or scale, optionally only below a mark and capped, for this
 * section or every section. Preview first; the last moderation can be undone.
 * Closes true when marks changed (the sheet reloads).
 */
@Component({
  selector: 'app-moderation-dialog',
  imports: [DatePipe, FormsModule, UiButton, UiDialogShell, UiFormField, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 40rem' },
  template: `
    <ui-dialog-shell
      title="Moderate marks"
      [description]="
        s.paper.subject_name +
        ' · ' +
        s.paper.class_name +
        ' — out of ' +
        s.paper.max_marks +
        '. Absent and exempt students are left alone.'
      "
    >
      @if (serverError(); as err) {
        <p role="alert" class="mb-4 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger">
          {{ err }}
        </p>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); check()">
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Which students" for="mod-scope">
            <select
              uiSelect
              id="mod-scope"
              name="scope"
              [ngModel]="scope()"
              (ngModelChange)="scope.set($event); result.set(null)"
            >
              <option value="section">{{ s.paper.class_name }} {{ s.section.name }} only</option>
              <option value="all">Every section of {{ s.paper.class_name }}</option>
            </select>
          </ui-form-field>
          @if (s.paper.components.length) {
            <ui-form-field label="Part" for="mod-part" required [error]="shown().component">
              <select
                uiSelect
                id="mod-part"
                name="part"
                [ngModel]="part()"
                (ngModelChange)="part.set($event); result.set(null)"
              >
                <option value="">Choose…</option>
                @for (c of s.paper.components; track c.code) {
                  <option [value]="c.code">{{ c.name }} (out of {{ c.max }})</option>
                }
              </select>
            </ui-form-field>
          }
          <ui-form-field label="How" for="mod-method">
            <select
              uiSelect
              id="mod-method"
              name="method"
              [ngModel]="method()"
              (ngModelChange)="method.set($event); result.set(null)"
            >
              <option value="add">Add marks</option>
              <option value="scale">Scale by a factor</option>
            </select>
          </ui-form-field>
          <ui-form-field
            [label]="method() === 'add' ? 'Marks to add' : 'Factor'"
            for="mod-value"
            required
            [hint]="method() === 'add' ? 'Negative takes marks off.' : '1.1 raises by 10%.'"
            [error]="shown().value"
          >
            <input
              uiInput
              id="mod-value"
              name="value"
              inputmode="decimal"
              [ngModel]="value()"
              (ngModelChange)="value.set($event); result.set(null)"
            />
          </ui-form-field>
          <ui-form-field
            label="Only marks below"
            for="mod-below"
            hint="Optional — e.g. lift only those under the pass mark."
            [error]="shown().only_below"
          >
            <input
              uiInput
              id="mod-below"
              name="below"
              inputmode="decimal"
              [ngModel]="below()"
              (ngModelChange)="below.set($event); result.set(null)"
            />
          </ui-form-field>
          <ui-form-field
            label="Never above"
            for="mod-cap"
            hint="Optional cap; the maximum always applies."
            [error]="shown().cap"
          >
            <input
              uiInput
              id="mod-cap"
              name="cap"
              inputmode="decimal"
              [ngModel]="cap()"
              (ngModelChange)="cap.set($event); result.set(null)"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Reason" for="mod-reason" required [error]="shown().reason">
          <input
            uiInput
            id="mod-reason"
            name="reason"
            maxlength="300"
            placeholder="e.g. Question 4 was out of syllabus"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          />
        </ui-form-field>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>

      @if (result(); as r) {
        <div class="mt-4 rounded-lg border border-border px-4 py-3" aria-live="polite">
          <p class="text-sm text-fg">
            <span class="font-semibold tabular-nums">{{ r.affected }}</span>
            {{ r.affected === 1 ? 'mark changes' : 'marks change' }},
            <span class="tabular-nums">{{ r.unchanged }}</span> stay the same.
          </p>
          @if (r.changes.length) {
            <ul class="mt-2 flex flex-wrap gap-1.5 text-xs tabular-nums">
              @for (c of r.changes.slice(0, 12); track c.mark_id) {
                <li class="rounded border border-border px-1.5 py-0.5 text-fg-muted">
                  {{ c.from }} → <span class="font-medium text-fg">{{ c.to }}</span>
                </li>
              }
              @if (r.changes.length > 12) {
                <li class="px-1.5 py-0.5 text-fg-muted">+{{ r.changes.length - 12 }} more</li>
              }
            </ul>
          }
        </div>
      }

      @if (history().length) {
        <h3 class="mt-5 text-sm font-medium text-fg">History</h3>
        <ul class="mt-2 divide-y divide-border rounded-lg border border-border text-sm">
          @for (m of history(); track m.id; let first = $first) {
            <li class="flex items-start gap-3 px-3 py-2">
              <span class="min-w-0 flex-1" [class.text-fg-muted]="!!m.undone_at">
                <span class="block" [class.line-through]="!!m.undone_at">
                  {{ label(m) }} · {{ m.section_name || 'all sections' }}
                </span>
                <span class="block text-xs text-fg-muted">
                  {{ m.reason }} — {{ m.applied_by_name || 'staff' }},
                  {{ m.created_at | date: 'MMM d, h:mm a' }} · {{ m.affected }} changed
                  @if (m.undone_at) {
                    · undone
                  }
                </span>
              </span>
              @if (first && !m.undone_at) {
                <button
                  uiButton
                  size="sm"
                  variant="ghost"
                  icon="rotate-ccw"
                  [loading]="busy() === 'undo'"
                  [disabled]="!!busy()"
                  (click)="undo()"
                >
                  Undo
                </button>
              }
            </li>
          }
        </ul>
      }

      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close(changed())">
          {{ changed() ? 'Done' : 'Cancel' }}
        </button>
        <button
          uiButton
          variant="outline"
          [loading]="busy() === 'preview'"
          [disabled]="!!busy()"
          (click)="check()"
        >
          Preview
        </button>
        <button
          uiButton
          icon="scale"
          [loading]="busy() === 'apply'"
          [disabled]="!!busy() || !result()?.affected"
          [title]="result() ? '' : 'Preview first to see what changes.'"
          (click)="apply()"
        >
          Apply
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class ModerationDialog {
  protected readonly data = inject<ModerationDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly s = this.data.sheet;

  protected readonly scope = signal<'section' | 'all'>('section');
  protected readonly part = signal('');
  protected readonly method = signal<ModerationMethod>('add');
  protected readonly value = signal('');
  protected readonly below = signal('');
  protected readonly cap = signal('');
  protected readonly reason = signal('');
  protected readonly result = signal<ModerationResult | null>(null);
  protected readonly history = signal<Moderation[]>(this.data.history);
  protected readonly busy = signal<'preview' | 'apply' | 'undo' | null>(null);
  protected readonly changed = signal(false);
  protected readonly tried = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected readonly input = computed<ModerationInput>(() => ({
    section_id: this.scope() === 'section' ? this.s.section.id : null,
    component: this.part(),
    method: this.method(),
    value: Number(String(this.value()).trim() || NaN),
    only_below: optional(this.below()),
    cap: optional(this.cap()),
    reason: this.reason().trim(),
  }));

  protected readonly errors = computed(() =>
    moderationErrors(
      this.input(),
      this.s.paper.max_marks,
      this.s.paper.components,
      this.s.paper.assessment_mode === 'grade',
    ),
  );
  /** Set once Apply is pressed: only applying needs a reason. */
  private readonly applying = signal(false);
  protected readonly shown = computed((): Partial<Record<keyof ModerationInput, string>> => {
    if (!this.tried()) return {};
    const { reason, ...rest } = this.errors();
    return this.applying() ? { reason, ...rest } : rest;
  });

  protected label(m: Moderation): string {
    return moderationLabel(m, this.s.paper.components);
  }

  /** The preview ignores a missing reason; applying needs it. */
  protected async check(): Promise<void> {
    this.tried.set(true);
    const { reason, ...rest } = this.errors();
    void reason;
    if (Object.keys(rest).length) return;
    await this.call('preview', () => this.data.run(this.input(), true));
  }

  protected async apply(): Promise<void> {
    this.tried.set(true);
    this.applying.set(true);
    if (Object.keys(this.errors()).length) return;
    const ok = await this.call('apply', () => this.data.run(this.input(), false));
    if (ok) {
      this.changed.set(true);
      this.result.set(null);
      this.reason.set('');
      this.tried.set(false);
      this.applying.set(false);
    }
  }

  protected async undo(): Promise<void> {
    if (await this.call('undo', () => this.data.undo())) {
      this.changed.set(true);
      this.result.set(null);
    }
  }

  private async call(
    kind: 'preview' | 'apply' | 'undo',
    fn: () => Promise<ModerationResult>,
  ): Promise<boolean> {
    this.busy.set(kind);
    this.serverError.set(null);
    try {
      const r = await fn();
      if (kind === 'preview') this.result.set(r);
      this.history.set(r.moderations);
      return true;
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(EXAM_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
      return false;
    } finally {
      this.busy.set(null);
    }
  }
}

function optional(v: string | number): number | null {
  const t = String(v ?? '').trim();
  return t ? Number(t) : null;
}
