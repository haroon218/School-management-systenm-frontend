import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem, type ItemResponse } from '../../../core/http/api.models';
import { demoTeacherDay } from './teacher-day.demo';
import type { TeacherDay } from './teacher-day.models';

interface State {
  data: TeacherDay | null;
  error: string | null;
}

/** The signed-in teacher's day. It is their own, so it doesn't follow the branch switcher. */
export const TeacherDayStore = signalStore(
  withState<State>({ data: null, error: null }),
  withMethods((store, http = inject(HttpClient), auth = inject(AuthService)) => ({
    async load(): Promise<void> {
      patchState(store, { error: null });
      try {
        if (auth.isDemo()) {
          await new Promise((r) => setTimeout(r, 350));
          patchState(store, { data: demoTeacherDay() });
          return;
        }
        const res = await firstValueFrom(
          http.get<ItemResponse<TeacherDay>>(`${environment.apiUrl}/dashboard/teacher`),
        );
        patchState(store, { data: res.data });
      } catch (e) {
        patchState(store, { error: toProblem(e).detail ?? 'Could not load your day' });
      }
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);
