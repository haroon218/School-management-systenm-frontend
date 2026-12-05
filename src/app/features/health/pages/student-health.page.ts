import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { HealthRecord } from '../components/health-record';
import { ProfileDrawer, type ProfileFormData } from '../components/profile.drawer';
import { VaccinationDrawer, type VaccinationFormData } from '../components/vaccination.drawer';
import { VisitDrawer, type VisitFormData } from '../components/visit.drawer';
import { HealthApi } from '../data-access/health.api';
import { hError, type Health, type Vaccination, type Visit } from '../data-access/health.models';
import { MANAGE, RECORD } from '../data-access/health.perms';

/** `/health/students/:id` — one student's health record. */
@Component({
  selector: 'app-student-health-page',
  imports: [HealthRecord, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="health()?.student?.name ?? 'Health record'"
      [description]="
        health()
          ? health()!.student.admission_no + ' · ' + health()!.student.class_name
          : 'Medical profile, vaccinations and infirmary visits.'
      "
      [breadcrumbs]="[
        { label: 'Health', link: '/health' },
        { label: health()?.student?.name ?? 'Student' },
      ]"
    />
    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the record" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (health(); as h) {
      <app-health-record
        [health]="h"
        [canManage]="canManage"
        [canRecord]="canRecord"
        (editProfile)="editProfile(h)"
        (addVaccination)="addVaccination(h)"
        (removeVaccination)="removeVaccination($event)"
        (recordVisit)="recordVisit(h)"
      />
    } @else {
      <div class="flex flex-col gap-4">
        <ui-skeleton class="h-48" />
        <ui-skeleton class="h-40" />
      </div>
    }
  `,
})
export class StudentHealthPage {
  readonly id = input.required<string>();
  private readonly api = inject(HealthApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly canManage = this.auth.canAny(MANAGE);
  protected readonly canRecord = this.auth.canAny(RECORD);
  protected readonly health = signal<Health | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.health.set(null);
    try {
      this.health.set(await firstValueFrom(this.api.health(this.id())));
    } catch (e) {
      this.error.set(hError(e));
    }
  }

  protected editProfile(h: Health): void {
    this.drawer
      .open<Health, ProfileFormData>(ProfileDrawer, {
        health: h,
        save: (input) => firstValueFrom(this.api.saveProfile(this.id(), input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.health.set(saved);
        this.toast.success('Medical profile saved', saved.student.name);
      });
  }

  protected addVaccination(h: Health): void {
    this.drawer
      .open<Health, VaccinationFormData>(VaccinationDrawer, {
        name: h.student.name,
        save: (input) => firstValueFrom(this.api.addVaccination(this.id(), input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.health.set(saved);
        this.toast.success('Vaccination added');
      });
  }

  protected async removeVaccination(v: Vaccination): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Remove ${v.vaccine} dose ${v.dose}?`,
      message: 'Use this for entries made by mistake.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteVaccination(v.id));
      this.toast.success('Vaccination removed');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t remove it', hError(e));
    }
  }

  protected recordVisit(h: Health): void {
    this.drawer
      .open<Visit, VisitFormData>(VisitDrawer, {
        student: { id: h.student.id, name: h.student.name },
        save: (input) => firstValueFrom(this.api.recordVisit(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Visit recorded', saved.student_name);
        void this.load();
      });
  }
}
