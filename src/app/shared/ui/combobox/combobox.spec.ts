import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { UiCombobox, type ComboOption } from './combobox';

@Component({
  imports: [UiCombobox, ReactiveFormsModule],
  template: `<ui-combobox id="c" [formControl]="ctrl" [options]="opts" />`,
})
class Host {
  ctrl = new FormControl<string | null>('b');
  opts: ComboOption[] = [
    { value: 'a', label: 'Grade 1' },
    { value: 'b', label: 'Grade 2', hint: 'Primary' },
    { value: 'c', label: 'Nursery', disabled: true },
  ];
}

const key = (el: HTMLElement, k: string) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

describe('UiCombobox', () => {
  function setup() {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    return { f, input, ctrl: f.componentInstance.ctrl };
  }
  const options = () => Array.from(document.querySelectorAll('[role=option]')) as HTMLElement[];

  it('shows the selected label and combobox semantics', () => {
    const { input } = setup();
    expect(input.value).toBe('Grade 2');
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('filters by label and hint, then picks with the keyboard', () => {
    const { f, input, ctrl } = setup();
    input.value = 'grade';
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(options().map((o) => o.textContent?.trim())).toEqual([
      'Grade 1',
      expect.stringContaining('Grade 2'),
    ]);
    key(input, 'Enter');
    f.detectChanges();
    expect(ctrl.value).toBe('a');
    expect(input.value).toBe('Grade 1');
  });

  it('skips disabled options and closes on Escape', () => {
    const { f, input, ctrl } = setup();
    input.click();
    f.detectChanges();
    key(input, 'ArrowDown'); // from Grade 2 → skips Nursery → Grade 1
    f.detectChanges();
    expect(input.getAttribute('aria-activedescendant')).toMatch(/-0$/);
    key(input, 'Escape');
    f.detectChanges();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(ctrl.value).toBe('b');
  });
});
