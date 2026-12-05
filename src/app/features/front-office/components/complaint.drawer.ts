import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  COMPLAINT_CATEGORIES,
  PRIORITIES,
  SOURCES,
  foError,
  type Complaint,
  type ComplaintCategory,
  type ComplaintInput,
  type Priority,
} from '../data-access/front-office.models';

export interface ComplaintFormData {
  save: (input: ComplaintInput) => Promise<Complaint>;
}

/** Record a complaint made at the desk, by phone or in writing (D064). */
@Component({
  selector: 'app-complaint-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Log a complaint" description="It gets a number and starts as open.">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (branches().length > 1) {
          <ui-form-field label="Campus" for="cm-branch" required>
            <select uiSelect id="cm-branch" name="branch" [(ngModel)]="branchId">
              @for (b of branches(); track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Made by" for="cm-by" required>
            <input uiInput id="cm-by" name="by" maxlength="100" [(ngModel)]="raisedBy" />
          </ui-form-field>
          <ui-form-field label="Phone" for="cm-phone">
            <input
              uiInput
              id="cm-phone"
              name="phone"
              type="tel"
              maxlength="30"
              [(ngModel)]="phone"
            />
          </ui-form-field>
          <ui-form-field label="Received by" for="cm-source" required>
            <select uiSelect id="cm-source" name="source" [(ngModel)]="source">
              @for (s of sources; track s[0]) {
                <option [value]="s[0]">{{ s[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Category" for="cm-cat" required>
            <select uiSelect id="cm-cat" name="cat" [(ngModel)]="category">
              @for (c of categories; track c[0]) {
                <option [value]="c[0]">{{ c[1] }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="About a student" for="cm-student" hint="Optional.">
          <ui-combobox
            id="cm-student"
            name="student"
            remote
            placeholder="Name or admission no."
            emptyText="Type at least 2 characters"
            [(ngModel)]="studentId"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <ui-form-field label="Subject" for="cm-subject" required>
          <input uiInput id="cm-subject" name="subject" maxlength="200" [(ngModel)]="subject" />
        </ui-form-field>
        <ui-form-field label="What happened" for="cm-desc" required>
          <textarea
            uiInput
            id="cm-desc"
            name="desc"
            rows="4"
            maxlength="5000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Priority" for="cm-priority">
          <select uiSelect id="cm-priority" name="priority" [(ngModel)]="priority">
            @for (p of priorities; track p[0]) {
              <option [value]="p[0]">{{ p[1] }}</option>
            }
          </select>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Log complaint</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ComplaintDrawer {
  protected readonly data = inject<ComplaintFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Complaint>>(DialogRef);
  private readonly api = inject(FrontOfficeApi);
  private readonly ctx = inject(TenantContext);
  protected readonly branches = this.ctx.branches;
  protected readonly sources = SOURCES.filter((s) => s[0] !== 'portal');
  protected readonly categories = COMPLAINT_CATEGORIES;
  protected readonly priorities = PRIORITIES;
  protected branchId = this.ctx.branchId() ?? '';
  protected raisedBy = '';
  protected phone = '';
  protected source: ComplaintInput['source'] = 'walk_in';
  protected category: ComplaintCategory = 'academic';
  protected studentId: string | null = null;
  protected subject = '';
  protected description = '';
  protected priority: Priority = 'normal';
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return this.found.set([]);
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findStudents(q.trim()));
      if (mine === this.seq)
        this.found.set(
          list.map((s) => ({
            value: s.id,
            label: s.name,
            hint: [s.code, s.detail].filter(Boolean).join(' · '),
          })),
        );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.raisedBy.trim()) return this.error.set('Enter who made the complaint.');
    if (!this.subject.trim()) return this.error.set('Enter what the complaint is about.');
    if (!this.description.trim()) return this.error.set('Describe the complaint.');
    if (!this.branchId) return this.error.set('Choose a campus.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          source: this.source,
          raised_by_name: this.raisedBy.trim(),
          raised_by_phone: this.phone.trim() || null,
          student_id: this.studentId,
          category: this.category,
          subject: this.subject.trim(),
          description: this.description.trim(),
          priority: this.priority,
          assigned_to: null,
        }),
      );
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
