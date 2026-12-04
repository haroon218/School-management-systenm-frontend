import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  numberAttribute,
  signal,
} from '@angular/core';
import type { EChartsCoreOption, EChartsType } from 'echarts/core';
import { ThemeService } from '../../../core/theme/theme.service';

/**
 * Lazy-loaded ECharts wrapper. echarts is code-split (dynamic import) so it never lands in the initial bundle.
 * Pass a plain option object; theme colours are applied automatically from design tokens.
 *   <ui-chart [option]="collectionTrend()" [height]="280" />
 */
@Component({
  selector: 'ui-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full', '[style.height.px]': 'height()' },
  template: '',
})
export class UiChart {
  readonly option = input.required<EChartsCoreOption>();
  readonly height = input(260, { transform: numberAttribute });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly theme = inject(ThemeService);
  private readonly chart = signal<EChartsType | null>(null);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    let destroyed = false;
    this.destroyRef.onDestroy(() => (destroyed = true));
    afterNextRender(async () => {
      const echarts = await loadEcharts();
      // The page may have been left while echarts was loading.
      if (destroyed) return;
      const instance = echarts.init(this.el.nativeElement, undefined, { renderer: 'svg' });
      this.chart.set(instance);
      const ro = new ResizeObserver(() => instance.resize());
      ro.observe(this.el.nativeElement);
      this.destroyRef.onDestroy(() => {
        ro.disconnect();
        instance.dispose();
      });
    });

    effect(() => {
      const chart = this.chart();
      if (!chart) return;
      this.theme.isDark(); // re-render on theme change
      chart.setOption(withTokens(this.option()), { notMerge: true });
    });
  }
}

/** Read a CSS custom property from :root (design tokens). */
const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function withTokens(option: EChartsCoreOption): EChartsCoreOption {
  const fg = token('--fg-muted');
  const grid = token('--border');
  const o = option as Record<string, object | undefined>;
  const themed: Record<string, unknown> = {
    color: [
      token('--primary-500'),
      token('--fg-subtle'),
      token('--success'),
      token('--warning'),
      token('--danger'),
    ],
    textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: fg },
    grid: { left: 8, right: 8, top: 32, bottom: 8, containLabel: true },
    ...option,
    tooltip: {
      trigger: 'axis',
      backgroundColor: token('--surface'),
      borderColor: grid,
      textStyle: { color: token('--fg'), fontSize: 12 },
      ...o['tooltip'],
    },
  };
  if (o['legend']) themed['legend'] = { textStyle: { color: fg }, ...o['legend'] };
  // Only style axes on cartesian charts; adding axes to a pie would draw stray lines.
  if (o['xAxis']) {
    themed['xAxis'] = {
      axisLine: { lineStyle: { color: grid } },
      axisTick: { show: false },
      axisLabel: { color: fg },
      ...o['xAxis'],
    };
    themed['yAxis'] = {
      splitLine: { lineStyle: { color: grid, type: 'dashed' } },
      axisLabel: { color: fg },
      ...o['yAxis'],
    };
  }
  return themed as EChartsCoreOption;
}

let echartsPromise: Promise<typeof import('echarts/core')> | null = null;

/** Registers only the chart types we use (keeps the lazy chunk small). */
function loadEcharts() {
  echartsPromise ??= Promise.all([
    import('echarts/core'),
    import('echarts/charts'),
    import('echarts/components'),
    import('echarts/renderers'),
  ]).then(([core, charts, components, renderers]) => {
    core.use([
      charts.BarChart,
      charts.LineChart,
      charts.PieChart,
      components.GridComponent,
      components.TooltipComponent,
      components.LegendComponent,
      renderers.SVGRenderer,
    ]);
    return core;
  });
  return echartsPromise;
}
