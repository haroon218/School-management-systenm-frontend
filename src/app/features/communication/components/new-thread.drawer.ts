import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  type ComboOption,
  UiButton,
  UiCombobox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSkeleton,
} from '../../../shared/ui';
import { MessagesApi } from '../data-access/messages.api';
import {
  MESSAGE_ERRORS,
  MESSAGE_MAX,
  type Recipients,
  type Thread,
} from '../data-access/messages.models';

export interface NewThreadData {
  /** Pre-selected student (e.g. from the student profile). */
  student?: { id: string; full_name: string };
}

/** Start a conversation with a student's guardians. */
@Component({
  selector: 'app-new-thread-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="New conversation" description="Message a student's guardians.">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); send()">
        <ui-form-field label="Student" for="nt-student" required [error]="studentError()">
          <ui-combobox
            id="nt-student"
            name="student"
            remote
            placeholder="Name or admission no."
            emptyText="Type at least 2 characters"
            [ngModel]="studentId()"
            (ngModelChange)="pick($event)"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>

        @if (studentId()) {
          <div class="rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm">
            @if (loadingTo()) {
              <ui-skeleton class="h-4 w-48" />
            } @else if (toError(); as err) {
              <p class="text-danger">{{ err }}</p>
            } @else if (to(); as r) {
              <p class="text-xs text-fg-muted">To</p>
              <p class="text-fg">{{ names(r) }}</p>
            }
          </div>
        }

        <ui-form-field label="Subject" for="nt-subject" hint="Optional.">
          <input uiInput id="nt-subject" name="subject" maxlength="200" [(ngModel)]="subject" />
        </ui-form-field>
        <ui-form-field
          label="Message"
          for="nt-body"
          required
          [error]="bodyError()"
          [hint]="body.length + ' / ' + max"
        >
          <textarea
            uiInput
            id="nt-body"
            name="body"
            rows="6"
            [attr.maxlength]="max"
            [(ngModel)]="body"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          icon="send"
          [loading]="sending()"
          [disabled]="!!toError() || loadingTo()"
          (click)="send()"
        >
          Send
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class NewThreadDrawer {
  protected readonly data = inject<NewThreadData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Thread>>(DialogRef);
  private readonly api = inject(MessagesApi);
  private readonly ctx = inject(TenantContext);
  protected readonly max = MESSAGE_MAX;
  protected readonly studentId = signal<string | null>(null);
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly to = signal<Recipients | null>(null);
  protected readonly loadingTo = signal(false);
  protected readonly toError = signal<string | null>(null);
  protected readonly studentError = signal<string | null>(null);
  protected readonly bodyError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected subject = '';
  protected body = '';
  private seq = 0;
  private toSeq = 0;

  constructor() {
    const s = this.data?.student;
    if (s) {
      this.found.set([{ value: s.id, label: s.full_name }]);
      this.pick(s.id);
    }
  }

  protected names(r: Recipients): string {
    return r.to.map((p) => p.full_name).join(', ');
  }

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) {
      this.found.set([]);
      return;
    }
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.students(q, this.ctx.branchId() ?? undefined));
      if (mine !== this.seq) return;
      this.found.set(
        list.map((s) => ({
          value: s.id,
          label: s.full_name,
          hint: [s.admission_no, s.class_label].filter(Boolean).join(' · '),
        })),
      );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async pick(id: string | null): Promise<void> {
    this.studentId.set(id);
    this.studentError.set(null);
    this.to.set(null);
    this.toError.set(null);
    if (!id) return;
    const mine = ++this.toSeq;
    this.loadingTo.set(true);
    try {
      const r = await firstValueFrom(this.api.recipients(id));
      if (mine === this.toSeq) this.to.set(r);
    } catch (e) {
      const p = toProblem(e);
      if (mine === this.toSeq)
        this.toError.set(MESSAGE_ERRORS[p.code] ?? p.detail ?? "Couldn't check who'd get it.");
    } finally {
      if (mine === this.toSeq) this.loadingTo.set(false);
    }
  }

  protected async send(): Promise<void> {
    const id = this.studentId();
    this.studentError.set(id ? null : 'Pick a student.');
    this.bodyError.set(this.body.trim() ? null : 'Write a message.');
    if (!id || !this.body.trim() || this.toError()) return;
    this.sending.set(true);
    this.error.set(null);
    try {
      const t = await firstValueFrom(
        this.api.start({ student_id: id, subject: this.subject.trim(), body: this.body.trim() }),
      );
      this.ref.close(t);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(MESSAGE_ERRORS[p.code] ?? p.detail ?? "Couldn't send the message.");
    } finally {
      this.sending.set(false);
    }
  }
}
