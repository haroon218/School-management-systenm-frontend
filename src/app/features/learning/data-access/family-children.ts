import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HomeworkApi } from './homework.api';
import type { Child } from './homework.models';

/** The signed-in guardian's children and the one picked, shared by the family learning pages. */
@Injectable({ providedIn: 'root' })
export class FamilyChildren {
  private readonly api = inject(HomeworkApi);
  readonly children = signal<Child[] | null>(null);
  readonly selected = signal('');
  readonly error = signal<string | null>(null);

  /** Loads the children once (or again after an error); resolves to the picked child, if any. */
  async ensure(): Promise<string> {
    if (this.children() && !this.error()) return this.selected();
    this.error.set(null);
    this.children.set(null);
    try {
      const cs = await firstValueFrom(this.api.children());
      this.children.set(cs);
      if (!cs.some((c) => c.student_id === this.selected()))
        this.selected.set(cs[0]?.student_id ?? '');
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
    return this.selected();
  }
}
