import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  type RefresherCustomEvent,
} from '@ionic/angular';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { Session } from '../core/session';

/** The family's home: who the app is showing and where to go next. */
@Component({
  selector: 'm-home-page',
  imports: [
    ChildSwitcher,
    EmptyState,
    ErrorState,
    IonCard,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    LoadingState,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ school() }}</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <m-child-switcher />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      <h1 class="greeting ion-padding-horizontal">Hello, {{ firstName() }}</h1>

      @if (children.error(); as err) {
        <m-error
          title="Couldn't load your children"
          [message]="err"
          (retry)="children.load(true)"
        />
      } @else if (children.list() === null) {
        <m-loading />
      } @else if (!children.list()!.length) {
        <m-empty
          icon="person-circle-outline"
          title="No children linked"
          message="Ask the school office to link your account to your child."
        />
      } @else if (children.current(); as c) {
        <ion-card data-testid="child-card">
          <ion-card-header>
            <ion-card-subtitle>
              {{
                c.class_name
                  ? c.class_name + (c.section_name ? ' ' + c.section_name : '')
                  : 'Not in a class yet'
              }}
            </ion-card-subtitle>
            <ion-card-title>{{ c.full_name }}</ion-card-title>
          </ion-card-header>
        </ion-card>
        <ion-list inset>
          <ion-item button detail routerLink="/tabs/notices">
            <ion-icon slot="start" name="megaphone-outline" aria-hidden="true" />
            <ion-label>Notices from school</ion-label>
          </ion-item>
        </ion-list>
      }
    </ion-content>
  `,
  styles: `
    .greeting {
      font-size: 22px;
      font-weight: 700;
      margin: 16px 0 4px;
    }
  `,
})
export class HomePage {
  protected readonly children = inject(Children);
  private readonly session = inject(Session);
  protected readonly school = computed(() => this.session.me()?.tenant?.name ?? 'School');
  protected readonly firstName = computed(() => this.session.me()?.full_name.split(' ')[0] ?? '');

  constructor() {
    void this.children.load();
  }

  protected async refresh(e: RefresherCustomEvent): Promise<void> {
    await this.children.load(true);
    await e.target.complete();
  }
}
