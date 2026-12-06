import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Child } from './models';
import { FamilyApi } from '../data/family.api';
import { problemText } from './problem';
import { Storage } from './storage';

const KEY = 'child';

/** The family's children and the one the app is showing (remembered between launches). */
@Injectable({ providedIn: 'root' })
export class Children {
  private readonly api = inject(FamilyApi);
  private readonly storage = inject(Storage);
  readonly list = signal<Child[] | null>(null);
  readonly error = signal<string | null>(null);
  private readonly selectedId = signal<string | null>(null);
  readonly current = computed(() => {
    const l = this.list() ?? [];
    return l.find((c) => c.student_id === this.selectedId()) ?? l[0] ?? null;
  });

  async load(force = false): Promise<void> {
    if (this.list() && !force) return;
    this.error.set(null);
    try {
      const [kids, saved] = await Promise.all([
        firstValueFrom(this.api.children()),
        this.storage.get(KEY),
      ]);
      this.list.set(kids);
      if (saved && kids.some((k) => k.student_id === saved)) this.selectedId.set(saved);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  select(id: string): void {
    this.selectedId.set(id);
    void this.storage.set(KEY, id);
  }

  reset(): void {
    this.list.set(null);
    this.selectedId.set(null);
  }
}
