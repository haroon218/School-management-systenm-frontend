import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiButton } from './button';

@Component({
  imports: [UiButton],
  template: `<button uiButton [variant]="variant()" [loading]="loading()" [disabled]="disabled()">
    Save
  </button>`,
})
class Host {
  variant = signal<'primary' | 'danger'>('primary');
  loading = signal(false);
  disabled = signal(false);
}

describe('UiButton', () => {
  function setup() {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    return { f, btn: f.nativeElement.querySelector('button') as HTMLButtonElement };
  }

  it('applies variant classes', () => {
    const { f, btn } = setup();
    expect(btn.className).toContain('bg-primary-600');
    f.componentInstance.variant.set('danger');
    f.detectChanges();
    expect(btn.className).toContain('bg-danger');
  });

  it('is disabled and busy while loading', () => {
    const { f, btn } = setup();
    f.componentInstance.loading.set(true);
    f.detectChanges();
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
    expect(btn.querySelector('ui-spinner')).not.toBeNull();
  });

  it('honours the disabled input', () => {
    const { f, btn } = setup();
    f.componentInstance.disabled.set(true);
    f.detectChanges();
    expect(btn.disabled).toBe(true);
    f.componentInstance.disabled.set(false);
    f.detectChanges();
    expect(btn.disabled).toBe(false);
  });
});
