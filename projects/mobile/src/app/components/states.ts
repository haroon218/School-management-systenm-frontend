import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonButton, IonIcon, IonSkeletonText } from '@ionic/angular';

/** Error with a retry button. */
@Component({
  selector: 'm-error',
  imports: [IonButton, IonIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="state" role="alert">
      <ion-icon name="alert-circle-outline" color="danger" aria-hidden="true" />
      <h2>{{ title() }}</h2>
      <p class="muted">{{ message() }}</p>
      <ion-button fill="outline" size="small" (click)="retry.emit()">Try again</ion-button>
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
      <ion-icon [name]="icon()" color="medium" aria-hidden="true" />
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
      @for (r of rows; track r) {
        <ion-skeleton-text animated [style.width.%]="r" />
      }
    </div>
  `,
  styles: `
    .skeleton {
      padding: 16px;
    }
    ion-skeleton-text {
      height: 18px;
      margin-bottom: 14px;
      border-radius: 6px;
    }
  `,
})
export class LoadingState {
  protected readonly rows = [90, 70, 80, 60];
}
