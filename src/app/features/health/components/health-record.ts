import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import {
  isFever,
  outcomeLabel,
  outcomeTone,
  temperature,
  type Health,
  type Vaccination,
} from '../data-access/health.models';
import { AlertBanner } from './alert-banner';

/** A student's health record: profile, vaccinations and recent infirmary visits. Presentational. */
@Component({
  selector: 'app-health-record',
  imports: [AlertBanner, DatePipe, UiBadge, UiButton, UiCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @let h = health();
    <app-alert-banner [allergies]="h.allergies" [conditions]="h.conditions" />

    <div class="grid gap-4 lg:grid-cols-2">
      <ui-card>
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-fg">Medical profile</h2>
          @if (canManage()) {
            <button uiButton variant="outline" size="sm" icon="pencil" (click)="editProfile.emit()">
              Edit
            </button>
          }
        </div>
        <dl class="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-2 text-sm">
          <dt class="text-fg-muted">Blood group</dt>
          <dd>{{ h.student.blood_group || '—' }}</dd>
          <dt class="text-fg-muted">Allergies</dt>
          <dd>{{ h.allergies.join(', ') || 'None recorded' }}</dd>
          <dt class="text-fg-muted">Conditions</dt>
          <dd>{{ h.conditions.join(', ') || 'None recorded' }}</dd>
          <dt class="text-fg-muted">Medication</dt>
          <dd class="whitespace-pre-line">{{ h.medications || '—' }}</dd>
          <dt class="text-fg-muted">Dietary notes</dt>
          <dd>{{ h.dietary_notes || '—' }}</dd>
          <dt class="text-fg-muted">Family doctor</dt>
          <dd>
            {{ h.doctor_name || '—' }}
            @if (h.doctor_phone) {
              <span class="text-fg-muted tabular-nums"> · {{ h.doctor_phone }}</span>
            }
          </dd>
          <dt class="text-fg-muted">In an emergency</dt>
          <dd class="whitespace-pre-line">{{ h.emergency_notes || '—' }}</dd>
        </dl>
        @if (h.updated_at) {
          <p class="mt-3 text-xs text-fg-muted">Updated {{ h.updated_at | date: 'd MMM y' }}</p>
        }
      </ui-card>

      <ui-card>
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-fg">Vaccinations</h2>
          @if (canManage()) {
            <button
              uiButton
              variant="outline"
              size="sm"
              icon="plus"
              (click)="addVaccination.emit()"
            >
              Add
            </button>
          }
        </div>
        @if (!h.vaccinations.length) {
          <p class="text-sm text-fg-muted">No vaccinations recorded.</p>
        } @else {
          <ul class="divide-y divide-border text-sm">
            @for (v of h.vaccinations; track v.id) {
              <li
                class="flex items-center justify-between gap-2 py-2"
                [attr.data-testid]="'vx-' + v.vaccine"
              >
                <div>
                  <span class="font-medium text-fg">{{ v.vaccine }}</span>
                  <span class="text-fg-muted"> · dose {{ v.dose }}</span>
                  @if (v.notes) {
                    <div class="text-xs text-fg-muted">{{ v.notes }}</div>
                  }
                </div>
                <div class="flex items-center gap-1">
                  <span class="text-fg-muted tabular-nums">{{ v.given_on | date: 'd MMM y' }}</span>
                  @if (canManage()) {
                    <button
                      uiButton
                      variant="ghost"
                      size="sm"
                      icon="trash"
                      [attr.aria-label]="'Remove ' + v.vaccine + ' dose ' + v.dose"
                      (click)="removeVaccination.emit(v)"
                    ></button>
                  }
                </div>
              </li>
            }
          </ul>
        }
      </ui-card>
    </div>

    <ui-card flush>
      <div class="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <h2 class="text-sm font-semibold text-fg">{{ visitsTitle() }}</h2>
        @if (canRecord()) {
          <button uiButton variant="outline" size="sm" icon="plus" (click)="recordVisit.emit()">
            Record visit
          </button>
        }
      </div>
      @if (!h.visits.length) {
        <p class="px-4 pb-4 text-sm text-fg-muted">No infirmary visits.</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-y border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">When</th>
                <th class="px-4 py-2.5 font-medium">Complaint</th>
                <th class="px-4 py-2.5 font-medium">Temp.</th>
                <th class="px-4 py-2.5 font-medium">Treatment</th>
                <th class="px-4 py-2.5 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (v of h.visits; track v.id) {
                <tr>
                  <td class="px-4 py-3 whitespace-nowrap tabular-nums">
                    {{ v.visited_at | date: 'd MMM, h:mm a' }}
                  </td>
                  <td class="px-4 py-3">{{ v.complaint }}</td>
                  <td
                    class="px-4 py-3 whitespace-nowrap tabular-nums"
                    [class.text-danger]="fever(v.temperature_dc)"
                  >
                    {{ temp(v.temperature_dc) || '—' }}
                  </td>
                  <td class="px-4 py-3 text-fg-muted">
                    {{ v.treatment || '—' }}
                    @if (v.medication_given) {
                      <div class="text-xs">Medication: {{ v.medication_given }}</div>
                    }
                  </td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="tone(v.outcome)">{{ label(v.outcome) }}</ui-badge>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </ui-card>
  `,
})
export class HealthRecord {
  readonly health = input.required<Health>();
  readonly canManage = input(false);
  readonly canRecord = input(false);
  readonly visitsTitle = input('Infirmary visits');
  readonly editProfile = output<void>();
  readonly addVaccination = output<void>();
  readonly removeVaccination = output<Vaccination>();
  readonly recordVisit = output<void>();
  protected readonly label = outcomeLabel;
  protected readonly tone = outcomeTone;
  protected readonly temp = temperature;
  protected readonly fever = isFever;
}
