import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiFilterBar } from './filter-bar';

@Component({
  imports: [UiFilterBar],
  template: `<ui-filter-bar [(search)]="q" [activeCount]="2" (clear)="cleared = true" />`,
})
class Host {
  q = signal('');
  cleared = false;
}

describe('UiFilterBar', () => {
  afterEach(() => vi.useRealTimers());

  it('debounces search and clears everything', () => {
    vi.useFakeTimers();
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'ali ';
    input.dispatchEvent(new Event('input'));
    expect(f.componentInstance.q()).toBe('');
    vi.advanceTimersByTime(300);
    expect(f.componentInstance.q()).toBe('ali');
    f.detectChanges();
    const clear = Array.from(
      f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.includes('Clear'))!;
    expect(clear.textContent).toContain('(2)');
    clear.click();
    expect(f.componentInstance.q()).toBe('');
    expect(f.componentInstance.cleared).toBe(true);
  });
});
