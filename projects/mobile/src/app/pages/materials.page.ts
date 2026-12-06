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
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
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
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonTitle,
    IonToolbar,
    LoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" />
        </ion-buttons>
        <ion-title>Study materials</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <m-child-switcher />
      </ion-toolbar>
    </ion-header>
    <ion-content>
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
          <ion-list>
            <ion-list-header
              ><ion-label>{{ g.subject }}</ion-label></ion-list-header
            >
            @for (m of g.items; track m.id) {
              <ion-item button (click)="open(m)" [attr.data-testid]="'material-' + m.title">
                <ion-icon slot="start" [name]="icon[m.kind]" aria-hidden="true" />
                <ion-label>
                  <h2>{{ m.title }}</h2>
                  @if (m.description) {
                    <p>{{ m.description }}</p>
                  }
                  <ion-note>{{ m.created_at | date: 'd MMM' }}</ion-note>
                </ion-label>
              </ion-item>
            }
          </ion-list>
        }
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
