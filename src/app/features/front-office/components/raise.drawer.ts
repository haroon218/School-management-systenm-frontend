import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  COMPLAINT_CATEGORIES,
  foError,
  type Child,
  type Complaint,
  type ComplaintCategory,
  type FamilyComplaintInput,
} from '../data-access/front-office.models';

export interface RaiseData {
  children: Child[];
  save: (input: FamilyComplaintInput) => Promise<Complaint>;
}

/** A parent raises a complaint about something concerning their child. */
@Component({
  selector: 'app-raise-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Raise a complaint"
      description="The school will reply here; you’ll see each step."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (data.children.length > 1) {
          <ui-form-field label="Child" for="ra-child" required>
            <select uiSelect id="ra-child" name="child" [(ngModel)]="studentId">
              @for (c of data.children; track c.student_id) {
                <option [value]="c.student_id">{{ c.full_name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <ui-form-field label="About" for="ra-cat" required>
          <select uiSelect id="ra-cat" name="cat" [(ngModel)]="category">
            @for (c of categories; track c[0]) {
              <option [value]="c[0]">{{ c[1] }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Subject" for="ra-subject" required>
          <input uiInput id="ra-subject" name="subject" maxlength="200" [(ngModel)]="subject" />
        </ui-form-field>
        <ui-form-field label="Tell us what happened" for="ra-desc" required>
          <textarea
            uiInput
            id="ra-desc"
            name="desc"
            rows="5"
            maxlength="5000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Send</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RaiseDrawer {
  protected readonly data = inject<RaiseData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Complaint>>(DialogRef);
  protected readonly categories = COMPLAINT_CATEGORIES;
  protected studentId = this.data.children[0]?.student_id ?? '';
  protected category: ComplaintCategory = 'academic';
  protected subject = '';
  protected description = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.subject.trim()) return this.error.set('Enter a subject.');
    if (!this.description.trim()) return this.error.set('Tell us what happened.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          student_id: this.studentId,
          category: this.category,
          subject: this.subject.trim(),
          description: this.description.trim(),
        }),
      );
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t send it.'));
    } finally {
      this.saving.set(false);
    }
  }
}
