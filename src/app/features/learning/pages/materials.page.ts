import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { LearningNav } from '../components/learning-nav';
import { MaterialDrawer, type MaterialFormData } from '../components/material.drawer';
import { NoteDrawer, type NoteData } from '../components/note.drawer';
import { ContentApi } from '../data-access/content.api';
import {
  CONTENT_ERRORS,
  MATERIAL_KINDS,
  classSubjects,
  type Material,
} from '../data-access/content.models';
import type { Target } from '../data-access/homework.models';
import { CONTENT_SET } from '../data-access/homework.perms';

/** `/learning/materials` — the study materials library. */
@Component({
  selector: 'app-materials-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    LearningNav,
    UiBadge,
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
      description="Notes, files and links for each class subject."
      [breadcrumbs]="[{ label: 'Learning', link: '/learning' }, { label: 'Materials' }]"
    >
      <button *hasPermission="setPerm" uiButton icon="plus" (click)="edit()">Add material</button>
    </ui-page-header>
    <app-learning-nav />

    <div class="mb-4 flex flex-wrap gap-3">
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Class"
        [ngModel]="classId()"
        (ngModelChange)="classId.set($event); subjectId.set(''); load()"
      >
        <option value="">All classes</option>
        @for (c of classes(); track c.id) {
          <option [value]="c.id">{{ c.name }}</option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Subject"
        [ngModel]="subjectId()"
        (ngModelChange)="subjectId.set($event); load()"
      >
        <option value="">All subjects</option>
        @for (j of subjects(); track j.id) {
          <option [value]="j.id">{{ j.name }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load materials" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card
        ><div class="flex flex-col gap-2">
          @for (i of [1, 2, 3]; track i) {
            <ui-skeleton class="h-12" />
          }</div
      ></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="library"
          title="No materials yet"
          description="Add notes, worksheets and links for your classes."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (m of items(); track m.id) {
            <li
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              [attr.data-testid]="'mat-' + m.title"
            >
              <div class="flex min-w-0 items-start gap-3">
                <ui-icon [name]="kinds[m.kind].icon" [size]="18" class="mt-0.5 text-fg-muted" />
                <div class="min-w-0">
                  <p class="font-medium text-fg">
                    {{ m.title }}
                    @if (!m.published) {
                      <ui-badge tone="neutral" class="ml-1">Draft</ui-badge>
                    }
                  </p>
                  <p class="text-xs text-fg-muted">
                    {{ m.class_name }} · {{ m.subject_name }} · {{ kinds[m.kind].label }} ·
                    {{ m.created_by_name }}, {{ m.created_at | date: 'd MMM' }}
                  </p>
                </div>
              </div>
              <div class="flex items-center gap-1">
                <button uiButton variant="outline" size="sm" (click)="open(m)">Open</button>
                <ng-container *hasPermission="setPerm">
                  <button uiButton variant="ghost" size="sm" (click)="edit(m)">Edit</button>
                  <button uiButton variant="ghost" size="sm" (click)="remove(m)">Delete</button>
                </ng-container>
              </div>
            </li>
          }
        </ul>
      </ui-card>
      @if (cursor()) {
        <div class="mt-4 flex justify-center">
          <button uiButton variant="outline" [loading]="more()" (click)="loadMore()">
            Load more
          </button>
        </div>
      }
    }
  `,
})
export class MaterialsPage {
  private readonly api = inject(ContentApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly setPerm = CONTENT_SET;
  protected readonly kinds = MATERIAL_KINDS;
  protected readonly targets = signal<Target[]>([]);
  protected readonly classes = computed(() => classSubjects(this.targets()));
  protected readonly classId = signal('');
  protected readonly subjectId = signal('');
  protected readonly subjects = computed(() => {
    const cs = this.classes();
    const c = cs.find((x) => x.id === this.classId());
    const all = (c ? [c] : cs).flatMap((x) => x.subjects);
    return all.filter((j, i) => all.findIndex((y) => y.id === j.id) === i);
  });
  protected readonly items = signal<Material[] | null>(null);
  protected readonly cursor = signal<string | undefined>(undefined);
  protected readonly more = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.load();
    firstValueFrom(this.api.targets()).then(
      (t) => this.targets.set(t),
      () => undefined,
    );
  }

  private filter() {
    return { class_id: this.classId() || undefined, subject_id: this.subjectId() || undefined };
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.materials(this.filter()));
      if (mine !== this.seq) return;
      this.items.set(p.data);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(
        this.api.materials({ ...this.filter(), cursor: this.cursor() }),
      );
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.data]);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected async open(m: Material): Promise<void> {
    try {
      if (m.kind === 'link') {
        window.open(m.url!, '_blank', 'noopener');
      } else if (m.kind === 'file') {
        const link = await firstValueFrom(this.api.materialLink(m.id));
        if (!link.url)
          this.toast.info('Downloads open the stored file (not available in the demo).');
        else window.open(link.url, '_blank', 'noopener');
      } else {
        const full = await firstValueFrom(this.api.material(m.id));
        this.drawer.open<void, NoteData, NoteDrawer>(NoteDrawer, {
          title: full.title,
          subtitle: `${full.class_name} · ${full.subject_name}`,
          description: full.description,
          body: full.body ?? '',
        });
      }
    } catch (e) {
      this.toast.error('Couldn’t open it', toProblem(e).detail);
    }
  }

  protected async edit(m?: Material): Promise<void> {
    let targets = this.targets();
    let full = m;
    try {
      if (!targets.length) this.targets.set((targets = await firstValueFrom(this.api.targets())));
      if (m) full = await firstValueFrom(this.api.material(m.id));
    } catch (e) {
      this.toast.error('Couldn’t load', toProblem(e).detail);
      return;
    }
    if (!targets.length && !m) {
      this.toast.info('You aren’t assigned to teach any class this year.');
      return;
    }
    this.drawer
      .open<Material, MaterialFormData, MaterialDrawer>(
        MaterialDrawer,
        {
          targets,
          material: full,
          upload: (f) => firstValueFrom(this.api.uploadMaterial(f)),
          save: (input) => firstValueFrom(this.api.saveMaterial(m?.id ?? null, input)),
        },
        '36rem',
      )
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(m ? 'Material saved' : 'Material added');
        void this.load();
      });
  }

  protected async remove(m: Material): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete “${m.title}”?`,
      message: 'Families will no longer see it.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeMaterial(m.id));
      this.toast.success('Material deleted');
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', CONTENT_ERRORS[p.code] ?? p.detail);
    }
  }
}
