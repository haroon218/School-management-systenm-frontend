import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  foError,
  type GatePass,
  type GatePassInput,
  type PickupCard,
} from '../data-access/front-office.models';
import { OVERRIDE } from '../data-access/front-office.perms';

export interface GatePassFormData {
  save: (input: GatePassInput) => Promise<GatePass>;
}

/** `'other'` = someone not on the list. */
type Collector = string | 'other';

/**
 * Let a student leave early (D063): pick who collects them from the pick-up list; anyone else needs the
 * override permission and a reason.
 */
@Component({
  selector: 'app-gate-pass-drawer',
  imports: [
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Issue a gate pass" description="A student leaving before the day ends.">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Student" for="gp-student" required>
          <ui-combobox
            id="gp-student"
            name="student"
            remote
            placeholder="Name or admission no."
            emptyText="Type at least 2 characters"
            [ngModel]="studentId()"
            (ngModelChange)="pick($event)"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>

        @if (cardError(); as err) {
          <p class="text-sm text-danger">{{ err }}</p>
        } @else if (studentId() && !card()) {
          <ui-skeleton class="h-24" />
        } @else if (card(); as c) {
          @if (c.open_pass; as open) {
            <div
              role="status"
              class="flex gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-sm text-warning"
            >
              <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0" />
              Already out on {{ open.pass_no }} since {{ open.out_at | date: 'h:mm a' }}. Mark them
              back first.
            </div>
          } @else {
            <fieldset class="flex flex-col gap-2">
              <legend class="mb-1 text-sm font-medium text-fg">Collected by</legend>
              @for (p of c.pickups; track p.guardian_id) {
                <label
                  class="flex cursor-pointer items-start gap-3 rounded-md border border-border px-3 py-2.5 has-[:checked]:border-primary-600"
                  [attr.data-testid]="'pickup-' + p.name"
                >
                  <input
                    type="radio"
                    name="collector"
                    class="mt-1"
                    [value]="p.guardian_id"
                    [ngModel]="collector()"
                    (ngModelChange)="collector.set($event)"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="flex flex-wrap items-center gap-2">
                      <span class="font-medium text-fg">{{ p.name }}</span>
                      <span class="text-xs text-fg-muted">{{ p.relationship }}</span>
                      @if (!p.can_pickup) {
                        <ui-badge tone="danger">Not allowed to collect</ui-badge>
                      }
                    </span>
                    <span class="block text-xs text-fg-muted tabular-nums">
                      {{ p.phone || 'No phone' }}{{ p.national_id ? ' · ID ' + p.national_id : '' }}
                    </span>
                  </span>
                </label>
              } @empty {
                <p class="text-sm text-fg-muted">No guardians on file for this student.</p>
              }
              <label
                class="flex cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2.5 has-[:checked]:border-primary-600"
              >
                <input
                  type="radio"
                  name="collector"
                  value="other"
                  [ngModel]="collector()"
                  (ngModelChange)="collector.set($event)"
                />
                <span class="font-medium text-fg">Someone else</span>
              </label>
            </fieldset>

            @if (collector() === 'other') {
              <div class="grid grid-cols-2 gap-3">
                <ui-form-field label="Their name" for="gp-name" required>
                  <input uiInput id="gp-name" name="pname" maxlength="100" [(ngModel)]="name" />
                </ui-form-field>
                <ui-form-field label="Relation" for="gp-rel" required>
                  <input uiInput id="gp-rel" name="prel" maxlength="50" [(ngModel)]="relation" />
                </ui-form-field>
                <ui-form-field label="Phone" for="gp-phone">
                  <input
                    uiInput
                    id="gp-phone"
                    name="pphone"
                    type="tel"
                    maxlength="30"
                    [(ngModel)]="phone"
                  />
                </ui-form-field>
                <ui-form-field label="ID no." for="gp-idno">
                  <input uiInput id="gp-idno" name="pid" maxlength="50" [(ngModel)]="idNo" />
                </ui-form-field>
              </div>
            }
            @if (needsOverride()) {
              @if (canOverride) {
                <ui-form-field
                  label="Why may they collect the student?"
                  for="gp-override"
                  required
                  hint="Not on the pick-up list: this pass is recorded as an override."
                >
                  <textarea
                    uiInput
                    id="gp-override"
                    name="override"
                    rows="2"
                    maxlength="500"
                    [(ngModel)]="override"
                  ></textarea>
                </ui-form-field>
              } @else {
                <div
                  role="status"
                  class="flex gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-sm text-warning"
                >
                  <ui-icon name="shield" [size]="16" class="mt-0.5 shrink-0" />
                  Not on the pick-up list. Ask the principal or an admin to issue this pass.
                </div>
              }
            }
            <ui-form-field label="Reason for leaving" for="gp-reason" required>
              <input
                uiInput
                id="gp-reason"
                name="reason"
                maxlength="500"
                placeholder="e.g. Doctor’s appointment"
                [(ngModel)]="reason"
              />
            </ui-form-field>
          }
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [disabled]="!ready()" [loading]="saving()" (click)="save()">
          Issue pass
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class GatePassDrawer {
  protected readonly data = inject<GatePassFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<GatePass>>(DialogRef);
  private readonly api = inject(FrontOfficeApi);
  protected readonly canOverride = inject(AuthService).can(OVERRIDE);
  protected readonly studentId = signal<string | null>(null);
  protected readonly card = signal<PickupCard | null>(null);
  protected readonly cardError = signal<string | null>(null);
  protected readonly collector = signal<Collector | null>(null);
  protected name = '';
  protected relation = '';
  protected phone = '';
  protected idNo = '';
  protected override = '';
  protected reason = '';
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  /** Someone off the list (or a guardian barred from collecting) is an override. */
  protected readonly needsOverride = computed(() => {
    const c = this.collector();
    if (!c) return false;
    if (c === 'other') return true;
    return !this.card()?.pickups.find((p) => p.guardian_id === c)?.can_pickup;
  });

  protected readonly ready = computed(
    () =>
      !!this.card() &&
      !this.card()!.open_pass &&
      !!this.collector() &&
      (!this.needsOverride() || this.canOverride),
  );

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return this.found.set([]);
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findStudents(q.trim()));
      if (mine === this.seq)
        this.found.set(
          list.map((s) => ({
            value: s.id,
            label: s.name,
            hint: [s.code, s.detail].filter(Boolean).join(' · '),
          })),
        );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async pick(id: string | null): Promise<void> {
    this.studentId.set(id);
    this.card.set(null);
    this.cardError.set(null);
    this.collector.set(null);
    if (!id) return;
    try {
      const card = await firstValueFrom(this.api.pickups(id));
      if (this.studentId() !== id) return;
      this.card.set(card);
      const allowed = card.pickups.filter((p) => p.can_pickup);
      if (allowed.length === 1) this.collector.set(allowed[0].guardian_id);
    } catch (e) {
      if (this.studentId() === id)
        this.cardError.set(foError(e, 'Couldn’t load the pick-up list.'));
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const c = this.collector();
    if (!this.ready() || !c) return;
    const other = c === 'other';
    if (other && (!this.name.trim() || !this.relation.trim()))
      return this.error.set('Enter who is taking the student and how they’re related.');
    if (this.needsOverride() && !this.override.trim())
      return this.error.set('Say why they may collect the student.');
    if (!this.reason.trim()) return this.error.set('Enter why the student is leaving early.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (s: string) => (other ? s.trim() || null : null);
    try {
      this.ref.close(
        await this.data.save({
          student_id: this.studentId()!,
          guardian_id: other ? null : c,
          picked_by_name: opt(this.name),
          picked_by_relation: opt(this.relation),
          picked_by_phone: opt(this.phone),
          picked_by_id_no: opt(this.idNo),
          reason: this.reason.trim(),
          override_reason: this.needsOverride() ? this.override.trim() : null,
        }),
      );
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t issue the pass.'));
    } finally {
      this.saving.set(false);
    }
  }
}
