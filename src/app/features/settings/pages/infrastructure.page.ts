import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
  UiTabs,
  type TableColumn,
  type TabItem,
} from '../../../shared/ui';
import {
  LookupFormDrawer,
  type FieldDef,
  type LookupFormData,
} from '../components/lookup-form.drawer';
import { SetupApi, type LookupKind } from '../data-access/setup.api';
import { ROOM_TYPES, type Building } from '../data-access/setup.models';

type Row = Record<string, unknown> & { id: string };

interface KindDef {
  label: string;
  singular: string;
  branchScoped: boolean;
  columns: TableColumn<Row>[];
  fields: (buildings: Building[]) => FieldDef[];
  codeFields: Record<string, string>;
  empty: string;
}

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const KINDS: Record<LookupKind, KindDef> = {
  buildings: {
    label: 'Buildings',
    singular: 'building',
    branchScoped: true,
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'floors', header: 'Floors', align: 'right', class: 'w-24' },
      { key: 'room_count', header: 'Rooms', align: 'right', class: 'w-24' },
      { key: 'id', header: '', class: 'w-24', align: 'right' },
    ],
    fields: () => [
      { key: 'name', label: 'Name', type: 'text', required: true, maxLength: 80 },
      { key: 'floors', label: 'Floors', type: 'number', min: 1, max: 200 },
    ],
    codeFields: { building_name_taken: 'name' },
    empty: 'Add the blocks or wings of this branch, then put rooms in them.',
  },
  rooms: {
    label: 'Rooms',
    singular: 'room',
    branchScoped: true,
    columns: [
      { key: 'name', header: 'Room' },
      { key: 'type', header: 'Type', class: 'w-32' },
      { key: 'building_name', header: 'Building', class: 'hidden md:table-cell' },
      { key: 'capacity', header: 'Capacity', align: 'right', class: 'w-28' },
      { key: 'id', header: '', class: 'w-24', align: 'right' },
    ],
    fields: (buildings) => [
      { key: 'name', label: 'Name', type: 'text', required: true, maxLength: 80 },
      {
        key: 'code',
        label: 'Code',
        type: 'text',
        required: true,
        maxLength: 20,
        upper: true,
        hint: 'Short label used in timetables.',
      },
      {
        key: 'type',
        label: 'Type',
        type: 'select',
        options: ROOM_TYPES.map((t) => ({ value: t, label: title(t) })),
      },
      {
        key: 'building_id',
        label: 'Building',
        type: 'select',
        options: [
          { value: '', label: 'No building' },
          ...buildings.map((b) => ({ value: b.id, label: b.name })),
        ],
      },
      { key: 'capacity', label: 'Capacity', type: 'number', min: 1, max: 100000 },
    ],
    codeFields: { room_code_taken: 'code', building_branch_mismatch: 'building_id' },
    empty: 'Classrooms, labs and halls, used by the timetable and exams.',
  },
  departments: {
    label: 'Departments',
    singular: 'department',
    branchScoped: false,
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'code', header: 'Code', class: 'w-40' },
      { key: 'id', header: '', class: 'w-24', align: 'right' },
    ],
    fields: () => [
      { key: 'name', label: 'Name', type: 'text', required: true, maxLength: 80 },
      { key: 'code', label: 'Code', type: 'text', required: true, maxLength: 20, upper: true },
    ],
    codeFields: { department_code_taken: 'code' },
    empty: 'Group staff by department (Academics, Accounts …).',
  },
  designations: {
    label: 'Designations',
    singular: 'designation',
    branchScoped: false,
    columns: [
      { key: 'name', header: 'Title' },
      { key: 'code', header: 'Code', class: 'w-40' },
      { key: 'is_teaching', header: 'Teaching', class: 'w-28' },
      { key: 'id', header: '', class: 'w-24', align: 'right' },
    ],
    fields: () => [
      { key: 'name', label: 'Title', type: 'text', required: true, maxLength: 80 },
      { key: 'code', label: 'Code', type: 'text', required: true, maxLength: 20, upper: true },
      {
        key: 'is_teaching',
        label: 'Teaching role',
        type: 'switch',
        hint: 'Teaching staff can be assigned to classes and subjects.',
      },
    ],
    codeFields: { designation_code_taken: 'code' },
    empty: 'Job titles for staff (Teacher, Accountant …).',
  },
};

