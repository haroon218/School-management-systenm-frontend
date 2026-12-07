import { DialogRef } from '@angular/cdk/dialog';
import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ThemeService } from '../../core/theme/theme.service';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiCombobox,
  UiDatePicker,
  UiDrawerShell,
  UiFileUpload,
  UiFilterBar,
  UiStepper,
  UiSwitch,
  UiTooltip,
  type ComboOption,
  type RejectedFile,
  type UploadItem,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiCellDef,
  UiCheckbox,
  UiDataTable,
  UiEmptyState,
  UiFormField,
  UiInput,
  UiMenu,
  UiMenuItem,
  UiMenuSeparator,
  UiPageHeader,
  UiPagination,
  UiSelect,
  UiSkeleton,
  UiSpinner,
  UiStatCard,
  UiTabs,
  statusTone,
  type SortState,
  type TableColumn,
} from '../../shared/ui';

interface Row {
  id: string;
  name: string;
  class_name: string;
  status: string;
  balance_minor: number;
}

/**
 * Living style guide (/dev/ui-kit, non-production only). Every shared component must be shown here.
 * Use it to review visuals in light/dark and with different brand hues.
 */
@Component({
  selector: 'app-ui-kit-page',
  imports: [
    CdkMenuTrigger,
    MoneyPipe,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiCellDef,
    UiCheckbox,
    UiDataTable,
    UiEmptyState,
    UiFormField,
    UiInput,
    UiMenu,
    UiMenuItem,
    UiMenuSeparator,
    UiPageHeader,
    UiPagination,
    UiSelect,
    UiSkeleton,
    UiSpinner,
    UiStatCard,
    UiTabs,
    UiCombobox,
    UiDatePicker,
    UiFileUpload,
    UiFilterBar,
    UiStepper,
    UiSwitch,
    UiTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="UI Kit"
      description="Shared design-system components"
      [breadcrumbs]="[{ label: 'Developer' }]"
    >
      <select
        uiSelect
        class="w-40!"
        aria-label="Brand hue"
        (change)="theme.setBrandHue(+$any($event.target).value)"
      >
        @for (h of hues; track h.v) {
          <option [value]="h.v">{{ h.label }}</option>
        }
      </select>
      <button
        uiButton
        variant="outline"
        [icon]="theme.isDark() ? 'sun' : 'moon'"
        (click)="theme.toggle()"
      >
        Theme
      </button>
    </ui-page-header>

    <ui-page-header
      variant="hero"
      eyebrow="Page header · hero variant"
      title="Good morning, Ayesha"
      description="Dashboards open with a brand-coloured welcome banner."
    >
      <button uiButton variant="outline" icon="calendar">Secondary</button>
      <button uiButton icon="plus">Primary</button>
    </ui-page-header>

    <div class="grid gap-6">
      <ui-card>
        <ui-card-header title="Buttons" subtitle="variant × size · icon · loading · disabled" />
        <div class="flex flex-wrap items-center gap-2">
          <button uiButton>Primary</button>
          <button uiButton variant="secondary">Secondary</button>
          <button uiButton variant="outline">Outline</button>
          <button uiButton variant="ghost">Ghost</button>
          <button uiButton variant="danger" icon="trash">Delete</button>
          <button uiButton variant="link">Link</button>
          <button uiButton icon="plus" size="sm">Small</button>
          <button uiButton icon="plus" size="lg">Large</button>
          <button uiButton variant="outline" size="icon" icon="pencil" aria-label="Edit"></button>
          <button uiButton [loading]="true">Saving</button>
          <button uiButton disabled>Disabled</button>
        </div>
      </ui-card>

      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ui-stat-card label="Students" value="1,248" icon="graduation-cap" [delta]="4.2" />
        <ui-stat-card
          label="Attendance"
          value="93.6%"
          icon="user-check"
          tone="success"
          [delta]="-1.2"
        />
        <ui-stat-card
          label="Overdue"
          value="82"
          icon="warning"
          tone="danger"
          [delta]="3.1"
          invertDelta
        />
        <ui-stat-card label="Loading" [loading]="true" />
      </section>

      <div class="grid gap-6 lg:grid-cols-2">
        <ui-card>
          <ui-card-header title="Form controls" />
          <div class="grid gap-4">
            <ui-form-field label="Full name" for="kit-name" hint="As on the B-form" required>
              <input uiInput id="kit-name" placeholder="Ayesha Khan" />
            </ui-form-field>
            <ui-form-field label="Email" for="kit-email" error="Enter a valid email">
              <input uiInput id="kit-email" value="ayesha@" aria-invalid="true" />
            </ui-form-field>
            <ui-form-field label="Class" for="kit-class">
              <select uiSelect id="kit-class">
                <option>Grade 1</option>
                <option>Grade 2</option>
              </select>
            </ui-form-field>
            <ui-form-field label="Notes" for="kit-notes">
              <textarea uiInput id="kit-notes" placeholder="Optional"></textarea>
            </ui-form-field>
            <label class="flex items-center gap-2 text-sm"
              ><input type="checkbox" uiCheckbox checked /> Send SMS to guardian</label
            >
          </div>
        </ui-card>

        <ui-card>
          <ui-card-header title="Badges, avatars, feedback" />
          <div class="flex flex-wrap gap-2">
            @for (s of statuses; track s) {
              <ui-badge [tone]="statusTone(s)" dot>{{ s }}</ui-badge>
            }
          </div>
          <div class="mt-5 flex items-center gap-2">
            <ui-avatar name="Ayesha Khan" />
            <ui-avatar name="Hamza Raza" [size]="40" />
            <ui-avatar name="Zainab Ali" [size]="48" />
            <ui-spinner class="ml-4 text-primary-600" />
          </div>
          <div class="mt-5 flex flex-wrap gap-2">
            <button
              uiButton
              variant="outline"
              (click)="toast.success('Invoice issued', 'INV-00231 sent to guardian')"
            >
              Toast
            </button>
            <button
              uiButton
              variant="outline"
              (click)="toast.error('Payment failed', 'Gateway timeout')"
            >
              Error toast
            </button>
            <button uiButton variant="outline" (click)="confirm()">Confirm dialog</button>
            <button uiButton variant="outline" iconRight="chevron-down" [cdkMenuTriggerFor]="menu">
              Menu
            </button>
            <ng-template #menu>
              <ui-menu>
                <button uiMenuItem icon="pencil">Edit</button>
                <button uiMenuItem icon="download">Download</button>
                <ui-menu-separator />
                <button uiMenuItem icon="trash" tone="danger">Delete</button>
              </ui-menu>
            </ng-template>
            <button
              uiButton
              variant="outline"
              iconRight="chevron-down"
              [cdkMenuTriggerFor]="choice"
            >
              Choice menu
            </button>
            <ng-template #choice>
              <ui-menu aria-label="Academic year">
                @for (y of ['2024–25', '2025–26', '2026–27']; track y) {
                  <button
                    uiMenuItem
                    [checked]="y === kitYear()"
                    (cdkMenuItemTriggered)="kitYear.set(y)"
                  >
                    {{ y }}
                  </button>
                }
              </ui-menu>
            </ng-template>
          </div>
          <div class="mt-5 space-y-2">
            <ui-skeleton class="h-4 w-2/3" />
            <ui-skeleton class="h-4 w-1/2" />
          </div>
        </ui-card>
      </div>

      <ui-card flush class="overflow-hidden">
        <div class="px-5 pt-4">
          <ui-tabs [tabs]="tabs" [(active)]="tab" />
        </div>
        <ui-data-table
          [columns]="cols"
          [rows]="tab() === 'empty' ? [] : rows"
          [(sort)]="sort"
          clickable
          (rowClick)="toast.info('Row clicked', $event.name)"
        >
          <ng-template uiCell="name" let-row>
            <div class="flex items-center gap-3">
              <ui-avatar [name]="row.name" [size]="28" />
              <span class="font-medium">{{ row.name }}</span>
            </div>
          </ng-template>
          <ng-template uiCell="status" let-row
            ><ui-badge [tone]="statusTone(row.status)" dot>{{ row.status }}</ui-badge></ng-template
          >
          <ng-template uiCell="balance_minor" let-row>{{ row.balance_minor | money }}</ng-template>
          <ui-empty-state
            empty
            icon="users"
            title="No students match"
            description="Try a different filter."
          >
            <button uiButton variant="outline" icon="filter">Clear filters</button>
          </ui-empty-state>
        </ui-data-table>
        <ui-pagination summary="Showing 1–3" [hasNext]="true" />
      </ui-card>

      <ui-card>
        <ui-card-header
          title="Forms & overlays"
          description="Combobox, date picker, switch, tooltip, stepper, filter bar, file upload, drawer"
        />
        <div class="grid gap-6 p-5 md:grid-cols-2">
          <ui-form-field
            label="Class (local search)"
            for="kit-combo-class"
            hint="Type to filter; ↓/↑ and Enter"
          >
            <ui-combobox id="kit-combo-class" [options]="classes" placeholder="Choose a class" />
          </ui-form-field>
          <ui-form-field label="Student (remote search)" for="kit-student">
            <ui-combobox
              id="kit-student"
              remote
              [options]="found()"
              [loading]="searching()"
              (search)="findStudents($event)"
              placeholder="Search by name or admission no."
            />
          </ui-form-field>
          <ui-form-field label="Date of birth" for="kit-dob" hint="Type 4/12/2018 or pick">
            <ui-date-picker id="kit-dob" max="2026-12-31" />
          </ui-form-field>
          <div class="flex flex-col gap-3">
            <ui-switch [(checked)]="notify" description="Email parents when an invoice is issued"
              >Notify parents</ui-switch
            >
            <ui-switch disabled>Disabled switch</ui-switch>
            <div class="flex gap-2">
              <button
                uiButton
                variant="outline"
                size="icon"
                icon="trash"
                aria-label="Delete"
                uiTooltip="Delete student"
              ></button>
              <button
                uiButton
                variant="outline"
                size="icon"
                icon="download"
                aria-label="Export"
                uiTooltip="Export CSV"
                tooltipPosition="bottom"
              ></button>
              <button uiButton variant="outline" (click)="openDrawer()">Open drawer</button>
            </div>
          </div>
          <div class="md:col-span-2">
            <ui-stepper [steps]="steps" [(active)]="step" navigable />
            <div class="mt-3 flex gap-2">
              <button
                uiButton
                variant="outline"
                size="sm"
                [disabled]="step() === 0"
                (click)="step.set(step() - 1)"
              >
                Back
              </button>
              <button
                uiButton
                size="sm"
                [disabled]="step() === steps.length - 1"
                (click)="step.set(step() + 1)"
              >
                Next
              </button>
            </div>
          </div>
          <div class="md:col-span-2">
            <ui-filter-bar
              [(search)]="q"
              placeholder="Search students"
              [activeCount]="status() ? 1 : 0"
              (clear)="status.set('')"
            >
              <select
                uiSelect
                class="w-40"
                [value]="status()"
                (change)="status.set($any($event.target).value)"
                aria-label="Status"
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="left">Left</option>
              </select>
              <div filter-actions>
                <button uiButton variant="outline" icon="download">Export</button>
              </div>
            </ui-filter-bar>
            <p class="mt-2 text-xs text-fg-muted">
              search = "{{ q() }}", status = "{{ status() }}"
            </p>
          </div>
          <div class="md:col-span-2">
            <ui-file-upload
              accept="application/pdf,image/*"
              [maxBytes]="2097152"
              multiple
              [items]="uploads()"
              (selected)="fakeUpload($event)"
              (rejected)="rejected($event)"
              (remove)="removeUpload($event)"
            />
          </div>
        </div>
      </ui-card>
    </div>
  `,
})
export class UiKitPage {
  protected readonly theme = inject(ThemeService);
  protected readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);
  protected readonly statusTone = statusTone;
  protected readonly kitYear = signal('2026–27');

  protected readonly hues = [
    { v: 262, label: 'Blue (default)' },
    { v: 295, label: 'Violet' },
    { v: 165, label: 'Emerald' },
    { v: 25, label: 'Crimson' },
    { v: 55, label: 'Amber' },
  ];
  protected readonly statuses = [
    'paid',
    'partially_paid',
    'overdue',
    'present',
    'absent',
    'leave',
    'draft',
  ];
  protected readonly tabs = [
    { id: 'all', label: 'All', count: 3 },
    { id: 'empty', label: 'Empty state', count: 0 },
  ];
  protected readonly tab = signal('all');
  protected readonly sort = signal<SortState | null>(null);
  protected readonly cols: TableColumn<Row>[] = [
    { key: 'name', header: 'Student', sortable: true },
    { key: 'class_name', header: 'Class', sortable: true },
    { key: 'status', header: 'Fee status' },
    { key: 'balance_minor', header: 'Balance', align: 'right', sortable: true },
  ];
  protected readonly rows: Row[] = [
    { id: '1', name: 'Ayesha Khan', class_name: 'Grade 5-A', status: 'paid', balance_minor: 0 },
    {
      id: '2',
      name: 'Hamza Raza',
      class_name: 'Grade 8-B',
      status: 'overdue',
      balance_minor: 22_000_00,
    },
    {
      id: '3',
      name: 'Zainab Ali',
      class_name: 'Grade 2-A',
      status: 'partially_paid',
      balance_minor: 4_500_00,
    },
  ];

  private readonly drawers = inject(DrawerService);
  protected readonly classes: ComboOption[] = [
    'Nursery',
    'Prep',
    'Grade 1',
    'Grade 2',
    'Grade 3',
    'Grade 4',
    'Grade 5',
  ].map((c, i) => ({
    value: 'c' + i,
    label: c,
    hint: i < 2 ? 'Early years' : 'Primary',
    disabled: c === 'Prep',
  }));
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly notify = signal(true);
  protected readonly steps = [
    { label: 'Student', description: 'Name, DOB' },
    { label: 'Guardians' },
    { label: 'Enrollment' },
    { label: 'Review' },
  ];
  protected readonly step = signal(1);
  protected readonly q = signal('');
  protected readonly status = signal('');
  protected readonly uploads = signal<UploadItem[]>([]);

  protected findStudents(q: string): void {
    this.searching.set(true);
    setTimeout(() => {
      const all = this.rows.map((r) => ({ value: r.id, label: r.name, hint: r.class_name }));
      this.found.set(all.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())));
      this.searching.set(false);
    }, 400);
  }

  protected fakeUpload(files: File[]): void {
    for (const f of files) {
      const item: UploadItem = { name: f.name, size: f.size, status: 'uploading', progress: 0 };
      this.uploads.update((u) => [...u, item]);
      let p = 0;
      const t = setInterval(() => {
        p += 20;
        this.uploads.update((u) =>
          u.map((x) =>
            x.name === f.name ? { ...x, progress: p, status: p >= 100 ? 'done' : 'uploading' } : x,
          ),
        );
        if (p >= 100) clearInterval(t);
      }, 200);
    }
  }

  protected rejected(bad: RejectedFile[]): void {
    for (const b of bad) this.toast.warning(b.file.name, b.reason);
  }

  protected removeUpload(i: number): void {
    this.uploads.update((u) => u.filter((_, k) => k !== i));
  }

  protected openDrawer(): void {
    this.drawers.open(KitDrawer);
  }

  protected async confirm(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Void invoice INV-00231?',
      message: 'The invoice will be cancelled and a credit note recorded. This cannot be undone.',
      confirmText: 'Void invoice',
      tone: 'danger',
    });
    this.toast.info(ok ? 'Confirmed' : 'Cancelled');
  }
}

@Component({
  selector: 'app-kit-drawer',
  imports: [UiDrawerShell, UiButton, UiFormField, UiInput, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Edit fee head" description="Changes apply to future invoices.">
      <div class="flex flex-col gap-4">
        <ui-form-field label="Name" for="kd-name"
          ><input uiInput id="kd-name" value="Tuition"
        /></ui-form-field>
        <ui-form-field label="Code" for="kd-code"
          ><input uiInput id="kd-code" value="TUITION"
        /></ui-form-field>
        <ui-switch [checked]="true">Refundable</ui-switch>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button uiButton (click)="ref.close()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
class KitDrawer {
  protected readonly ref = inject(DialogRef);
}
