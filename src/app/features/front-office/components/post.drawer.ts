import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  POST_KINDS,
  foError,
  type Direction,
  type PostKind,
  type Postal,
  type PostalInput,
} from '../data-access/front-office.models';

export interface PostFormData {
  post?: Postal;
  direction?: Direction;
  save: (input: PostalInput) => Promise<Postal>;
}

/** Log a letter, parcel or courier coming in or going out. */
@Component({
  selector: 'app-post-drawer',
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
    <ui-drawer-shell [title]="p ? 'Edit post entry' : 'Log post'">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (!p && branches().length > 1) {
          <ui-form-field label="Campus" for="po-branch" required>
            <select uiSelect id="po-branch" name="branch" [(ngModel)]="branchId">
              @for (b of branches(); track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Direction" for="po-dir" required>
            <select uiSelect id="po-dir" name="dir" [(ngModel)]="direction">
              <option value="in">Received</option>
              <option value="out">Sent</option>
            </select>
          </ui-form-field>
          <ui-form-field label="Date" for="po-date" required>
            <ui-date-picker id="po-date" name="date" [max]="today" [(ngModel)]="date" />
          </ui-form-field>
        </div>
        <ui-form-field [label]="direction === 'in' ? 'From' : 'To'" for="po-party" required>
          <input uiInput id="po-party" name="party" maxlength="200" [(ngModel)]="party" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Type" for="po-kind">
            <select uiSelect id="po-kind" name="kind" [(ngModel)]="kind">
              @for (k of kinds; track k[0]) {
                <option [value]="k[0]">{{ k[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Courier" for="po-courier">
            <input uiInput id="po-courier" name="courier" maxlength="100" [(ngModel)]="courier" />
          </ui-form-field>
        </div>
        <ui-form-field label="Tracking / reference no." for="po-ref">
          <input uiInput id="po-ref" name="ref" maxlength="100" [(ngModel)]="referenceNo" />
        </ui-form-field>
        <ui-form-field label="Subject" for="po-subject">
          <input uiInput id="po-subject" name="subject" maxlength="200" [(ngModel)]="subject" />
        </ui-form-field>
        <ui-form-field
          [label]="direction === 'in' ? 'For (staff or office)' : 'Sent by (staff or office)'"
          for="po-internal"
        >
          <input uiInput id="po-internal" name="internal" maxlength="100" [(ngModel)]="internal" />
        </ui-form-field>
        <ui-form-field label="Address" for="po-address">
          <textarea
            uiInput
            id="po-address"
            name="address"
            rows="2"
            maxlength="500"
            [(ngModel)]="address"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Notes" for="po-notes">
          <textarea
            uiInput
            id="po-notes"
            name="notes"
            rows="2"
            maxlength="1000"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ p ? 'Save' : 'Log post' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class PostDrawer {
  protected readonly data = inject<PostFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Postal>>(DialogRef);
  private readonly ctx = inject(TenantContext);
  protected readonly branches = this.ctx.branches;
  protected readonly kinds = POST_KINDS;
  protected readonly today = todayIso();
  protected readonly p = this.data.post;
  protected branchId = this.p?.branch_id ?? this.ctx.branchId() ?? '';
  protected direction: Direction = this.p?.direction ?? this.data.direction ?? 'in';
  protected date: string | null = this.p?.date ?? this.today;
  protected party = this.p?.party ?? '';
  protected kind: PostKind = this.p?.kind ?? 'letter';
  protected courier = this.p?.courier ?? '';
  protected referenceNo = this.p?.reference_no ?? '';
  protected subject = this.p?.subject ?? '';
  protected internal = this.p?.internal_party ?? '';
  protected address = this.p?.address ?? '';
  protected notes = this.p?.notes ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.party.trim())
      return this.error.set(this.direction === 'in' ? 'Enter who sent it.' : 'Enter who it’s for.');
    if (!this.date) return this.error.set('Choose the date.');
    if (!this.branchId) return this.error.set('Choose a campus.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (s: string) => s.trim() || null;
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          direction: this.direction,
          date: this.date,
          party: this.party.trim(),
          address: opt(this.address),
          kind: this.kind,
          courier: opt(this.courier),
          reference_no: opt(this.referenceNo),
          subject: opt(this.subject),
          internal_party: opt(this.internal),
          notes: opt(this.notes),
        }),
      );
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