/** /settings/infrastructure — tabs for buildings, rooms (per branch), departments and designations (school-wide). */
@Component({
  selector: 'app-infrastructure-page',
  imports: [UiBadge, UiButton, UiCard, UiCellDef, UiDataTable, UiEmptyState, UiPageHeader, UiTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Infrastructure"
      [description]="
        def().branchScoped
          ? def().label +
            ' of ' +
            (ctx.branch()?.name ?? 'this branch') +
            '. Switch branch in the top bar.'
          : def().label + ' are shared by every branch.'
      "
      [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'Infrastructure' }]"
    >
      <button uiButton icon="plus" (click)="open(null)">Add {{ def().singular }}</button>
    </ui-page-header>

    <ui-tabs class="mb-4" [tabs]="tabs()" [active]="tab()" (activeChange)="tab.set($any($event))" />

    @if (error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          [title]="'Couldn\\'t load ' + def().label.toLowerCase()"
          [description]="error()!"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="def().columns"
          [rows]="rows()"
          [loading]="loading()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="name" let-row>
            <span class="font-medium text-fg">{{ row.name }}</span>
            @if (tab() === 'rooms') {
              <span class="ml-2 text-xs text-fg-subtle">{{ row.code }}</span>
            }
          </ng-template>
          <ng-template uiCell="code" let-row>
            <code class="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{{ row.code }}</code>
          </ng-template>
          <ng-template uiCell="type" let-row>
            <span class="capitalize text-fg-muted">{{ row.type }}</span>
          </ng-template>
          <ng-template uiCell="is_teaching" let-row>
            @if (row.is_teaching) {
              <ui-badge tone="primary">Teaching</ui-badge>
            } @else {
              <span class="text-fg-subtle">—</span>
            }
          </ng-template>
          <ng-template uiCell="id" let-row>
            <button
              uiButton
              variant="ghost"
              size="icon"
              icon="trash"
              [attr.aria-label]="'Delete ' + row.name"
              (click)="$event.stopPropagation(); remove($any(row))"
            ></button>
          </ng-template>
          <ui-empty-state
            empty
            icon="home"
            [title]="'No ' + def().label.toLowerCase() + ' yet'"
            [description]="def().empty"
          >
            <button uiButton variant="outline" icon="plus" (click)="open(null)">
              Add {{ def().singular }}
            </button>
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class InfrastructurePage {
  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(SetupApi);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly tab = signal<LookupKind>('buildings');
  protected readonly def = computed(() => KINDS[this.tab()]);
  protected readonly rows = signal<Row[]>([]);
  protected readonly counts = signal<Partial<Record<LookupKind, number>>>({});
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private buildings: Building[] = [];

  protected readonly tabs = computed<TabItem[]>(() =>
    (Object.keys(KINDS) as LookupKind[]).map((k) => ({
      id: k,
      label: KINDS[k].label,
      count: this.counts()[k],
    })),
  );

  constructor() {
    effect(() => {
      this.tab();
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const kind = this.tab();
    this.loading.set(true);
    this.error.set(null);
    try {
      const branch = this.ctx.branchId() ?? undefined;
      const rows = (await firstValueFrom(this.api.list(kind, branch))) as unknown as Row[];
      if (kind !== this.tab()) return;
      if (kind === 'rooms' || kind === 'buildings') {
        this.buildings =
          kind === 'buildings'
            ? (rows as unknown as Building[])
            : await firstValueFrom(this.api.list('buildings', branch));
      }
      this.rows.set(rows);
      this.counts.update((c) => ({ ...c, [kind]: rows.length }));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      this.loading.set(false);
    }
  }

  protected open(row: Row | null): void {
    const kind = this.tab();
    const d = this.def();
    const value = row ? { ...row, building_id: row['building_id'] ?? '' } : { type: 'classroom' };
    const data: LookupFormData = {
      title: row ? `Edit ${d.singular}` : `Add ${d.singular}`,
      description: d.branchScoped ? `In ${this.ctx.branch()?.name ?? 'this branch'}.` : undefined,
      fields: d.fields(this.buildings),
      value,
      codeFields: d.codeFields,
      save: async (v) => {
        const body: Record<string, unknown> = { ...v };
        if (kind === 'rooms' && !row && !body['building_id']) delete body['building_id'];
        if (d.branchScoped && !row) body['branch_id'] = this.ctx.branchId();
        for (const k of Object.keys(body)) if (body[k] === null) delete body[k];
        await firstValueFrom(this.api.save(kind, row?.id ?? null, body));
        await this.load();
      },
    };
    this.drawers
      .open<boolean, LookupFormData, LookupFormDrawer>(LookupFormDrawer, data)
      .closed.subscribe((ok) => ok && this.toast.success(`${title(d.singular)} saved`));
  }

  protected async remove(row: Row): Promise<void> {
    const d = this.def();
    const ok = await this.dialogs.confirm({
      title: `Delete ${row['name']}?`,
      message: `This ${d.singular} will be removed. Records that use it keep their history.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(this.tab(), row.id));
      this.toast.success(`${title(d.singular)} deleted`);
      await this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete', toProblem(e).detail);
    }
  }
}
