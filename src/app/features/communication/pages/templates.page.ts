import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  type IconName,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { CommsNav } from '../components/comms-nav';
import { TemplateDrawer, type TemplateDrawerData } from '../components/template.drawer';
import { CommsApi } from '../data-access/comms.api';
import {
  CHANNEL_LABEL,
  COMMS_ERRORS,
  type Channel,
  type EventDef,
  renderTemplate,
  SAMPLE_VARS,
  type Template,
  type TemplateList,
} from '../data-access/comms.models';

const CHANNEL_ICON: Record<Channel, IconName> = { in_app: 'bell', email: 'mail', sms: 'phone' };

/** `/communication/templates` — the messages each event sends, per channel. */
@Component({
  selector: 'app-templates-page',
  imports: [CommsNav, UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Message templates"
      description="What the school sends for each event. Variables like {{
        example
      }} are filled in for each person."
      [breadcrumbs]="[{ label: 'Communication', link: '/communication' }, { label: 'Templates' }]"
    />
    <app-comms-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load templates" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!list()) {
      <div class="flex flex-col gap-5">
        @for (i of [1, 2, 3]; track i) {
          <ui-card><ui-skeleton class="h-40 w-full" /></ui-card>
        }
      </div>
    } @else {
      @if (!list()!.sms_enabled) {
        <p
          class="mb-4 flex items-center gap-2 rounded-md bg-info-soft px-3 py-2.5 text-sm text-info"
        >
          <ui-icon name="info" [size]="16" /> SMS isn't set up for this school, so SMS templates
          aren't sent.
        </p>
      }
      <div class="flex flex-col gap-5">
        @for (ev of list()!.events; track ev.key) {
          <ui-card flush>
            <div class="border-b border-border px-4 py-3 sm:px-5">
              <h2 class="text-sm font-semibold text-fg">{{ ev.name }}</h2>
              <p class="text-xs text-fg-muted">{{ ev.description }}</p>
            </div>
            <ul class="divide-y divide-border">
              @for (t of templatesOf(ev); track t.channel) {
                <li class="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                  <div class="flex w-28 shrink-0 items-center gap-2 pt-0.5 text-sm text-fg">
                    <ui-icon [name]="icon[t.channel]" [size]="16" class="text-fg-subtle" />
                    {{ label[t.channel] }}
                  </div>
                  <div class="min-w-0 flex-1 basis-60">
                    @if (t.channel !== 'sms') {
                      <p class="truncate text-sm font-medium text-fg">{{ sample(t.subject) }}</p>
                    }
                    <p class="line-clamp-2 text-sm text-fg-muted">
                      {{ sample(t.body) }}
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    @if (!t.is_active) {
                      <ui-badge tone="neutral">Off</ui-badge>
                    } @else if (!t.is_default) {
                      <ui-badge tone="primary">Customised</ui-badge>
                    }
                    @if (!t.is_default) {
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="rotate-ccw"
                        [attr.aria-label]="
                          'Reset ' + ev.name + ' ' + label[t.channel] + ' to default'
                        "
                        (click)="reset(ev, t)"
                      >
                        Reset
                      </button>
                    }
                    <button
                      uiButton
                      variant="outline"
                      size="sm"
                      icon="pencil"
                      [attr.aria-label]="'Edit ' + ev.name + ' ' + label[t.channel]"
                      (click)="edit(ev, t)"
                    >
                      Edit
                    </button>
                  </div>
                </li>
              }
            </ul>
          </ui-card>
        }
      </div>
    }
  `,
})
export class TemplatesPage {
  private readonly api = inject(CommsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly example = '{{student.name}}';
  protected readonly label = CHANNEL_LABEL;
  protected readonly icon = CHANNEL_ICON;
  protected readonly list = signal<TemplateList | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.list.set(null);
    try {
      this.list.set(await firstValueFrom(this.api.templates()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected templatesOf(ev: EventDef): Template[] {
    const order: Channel[] = ['in_app', 'email', 'sms'];
    return this.list()!
      .templates.filter((t) => t.event_key === ev.key)
      .sort((a, b) => order.indexOf(a.channel) - order.indexOf(b.channel));
  }

  /** One-line preview with sample values. */
  protected sample(text: string): string {
    return renderTemplate(text, SAMPLE_VARS).replace(/\s+/g, ' ').trim();
  }

  protected edit(ev: EventDef, t: Template): void {
    this.drawer
      .open<boolean, TemplateDrawerData, TemplateDrawer>(
        TemplateDrawer,
        {
          event: ev,
          template: t,
          save: async (input) => this.list.set(await firstValueFrom(this.api.saveTemplate(input))),
        },
        '34rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success('Template saved'));
  }

  protected async reset(ev: EventDef, t: Template): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Reset to the default message?',
      message: `Your ${ev.name.toLowerCase()} ${CHANNEL_LABEL[t.channel].toLowerCase()} message is replaced by the built-in one.`,
      confirmText: 'Reset',
    });
    if (!ok) return;
    try {
      this.list.set(await firstValueFrom(this.api.resetTemplate(t.event_key, t.channel)));
      this.toast.success('Template reset');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't reset", COMMS_ERRORS[p.code] ?? p.detail);
    }
  }
}
