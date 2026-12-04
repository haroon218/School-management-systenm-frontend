import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { UiSwitch } from './switch';

@Component({
  imports: [UiSwitch, ReactiveFormsModule],
  template: `<ui-switch [formControl]="ctrl" description="Help">Active</ui-switch>`,
})
class Host {
  ctrl = new FormControl(false);
}

describe('UiSwitch', () => {
  it('toggles the form value and aria-checked', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const btn = f.nativeElement.querySelector('[role=switch]') as HTMLButtonElement;
    expect(btn.getAttribute('aria-checked')).toBe('false');
    expect(btn.getAttribute('aria-describedby')).toContain('-desc');
    btn.click();
    f.detectChanges();
    expect(f.componentInstance.ctrl.value).toBe(true);
    expect(btn.getAttribute('aria-checked')).toBe('true');
    f.componentInstance.ctrl.disable();
    f.detectChanges();
    expect(btn.disabled).toBe(true);
  });
});
