import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  type ComboOption,
  DialogService,
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiMenu,
  UiMenuItem,
  UiPageHeader,
} from '../../../shared/ui';
import { SchemeDrawer, type SchemeDrawerData } from '../components/scheme.drawer';
import {
  SchemeMembersDrawer,
  type SchemeMembersDrawerData,
} from '../components/scheme-members.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  SCHEME_CATEGORY_LABEL,
  SCHEME_ERRORS,
  SCHEME_TEMPLATES,
  type Scheme,
  type SchemeInput,
  shareLabel,
} from '../data-access/payroll.models';
import { SETUP } from '../data-access/payroll.perms';

/** `/payroll/schemes` — provident fund, EOBI, gratuity, insurance and other contributions (P3). */
@Component({
  selector: 'app-schemes-page',
  imports: [
    CdkMenuTrigger,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiMenu,
    UiMenuItem,
    UiPageHeader,
  ],
  providers: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Schemes"
      description="Contributions worked out on every payslip — the staff share is deducted, the school's share is a cost."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Schemes' }]"
    >
      <ng-container *hasPermission="setup">
        <button uiButton icon="plus" [cdkMenuTriggerFor]="templates">Add scheme</button>
        <ng-template #templates>
          <ui-menu>
            @for (t of templateList; track t.label) {
              <button uiMenuItem (cdkMenuItemTriggered)="add(t.input)">
                <span class="block text-left">
                  <span class="block">{{ t.label }}</span>
                  <span class="block text-xs text-fg-muted">{{ t.hint }}</span>
                </span>
              </button>
            }
          </ui-menu>
        </ng-template>
      </ng-container>
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load schemes" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="schemes() ?? []" [loading]="!schemes()">
          <ng-template uiCell="name" let-row>
            <span class="block font-medium text-fg">{{ s(row).name }}</span>
            <span class="text-xs text-fg-muted"
              >{{ s(row).code }} · {{ category[s(row).category] }}</span
            >
          </ng-template>
          <ng-template uiCell="employee_calc" let-row>
            <span class="text-sm">{{ staffShare(s(row)) }}</span>
            @if (s(row).employee_tax_deductible && s(row).employee_calc !== 'none') {
              <span class="block text-xs text-fg-muted">Before tax</span>
            }
          </ng-template>
          <ng-template uiCell="employer_calc" let-row>
            <span class="text-sm">{{ schoolShare(s(row)) }}</span>
          </ng-template>
          <ng-template uiCell="member_count" let-row>
            <span class="text-sm">
              {{ s(row).membership === 'all' ? 'Everyone' : s(row).member_count + ' enrolled' }}
            </span>
          </ng-template>
          <ng-template uiCell="is_active" let-row>
            <ui-badge [tone]="s(row).is_active ? 'success' : 'neutral'">
              {{ s(row).is_active ? 'Active' : 'Off' }}
            </ui-badge>
          </ng-template>
          <ng-template uiCell="id" let-row>
            <button
              uiButton
              variant="ghost"
              size="icon"
              icon="ellipsis"
              [attr.aria-label]="'Actions for ' + s(row).name"
              [cdkMenuTriggerFor]="menu"
            ></button>
            <ng-template #menu>
              <ui-menu>
                <button uiMenuItem icon="file-text" (cdkMenuItemTriggered)="report(s(row))">
                  Contributions
                </button>
                <button uiMenuItem icon="users" (cdkMenuItemTriggered)="members(s(row))">
                  Members
                </button>
                <ng-container *hasPermission="setup">
                  <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="edit(s(row))">
                    Edit
                  </button>
                  <button
                    uiMenuItem
                    icon="trash"
                    tone="danger"
                    (cdkMenuItemTriggered)="remove(s(row))"
                  >
                    Delete
                  </button>
                </ng-container>
              </ui-menu>
            </ng-template>
          </ng-template>
          <ui-empty-state
            empty
            icon="shield"
            title="No schemes yet"
            description="Add provident fund, EOBI, gratuity or insurance and it's worked out on every payslip."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class SchemesPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly moneyPipe = inject(MoneyPipe);
  protected readonly setup = SETUP;
  protected readonly category = SCHEME_CATEGORY_LABEL;
  protected readonly templateList = SCHEME_TEMPLATES;
  protected readonly schemes = signal<Scheme[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly columns: TableColumn<Scheme>[] = [
    { key: 'name', header: 'Scheme' },
    { key: 'employee_calc', header: 'Staff share', class: 'hidden sm:table-cell' },
    { key: 'employer_calc', header: 'School share', class: 'hidden md:table-cell' },
    { key: 'member_count', header: 'Members', class: 'hidden lg:table-cell' },
    { key: 'is_active', header: 'Status' },
    { key: 'id', header: '', class: 'w-14', align: 'right' },
  ];

  constructor() {
    void this.load();
  }

  protected s(row: unknown): Scheme {
    return row as Scheme;
  }

  private money = (m: number) => this.moneyPipe.transform(m);

  protected staffShare(x: Scheme): string {
    return shareLabel(
      x.employee_calc,
      x.employee_rate_bp,
      x.employee_fixed_minor,
      x.base,
      this.money,
    );
  }

  protected schoolShare(x: Scheme): string {
    return shareLabel(
      x.employer_calc,
      x.employer_rate_bp,
      x.employer_fixed_minor,
      x.base,
      this.money,
    );
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.schemes.set(null);
    try {
      this.schemes.set(await firstValueFrom(this.api.schemes()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected add(input: SchemeInput): void {
    this.openDrawer('Add scheme', { ...input }, null);
  }

  protected edit(x: Scheme): void {
    const { id: _id, member_count: _m, used: _u, ...input } = x;
    this.openDrawer(`Edit ${x.name}`, input, x.id);
  }

  private openDrawer(title: string, input: SchemeInput, id: string | null): void {
    this.drawer
      .open<boolean, SchemeDrawerData, SchemeDrawer>(SchemeDrawer, {
        title,
        input,
        save: (v) => firstValueFrom(this.api.saveScheme(id, v)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success(id ? 'Scheme saved' : 'Scheme added');
        void this.load();
      });
  }

  protected async members(x: Scheme): Promise<void> {
    let employees: ComboOption[];
    let members;
    try {
      const [reg, list] = await Promise.all([
        firstValueFrom(this.api.register({})),
        firstValueFrom(this.api.schemeMembers(x.id)),
      ]);
      employees = reg.rows.map((r) => ({
        value: r.employee_id,
        label: r.full_name,
        hint: r.employee_code,
      }));
      members = list;
    } catch (e) {
      this.toast.error('Couldn’t load members', toProblem(e).detail);
      return;
    }
    this.drawer
      .open<boolean, SchemeMembersDrawerData, SchemeMembersDrawer>(SchemeMembersDrawer, {
        scheme: x,
        members,
        employees,
        save: (m) => firstValueFrom(this.api.setSchemeMembers(x.id, m)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Members saved');
        void this.load();
      });
  }

  protected report(x: Scheme): void {
    void this.router.navigate(['/payroll/schemes', x.id, 'contributions']);
  }

  protected async remove(x: Scheme): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${x.name}?`,
      message: x.used
        ? 'It is already on payslips, so it can only be switched off.'
        : 'It will no longer be worked out on payslips.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteScheme(x.id));
      this.toast.success('Scheme deleted');
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', (p.code && SCHEME_ERRORS[p.code]) || p.detail);
    }
  }
}
