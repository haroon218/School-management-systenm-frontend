import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiCheckbox, UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { ivError, type Category, type Unit, type UnitInput } from '../data-access/inventory.models';
import { IvError } from './error-alert';

export type MasterData =
  | {
      kind: 'category';
      category?: Category;
      save: (name: string, active: boolean) => Promise<Category>;
    }
  | { kind: 'unit'; unit?: Unit; save: (input: UnitInput) => Promise<Unit> };

/** Add or edit a category or a unit. */
@Component({
  selector: 'app-master-drawer',
  imports: [FormsModule, IvError, UiButton, UiCheckbox, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="title">
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Name" for="ms-name" required>
          <input uiInput id="ms-name" name="name" maxlength="80" [(ngModel)]="name" />
        </ui-form-field>
        @if (data.kind === 'unit') {
          <ui-form-field
            label="Symbol"
            for="ms-symbol"
            required
            hint="Shown after quantities, like “kg”."
          >
            <input uiInput id="ms-symbol" name="symbol" maxlength="12" [(ngModel)]="symbol" />
          </ui-form-field>
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" uiCheckbox name="decimals" [(ngModel)]="decimals" />
            Allow fractions (like 2.5 kg)
          </label>
        } @else if (data.category) {
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" uiCheckbox name="active" [(ngModel)]="active" />
            In use (untick to archive)
          </label>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class MasterDrawer {
  protected readonly data = inject<MasterData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Category | Unit>>(DialogRef);
  private readonly existing = this.data.kind === 'unit' ? this.data.unit : this.data.category;
  protected readonly title =
    (this.existing ? 'Edit ' : 'New ') + (this.data.kind === 'unit' ? 'unit' : 'category');
  protected name = this.existing?.name ?? '';
  protected symbol = this.data.kind === 'unit' ? (this.data.unit?.symbol ?? '') : '';
  protected decimals = this.data.kind === 'unit' ? (this.data.unit?.decimals ?? false) : false;
  protected active = this.data.kind === 'category' ? (this.data.category?.active ?? true) : true;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.name.trim()) return this.error.set('Give it a name.');
    if (this.data.kind === 'unit' && !this.symbol.trim()) return this.error.set('Give a symbol.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        this.data.kind === 'unit'
          ? await this.data.save({
              name: this.name.trim(),
              symbol: this.symbol.trim(),
              decimals: this.decimals,
            })
          : await this.data.save(this.name.trim(), this.active),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
