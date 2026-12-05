import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';

export interface NoteData {
  title: string;
  subtitle: string;
  description: string | null;
  body: string;
}

/** Reads a note material. */
@Component({
  selector: 'app-note-drawer',
  imports: [UiButton, UiDrawerShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="data.title" [description]="data.subtitle">
      @if (data.description) {
        <p class="mb-3 text-sm text-fg-muted">{{ data.description }}</p>
      }
      <p class="text-sm whitespace-pre-line text-fg" data-testid="note-body">{{ data.body }}</p>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class NoteDrawer {
  protected readonly data = inject<NoteData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
}
