import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import { PayrollApi } from '../data-access/payroll.api';
import { type PayslipOptions } from '../data-access/payroll.models';
import { SETUP } from '../data-access/payroll.perms';

/** `/payroll/payslip-options` — what payslips show and whether locking a run emails them (P6, D110). */
@Component({
  selector: 'app-payslip-options-page',
  imports: [FormsModule, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Payslip options"
      description="What staff see on their payslips, on screen, in PDFs and by email."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Payslip options' }]"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the options" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!form()) {
      <ui-card><ui-skeleton class="h-56 w-full" /></ui-card>
    } @else {
      @let f = form()!;
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card>
          <h2 class="mb-1 text-sm font-semibold text-fg">On every payslip</h2>
          <p class="mb-4 text-xs text-fg-muted">
            Earnings, deductions and net pay are always shown. Add any of these.
          </p>
          <div class="flex flex-col gap-4">
            <ui-switch
              [disabled]="!canEdit"
              [ngModel]="f.show_ytd"
              (ngModelChange)="patch({ show_ytd: $event })"
              description="Gross, income tax, deductions and net from the start of the tax year."
              >Year to date</ui-switch
            >
            <ui-switch
              [disabled]="!canEdit"
              [ngModel]="f.show_leave"
              (ngModelChange)="patch({ show_leave: $event })"
              description="Each leave type's allowance, days used and days left this year."
              >Leave balance</ui-switch
            >
            <ui-switch
              [disabled]="!canEdit"
              [ngModel]="f.show_attendance"
              (ngModelChange)="patch({ show_attendance: $event })"
              description="The month's present, late, absent and leave marks, and overtime."
              >Attendance</ui-switch
            >
          </div>
        </ui-card>
        <ui-card>
          <h2 class="mb-1 text-sm font-semibold text-fg">Email</h2>
          <p class="mb-4 text-xs text-fg-muted">
            Payslips go to the email on the staff record, or their login email. You can also email
            them from a paid or locked run at any time.
          </p>
          <ui-switch
            [disabled]="!canEdit"
            [ngModel]="f.email_on_lock"
            (ngModelChange)="patch({ email_on_lock: $event })"
            description="When a run is locked, every payslip on it is emailed in full."
            >Email payslips when a run is locked</ui-switch
          >
        </ui-card>
      </div>
      @if (canEdit) {
        <div class="mt-4 flex justify-end gap-2">
          <button uiButton variant="ghost" [disabled]="!dirty() || saving()" (click)="reset()">
            Discard
          </button>
          <button uiButton [disabled]="!dirty()" [loading]="saving()" (click)="save()">
            Save options
          </button>
        </div>
      }
    }
  `,
})
export class PayslipOptionsPage {
  private readonly api = inject(PayrollApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = inject(AuthService).canAny(SETUP);
  private readonly saved = signal<PayslipOptions | null>(null);
  protected readonly form = signal<PayslipOptions | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly dirty = computed(() => {
    const a = this.saved();
    const b = this.form();
    return !!a && !!b && JSON.stringify(a) !== JSON.stringify(b);
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.adopt(await firstValueFrom(this.api.payslipOptions()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private adopt(o: PayslipOptions): void {
    this.saved.set({ ...o });
    this.form.set({ ...o });
  }

  protected patch(p: Partial<PayslipOptions>): void {
    const f = this.form();
    if (f) this.form.set({ ...f, ...p });
  }

  protected reset(): void {
    const s = this.saved();
    if (s) this.form.set({ ...s });
  }

  async save(): Promise<void> {
    const f = this.form();
    if (!f || this.saving()) return;
    this.saving.set(true);
    try {
      this.adopt(await firstValueFrom(this.api.setPayslipOptions(f)));
      this.toast.success('Payslip options saved');
    } catch (e) {
      this.toast.error("Couldn't save the options", toProblem(e).detail);
    } finally {
      this.saving.set(false);
    }
  }
}
