import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { ApprovalProgress } from '../../../shared/approvals/approval-progress';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import {
  ACCOUNT_ERRORS,
  JOURNAL_STATUS,
  SOURCE_LABEL,
  type Journal,
  type JournalAction,
} from '../data-access/accounts.models';
import { APPROVE, DRAFT, SUBMIT } from './../data-access/accounts.perms';
import { problemMessage } from '../../../core/http/problem';

export interface JournalDrawerData {
  load: () => Observable<Journal>;
  act: (action: JournalAction, reason?: string) => Observable<Journal>;
  reverse: () => Observable<Journal>;
  remove: () => Observable<void>;
}

/** 'edit' asks the page to open the voucher form; 'changed' to reload; a journal id to open another entry. */
export type JournalDrawerResult = 'edit' | 'changed' | { open: string } | undefined;

/** A journal entry with its lines and approval trail, and the actions its status allows. */
@Component({
  selector: 'app-journal-drawer',
  imports: [
    ApprovalProgress,
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiEmptyState,
    UiFormField,
    UiInput,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="j() ? (j()!.number ?? 'Unposted voucher') : 'Journal'"
      [description]="j() ? sourceLabel[j()!.source_type] + ' · ' + j()!.branch_name : undefined"
    >
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn't load the journal" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!j()) {
        <div class="flex flex-col gap-3">
          <ui-skeleton class="h-16" /><ui-skeleton class="h-40" />
        </div>
      } @else {
        @let e = j()!;
        <div class="mb-4 flex flex-wrap items-center gap-2">
          <ui-badge [tone]="status[e.status].tone" data-testid="journal-status">{{
            status[e.status].label
          }}</ui-badge>
          <span class="text-sm text-fg-muted">{{ e.date | date: 'd MMM y' }}</span>
        </div>
        @if (e.memo) {
          <p class="mb-4 text-sm text-fg">{{ e.memo }}</p>
        }
        <app-approval-progress
          type="journal"
          [subjectId]="e.id"
          [version]="e.status"
          class="mb-4 block"
        />
        @if (e.status === 'rejected' && e.reject_reason) {
          <p class="mb-4 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            Rejected by {{ e.decided_by_name }}: {{ e.reject_reason }}
          </p>
        }
        <div class="overflow-x-auto rounded-md border border-border">
          <table class="w-full text-sm">
            <thead class="bg-surface-2 text-xs text-fg-muted">
              <tr>
                <th scope="col" class="px-3 py-2 text-left font-medium">Account</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">Debit</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">Credit</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (l of e.lines; track l.line_no) {
                <tr>
                  <td class="px-3 py-2">
                    <span class="block text-fg" [class.pl-4]="l.credit_minor > 0"
                      >{{ l.account_code }} · {{ l.account_name }}</span
                    >
                    @if (l.memo) {
                      <span class="block text-xs text-fg-muted" [class.pl-4]="l.credit_minor > 0">{{
                        l.memo
                      }}</span>
                    }
                  </td>
                  <td class="px-3 py-2 text-right tabular-nums">
                    {{ l.debit_minor ? (l.debit_minor | money) : '' }}
                  </td>
                  <td class="px-3 py-2 text-right tabular-nums">
                    {{ l.credit_minor ? (l.credit_minor | money) : '' }}
                  </td>
                </tr>
              }
            </tbody>
            <tfoot class="border-t border-border font-medium text-fg">
              <tr>
                <td class="px-3 py-2">Total</td>
                <td class="px-3 py-2 text-right tabular-nums">{{ e.total_minor | money }}</td>
                <td class="px-3 py-2 text-right tabular-nums">{{ e.total_minor | money }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <dl class="mt-4 grid gap-2 text-sm">
          <div class="flex justify-between gap-3">
            <dt class="text-fg-muted">Prepared by</dt>
            <dd class="text-fg">
              {{ e.created_by_name || 'System' }}, {{ e.created_at | date: 'd MMM y, h:mm a' }}
            </dd>
          </div>
          @if (e.submitted_at) {
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">Submitted</dt>
              <dd class="text-fg">{{ e.submitted_at | date: 'd MMM y, h:mm a' }}</dd>
            </div>
          }
          @if (e.posted_at) {
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">Posted</dt>
              <dd class="text-fg">
                {{ e.posted_at | date: 'd MMM y, h:mm a'
                }}{{ e.decided_by_name ? ' by ' + e.decided_by_name : '' }}
              </dd>
            </div>
          }
          @if (e.reversal_of; as r) {
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">Reverses</dt>
              <dd>
                <button
                  type="button"
                  class="text-primary-600 hover:underline"
                  (click)="ref.close({ open: r.id })"
                >
                  {{ r.number }}
                </button>
              </dd>
            </div>
          }
          @if (e.reversed_by; as r) {
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">Reversed by</dt>
              <dd>
                <button
                  type="button"
                  class="text-primary-600 hover:underline"
                  (click)="ref.close({ open: r.id })"
                >
                  {{ r.number }}
                </button>
              </dd>
            </div>
          }
        </dl>
        @if (rejecting()) {
          <div class="mt-4">
            <ui-form-field label="Why is it rejected?" for="j-reason" required>
              <textarea uiInput id="j-reason" maxlength="500" [(ngModel)]="reason"></textarea>
            </ui-form-field>
          </div>
        }
      }
      <div drawer-footer>
        <button
          uiButton
          variant="ghost"
          type="button"
          class="mr-auto"
          (click)="ref.close(changed ? 'changed' : undefined)"
        >
          Close
        </button>
        @if (j(); as e) {
          @if (e.source_type === 'manual' && (e.status === 'draft' || e.status === 'rejected')) {
            <button
              *hasPermission="draft"
              uiButton
              variant="ghost"
              type="button"
              class="text-danger"
              [loading]="busy() === 'delete'"
              (click)="remove()"
            >
              Delete
            </button>
            <button
              *hasPermission="draft"
              uiButton
              variant="outline"
              type="button"
              icon="pencil"
              (click)="ref.close('edit')"
            >
              Edit
            </button>
          }
          @if (e.status === 'draft') {
            <button
              *hasPermission="submit"
              uiButton
              type="button"
              icon="send"
              [loading]="busy() === 'submit'"
              (click)="act('submit')"
            >
              Submit
            </button>
          }
          @if (e.status === 'pending') {
            @if (rejecting()) {
              <button uiButton variant="ghost" type="button" (click)="rejecting.set(false)">
                Back
              </button>
              <button
                uiButton
                variant="danger"
                type="button"
                [loading]="busy() === 'reject'"
                (click)="reject()"
              >
                Reject voucher
              </button>
            } @else {
              <button
                *hasPermission="approve"
                uiButton
                variant="outline"
                type="button"
                (click)="rejecting.set(true)"
              >
                Reject
              </button>
              <button
                *hasPermission="approve"
                uiButton
                type="button"
                icon="check"
                [loading]="busy() === 'approve'"
                (click)="act('approve')"
              >
                Approve and post
              </button>
            }
          }
          @if (e.status === 'posted' && e.source_type === 'manual') {
            <button
              *hasPermission="approve"
              uiButton
              variant="outline"
              type="button"
              icon="rotate-ccw"
              [loading]="busy() === 'reverse'"
              (click)="reverse()"
            >
              Reverse
            </button>
          }
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class JournalDrawer {
  protected readonly data = inject<JournalDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<JournalDrawerResult>>(DialogRef);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly status = JOURNAL_STATUS;
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly draft = DRAFT;
  protected readonly submit = SUBMIT;
  protected readonly approve = APPROVE;
  protected readonly j = signal<Journal | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly rejecting = signal(false);
  protected reason = '';
  protected changed = false;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      this.j.set(await firstValueFrom(this.data.load()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private async run(kind: string, fn: () => Promise<void>, done: string): Promise<void> {
    this.busy.set(kind);
    try {
      await fn();
      this.changed = true;
      this.toast.success(done);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(
        'Couldn’t ' + kind + ' the voucher',
        problemMessage(p, { codes: ACCOUNT_ERRORS }),
      );
    } finally {
      this.busy.set(null);
    }
  }

  protected act(action: 'submit' | 'approve'): Promise<void> {
    return this.run(
      action,
      async () => this.j.set(await firstValueFrom(this.data.act(action))),
      action === 'submit' ? 'Sent for approval' : 'Voucher posted',
    );
  }

  protected async reject(): Promise<void> {
    if (!this.reason.trim()) {
      this.toast.error('Say why it’s rejected');
      return;
    }
    await this.run(
      'reject',
      async () => {
        this.j.set(await firstValueFrom(this.data.act('reject', this.reason.trim())));
        this.rejecting.set(false);
      },
      'Voucher rejected',
    );
  }

  protected async reverse(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Reverse this voucher?',
      message: `A new posted entry with the debits and credits swapped cancels ${this.j()!.number}. Both stay on the books.`,
      confirmText: 'Reverse',
    });
    if (!ok) return;
    await this.run(
      'reverse',
      async () => {
        await firstValueFrom(this.data.reverse());
        this.j.set(await firstValueFrom(this.data.load()));
      },
      'Voucher reversed',
    );
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this voucher?',
      message: 'The unposted voucher is removed.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set('delete');
    try {
      await firstValueFrom(this.data.remove());
      this.toast.success('Voucher deleted');
      this.ref.close('changed');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete the voucher', ACCOUNT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
