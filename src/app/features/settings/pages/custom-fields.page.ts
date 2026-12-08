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
import { problemMessage } from '../../../core/http/problem';
import {
  CUSTOM_ENTITIES,
  CUSTOM_FIELD_ERRORS,
  CustomFieldsApi,
  typeLabel,
  type CustomEntity,
  type CustomField,
} from '../../../shared/custom-fields';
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
import { CustomFieldDrawer, type CustomFieldDrawerData } from '../components/custom-field.drawer';

const COLUMNS: TableColumn<CustomField>[] = [
  { key: 'sort_order', header: '', class: 'w-20' },
  { key: 'label', header: 'Field' },
  { key: 'type', header: 'Type', class: 'w-48 whitespace-nowrap' },
  { key: 'required', header: '', class: 'hidden md:table-cell' },
  { key: 'id', header: '', class: 'w-16', align: 'right' },
];

/** /settings/custom-fields — extra fields on student, guardian and staff records, per school (D093). */
@Component({
  selector: 'app-custom-fields-page',
  imports: [UiBadge, UiButton, UiCard, UiCellDef, UiDataTable, UiEmptyState, UiPageHeader, UiTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Custom fields"
      description="Collect what your school needs on each record — house, transport route, CNIC, sibling discount — without waiting for a change to the software."
      [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'Custom fields' }]"
    >
      <button uiButton icon="plus" (click)="open(null)">Add field</button>
    </ui-page-header>

    <ui-tabs
      class="mb-4"
      [tabs]="tabs()"
      [active]="entity()"
      (activeChange)="entity.set($any($event))"
    />

    @if (error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the fields"
          [description]="error()!"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="rows()"
          [loading]="loading()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="sort_order" let-row>
            <div class="flex gap-0.5">
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="arrow-up"
                [disabled]="busy() || isFirst(row)"
                [attr.aria-label]="'Move ' + row.label + ' up'"
                (click)="$event.stopPropagation(); move(row, -1)"
              ></button>
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="arrow-down"
                [disabled]="busy() || isLast(row)"
                [attr.aria-label]="'Move ' + row.label + ' down'"
                (click)="$event.stopPropagation(); move(row, 1)"
              ></button>
            </div>
          </ng-template>
          <ng-template uiCell="label" let-row>
            <div class="flex flex-col">
              <span
                class="font-medium"
                [class.text-fg]="row.is_active"
                [class.text-fg-subtle]="!row.is_active"
              >
                {{ row.label }}
              </span>
              <span class="font-mono text-xs text-fg-subtle">{{ row.key }}</span>
            </div>
          </ng-template>
          <ng-template uiCell="type" let-row>
            <span class="text-fg-muted">{{ typeLabel(row.type) }}</span>
            @if (row.options.length) {
              <span class="text-xs text-fg-subtle"> · {{ row.options.length }} options</span>
            }
          </ng-template>
          <ng-template uiCell="required" let-row>
            <div class="flex flex-wrap gap-1.5">
              @if (!row.is_active) {
                <ui-badge>Off</ui-badge>
              }
              @if (row.required) {
                <ui-badge tone="warning">Required</ui-badge>
              }
              @if (row.in_list) {
                <ui-badge tone="primary">In lists</ui-badge>
              }
            </div>
          </ng-template>
          <ng-template uiCell="id" let-row>
            <button
              uiButton
              variant="ghost"
              size="icon"
              icon="trash"
              [attr.aria-label]="'Delete ' + row.label"
              (click)="$event.stopPropagation(); remove(row)"
            ></button>
          </ng-template>
          <ui-empty-state
            empty
            icon="clipboard"
            [title]="'No ' + current().record + ' fields yet'"
            [description]="emptyText()"
          >
            <button uiButton variant="outline" icon="plus" (click)="open(null)">Add field</button>
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
      <p class="mt-3 text-xs text-fg-muted">
        Fields appear on forms and profiles in this order. Turn a field off to hide it while keeping
        what was already saved.
      </p>
    }
  `,
})
export class CustomFieldsPage {
  private readonly api = inject(CustomFieldsApi);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly columns = COLUMNS;
  protected readonly typeLabel = typeLabel;
  protected readonly entity = signal<CustomEntity>('student');
  protected readonly current = computed(() =>
    CUSTOM_ENTITIES.find((e) => e.value === this.entity())!,
  );
  protected readonly rows = signal<CustomField[]>([]);
  protected readonly counts = signal<Partial<Record<CustomEntity, number>>>({});
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly tabs = computed<TabItem[]>(() =>
    CUSTOM_ENTITIES.map((e) => ({ id: e.value, label: e.label, count: this.counts()[e.value] })),
  );
  protected readonly emptyText = computed(
    () =>
      ({
        student: 'For example: House, Transport needed, Previous class result, Sibling in school.',
        guardian: 'For example: Office phone, Employer, Second contact person.',
        employee: 'For example: CNIC, Bank account, Highest qualification, Emergency contact.',
      })[this.entity()],
  );

  constructor() {
    effect(() => {
      this.entity();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const entity = this.entity();
    this.loading.set(true);
    this.error.set(null);
    try {
      const rows = await firstValueFrom(this.api.list(entity, true));
      if (entity !== this.entity()) return;
      this.rows.set(rows);
      this.counts.update((c) => ({ ...c, [entity]: rows.length }));
    } catch (e) {
      this.error.set(problemMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected isFirst(row: CustomField): boolean {
    return this.rows()[0]?.id === row.id;
  }

  protected isLast(row: CustomField): boolean {
    return this.rows().at(-1)?.id === row.id;
  }

  protected open(field: CustomField | null): void {
    const data: CustomFieldDrawerData = {
      entity: this.entity(),
      record: this.current().record,
      field,
    };
    this.drawers
      .open<boolean, CustomFieldDrawerData, CustomFieldDrawer>(CustomFieldDrawer, data)
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success(field ? 'Field saved' : 'Field added');
        void this.load();
      });
  }

  protected async move(row: CustomField, by: -1 | 1): Promise<void> {
    const list = [...this.rows()];
    const i = list.findIndex((r) => r.id === row.id);
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const previous = this.rows();
    this.rows.set(list);
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.api.order(
          this.entity(),
          list.map((r) => r.id),
        ),
      );
    } catch (e) {
      this.rows.set(previous);
      this.toast.error('Couldn’t reorder', problemMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(row: CustomField): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${row.label}?`,
      message:
        'The field is removed from every form. A field that records already use can’t be deleted — turn it off instead.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(row.id));
      this.toast.success('Field deleted');
      await this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete', problemMessage(e, { codes: CUSTOM_FIELD_ERRORS }));
    }
  }
}
