import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonIcon } from '@ionic/angular';

/** A message box with a send button (a native textarea: ion-textarea adds ~50 kB to start-up). */
@Component({
  selector: 'm-composer',
  imports: [FormsModule, IonButton, IonIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="composer">
      <label class="sr-only" [for]="inputId()">{{ label() }}</label>
      <textarea
        [id]="inputId()"
        rows="2"
        maxlength="4000"
        [placeholder]="label()"
        [ngModel]="text()"
        (ngModelChange)="text.set($event)"
      ></textarea>
      <ion-button
        [disabled]="busy() || !text().trim()"
        (click)="send.emit(text().trim())"
        aria-label="Send"
      >
        <ion-icon slot="icon-only" name="send" aria-hidden="true" />
      </ion-button>
    </div>
  `,
  styles: `
    .composer {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      padding: 8px 12px;
    }
    textarea {
      flex: 1;
      font: inherit;
      color: var(--ion-text-color);
      background: var(--ion-item-background, var(--ion-background-color));
      border: 1px solid var(--ion-color-medium);
      border-radius: 12px;
      padding: 8px 12px;
      resize: none;
    }
    textarea:focus {
      outline: 2px solid var(--ion-color-primary);
      outline-offset: 1px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class Composer {
  readonly label = input('Write a message');
  readonly inputId = input('composer');
  readonly busy = input(false);
  readonly text = model('');
  readonly send = output<string>();
}
