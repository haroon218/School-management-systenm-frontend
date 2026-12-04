import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { ExamsNav } from '../components/exams-nav';
import { ExamsApi } from '../data-access/exams.api';
import type { Lookups } from '../data-access/exams.models';
import { type CoRecord, type CoSheet, RESULT_ERRORS } from '../data-access/results.models';

/** `/exams/co-scholastic` — class teachers grade conduct, sports, art … per term (or the year). */
@Component({
  selector: 'app-co-scholastic-page',
  imports: [
    ExamsNav,
    FormsModule,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Co-scholastic grades"
      description="Conduct, sports, art and other areas graded by the class teacher; they print on report cards."
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: 'Co-scholastic' }]"
    />
    <app-exams-nav />

    @if (lookupError(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load classes" [description]="err">
          <button uiButton variant="outline" (click)="loadLookups()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!lookups()) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else {
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <div class="w-48 shrink-0">
          <select
            uiSelect
            aria-label="Section"
            [ngModel]="sectionId()"
            (ngModelChange)="sectionId.set($event); load()"
          >
            <option value="">Pick a section…</option>
            @for (c of lookups()!.classes; track c.id) {
              <optgroup [label]="c.name">
                @for (s of c.sections; track s.id) {
                  <option [value]="s.id">{{ c.name }} {{ s.name }}</option>
                }
              </optgroup>
            }
          </select>
        </div>
        <div class="w-40 shrink-0">
          <select
            uiSelect
            aria-label="Term"
            [ngModel]="termId()"
            (ngModelChange)="termId.set($event); load()"
          >
            <option value="">Whole year</option>
            @for (t of lookups()!.terms; track t.id) {
              <option [value]="t.id">{{ t.name }}</option>
            }
          </select>
        </div>
        <span class="flex-1"></span>
        @if (sheet()?.editable) {
          <button uiButton [disabled]="!dirty()" [loading]="saving()" (click)="save()">
            Save grades
          </button>
        }
      </div>

      @if (!sectionId()) {
        <ui-card>
          <ui-empty-state
            icon="users"
            title="Pick a section"
            description="Choose a class section to grade its students."
          />
        </ui-card>
      } @else if (error(); as err) {
        <ui-card>
          <ui-empty-state icon="circle-alert" title="Couldn't load grades" [description]="err">
            <button uiButton variant="outline" (click)="load()">Try again</button>
          </ui-empty-state>
        </ui-card>
      } @else if (!sheet()) {
        <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
      } @else if (!sheet()!.areas.length) {
        <ui-card>
          <ui-empty-state
            icon="settings"
            title="No areas set up"
            description="Add co-scholastic areas and grades in the exam settings."
          />
        </ui-card>
      } @else if (!sheet()!.students.length) {
        <ui-card>
          <ui-empty-state
            icon="users"
            title="No students"
            description="This section has no students."
          />
        </ui-card>
      } @else {
        @let sh = sheet()!;
        @if (!sh.editable) {
          <p class="mb-3 text-sm text-fg-muted">
            Only the section’s class teacher can change these grades.
          </p>
        }
        <ui-card flush>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[40rem] text-sm">
              <caption class="sr-only">
                {{
                  sh.class_name + ' ' + sh.section_name
                }}
                co-scholastic grades
              </caption>
              <thead>
                <tr class="border-b border-border text-left text-xs text-fg-muted">
                  <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Student</th>
                  @for (a of sh.areas; track a) {
                    <th scope="col" class="px-2 py-2 font-medium">{{ a }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (st of sh.students; track st.enrollment_id) {
                  <tr class="border-b border-border last:border-0">
                    <th scope="row" class="px-4 py-2 text-left font-medium text-fg sm:pl-5">
                      {{ st.full_name }}
                      <span class="block text-xs font-normal text-fg-muted"
                        >Roll {{ st.roll_no || '—' }}</span
                      >
                    </th>
                    @for (a of sh.areas; track a) {
                      <td class="px-2 py-2">
                        <div class="w-20 shrink-0">
                          <select
                            uiSelect
                            [attr.aria-label]="st.full_name + ' ' + a"
                            [disabled]="!sh.editable"
                            [ngModel]="gradeOf(st.enrollment_id, a)"
                            (ngModelChange)="setGrade(st.enrollment_id, a, $event)"
                          >
                            <option value="">—</option>
                            @for (g of sh.grades; track g) {
                              <option [value]="g">{{ g }}</option>
                            }
                          </select>
                        </div>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </ui-card>
      }
    }
  `,
})
export class CoScholasticPage {
  private readonly ctx = inject(TenantContext);
  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);
  protected readonly lookups = signal<Lookups | null>(null);
  protected readonly lookupError = signal<string | null>(null);
  protected readonly sectionId = signal('');
  protected readonly termId = signal('');
  protected readonly sheet = signal<CoSheet | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  /** Unsaved edits: enrollment → area → grade ('' clears). */
  private readonly edits = signal<Record<string, Record<string, string>>>({});
  protected readonly dirty = computed(() => Object.keys(this.edits()).length > 0);
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      untracked(() => {
        this.sectionId.set('');
        this.sheet.set(null);
        void this.loadLookups();
      });
    });
  }

  async loadLookups(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    if (!branch || !year) return;
    this.lookupError.set(null);
    this.lookups.set(null);
    try {
      this.lookups.set(await firstValueFrom(this.api.lookups(branch, year)));
    } catch (e) {
      this.lookupError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  async load(): Promise<void> {
    const sec = this.sectionId();
    const mine = ++this.seq;
    this.edits.set({});
    this.sheet.set(null);
    this.error.set(null);
    if (!sec) return;
    try {
      const s = await firstValueFrom(this.api.coScholastic(sec, this.termId() || null));
      if (mine === this.seq) this.sheet.set(s);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected gradeOf(enrollment: string, area: string): string {
    const e = this.edits()[enrollment];
    if (e && area in e) return e[area];
    return this.sheet()?.students.find((s) => s.enrollment_id === enrollment)?.grades[area] ?? '';
  }

  protected setGrade(enrollment: string, area: string, grade: string): void {
    this.edits.update((all) => ({ ...all, [enrollment]: { ...all[enrollment], [area]: grade } }));
  }

  protected async save(): Promise<void> {
    const records: CoRecord[] = Object.entries(this.edits()).map(([enrollment_id, grades]) => ({
      enrollment_id,
      grades,
    }));
    this.saving.set(true);
    try {
      const s = await firstValueFrom(
        this.api.saveCoScholastic(this.sectionId(), this.termId() || null, records),
      );
      this.sheet.set(s);
      this.edits.set({});
      this.toast.success('Grades saved');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save grades", RESULT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.saving.set(false);
    }
  }
}
