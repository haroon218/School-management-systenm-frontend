import type { Session } from '../data-access/seating.models';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import {
  type Component as PaperComponent,
  EXAM_ERRORS,
  type Lookups,
  type PaperInput,
  paperErrors,
} from '../data-access/exams.models';

export interface PaperDrawerData {
  lookups: Lookups;
  /** Label, e.g. "Class 4 · Science". */
  title: string;
  paper: PaperInput;
  /** Marks have been entered: the maximum and components are fixed. */
  hasMarks: boolean;
  min?: string;
  max?: string;
  /** The exam's sessions: picking one fills the times. */
  sessions?: Session[];
  save: (paper: PaperInput) => Promise<unknown>;
}

/** Edit one row of the date sheet: when and where, out of how many marks, and who invigilates. */
@Component({
  selector: 'app-paper-drawer',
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
    <ui-drawer-shell [title]="data.title" description="Times are local to the school.">
      @if (problems().length && tried()) {
        <ul
          role="alert"
          class="mb-4 space-y-1 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (e of problems(); track e) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
            </li>
          }
        </ul>
      }
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault(); submit()">
        <div class="grid gap-4 sm:grid-cols-3">
          <ui-form-field label="Date" for="pp-date" class="sm:col-span-3">
            <ui-date-picker
              id="pp-date"
              name="date"
              [min]="data.min"
              [max]="data.max"
              [ngModel]="p().date"
              (ngModelChange)="patch({ date: $event || null })"
            />
          </ui-form-field>
          @if (data.sessions?.length) {
            <div class="sm:col-span-3" role="group" aria-label="Session">
              <span class="mb-1.5 block text-sm font-medium text-fg">Session</span>
              <div class="flex flex-wrap gap-2">
                @for (x of data.sessions; track x.name) {
                  @let on = p().start_time === x.start && p().end_time === x.end;
                  <button
                    type="button"
                    class="rounded-full border px-3 py-1 text-sm transition-colors"
                    [class]="
                      on
                        ? 'border-primary-600 bg-primary-600 text-white'
                        : 'border-border bg-surface text-fg hover:bg-surface-2'
                    "
                    [attr.aria-pressed]="on"
                    (click)="patch({ start_time: x.start, end_time: x.end })"
                  >
                    {{ x.name }}
                    <span class="tabular-nums opacity-75">{{ x.start }}–{{ x.end }}</span>
                  </button>
                }
              </div>
            </div>
          }
          <ui-form-field label="Starts" for="pp-start">
            <input
              uiInput
              type="time"
              id="pp-start"
              name="start"
              [ngModel]="p().start_time"
              (ngModelChange)="patch({ start_time: $event })"
            />
          </ui-form-field>
          <ui-form-field label="Ends" for="pp-end">
            <input
              uiInput
              type="time"
              id="pp-end"
              name="end"
              [ngModel]="p().end_time"
              (ngModelChange)="patch({ end_time: $event })"
            />
          </ui-form-field>
          <ui-form-field label="Room" for="pp-room">
            <select
              uiSelect
              id="pp-room"
              name="room"
              [ngModel]="p().room_id ?? ''"
              (ngModelChange)="patch({ room_id: $event || null })"
            >
              <option value="">—</option>
              @for (r of data.lookups.rooms; track r.id) {
                <option [value]="r.id">{{ r.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field
            label="Out of"
            for="pp-max"
            required
            [hint]="data.hasMarks ? 'Marks are in; this can’t change.' : undefined"
          >
            <input
              uiInput
              type="number"
              inputmode="decimal"
              min="0"
              step="0.5"
              id="pp-max"
              name="max"
              [disabled]="data.hasMarks"
              [ngModel]="p().max_marks"
              (ngModelChange)="patch({ max_marks: +$event })"
            />
          </ui-form-field>
          <ui-form-field label="Pass marks" for="pp-pass" required>
            <input
              uiInput
              type="number"
              inputmode="decimal"
              min="0"
              step="0.5"
              id="pp-pass"
              name="pass"
              [ngModel]="p().pass_marks"
              (ngModelChange)="patch({ pass_marks: +$event })"
            />
          </ui-form-field>
        </div>

        <fieldset>
          <legend class="mb-1 text-sm font-medium text-fg">Components</legend>
          <p class="mb-2 text-xs text-fg-muted">
            Split the paper (e.g. theory and practical); teachers enter each part and the total is
            worked out.
          </p>
          @for (c of p().components; track $index; let i = $index) {
            <div class="mb-2 grid grid-cols-[1fr_6rem_auto] items-end gap-2">
              <ui-form-field [label]="i === 0 ? 'Name' : undefined" [for]="'pc-name-' + i">
                <input
                  uiInput
                  [id]="'pc-name-' + i"
                  [name]="'pc-name-' + i"
                  [disabled]="data.hasMarks"
                  [ngModel]="c.name"
                  (ngModelChange)="patchComp(i, { name: $event })"
                />
              </ui-form-field>
              <ui-form-field [label]="i === 0 ? 'Out of' : undefined" [for]="'pc-max-' + i">
                <input
                  uiInput
                  type="number"
                  min="0"
                  step="0.5"
                  [id]="'pc-max-' + i"
                  [name]="'pc-max-' + i"
                  [disabled]="data.hasMarks"
                  [ngModel]="c.max"
                  (ngModelChange)="patchComp(i, { max: +$event })"
                />
              </ui-form-field>
              <button
                uiButton
                type="button"
                variant="ghost"
                size="icon"
                icon="trash"
                [disabled]="data.hasMarks"
                [attr.aria-label]="'Remove ' + (c.name || 'component')"
                (click)="removeComp(i)"
              ></button>
            </div>
          }
          @if (!data.hasMarks) {
            <button
              uiButton
              type="button"
              variant="outline"
              size="sm"
              icon="plus"
              (click)="addComp()"
            >
              {{ p().components.length ? 'Add component' : 'Split into theory and practical' }}
            </button>
          }
        </fieldset>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Invigilators</legend>
          @for (v of p().invigilators; track v.employee_id; let i = $index) {
            <div class="mb-2 grid grid-cols-[1fr_9rem_auto] items-center gap-2">
              <span class="truncate text-sm text-fg">{{ staffName(v.employee_id) }}</span>
              <select
                uiSelect
                [name]="'inv-room-' + i"
                [attr.aria-label]="'Room for ' + staffName(v.employee_id)"
                [ngModel]="v.room_id ?? ''"
                (ngModelChange)="patchInv(i, $event || null)"
              >
                <option value="">Paper’s room</option>
                @for (r of data.lookups.rooms; track r.id) {
                  <option [value]="r.id">{{ r.name }}</option>
                }
              </select>
              <button
                uiButton
                type="button"
                variant="ghost"
                size="icon"
                icon="x"
                [attr.aria-label]="'Remove ' + staffName(v.employee_id)"
                (click)="removeInv(i)"
              ></button>
            </div>
          }
          <select
            uiSelect
            aria-label="Add invigilator"
            (change)="addInv($any($event.target).value); $any($event.target).value = ''"
          >
            <option value="">Add invigilator…</option>
            @for (s of freeStaff(); track s.id) {
              <option [value]="s.id">{{ s.full_name }}</option>
            }
          </select>
        </fieldset>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save paper</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class PaperDrawer {
  protected readonly data = inject<PaperDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly p = signal<PaperInput>(structuredClone(this.data.paper));
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly problems = computed(() => [
    ...paperErrors(this.p()),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);
  protected readonly freeStaff = computed(() =>
    this.data.lookups.staff.filter(
      (s) => !this.p().invigilators.some((v) => v.employee_id === s.id),
    ),
  );

  protected staffName(id: string): string {
    return this.data.lookups.staff.find((s) => s.id === id)?.full_name ?? 'Staff';
  }

  protected patch(x: Partial<PaperInput>): void {
    this.serverError.set(null);
    this.p.update((p) => ({ ...p, ...x }));
  }

  protected patchComp(i: number, x: Partial<PaperComponent>): void {
    this.patch({
      components: this.p().components.map((c, k) => {
        if (k !== i) return c;
        const next = { ...c, ...x };
        // Codes follow names until saved (theory, practical, oral …).
        if (x.name !== undefined)
          next.code = x.name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .slice(0, 20);
        return next;
      }),
    });
  }

  protected addComp(): void {
    const cs = this.p().components;
    const max = this.p().max_marks;
    if (!cs.length) {
      const theory = Math.round(max * 0.75 * 2) / 2;
      this.patch({
        components: [
          { code: 'theory', name: 'Theory', max: theory },
          { code: 'practical', name: 'Practical', max: Math.round((max - theory) * 100) / 100 },
        ],
      });
      return;
    }
    this.patch({
      components: [...cs, { code: `part_${cs.length + 1}`, name: `Part ${cs.length + 1}`, max: 0 }],
    });
  }

  protected removeComp(i: number): void {
    this.patch({ components: this.p().components.filter((_, k) => k !== i) });
  }

  protected addInv(id: string): void {
    if (!id) return;
    this.patch({ invigilators: [...this.p().invigilators, { employee_id: id, room_id: null }] });
  }

  protected patchInv(i: number, room: string | null): void {
    this.patch({
      invigilators: this.p().invigilators.map((v, k) => (k === i ? { ...v, room_id: room } : v)),
    });
  }

  protected removeInv(i: number): void {
    this.patch({ invigilators: this.p().invigilators.filter((_, k) => k !== i) });
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      await this.data.save(this.p());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(EXAM_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
