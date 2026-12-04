import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiStepper } from './stepper';

@Component({
  imports: [UiStepper],
  template: `<ui-stepper [steps]="steps" [(active)]="active" navigable />`,
})
class Host {
  steps = [{ label: 'One' }, { label: 'Two' }, { label: 'Three' }];
  active = signal(1);
}

describe('UiStepper', () => {
  it('marks the current step and only lets you go back', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const items = f.nativeElement.querySelectorAll('li') as NodeListOf<HTMLElement>;
    expect(items[1].getAttribute('aria-current')).toBe('step');
    const buttons = f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[2].disabled).toBe(true);
    buttons[0].click();
    f.detectChanges();
    expect(f.componentInstance.active()).toBe(0);
  });
});
