import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSwitch,
} from '../../../shared/ui';
import {
  BLOCK,
  type CardBlock,
  type Layout,
  LAYOUT_ERRORS,
  layoutErrors,
  type LayoutInput,
  moveBlock,
  SECTION_BLOCKS,
  sectionsOf,
  toggleBlock,
  toLayoutInput,
} from '../data-access/cards.models';
import { sampleCard } from '../data-access/cards.sample';
import type { IdName } from '../data-access/rules.models';
import { ReportCardView } from './report-card.view';

export interface LayoutDrawerData {
  layout: Layout | null;
  layouts: Layout[];
  levels: IdName[];
  save: (input: LayoutInput) => Promise<unknown>;
}

/** Create or edit a report card layout: which blocks print, in what order, for which class levels (E7). */
@Component({
  selector: 'app-layout-drawer',
  imports: [
    FormsModule,
    ReportCardView,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.layout ? 'Edit ' + data.layout.name : 'New report card layout'"
      description="Applies to report cards printed or opened from now on, including published ones."
    >
      @if (serverError(); as msg) {
        <p
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ msg }}
        </p>
      }
      <form class="flex flex-col gap-6" novalidate (submit)="$event.preventDefault(); submit()">
        <fieldset class="flex flex-col gap-4">
          <legend class="mb-2 text-sm font-semibold text-fg">Applies to</legend>
          <ui-form-field label="Name" for="ly-name" required [error]="err('name')">
            <input
              uiInput
              id="ly-name"
              name="name"
              maxlength="60"
              placeholder="e.g. Junior school"
              [ngModel]="f().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </ui-form-field>
          <ui-switch
            name="default"
            [ngModel]="f().is_default"
            (ngModelChange)="patch({ is_default: $event })"
            [disabled]="!!data.layout?.is_default"
            description="Used by every class level that isn't listed under another layout."
          >
            Default layout
          </ui-switch>
          @if (data.levels.length) {
            <div>
              <p class="mb-1.5 text-sm font-medium text-fg">Class levels</p>
              <ul class="grid gap-1.5 sm:grid-cols-2">
                @for (l of data.levels; track l.id) {
                  <li>
                    <label class="flex items-start gap-2 text-sm text-fg">
                      <input
                        type="checkbox"
                        uiCheckbox
                        class="mt-0.5"
                        [checked]="f().class_level_ids.includes(l.id)"
                        (change)="toggleLevel(l.id)"
                      />
                      <span>
                        {{ l.name }}
                        @if (ownerOf(l.id); as other) {
                          <span class="block text-xs text-fg-muted">
                            {{ f().class_level_ids.includes(l.id) ? 'Moves from' : 'Uses' }}
                            {{ other }}
                          </span>
                        }
                      </span>
                    </label>
                  </li>
                }
              </ul>
            </div>
          }
        </fieldset>

        <fieldset class="flex flex-col gap-3 border-t border-border pt-5">
          <legend class="mb-1 text-sm font-semibold text-fg">What the card prints</legend>
          <p class="text-sm text-fg-muted">
            The school header and the student's details always print. Tick the blocks you want and
            put them in order.
          </p>
          @if (err('blocks'); as e) {
            <p role="alert" class="text-sm text-danger">{{ e }}</p>
          }
          <ol class="divide-y divide-border rounded-md border border-border" aria-label="Blocks">
            @for (b of rows(); track b; let i = $index) {
              @let on = f().blocks.includes(b);
              <li class="flex items-start gap-3 px-3 py-2.5" [class.bg-surface-2]="!on">
                <input
                  type="checkbox"
                  uiCheckbox
                  class="mt-0.5"
                  [id]="'blk-' + b"
                  [checked]="on"
                  (change)="toggle(b)"
                />
                <label [for]="'blk-' + b" class="min-w-0 flex-1 text-sm">
                  <span class="font-medium" [class]="on ? 'text-fg' : 'text-fg-muted'">{{
                    block[b].label
                  }}</span>
                  <span class="block text-xs text-fg-muted">{{ block[b].hint }}</span>
                  @if (b === 'summary' && on) {
                    <span class="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                      @for (cell of cells; track cell) {
                        <label class="flex items-center gap-1.5 text-xs text-fg">
                          <input
                            type="checkbox"
                            uiCheckbox
                            [checked]="f().blocks.includes(cell)"
                            (change)="toggle(cell)"
                          />
                          {{ block[cell].label }}
                        </label>
                      }
                    </span>
                  }
                </label>
                @if (on) {
                  <span class="flex shrink-0 gap-0.5">
                    <button
                      uiButton
                      type="button"
                      variant="ghost"
                      size="icon"
                      icon="arrow-up"
                      [disabled]="i === 0"
                      [attr.aria-label]="'Move ' + block[b].label + ' up'"
                      (click)="move(b, -1)"
                    ></button>
                    <button
                      uiButton
                      type="button"
                      variant="ghost"
                      size="icon"
                      icon="arrow-down"
                      [disabled]="i === enabledCount() - 1"
                      [attr.aria-label]="'Move ' + block[b].label + ' down'"
                      (click)="move(b, 1)"
                    ></button>
                  </span>
                }
              </li>
            }
          </ol>
        </fieldset>

        <fieldset class="flex flex-col gap-4 border-t border-border pt-5">
          <legend class="mb-2 text-sm font-semibold text-fg">Wording</legend>
          <ui-form-field
            label="Heading"
            for="ly-heading"
            hint="Printed instead of the exam's name, e.g. Progress report."
            [error]="err('heading')"
          >
            <input
              uiInput
              id="ly-heading"
              name="heading"
              maxlength="80"
              [ngModel]="f().heading"
              (ngModelChange)="patch({ heading: $event })"
            />
          </ui-form-field>
          <ui-form-field label="Footer note" for="ly-footer" [error]="err('footer_note')">
            <textarea
              uiInput
              id="ly-footer"
              name="footer"
              rows="2"
              maxlength="300"
              [ngModel]="f().footer_note"
              (ngModelChange)="patch({ footer_note: $event })"
            ></textarea>
          </ui-form-field>
          @if (f().blocks.includes('signatures')) {
            <div>
              <p class="mb-1.5 text-sm font-medium text-fg">Signature lines</p>
              <div class="grid gap-2 sm:grid-cols-2">
                @for (i of [0, 1, 2, 3]; track i) {
                  <input
                    uiInput
                    maxlength="40"
                    [name]="'sig' + i"
                    [attr.aria-label]="'Signature ' + (i + 1)"
                    [placeholder]="i < 3 ? '' : 'Optional'"
                    [ngModel]="f().signatures[i] ?? ''"
                    (ngModelChange)="setSignature(i, $event)"
                  />
                }
              </div>
              <p class="mt-1 text-xs text-fg-muted">
                “Class teacher” and “Principal” print the person's name under the line.
              </p>
              @if (err('signatures'); as e) {
                <p role="alert" class="mt-1 text-sm text-danger">{{ e }}</p>
              }
            </div>
          }
        </fieldset>

        <section class="border-t border-border pt-5" aria-labelledby="ly-preview">
          <h3 id="ly-preview" class="mb-2 text-sm font-semibold text-fg">Preview</h3>
          <div class="max-h-[28rem] overflow-auto rounded-md border border-border bg-surface-2 p-2">
            <div class="origin-top-left [zoom:0.62]">
              <app-report-card-view [card]="preview()" />
            </div>
          </div>
        </section>

        <div class="flex justify-end gap-2 border-t border-border pt-4">
          <button uiButton type="button" variant="ghost" (click)="ref.close(false)">Cancel</button>
          <button uiButton type="submit" [loading]="saving()">
            {{ data.layout ? 'Save layout' : 'Add layout' }}
          </button>
        </div>
      </form>
    </ui-drawer-shell>
  `,
})
export class LayoutDrawer {
  protected readonly data = inject<LayoutDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly block = BLOCK;
  protected readonly cells: CardBlock[] = ['rank', 'attendance'];
  protected readonly f = signal<LayoutInput>(toLayoutInput(this.data.layout));
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly serverError = signal<string | null>(null);
  private readonly fieldErrors = signal<Record<string, string>>({});
  private readonly errors = computed(() => ({ ...layoutErrors(this.f()), ...this.fieldErrors() }));

  /** Enabled sections in print order, then the rest in the built-in order. */
  protected readonly rows = computed(() => {
    const on = sectionsOf(this.f().blocks);
    return [...on, ...SECTION_BLOCKS.filter((b) => !on.includes(b))];
  });
  protected readonly enabledCount = computed(() => sectionsOf(this.f().blocks).length);

  protected readonly preview = computed(() => {
    const f = this.f();
    return sampleCard({
      id: null,
      name: f.name,
      blocks: f.blocks,
      heading: f.heading.trim(),
      footer_note: f.footer_note.trim(),
      signatures: f.signatures.map((s) => s.trim()).filter(Boolean),
    });
  });

  protected err(k: keyof LayoutInput): string | null {
    return this.tried() ? ((this.errors() as Record<string, string>)[k] ?? null) : null;
  }

  /** The other layout a class level currently belongs to. */
  protected ownerOf(levelId: string): string | null {
    const l = this.data.layouts.find(
      (x) => x.id !== this.data.layout?.id && x.class_level_ids.includes(levelId),
    );
    return l?.name ?? null;
  }

  protected patch(x: Partial<LayoutInput>): void {
    this.serverError.set(null);
    this.fieldErrors.set({});
    this.f.update((f) => ({ ...f, ...x }));
  }

  protected toggle(b: CardBlock): void {
    this.patch({ blocks: toggleBlock(this.f().blocks, b) });
  }

  protected move(b: CardBlock, dir: -1 | 1): void {
    this.patch({ blocks: moveBlock(this.f().blocks, b, dir) });
  }

  protected toggleLevel(id: string): void {
    const cur = this.f().class_level_ids;
    this.patch({ class_level_ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  }

  protected setSignature(i: number, v: string): void {
    const sigs = [...this.f().signatures];
    while (sigs.length <= i) sigs.push('');
    sigs[i] = v;
    this.patch({ signatures: sigs });
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (Object.keys(this.errors()).length) return;
    this.saving.set(true);
    try {
      await this.data.save(this.f());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const fields: Record<string, string> = {};
      for (const fe of p.errors ?? []) fields[fe.field] = fe.message;
      this.fieldErrors.set(fields);
      this.serverError.set(LAYOUT_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
