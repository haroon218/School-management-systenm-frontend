import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiChart } from './chart';

@Component({
  imports: [UiChart],
  template: `<ui-chart [option]="{ series: [] }" />`,
})
class Host {}

describe('UiChart', () => {
  it('does not touch a destroyed view when echarts finishes loading late', async () => {
    const errors: unknown[] = [];
    const onError = (e: PromiseRejectionEvent) => errors.push(e.reason);
    window.addEventListener('unhandledrejection', onError);
    try {
      const f = TestBed.createComponent(Host);
      f.detectChanges();
      await f.whenStable(); // afterNextRender has started the lazy import
      f.destroy(); // leave the page before echarts resolves
      await new Promise((r) => setTimeout(r, 1500));
      expect(errors).toEqual([]);
    } finally {
      window.removeEventListener('unhandledrejection', onError);
    }
  }, 10_000);
});
