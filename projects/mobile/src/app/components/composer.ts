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
        rows="1"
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
      gap: 10px;
      padding: 8px 12px;
    }
    textarea {
      flex: 1;
      font: inherit;
      font-size: 15.5px;
      line-height: 1.4;
      min-height: 46px;
      max-height: 140px;
      field-sizing: content;
      color: var(--fg);
      background: var(--surface-2);
      border: 1.5px solid var(--border);
      border-radius: 23px;
      padding: 11px 16px;
      resize: none;
      transition:
        border-color 0.2s,
        box-shadow 0.2s;
    }
    textarea:focus {
      outline: none;
      border-color: var(--ion-color-primary);
      box-shadow: 0 0 0 4px color-mix(in oklch, var(--ion-color-primary) 16%, transparent);
    }
    ion-button {
      --border-radius: 50%;
      --padding-start: 0;
      --padding-end: 0;
      width: 46px;
      height: 46px;
      margin: 0;
      flex: none;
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
