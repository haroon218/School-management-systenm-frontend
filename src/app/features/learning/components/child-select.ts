import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { FamilyChildren } from '../data-access/family-children';

/** Child picker for families with more than one child at the school. */
@Component({
  selector: 'app-child-select',
  imports: [FormsModule, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if ((fam.children()?.length ?? 0) > 1) {
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Child"
        [ngModel]="fam.selected()"
        (ngModelChange)="fam.selected.set($event); changed.emit($event)"
      >
        @for (c of fam.children(); track c.student_id) {
          <option [value]="c.student_id">{{ c.full_name }}</option>
        }
      </select>
    }
  `,
})
export class ChildSelect {
  protected readonly fam = inject(FamilyChildren);
  readonly changed = output<string>();
}
