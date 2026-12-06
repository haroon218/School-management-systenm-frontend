import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';

/** The bottom tab bar. */
@Component({
  selector: 'm-tabs-page',
  imports: [IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="home">
          <ion-icon name="home-outline" aria-hidden="true" />
          <ion-label>Home</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="fees">
          <ion-icon name="wallet-outline" aria-hidden="true" />
          <ion-label>Fees</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="messages">
          <ion-icon name="chatbubbles-outline" aria-hidden="true" />
          <ion-label>Messages</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="notices">
          <ion-icon name="megaphone-outline" aria-hidden="true" />
          <ion-label>Notices</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="more">
          <ion-icon name="ellipsis-horizontal" aria-hidden="true" />
          <ion-label>More</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {}
