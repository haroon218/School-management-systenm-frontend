import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  formatDate,
  todayIso,
} from '../../../shared/ui';
import { AdmissionsApi } from '../data-access/admissions.api';
import {
  ADM_ERRORS,
  type Enquiry,
  ENQUIRY_STATUS,
  type EnquiryStatus,
  type FollowupMode,
  isDue,
  MODE_LABEL,
  SOURCE_LABEL,
} from '../data-access/admissions.models';
import { MANAGE } from './../data-access/admissions.perms';
import { problemMessage } from '../../../core/http/problem';

/** Closed with the Close button, Escape or the backdrop: undefined (the page reloads either way). */
export interface EnquiryDetailResult {
  enquiry: Enquiry | null;
  action?: 'edit' | 'apply';
  changed: boolean;
}

/** One enquiry: details, stage, the follow-up log and the next step. */
@Component({
  selector: 'app-enquiry-detail-drawer',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let e = enquiry();
    <ui-drawer-shell [title]="e.student_name" [description]="'Enquiry from ' + e.guardian_name">
      <div class="mb-5 flex flex-wrap items-center gap-2">
        <ui-badge [tone]="statusMeta[e.status].tone" dot>{{ statusMeta[e.status].label }}</ui-badge>
        @if (due()) {
          <ui-badge tone="warning">Follow-up due</ui-badge>
        }
        @if (e.application_no) {
          <ui-badge tone="success">{{ e.application_no }}</ui-badge>
        }
      </div>

      <dl class="mb-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt class="text-xs text-fg-muted">Phone</dt>
          <dd class="text-fg">{{ e.phone }}</dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">Email</dt>
          <dd class="text-fg">{{ e.email || '—' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">Class wanted</dt>
          <dd class="text-fg">{{ e.class_name || 'Not sure yet' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">Source</dt>
          <dd class="text-fg">{{ sourceLabel[e.source] }}</dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">Assigned to</dt>
          <dd class="text-fg">{{ e.assigned_name || 'Nobody' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">Next follow-up</dt>
          <dd class="text-fg">{{ e.next_follow_up ? fmt(e.next_follow_up) : '—' }}</dd>
        </div>
        @if (e.lost_reason) {
          <div class="col-span-2">
            <dt class="text-xs text-fg-muted">Why lost</dt>
            <dd class="text-fg">{{ e.lost_reason }}</dd>
          </div>
        }
        @if (e.notes) {
          <div class="col-span-2">
            <dt class="text-xs text-fg-muted">Notes</dt>
            <dd class="whitespace-pre-line text-fg">{{ e.notes }}</dd>
          </div>
        }
      </dl>

      @if (!e.application_id) {
        <section class="mb-5" aria-labelledby="eqd-stage">
          <h3
            id="eqd-stage"
            class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase"
          >
            Stage
          </h3>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Move to stage">
            @for (s of stages; track s) {
              <button
                uiButton
                size="sm"
                [variant]="e.status === s ? 'primary' : 'outline'"
                [attr.aria-pressed]="e.status === s"
                [disabled]="busy()"
                (click)="move(s)"
              >
                {{ statusMeta[s].label }}
              </button>
            }
          </div>
          @if (losing()) {
            <div class="mt-3 flex items-end gap-2">
              <ui-form-field label="Why didn't they go ahead?" for="eqd-lost" class="flex-1">
                <input
                  uiInput
                  id="eqd-lost"
                  maxlength="500"
                  [ngModel]="lostReason()"
                  (ngModelChange)="lostReason.set($event)"
                />
              </ui-form-field>
              <button
                uiButton
                variant="danger"
                [loading]="busy()"
                [disabled]="!lostReason().trim()"
                (click)="markLost()"
              >
                Mark lost
              </button>
            </div>
          }
        </section>
      }

      <section class="mb-5 rounded-lg border border-border p-3" aria-labelledby="eqd-log">
        <h3 id="eqd-log" class="mb-3 text-sm font-semibold text-fg">Log a follow-up</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <ui-form-field label="How" for="eqd-mode">
            <select uiSelect id="eqd-mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
              @for (m of modes; track m) {
                <option [value]="m">{{ modeLabel[m] }}</option>
              }
            </select>
          </ui-form-field>
          @if (!closed()) {
            <ui-form-field label="Next follow-up" for="eqd-next">
              <ui-date-picker
                id="eqd-next"
                [min]="today"
                [ngModel]="next()"
                (ngModelChange)="next.set($event)"
              />
            </ui-form-field>
          }
          <ui-form-field label="What was discussed" for="eqd-note" class="sm:col-span-2">
            <textarea
              uiInput
              id="eqd-note"
              rows="2"
              maxlength="2000"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
            ></textarea>
          </ui-form-field>
        </div>
        <div class="mt-3 flex justify-end">
          <button
            uiButton
            size="sm"
            icon="plus"
            [loading]="busy()"
            [disabled]="!note().trim()"
            (click)="log()"
          >
            Add follow-up
          </button>
        </div>
      </section>

      <section aria-labelledby="eqd-history">
        <h3
          id="eqd-history"
          class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase"
        >
          History
        </h3>
        @if (!e.followups.length) {
          <p class="text-sm text-fg-muted">No follow-ups yet.</p>
        } @else {
          <ol class="space-y-3 border-l border-border pl-4">
            @for (f of e.followups; track f.id) {
              <li class="relative">
                <span
                  class="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary-600"
                  aria-hidden="true"
                ></span>
                <p class="text-xs text-fg-muted">
                  {{ modeLabel[f.mode] }} · {{ f.at | date: 'MMM d, h:mm a'
                  }}{{ f.by_name ? ' · ' + f.by_name : '' }}
                </p>
                <p class="text-sm whitespace-pre-line text-fg">{{ f.note }}</p>
              </li>
            }
          </ol>
        }
        <p class="mt-3 text-xs text-fg-subtle">Logged {{ e.created_at | date: 'MMM d, y' }}</p>
      </section>

      <div drawer-footer>
        @if (!e.application_id) {
          <button uiButton variant="ghost" icon="trash" type="button" (click)="remove()">
            Delete
          </button>
        }
        <button uiButton variant="outline" icon="pencil" type="button" (click)="done('edit')">
          Edit
        </button>
        @if (!e.application_id && e.status !== 'lost') {
          <button
            *hasPermission="manage"
            uiButton
            icon="file-text"
            type="button"
            (click)="done('apply')"
          >
            Start application
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class EnquiryDetailDrawer {
  private readonly api = inject(AdmissionsApi);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly ref = inject<DialogRef<EnquiryDetailResult>>(DialogRef);
  protected readonly enquiry = signal(inject<Enquiry>(DIALOG_DATA));
  protected readonly statusMeta = ENQUIRY_STATUS;
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly modeLabel = MODE_LABEL;
  protected readonly modes = Object.keys(MODE_LABEL) as FollowupMode[];
  protected readonly stages: EnquiryStatus[] = ['new', 'contacted', 'visited', 'lost'];
  protected readonly manage = MANAGE;
  protected readonly today = todayIso();
  protected readonly fmt = formatDate;
  protected readonly busy = signal(false);
  protected readonly losing = signal(false);
  protected readonly lostReason = signal('');
  protected readonly mode = signal<FollowupMode>('call');
  protected readonly note = signal('');
  protected readonly next = signal<string | null>(null);
  private changed = false;

  protected due(): boolean {
    return isDue(this.enquiry(), this.today);
  }

  protected closed(): boolean {
    const s = this.enquiry().status;
    return s === 'applied' || s === 'lost';
  }

  protected done(action?: 'edit' | 'apply'): void {
    this.ref.close({ enquiry: this.enquiry(), action, changed: this.changed });
  }

  private async run(fn: () => Promise<Enquiry>, message: string): Promise<boolean> {
    this.busy.set(true);
    try {
      this.enquiry.set(await fn());
      this.changed = true;
      this.toast.success(message);
      return true;
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't update the enquiry", problemMessage(p, { codes: ADM_ERRORS }));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  protected move(s: EnquiryStatus): void {
    if (s === 'lost') {
      this.losing.set(true);
      return;
    }
    this.losing.set(false);
    if (s === this.enquiry().status) return;
    void this.run(
      () => firstValueFrom(this.api.setEnquiryStatus(this.enquiry().id, s, null)),
      `Moved to ${ENQUIRY_STATUS[s].label}`,
    );
  }

  protected async markLost(): Promise<void> {
    const ok = await this.run(
      () => firstValueFrom(this.api.setEnquiryStatus(this.enquiry().id, 'lost', this.lostReason())),
      'Marked as lost',
    );
    if (ok) this.losing.set(false);
  }

  protected async log(): Promise<void> {
    const ok = await this.run(
      () =>
        firstValueFrom(
          this.api.addFollowup(this.enquiry().id, {
            mode: this.mode(),
            note: this.note(),
            next_follow_up: this.closed() ? null : this.next(),
          }),
        ),
      'Follow-up logged',
    );
    if (ok) {
      this.note.set('');
      this.next.set(null);
    }
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this enquiry?',
      message: `${this.enquiry().student_name}'s enquiry and its follow-ups will be removed.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteEnquiry(this.enquiry().id));
      this.toast.success('Enquiry deleted');
      this.ref.close({ enquiry: null, changed: true });
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the enquiry", ADM_ERRORS[p.code] ?? p.detail);
    }
  }
}
