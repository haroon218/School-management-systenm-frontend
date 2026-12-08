import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDrawerShell, UiIcon, UiInput } from '../../../shared/ui';
import {
  type BankRemark,
  type BulkRemarkRow,
  bulkPayload,
  type RemarkDraft,
  remarkDrafts,
  remarkTooLong,
  suggestRemarks,
} from '../data-access/cards.models';
import { RESULT_ERRORS, type StudentResult } from '../data-access/results.models';

export interface RemarksDrawerData {
  results: StudentResult[];
  bank: BankRemark[];
  canTeacher: boolean;
  canPrincipal: boolean;
  save: (rows: BulkRemarkRow[]) => Promise<number>;
}

/** Write remarks for a whole list of students at once, with suggestions from the remarks bank (E7). */
@Component({
  selector: 'app-remarks-drawer',
  imports: [DecimalPipe, FormsModule, UiButton, UiDrawerShell, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Write remarks"
      [description]="
        data.results.length +
        (data.results.length === 1 ? ' student' : ' students') +
        ' · suggestions come from the remarks bank by percentage'
      "
    >
      @if (error(); as e) {
        <p
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
        </p>
      }
      @if (data.canTeacher && data.canPrincipal) {
        <div
          class="mb-4 flex gap-1 rounded-md bg-surface-2 p-1 text-sm"
          role="radiogroup"
          aria-label="Which remarks"
        >
          @for (k of kinds; track k[0]) {
            <button
              type="button"
              role="radio"
              class="flex-1 rounded px-3 py-1.5"
              [class]="
                kind() === k[0] ? 'bg-surface font-medium text-fg shadow-sm' : 'text-fg-muted'
              "
              [attr.aria-checked]="kind() === k[0]"
              (click)="kind.set(k[0])"
            >
              {{ k[1] }}
            </button>
          }
        </div>
      }
      <ol class="divide-y divide-border">
        @for (r of data.results; track r.id; let i = $index) {
          @let d = drafts()[i];
          <li class="py-3">
            <label [for]="'rm-' + r.id" class="mb-1.5 flex items-baseline gap-2 text-sm">
              <span class="font-medium text-fg">{{ r.full_name }}</span>
              <span class="text-xs text-fg-muted">
                Roll {{ r.roll_no || '—' }} · {{ r.percentage | number: '1.0-1' }}% ·
                {{ r.grade || '—' }}
              </span>
            </label>
            <textarea
              uiInput
              rows="2"
              maxlength="500"
              [id]="'rm-' + r.id"
              [name]="'rm-' + r.id"
              [attr.aria-invalid]="tooLong().has(r.id) || null"
              [ngModel]="kind() === 'teacher' ? d.teacher_remarks : d.principal_remarks"
              (ngModelChange)="set(i, $event)"
            ></textarea>
            @if (suggestions(r); as list) {
              @if (list.length) {
                <p class="mt-1.5 flex flex-wrap gap-1.5">
                  @for (b of list; track b.id) {
                    <button
                      type="button"
                      class="max-w-full truncate rounded-full border border-border px-2.5 py-0.5 text-xs text-fg-muted hover:bg-surface-2 hover:text-fg"
                      [title]="b.body"
                      (click)="set(i, b.body)"
                    >
                      {{ b.body }}
                    </button>
                  }
                </p>
              }
            }
          </li>
        }
      </ol>

      <div drawer-footer class="flex items-center justify-end gap-2">
        <span class="mr-auto text-sm text-fg-muted">
          {{
            changed() ? changed() + (changed() === 1 ? ' change' : ' changes') : 'No changes yet'
          }}
        </span>
        <button uiButton variant="ghost" (click)="ref.close(false)">Cancel</button>
        <button uiButton [loading]="saving()" [disabled]="!changed()" (click)="save()">
          Save remarks
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RemarksDrawer {
  protected readonly data = inject<RemarksDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly kinds: ['teacher' | 'principal', string][] = [
    ['teacher', 'Class teacher’s remarks'],
    ['principal', 'Principal’s remarks'],
  ];
  protected readonly kind = signal<'teacher' | 'principal'>(
    this.data.canTeacher ? 'teacher' : 'principal',
  );
  protected readonly drafts = signal<RemarkDraft[]>(remarkDrafts(this.data.results));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly tooLong = computed(() => remarkTooLong(this.drafts()));
  private readonly payload = computed(() => bulkPayload(this.drafts(), this.data.results));
  protected readonly changed = computed(() => this.payload().length);

  protected suggestions(r: StudentResult): BankRemark[] {
    return suggestRemarks(this.data.bank, r.percentage, this.kind()).slice(0, 4);
  }

  protected set(i: number, v: string): void {
    this.error.set(null);
    const k = this.kind() === 'teacher' ? 'teacher_remarks' : 'principal_remarks';
    this.drafts.update((l) => l.map((d, j) => (j === i ? { ...d, [k]: v } : d)));
  }

  protected async save(): Promise<void> {
    if (this.tooLong().size) {
      this.error.set('Keep each remark under 500 characters.');
      return;
    }
    this.saving.set(true);
    try {
      await this.data.save(this.payload());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(RESULT_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
