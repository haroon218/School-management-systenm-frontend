import { CdkMenu, CdkMenuItem } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, Directive, input } from '@angular/core';
import { UiIcon } from '../icon/icon';
import type { IconName } from '../icon/icons';

/**
 * Dropdown menu built on CDK Menu (keyboard + a11y handled by CDK).
 *   <button uiButton variant="ghost" size="icon" icon="ellipsis" [cdkMenuTriggerFor]="rowMenu"></button>
 *   <ng-template #rowMenu>
 *     <ui-menu>
 *       <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="edit()">Edit</button>
 *       <button uiMenuItem icon="trash" tone="danger" (cdkMenuItemTriggered)="remove()">Delete</button>
 *     </ui-menu>
 *   Choices: <button uiMenuItem [checked]="y.id === current" (cdkMenuItemTriggered)="pick(y)">{{ y.name }}</button>
 *   </ng-template>
 */
@Component({
  selector: 'ui-menu',
  hostDirectives: [CdkMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-w-44 flex-col rounded-lg border border-border bg-surface p-1 shadow-lg',
  },
  template: `<ng-content />`,
})
export class UiMenu {}

@Component({
  selector: 'button[uiMenuItem]',
  imports: [UiIcon],
  // Outputs/inputs of a host directive must be re-exposed, or (cdkMenuItemTriggered) silently never fires.
  hostDirectives: [
    {
      directive: CdkMenuItem,
      inputs: ['cdkMenuItemDisabled'],
      outputs: ['cdkMenuItemTriggered'],
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    type: 'button',
    class:
      'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm outline-none ' +
      'hover:bg-surface-2 focus:bg-surface-2',
    '[class.text-danger]': 'tone() === "danger"',
    '[class.text-fg]': 'tone() !== "danger"',
    // A choice (radio) item when `checked` is set; CDK's own role is overridden here.
    '[attr.role]': 'checked() === undefined ? "menuitem" : "menuitemradio"',
    '[attr.aria-checked]': 'checked() === undefined ? null : checked()',
    '[class.font-medium]': '!!checked()',
  },
  template: `
    @if (checked() !== undefined) {
      <span class="flex size-[15px] shrink-0 items-center justify-center text-primary-600">
        @if (checked()) {
          <ui-icon name="check" [size]="15" />
        }
      </span>
    }
    @if (icon()) {
      <ui-icon [name]="icon()!" [size]="15" class="opacity-80" />
    }
    <ng-content />
  `,
})
export class UiMenuItem {
  readonly icon = input<IconName>();
  /** Makes the item one choice of a set (menuitemradio) with a check mark when true. */
  readonly checked = input<boolean | undefined>(undefined);
  readonly tone = input<'default' | 'danger'>('default');
}

/** Thin separator line inside <ui-menu>. */
@Directive({
  selector: 'ui-menu-separator',
  host: { class: 'my-1 block h-px bg-border', role: 'separator' },
})
export class UiMenuSeparator {}
