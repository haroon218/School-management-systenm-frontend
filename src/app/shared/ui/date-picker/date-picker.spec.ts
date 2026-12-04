import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { UiDatePicker } from './date-picker';

@Component({
  imports: [UiDatePicker, ReactiveFormsModule],
  template: `<ui-date-picker id="d" [formControl]="ctrl" min="2026-01-01" max="2026-12-31" />`,
})
class Host {
  ctrl = new FormControl<string | null>('2026-03-05');
}

describe('UiDatePicker', () => {
  function setup() {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    return { f, input, ctrl: f.componentInstance.ctrl };
  }

  it('shows the form value formatted', () => {
    const { input } = setup();
    expect(input.value).toContain('2026');
    expect(input.value).toMatch(/5/);
  });

  it('parses typed text on blur and flags invalid or out-of-range text', () => {
    const { f, input, ctrl } = setup();
    input.value = '7/4/2026';
    input.dispatchEvent(new Event('blur'));
    expect(ctrl.value).toBe('2026-04-07');
    input.value = '7/4/2030';
    input.dispatchEvent(new Event('blur'));
    f.detectChanges();
    expect(ctrl.value).toBe('2026-04-07');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    input.value = '';
    input.dispatchEvent(new Event('blur'));
    expect(ctrl.value).toBeNull();
  });

  it('respects the disabled form state', () => {
    const { f, input, ctrl } = setup();
    ctrl.disable();
    f.detectChanges();
    expect(input.disabled).toBe(true);
  });
});
