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
  },
  template: `
    @if (icon()) {
      <ui-icon [name]="icon()!" [size]="15" class="opacity-80" />
    }
    <ng-content />
  `,
})
export class UiMenuItem {
  readonly icon = input<IconName>();
  readonly tone = input<'default' | 'danger'>('default');
}

/** Thin separator line inside <ui-menu>. */
@Directive({
  selector: 'ui-menu-separator',
  host: { class: 'my-1 block h-px bg-border', role: 'separator' },
})
export class UiMenuSeparator {}
