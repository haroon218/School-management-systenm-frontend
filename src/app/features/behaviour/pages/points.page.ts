import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AwardDrawer, type AwardFormData } from '../components/award.drawer';
import { BehaviourNav } from '../components/behaviour-nav';
import { BehaviourApi } from '../data-access/behaviour.api';
import {
  bError,
  signed,
  type BoardRow,
  type ClassOption,
  type PointsEntry,
} from '../data-access/behaviour.models';
import { AWARD } from '../data-access/behaviour.perms';

/** `/behaviour/points` — merits and demerits for a class, and giving points to a group. */
@Component({
  selector: 'app-points-page',
  imports: [
    BehaviourNav,
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Behaviour points"
      description="Merits and demerits for a class. Give points to one student or the whole group."
      [breadcrumbs]="[{ label: 'Behaviour', link: '/behaviour' }, { label: 'Points' }]"
    >
      <button
        uiButton
        icon="award"
        *hasPermission="awardPerm"
        [disabled]="!board()?.length"
        (click)="award()"
      >
        Give points
      </button>
    </ui-page-header>
    <app-behaviour-nav />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="sr-only" for="pt-class">Class</label>
      <select
        uiSelect
        id="pt-class"
        class="w-44"
        [ngModel]="classId()"
        (ngModelChange)="classId.set($event)"
      >
        @for (c of classes(); track c.id) {
          <option [value]="c.id">{{ c.name }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load points" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (classes() !== null && !classes()!.length) {
      <ui-card>
        <ui-empty-state icon="school" title="No classes" description="Set up classes first." />
      </ui-card>
    } @else if (board() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!board()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No students"
          description="Nobody is enrolled in this class yet."
        />
      </ui-card>
    } @else {
      <div class="grid gap-4 lg:grid-cols-5">
        <ui-card flush class="lg:col-span-3">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs text-fg-muted">
                  <th class="px-4 py-2.5 font-medium">Student</th>
                  <th class="px-4 py-2.5 text-right font-medium">Merits</th>
                  <th class="px-4 py-2.5 text-right font-medium">Demerits</th>
                  <th class="px-4 py-2.5 text-right font-medium">Net</th>
                  <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (r of board(); track r.student_id) {
                  <tr [attr.data-testid]="'board-' + r.name">
                    <td class="px-4 py-3">
                      <div class="font-medium text-fg">{{ r.name }}</div>
                      <div class="text-xs text-fg-muted tabular-nums">
                        {{ r.admission_no }} · {{ r.class_name }} {{ r.section_name }}
                      </div>
                    </td>
                    <td class="px-4 py-3 text-right text-success tabular-nums">{{ r.merits }}</td>
                    <td class="px-4 py-3 text-right text-danger tabular-nums">{{ r.demerits }}</td>
                    <td class="px-4 py-3 text-right font-semibold tabular-nums">
                      {{ sign(r.net) }}
                    </td>
                    <td class="px-4 py-3 text-right">
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="plus"
                        *hasPermission="awardPerm"
                        [attr.aria-label]="'Give points to ' + r.name"
                        (click)="award([r.student_id])"
                      ></button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </ui-card>

        <ui-card class="lg:col-span-2">
          <h2 class="mb-3 text-sm font-semibold text-fg">Latest points</h2>
          @if (log() === null) {
            <ui-skeleton class="h-32" />
          } @else if (!log()!.length) {
            <p class="text-sm text-fg-muted">No points given yet.</p>
          } @else {
            <ul class="divide-y divide-border text-sm">
              @for (p of recent(); track p.id) {
                <li class="flex items-start gap-3 py-2" [attr.data-testid]="'log-' + p.reason">
                  <span
                    class="w-9 shrink-0 text-right font-semibold tabular-nums"
                    [class.text-success]="p.points > 0"
                    [class.text-danger]="p.points < 0"
                    >{{ sign(p.points) }}</span
                  >
                  <div class="min-w-0 flex-1">
                    <div class="font-medium text-fg">{{ p.student_name }}</div>
                    <div class="text-fg-muted">{{ p.reason }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ p.awarded_on | date: 'd MMM' }}
                      @if (p.awarded_by_name) {
                        · {{ p.awarded_by_name }}
                      }
                    </div>
                  </div>
                  @if (p.can_remove) {
                    <button
                      uiButton
                      variant="ghost"
                      size="sm"
                      icon="trash"
                      [attr.aria-label]="'Take back points from ' + p.student_name"
                      (click)="remove(p)"
                    ></button>
                  }
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    }
  `,
})
export class PointsPage {
  private readonly api = inject(BehaviourApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly awardPerm = AWARD;
  protected readonly classes = signal<ClassOption[] | null>(null);
  protected readonly classId = signal('');
  protected readonly board = signal<BoardRow[] | null>(null);
  protected readonly log = signal<PointsEntry[] | null>(null);
  protected readonly recent = computed(() => (this.log() ?? []).slice(0, 15));
  protected readonly error = signal<string | null>(null);
  protected readonly sign = signed;

  constructor() {
    void this.loadClasses();
    effect(() => {
      if (this.classId()) untracked(() => void this.load());
    });
  }

  private async loadClasses(): Promise<void> {
    try {
      const list = (await firstValueFrom(this.api.classes())) ?? [];
      this.classes.set(list);
      if (list.length) this.classId.set(list[0].id);
    } catch (e) {
      this.error.set(bError(e));
    }
  }

  async load(): Promise<void> {
    if (!this.classId()) return void this.loadClasses();
    this.error.set(null);
    this.board.set(null);
    this.log.set(null);
    try {
      const [board, log] = await Promise.all([
        firstValueFrom(this.api.board(this.classId())),
        firstValueFrom(this.api.points(this.classId())),
      ]);
      this.board.set(board);
      this.log.set(log);
    } catch (e) {
      this.error.set(bError(e));
    }
  }

  protected award(selected?: string[]): void {
    const cls = this.classes()?.find((c) => c.id === this.classId());
    this.drawer
      .open<{ students: number; points: number }, AwardFormData>(AwardDrawer, {
        className: cls?.name ?? '',
        students: this.board() ?? [],
        selected,
        save: (input) => firstValueFrom(this.api.award(input)),
      })
      .closed.subscribe((res) => {
        if (!res) return;
        this.toast.success(
          `${signed(res.points)} given`,
          res.students === 1 ? '1 student' : `${res.students} students`,
        );
        void this.load();
      });
  }

  protected async remove(p: PointsEntry): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Take back ${signed(p.points)} from ${p.student_name}?`,
      message: p.reason,
      confirmText: 'Take back',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removePoints(p.id));
      this.toast.success('Points taken back');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t take them back', bError(e));
    }
  }
}
