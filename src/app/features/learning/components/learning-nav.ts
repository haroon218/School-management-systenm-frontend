import { ChangeDetectionStrategy, Component, booleanAttribute, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { CONTENT_VIEW, HW_VIEW, PLAN_VIEW } from '../data-access/homework.perms';

/** Sub-navigation of the learning pages: staff, or the family portal. */
@Component({
  selector: 'app-learning-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Learning" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links(); track l.link) {
        <a
          [routerLink]="l.link"
          routerLinkActive="!border-primary-600 !text-fg"
          [routerLinkActiveOptions]="{ exact: l.exact }"
          ariaCurrentWhenActive="page"
          class="border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors hover:text-fg"
          >{{ l.label }}</a
        >
      }
    </nav>
  `,
})
export class LearningNav {
  readonly family = input(false, { transform: booleanAttribute });
  private readonly auth = inject(AuthService);

  protected links() {
    if (this.family())
      return [
        { label: 'Homework', link: '/learning/my', exact: true },
        { label: 'Materials', link: '/learning/my/materials', exact: false },
        { label: 'Quizzes', link: '/learning/my/quizzes', exact: false },
      ];
    return [
      { label: 'Homework', link: '/learning', exact: true, perms: HW_VIEW },
      { label: 'Materials', link: '/learning/materials', exact: false, perms: CONTENT_VIEW },
      { label: 'Quizzes', link: '/learning/quizzes', exact: false, perms: CONTENT_VIEW },
      { label: 'Lesson plans', link: '/learning/plans', exact: false, perms: PLAN_VIEW },
      { label: 'Syllabus', link: '/learning/syllabus', exact: false, perms: PLAN_VIEW },
    ].filter((l) => this.auth.canAny(l.perms));
  }
}
