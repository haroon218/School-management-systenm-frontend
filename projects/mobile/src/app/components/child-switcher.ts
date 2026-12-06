import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Children } from '../core/children';
import { Avatar } from './ui';

/** Switches between a family's children (hidden with only one). */
@Component({
  selector: 'm-child-switcher',
  imports: [Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.on-hero]': 'onHero()' },
  template: `
    @if ((children.list()?.length ?? 0) > 1) {
      <div class="kids" role="tablist" aria-label="Child">
        @for (c of children.list(); track c.student_id) {
          @let on = c.student_id === children.current()?.student_id;
          <button
            type="button"
            role="tab"
            class="kid"
            [class.on]="on"
            [attr.aria-selected]="on"
            (click)="children.select(c.student_id)"
          >
            <m-avatar [name]="c.full_name" [size]="28" />
            <span>{{ first(c.full_name) }}</span>
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .kids {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding: 2px 16px 8px;
      scrollbar-width: none;
    }
    .kid {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 14px 4px 4px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--fg-muted);
      font: inherit;
      font-size: 14px;
      font-weight: 650;
      white-space: nowrap;
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .kid.on {
      color: var(--fg);
      border-color: transparent;
      box-shadow:
        0 0 0 2px var(--ion-color-primary),
        var(--m-shadow);
    }
    :host(.on-hero) .kids {
      padding-inline: 0;
    }
    :host(.on-hero) .kid {
      background: rgb(255 255 255 / 0.12);
      border-color: rgb(255 255 255 / 0.18);
      color: rgb(255 255 255 / 0.82);
    }
    :host(.on-hero) .kid.on {
      background: #fff;
      color: var(--primary-800);
      box-shadow: 0 6px 18px -6px rgb(0 0 0 / 0.35);
    }
  `,
})
export class ChildSwitcher {
  /** Styled for the gradient hero instead of a plain toolbar. */
  readonly onHero = input(false);
  protected readonly children = inject(Children);
  protected readonly first = (name: string) => name.split(' ')[0];
}
