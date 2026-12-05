import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  DrawerService,
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { ChildSelect } from '../components/child-select';
import { LearningNav } from '../components/learning-nav';
import { NoteDrawer, type NoteData } from '../components/note.drawer';
import { ContentApi } from '../data-access/content.api';
import { MATERIAL_KINDS, type MyMaterial } from '../data-access/content.models';
import { FamilyChildren } from '../data-access/family-children';

/** `/learning/my/materials` — study materials of the child's class. */
@Component({
  selector: 'app-my-materials-page',
  imports: [
    ChildSelect,
    DatePipe,
    FormsModule,
    LearningNav,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Study materials"
      description="Notes, files and links from the teachers."
    />
    <app-learning-nav family />

    @if (fam.error() || error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load materials" [description]="err">
          <button uiButton variant="outline" (click)="start()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (fam.children() && !fam.children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school to link your account to your child’s record."
        />
      </ui-card>
    } @else {
      <div class="mb-4 flex flex-wrap gap-3">
        <app-child-select (changed)="subject.set(''); load()" />
        <select
          uiSelect
          class="sm:w-48!"
          aria-label="Subject"
          [ngModel]="subject()"
          (ngModelChange)="subject.set($event)"
        >
          <option value="">All subjects</option>
          @for (j of subjects(); track j.id) {
            <option [value]="j.id">{{ j.name }}</option>
          }
        </select>
      </div>
      @if (items() === null) {
        <ui-card
          ><div class="flex flex-col gap-2">
            @for (i of [1, 2, 3]; track i) {
              <ui-skeleton class="h-12" />
            }</div
        ></ui-card>
      } @else if (!shown().length) {
        <ui-card>
          <ui-empty-state
            icon="library"
            title="No materials yet"
            description="Materials the teachers share show up here."
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <ul class="divide-y divide-border">
            @for (m of shown(); track m.id) {
              <li>
                <button
                  type="button"
                  class="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2"
                  [attr.data-testid]="'my-mat-' + m.title"
                  (click)="open(m)"
                >
                  <ui-icon [name]="kinds[m.kind].icon" [size]="18" class="mt-0.5 text-fg-muted" />
                  <span class="min-w-0">
                    <span class="block font-medium text-fg">{{ m.title }}</span>
                    <span class="block text-xs text-fg-muted">
                      {{ m.subject_name }} · {{ kinds[m.kind].label }} ·
                      {{ m.created_at | date: 'd MMM' }}
                      @if (m.description) {
                        · {{ m.description }}
                      }
                    </span>
                  </span>
                </button>
              </li>
            }
          </ul>
        </ui-card>
      }
    }
  `,
})
export class MyMaterialsPage {
  private readonly api = inject(ContentApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly fam = inject(FamilyChildren);
  protected readonly kinds = MATERIAL_KINDS;
  protected readonly subject = signal('');
  protected readonly items = signal<MyMaterial[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly subjects = computed(() => {
    const all = (this.items() ?? []).map((m) => ({ id: m.subject_id, name: m.subject_name }));
    return all.filter((j, i) => all.findIndex((y) => y.id === j.id) === i);
  });
  protected readonly shown = computed(() =>
    (this.items() ?? []).filter((m) => !this.subject() || m.subject_id === this.subject()),
  );
  private seq = 0;

  constructor() {
    void this.start();
  }

  async start(): Promise<void> {
    this.error.set(null);
    if (await this.fam.ensure()) void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      // The library per class is small; one page of 100 covers it.
      const p = await firstValueFrom(this.api.myMaterials(this.fam.selected()));
      if (mine === this.seq) this.items.set(p.data);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async open(m: MyMaterial): Promise<void> {
    if (m.kind === 'link') {
      window.open(m.url!, '_blank', 'noopener');
      return;
    }
    if (m.kind === 'note') {
      this.drawer.open<void, NoteData, NoteDrawer>(NoteDrawer, {
        title: m.title,
        subtitle: m.subject_name,
        description: m.description,
        body: m.body ?? '',
      });
      return;
    }
    try {
      const link = await firstValueFrom(this.api.myMaterialLink(m.id, this.fam.selected()));
      if (!link.url) this.toast.info('Downloads open the stored file (not available in the demo).');
      else window.open(link.url, '_blank', 'noopener');
    } catch (e) {
      this.toast.error('Couldn’t open the file', toProblem(e).detail);
    }
  }
}
