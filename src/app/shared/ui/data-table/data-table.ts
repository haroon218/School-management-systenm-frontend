import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChildren,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { UiIcon } from '../icon/icon';
import { UiSkeleton } from '../skeleton/skeleton';

export interface TableColumn<T> {
  /** Field key (also the id for a custom cell template). */
  key: keyof T & string;
  header: string;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  /** Tailwind width/visibility classes, e.g. 'w-32 hidden md:table-cell'. */
  class?: string;
}

/** Sort state: field + direction. Serialises to the API's `sort=-field` format via `toApiSort`. */
export interface SortState {
  key: string;
  dir: 'asc' | 'desc';
}
export const toApiSort = (s: SortState | null) =>
  s ? (s.dir === 'desc' ? '-' : '') + s.key : undefined;

/** Custom cell template: <ng-template uiCell="status" let-row> <ui-badge …/> </ng-template> */
@Directive({ selector: 'ng-template[uiCell]' })
export class UiCellDef {
  readonly key = input.required<string>({ alias: 'uiCell' });
  readonly template = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

/**
 * Generic, accessible data table with sorting, loading skeleton, empty state slot and row click.
 * Server-driven: the parent owns data, sort and pagination (pair with <ui-pagination>).
 *
 *   <ui-data-table [columns]="cols" [rows]="store.items()" [loading]="store.loading()"
 *                  [(sort)]="sort" (rowClick)="open($event)">
 *     <ng-template uiCell="status" let-row><ui-badge [tone]="statusTone(row.status)">{{ row.status }}</ui-badge></ng-template>
 *     <ui-empty-state empty title="No invoices" />
 *   </ui-data-table>
 */
@Component({
  selector: 'ui-data-table',
  imports: [NgTemplateOutlet, UiIcon, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block overflow-x-auto' },
  template: `
    <table class="w-full border-collapse text-left text-sm">
      <thead class="sticky top-0 z-[1] bg-surface-2/95 backdrop-blur">
        <tr>
          @for (c of columns(); track c.key) {
            <th
              scope="col"
              class="border-b border-border px-4 py-2.5 text-xs font-medium whitespace-nowrap text-fg-muted {{
                c.class ?? ''
              }}"
              [class.text-right]="c.align === 'right'"
              [class.text-center]="c.align === 'center'"
              [attr.aria-sort]="ariaSort(c.key)"
            >
              @if (c.sortable) {
                <button
                  type="button"
                  class="inline-flex items-center gap-1 hover:text-fg"
                  (click)="toggleSort(c.key)"
                >
                  {{ c.header }}
                  <ui-icon
                    [name]="sort()?.key === c.key ? 'chevron-down' : 'chevrons-up-down'"
                    [size]="13"
                    [class.rotate-180]="sort()?.key === c.key && sort()!.dir === 'asc'"
                    [class.opacity-50]="sort()?.key !== c.key"
                  />
                </button>
              } @else {
                {{ c.header }}
              }
            </th>
          }
        </tr>
      </thead>
      <tbody>
        @if (loading() && !rows().length) {
          @for (i of skeletonRows; track i) {
            <tr>
              @for (c of columns(); track c.key) {
                <td class="border-b border-border px-4 py-3 {{ c.class ?? '' }}">
                  <ui-skeleton class="h-4 w-3/4" />
                </td>
              }
            </tr>
          }
        } @else {
          @for (row of rows(); track trackKey(row)) {
            <tr
              class="transition-colors duration-100 hover:bg-surface-2"
              [class.cursor-pointer]="clickable()"
              [class.opacity-60]="loading()"
              (click)="clickable() && rowClick.emit(row)"
            >
              @for (c of columns(); track c.key) {
                <td
                  class="border-b border-border px-4 py-3 text-fg {{ c.class ?? '' }}"
                  [class.text-right]="c.align === 'right'"
                  [class.text-center]="c.align === 'center'"
                  [class.tabular-nums]="c.align === 'right'"
                >
                  @if (cellTpl()[c.key]; as tpl) {
                    <ng-container
                      [ngTemplateOutlet]="tpl"
                      [ngTemplateOutletContext]="{ $implicit: row }"
                    />
                  } @else {
                    {{ row[c.key] ?? '—' }}
                  }
                </td>
              }
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="columns().length"><ng-content select="[empty]" /></td>
            </tr>
          }
        }
      </tbody>
    </table>
  `,
})
export class UiDataTable<T extends object> {
  readonly columns = input.required<TableColumn<T>[]>();
  readonly rows = input.required<T[]>();
  readonly loading = input(false, { transform: booleanAttribute });
  readonly trackBy = input<keyof T>('id' as keyof T);
  readonly clickable = input(false, { transform: booleanAttribute });
  readonly sort = model<SortState | null>(null);
  readonly rowClick = output<T>();

  private readonly cells = contentChildren(UiCellDef);
  protected readonly cellTpl = computed(
    () =>
      Object.fromEntries(this.cells().map((c) => [c.key(), c.template])) as Record<
        string,
        TemplateRef<unknown>
      >,
  );
  protected readonly skeletonRows = [1, 2, 3, 4, 5, 6];

  protected trackKey(row: T): unknown {
    return row[this.trackBy()];
  }

  protected toggleSort(key: string): void {
    const s = this.sort();
    this.sort.set(
      s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null,
    );
  }

  protected ariaSort(key: string): string | null {
    const s = this.sort();
    if (s?.key !== key) return null;
    return s.dir === 'asc' ? 'ascending' : 'descending';
  }
}
