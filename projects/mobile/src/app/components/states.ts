import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonButton, IonIcon, IonSkeletonText } from '@ionic/angular';

/** Error with a retry button. */
@Component({
  selector: 'm-error',
  imports: [IonButton, IonIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="state" role="alert">
      <div class="halo tone-danger">
        <ion-icon name="alert-circle-outline" aria-hidden="true" />
      </div>
      <h2>{{ title() }}</h2>
      <p class="muted">{{ message() }}</p>
      <ion-button fill="solid" size="small" (click)="retry.emit()">Try again</ion-button>
    </div>
  `,
  styleUrl: './states.css',
})
export class ErrorState {
  readonly title = input('Couldn’t load this');
  readonly message = input.required<string>();
  readonly retry = output<void>();
}

/** Nothing to show yet. */
@Component({
  selector: 'm-empty',
  imports: [IonIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="state">
      <div class="halo tone-primary"><ion-icon [name]="icon()" aria-hidden="true" /></div>
      <h2>{{ title() }}</h2>
      @if (message()) {
        <p class="muted">{{ message() }}</p>
      }
    </div>
  `,
  styleUrl: './states.css',
})
export class EmptyState {
  readonly icon = input('school-outline');
  readonly title = input.required<string>();
  readonly message = input('');
}

/** Placeholder rows while loading. */
@Component({
  selector: 'm-loading',
  imports: [IonSkeletonText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="skeleton" aria-busy="true" aria-label="Loading">
      <ion-skeleton-text animated class="hero" />
      @for (r of rows; track r) {
        <div class="row">
          <ion-skeleton-text animated class="dot" />
          <div class="lines">
            <ion-skeleton-text animated [style.width.%]="r" />
            <ion-skeleton-text animated [style.width.%]="r - 30" />
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .skeleton {
      padding: 16px;
    }
    ion-skeleton-text {
      height: 14px;
      margin: 0 0 8px;
      border-radius: 7px;
    }
    .hero {
      height: 132px;
      border-radius: 20px;
      margin-bottom: 20px;
    }
    .row {
      display: flex;
      gap: 14px;
      align-items: center;
      margin-bottom: 16px;
    }
    .dot {
      width: 40px;
      height: 40px;
      border-radius: 13px;
      flex: none;
      margin: 0;
    }
    .lines {
      flex: 1;
    }
  `,
})
export class LoadingState {
  protected readonly rows = [90, 70, 80, 60];
}
