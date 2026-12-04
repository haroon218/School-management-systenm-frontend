import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiMenu, UiMenuItem } from './menu';

@Component({
  imports: [UiMenu, UiMenuItem],
  template: `
    <ui-menu>
      <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="hits.set(hits() + 1)">Edit</button>
      <button uiMenuItem [cdkMenuItemDisabled]="true" (cdkMenuItemTriggered)="hits.set(99)">
        Off
      </button>
    </ui-menu>
  `,
})
class Host {
  readonly hits = signal(0);
}

describe('UiMenuItem', () => {
  it('re-exposes cdkMenuItemTriggered and cdkMenuItemDisabled from the CDK host directive', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const [edit, off] = f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    edit.click();
    off.click();
    expect(f.componentInstance.hits()).toBe(1);
    expect(edit.getAttribute('role')).toBe('menuitem');
    expect(off.getAttribute('aria-disabled')).toBe('true');
  });
});
