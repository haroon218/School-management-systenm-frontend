import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { Orientation, PageSize } from '../data-access/documents.models';

const PX_PER_MM = 96 / 25.4;
const MM: Record<PageSize, [number, number]> = {
  A4: [210, 297],
  A5: [148, 210],
  Letter: [215.9, 279.4],
};

/**
 * A certificate page shown at the width of its container. The HTML comes from our API (templates are
 * plain text, every value is escaped server-side) and runs in a script-less sandboxed iframe.
 */
@Component({
  selector: 'app-cert-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="relative overflow-hidden rounded-md border border-border bg-surface shadow-sm"
      [style.height.px]="dims()[1] * scale()"
    >
      <iframe
        sandbox=""
        [title]="label()"
        [srcdoc]="safe()"
        class="absolute top-0 left-0 origin-top-left border-0 bg-surface"
        [style.width.px]="dims()[0]"
        [style.height.px]="dims()[1]"
        [style.transform]="'scale(' + scale() + ')'"
      ></iframe>
    </div>
  `,
})
export class CertFrame {
  readonly html = input.required<string>();
  readonly pageSize = input<PageSize>('A4');
  readonly orientation = input<Orientation>('portrait');
  readonly label = input('Certificate preview');
  private readonly sanitizer = inject(DomSanitizer);
  private readonly width = signal(600);

  protected readonly safe = computed(() => this.sanitizer.bypassSecurityTrustHtml(this.html()));
  protected readonly dims = computed(() => {
    const [w, h] = MM[this.pageSize()] ?? MM.A4;
    const px: [number, number] = [w * PX_PER_MM, h * PX_PER_MM];
    return this.orientation() === 'landscape' ? ([px[1], px[0]] as [number, number]) : px;
  });
  protected readonly scale = computed(() => Math.min(1, this.width() / this.dims()[0]));

  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(([e]) => this.width.set(e.contentRect.width || 600));
      ro.observe(el);
      inject(DestroyRef).onDestroy(() => ro.disconnect());
    }
  }
}
