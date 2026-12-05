import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton, UiDialogShell, UiFormField, UiInput, UiSpinner } from '../../../shared/ui';
import type { ReminderKind, ReminderRequest, ReminderResult } from '../data-access/payments.models';

export interface RemindersDialogData {
  /** Filters from the defaulters list (class, section, branch, overdue days). */
  scope: Omit<ReminderRequest, 'kind' | 'dry_run' | 'within_days'>;
  /** Human-readable scope, e.g. "Grade 1 · Section A" or "all classes". */
  scopeLabel: string;
  send: (r: ReminderRequest) => Observable<ReminderResult>;
}

/** Counts, then sends, fee due-soon or overdue reminders to guardians (in-app, email, SMS per templates). */
@Component({
  selector: 'app-reminders-dialog',
  imports: [FormsModule, MoneyPipe, UiButton, UiDialogShell, UiFormField, UiInput, UiSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell
      title="Send fee reminders"
      [description]="'Guardians of students in ' + data.scopeLabel + '.'"
    >
      <fieldset class="mb-4 flex flex-col gap-2">
        <legend class="mb-1 text-xs font-medium text-fg">Remind about</legend>
        <label class="flex items-start gap-2 text-sm text-fg">
          <input
            type="radio"
            name="rm-kind"
            value="overdue"
            class="mt-1 accent-primary-600"
            [checked]="kind() === 'overdue'"
            (change)="setKind('overdue')"
          />
          <span>
            Overdue fees
            <span class="block text-xs text-fg-muted">{{ overdueHint() }}</span>
          </span>
        </label>
        <label class="flex items-start gap-2 text-sm text-fg">
          <input
            type="radio"
            name="rm-kind"
            value="due"
            class="mt-1 accent-primary-600"
            [checked]="kind() === 'due'"
            (change)="setKind('due')"
          />
          <span>
            Fees falling due soon
            <span class="block text-xs text-fg-muted"
              >Invoices not yet due, so payers aren't late.</span
            >
          </span>
        </label>
      </fieldset>

      @if (kind() === 'due') {
        <ui-form-field label="Due within (days)" for="rm-within" class="mb-4 w-40">
          <input
            uiInput
            id="rm-within"
            type="number"
            min="0"
            max="60"
            [ngModel]="within()"
            (ngModelChange)="setWithin($event)"
          />
        </ui-form-field>
      }

      <div class="rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm" role="status">
        @if (counting()) {
          <span class="flex items-center gap-2 text-fg-muted"
            ><ui-spinner [size]="14" /> Counting…</span
          >
        } @else if (countError()) {
          <span class="text-danger">{{ countError() }}</span>
          <button uiButton variant="ghost" size="sm" class="ml-2" (click)="count()">
            Try again
          </button>
        } @else if (preview(); as p) {
          @if (p.students) {
            <p class="text-fg">
              Reaches the guardians of
              <span class="font-semibold tabular-nums">{{ p.students }}</span>
              {{ p.students === 1 ? 'student' : 'students' }}
            </p>
            <p class="text-xs text-fg-muted">
              {{ p.balance_minor | money }} open across {{ p.invoices }}
              {{ p.invoices === 1 ? 'invoice' : 'invoices' }}. Anyone already reminded today is
              skipped.
            </p>
          } @else {
            <p class="text-fg-muted">No one to remind for this selection.</p>
          }
        }
      </div>
      @if (error()) {
        <p role="alert" class="mt-3 text-sm text-danger">{{ error() }}</p>
      }

      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          icon="send"
          [loading]="sending()"
          [disabled]="counting() || !preview()?.students"
          (click)="send()"
        >
          Send reminders
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class RemindersDialog {
  protected readonly data = inject<RemindersDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<ReminderResult>>(DialogRef);
  protected readonly kind = signal<ReminderKind>('overdue');
  protected readonly within = signal(3);
  protected readonly preview = signal<ReminderResult | null>(null);
  protected readonly counting = signal(false);
  protected readonly countError = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.count();
  }

  protected overdueHint(): string {
    const d = Math.max(1, this.data.scope.min_days ?? 1);
    return d === 1 ? 'Past their due date.' : `Overdue for at least ${d} days.`;
  }

  protected setKind(k: ReminderKind): void {
    this.kind.set(k);
    void this.count();
  }

  protected setWithin(v: number | string): void {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n) || n < 0 || n > 60) return;
    this.within.set(n);
    void this.count();
  }

  private request(dryRun: boolean): ReminderRequest {
    const { min_days, ...scope } = this.data.scope;
    return this.kind() === 'due'
      ? { ...scope, kind: 'due', within_days: this.within(), dry_run: dryRun }
      : { ...scope, kind: 'overdue', min_days: Math.max(1, min_days ?? 1), dry_run: dryRun };
  }

  protected async count(): Promise<void> {
    const mine = ++this.seq;
    this.counting.set(true);
    this.countError.set(null);
    this.error.set(null);
    try {
      const p = await firstValueFrom(this.data.send(this.request(true)));
      if (mine === this.seq) this.preview.set(p);
    } catch (e) {
      if (mine === this.seq) this.countError.set(toProblem(e).detail ?? "Couldn't count.");
    } finally {
      if (mine === this.seq) this.counting.set(false);
    }
  }

  protected async send(): Promise<void> {
    this.sending.set(true);
    this.error.set(null);
    try {
      this.ref.close(await firstValueFrom(this.data.send(this.request(false))));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? "Couldn't send the reminders.");
    } finally {
      this.sending.set(false);
    }
  }
}
