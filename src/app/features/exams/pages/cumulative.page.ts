import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import {
  BASIS,
  type CumulativeList,
  type CumulativeRow,
  type CumulativeYear,
  gpaText,
  pct,
} from '../data-access/cumulative.models';
import { ExamsApi } from '../data-access/exams.api';
import type { LookupClass } from '../data-access/exams.models';

/** `/exams/cumulative` — a section's students with each year's figure, cumulative % and CGPA, ranked (E10). */
@Component({
  selector: 'app-cumulative-page',
  imports: [
    FormsModule,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Cumulative standings"
      description="Each year counts once: its year result, else the average of its term results, else of its exams. Only published results count."
      [breadcrumbs]="[
        { label: 'Exams', link: '/exams' },
        { label: 'Combined results', link: '/exams/combined' },
        { label: 'Cumulative standings' },
      ]"
    />

    @if (lookupError(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load classes" [description]="err">
          <button uiButton variant="outline" (click)="loadLookups()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!classes()) {
      <ui-card><ui-skeleton class="h-48 w-full" /></ui-card>
    } @else {
      <div class="mb-4 flex flex-wrap items-end gap-3">
        <ui-form-field label="Class" for="cu-class" class="w-48">
          <select uiSelect id="cu-class" [ngModel]="classId()" (ngModelChange)="pickClass($event)">
            <option value="" disabled>Choose a class</option>
            @for (c of classes(); track c.id) {
              <option [value]="c.id">{{ c.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Section" for="cu-section" class="w-40">
          <select
            uiSelect
            id="cu-section"
            [disabled]="!sections().length"
            [ngModel]="sectionId()"
            (ngModelChange)="pickSection($event)"
          >
            <option value="" disabled>Choose</option>
            @for (s of sections(); track s.id) {
              <option [value]="s.id">{{ s.name }}</option>
            }
          </select>
        </ui-form-field>
      </div>

      @if (!sectionId()) {
        <ui-card>
          <ui-empty-state
            icon="trophy"
            title="Pick a class and section"
            description="See every student's year-by-year figures, cumulative percentage and CGPA, ranked."
          />
        </ui-card>
      } @else if (error(); as err) {
        <ui-card>
          <ui-empty-state
            icon="circle-alert"
            title="Couldn't load the standings"
            [description]="err"
          >
            <button uiButton variant="outline" (click)="load()">Try again</button>
          </ui-empty-state>
        </ui-card>
      } @else if (!list()) {
        <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
      } @else if (!list()!.rows.length) {
        <ui-card>
          <ui-empty-state
            icon="users"
            title="No students in this section"
            description="Students enrolled in the section appear here."
          />
        </ui-card>
      } @else {
        @let l = list()!;
        <ui-card flush>
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <p class="text-sm text-fg-muted">
              {{ l.class_name }} {{ l.section_name }} · {{ l.rows.length }} students · ranked by
              {{ l.has_gpa ? 'CGPA' : 'cumulative percentage' }}
            </p>
            @if (unranked()) {
              <p class="text-xs text-fg-muted">{{ unranked() }} without published results</p>
            }
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-surface-2 text-left text-xs text-fg-muted">
                <tr>
                  <th scope="col" class="w-14 px-4 py-2.5 font-medium sm:px-5">Rank</th>
                  <th scope="col" class="px-3 py-2.5 font-medium">Student</th>
                  @for (y of l.year_names; track y) {
                    <th scope="col" class="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                      {{ y }}
                    </th>
                  }
                  <th scope="col" class="px-3 py-2.5 text-right font-medium">Cumulative</th>
                  @if (l.has_gpa) {
                    <th scope="col" class="px-3 py-2.5 text-right font-medium">CGPA</th>
                  }
                  <th scope="col" class="px-4 py-2.5 sm:px-5">
                    <span class="sr-only">Transcript</span>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (r of l.rows; track r.student_id) {
                  <tr>
                    <td class="px-4 py-2.5 tabular-nums text-fg sm:px-5">
                      @if (r.rank != null) {
                        @if (r.rank <= 3) {
                          <ui-badge [tone]="r.rank === 1 ? 'success' : 'info'">{{
                            r.rank
                          }}</ui-badge>
                        } @else {
                          {{ r.rank }}
                        }
                      } @else {
                        <span class="text-fg-subtle">—</span>
                      }
                    </td>
                    <td class="px-3 py-2.5">
                      <span class="font-medium text-fg">{{ r.full_name }}</span>
                      <span class="block text-xs text-fg-muted">
                        {{ r.admission_no }}{{ r.roll_no ? ' · Roll ' + r.roll_no : '' }}
                      </span>
                    </td>
                    @for (y of l.year_names; track y) {
                      @let f = yearOf(r, y);
                      <td
                        class="px-3 py-2.5 text-right tabular-nums whitespace-nowrap text-fg"
                        [attr.title]="f ? basis[f.basis] : null"
                      >
                        {{ pct(f?.percentage) }}
                        @if (l.has_gpa && f?.gpa != null) {
                          <span class="block text-xs text-fg-muted">GPA {{ gpa(f!.gpa) }}</span>
                        }
                      </td>
                    }
                    <td class="px-3 py-2.5 text-right font-medium tabular-nums text-fg">
                      {{ pct(r.cumulative_percentage) }}
                    </td>
                    @if (l.has_gpa) {
                      <td class="px-3 py-2.5 text-right font-medium tabular-nums text-fg">
                        {{ gpa(r.cgpa) }}
                      </td>
                    }
                    <td class="px-4 py-2.5 text-right sm:px-5">
                      <a
                        class="text-xs font-medium whitespace-nowrap text-primary-600 hover:underline"
                        [routerLink]="['/exams/transcripts', r.student_id]"
                        [attr.aria-label]="'Transcript of ' + r.full_name"
                        >Transcript</a
                      >
                    </td>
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
export class CumulativePage {
  private readonly ctx = inject(TenantContext);
  private readonly api = inject(ExamsApi);
  private readonly router = inject(Router);
  readonly sectionParam = input<string | undefined>(undefined, { alias: 'section' });

  protected readonly basis = BASIS;
  protected readonly pct = pct;
  protected readonly gpa = gpaText;
  protected readonly classes = signal<LookupClass[] | null>(null);
  protected readonly lookupError = signal<string | null>(null);
  protected readonly classId = signal('');
  protected readonly sectionId = signal('');
  protected readonly list = signal<CumulativeList | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sections = computed(
    () => this.classes()?.find((c) => c.id === this.classId())?.sections ?? [],
  );
  protected readonly unranked = computed(
    () => this.list()?.rows.filter((r) => r.rank == null).length ?? 0,
  );
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      untracked(() => void this.loadLookups());
    });
  }

  protected yearOf(r: CumulativeRow, name: string): CumulativeYear | undefined {
    return r.years.find((y) => y.year_name === name);
  }

  async loadLookups(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    if (!branch || !year) return;
    this.lookupError.set(null);
    this.classes.set(null);
    try {
      const l = await firstValueFrom(this.api.lookups(branch, year));
      this.classes.set(l.classes);
      const want = untracked(this.sectionParam);
      const cls = want ? l.classes.find((c) => c.sections.some((s) => s.id === want)) : undefined;
      if (cls) {
        this.classId.set(cls.id);
        this.pickSection(want!);
      } else {
        this.classId.set('');
        this.sectionId.set('');
        this.list.set(null);
      }
    } catch (e) {
      this.lookupError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected pickClass(id: string): void {
    this.classId.set(id);
    const secs = this.sections();
    this.pickSection(secs.length === 1 ? secs[0]!.id : '');
  }

  protected pickSection(id: string): void {
    this.sectionId.set(id);
    void this.router.navigate([], { queryParams: { section: id || null }, replaceUrl: true });
    this.list.set(null);
    if (id) void this.load();
  }

  async load(): Promise<void> {
    const id = this.sectionId();
    if (!id) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.list.set(null);
    try {
      const l = await firstValueFrom(this.api.cumulative(id));
      if (mine === this.seq) this.list.set(l);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
