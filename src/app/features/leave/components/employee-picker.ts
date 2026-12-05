import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { type ComboOption, UiCombobox } from '../../../shared/ui/combobox/combobox';
import { LeaveApi } from '../data-access/leave.api';

/** Remote staff search; the value is the employee id. */
@Component({
  selector: 'app-employee-picker',
  imports: [FormsModule, UiCombobox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '[attr.id]': 'null' },
  template: `
    <ui-combobox
      [id]="id()"
      remote
      placeholder="Search staff…"
      emptyText="Type a name"
      [disabled]="disabled()"
      [options]="found()"
      [loading]="searching()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event)"
      (search)="search($event)"
    />
  `,
})
export class EmployeePicker {
  private readonly api = inject(LeaveApi);
  readonly id = input<string>();
  readonly disabled = input(false);
  readonly value = model<string | null>(null);
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.employees(q.trim()));
      if (mine !== this.seq) return;
      this.found.set(list.map((e) => ({ value: e.id, label: e.full_name, hint: e.employee_code })));
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }
}
