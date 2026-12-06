import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  AlertController,
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyMaterial } from '../data/family.models';

const ICON: Record<MyMaterial['kind'], string> = {
  file: 'document-text-outline',
  link: 'link-outline',
  note: 'reader-outline',
};

/** Study materials the teachers shared with the child's class, by subject. */
@Component({
  selector: 'm-materials-page',
  imports: [
    ChildSwitcher,
    DatePipe,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
    LoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Study materials</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load materials" [message]="err" (retry)="load()" />
      } @else if (list() === null) {
        <m-loading />
      } @else if (!list()!.length) {
        <m-empty
          icon="book-outline"
          title="No materials yet"
          message="Notes, files and links from the teachers show up here."
        />
      } @else {
        @for (g of bySubject(); track g.subject) {
          <div class="m-section">
            <h3>{{ g.subject }}</h3>
          </div>
          <div class="m-stack">
            @for (m of g.items; track m.id) {
              <button
                type="button"
                class="m-card m-row"
                (click)="open(m)"
                [attr.data-testid]="'material-' + m.title"
              >
                <span class="m-chip" [class]="tone[m.kind]"
                  ><ion-icon [name]="icon[m.kind]" aria-hidden="true"
                /></span>
                <span class="m-main">
                  <strong>{{ m.title }}</strong>
                  @if (m.description) {
                    <span class="m-sub m-clamp">{{ m.description }}</span>
                  }
                  <span class="m-meta">{{ m.created_at | date: 'd MMM' }}</span>
                </span>
                <ion-icon class="m-go" name="chevron-forward" aria-hidden="true" />
              </button>
            }
          </div>
        }
        <div class="m-pad"></div>
      }
    </ion-content>
  `,
})
export class MaterialsPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  private readonly alerts = inject(AlertController);
  private readonly toast = inject(ToastController);
  protected readonly list = signal<MyMaterial[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly icon = ICON;
  protected readonly tone: Record<MyMaterial['kind'], string> = {
    note: 'tone-warning',
    file: 'tone-info',
    link: 'tone-teal',
  };
  protected readonly bySubject = computed(() => {
    const out = new Map<string, MyMaterial[]>();
    for (const m of this.list() ?? [])
      out.set(m.subject_name, [...(out.get(m.subject_name) ?? []), m]);
    return [...out].map(([subject, items]) => ({ subject, items }));
  });

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.list.set(null);
    try {
      const l = await firstValueFrom(this.api.materials(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.list.set(l);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async open(m: MyMaterial): Promise<void> {
    if (m.kind === 'note') {
      const a = await this.alerts.create({
        header: m.title,
        message: m.body ?? '',
        buttons: ['Close'],
      });
      await a.present();
      return;
    }
    if (m.kind === 'link' && m.url) {
      window.open(m.url, '_blank', 'noopener');
      return;
    }
    try {
      const link = await firstValueFrom(
        this.api.materialFile(m.id, this.children.current()?.student_id ?? ''),
      );
      window.open(link.url, '_blank');
    } catch (e) {
      const t = await this.toast.create({
        message: problemText(e),
        duration: 2500,
        color: 'danger',
      });
      await t.present();
    }
  }
}
