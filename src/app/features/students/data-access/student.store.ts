import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { StudentsApi } from './students.api';
import {
  currentEnrollment,
  type ClassOption,
  type GuardianFields,
  type LinkFlags,
  type PortalStatus,
  type SectionOption,
  type Student,
  type StudentDocument,
  type StudentProfileInput,
} from './students.models';
import type { DocumentType } from '../../../core/files/document-types';

interface State {
  student: Student | null;
  classes: ClassOption[];
  sections: SectionOption[];
  loading: boolean;
  error: string | null;
  notFound: boolean;
  documents: StudentDocument[];
  docsLoading: boolean;
  docsError: string | null;
}

/** /students/:id — the 360° view and its edits. Mutations throw the HTTP error for the caller. */
export const StudentStore = signalStore(
  withState<State>({
    student: null,
    classes: [],
    sections: [],
    loading: false,
    error: null,
    notFound: false,
    documents: [],
    docsLoading: false,
    docsError: null,
  }),
  withComputed((s, ctx = inject(TenantContext)) => ({
    enrollment: computed(() => {
      const st = s.student();
      return st ? currentEnrollment(st, ctx.academicYearId()) : null;
    }),
    primary: computed(() => s.student()?.guardians.find((g) => g.is_primary_contact) ?? null),
  })),
  withMethods((store, api = inject(StudentsApi), ctx = inject(TenantContext)) => ({
    async load(id: string): Promise<void> {
      patchState(store, { loading: true, error: null, notFound: false });
      try {
        const student = await firstValueFrom(api.get(id));
        patchState(store, { student, loading: false });
      } catch (e) {
        const p = toProblem(e);
        patchState(store, {
          loading: false,
          notFound: p.status === 404,
          error: p.detail ?? 'Could not load the student',
        });
      }
    },

    async loadLookups(): Promise<void> {
      const branch = store.student()?.branch_id ?? ctx.branchId() ?? undefined;
      const year = ctx.academicYearId() ?? undefined;
      try {
        const [classes, sections] = await Promise.all([
          firstValueFrom(api.classes(branch)),
          year ? firstValueFrom(api.sections(year, branch)) : Promise.resolve([]),
        ]);
        patchState(store, { classes: [...classes].sort((a, b) => a.sort - b.sort), sections });
      } catch {
        patchState(store, { classes: [], sections: [] });
      }
    },
  })),
  withMethods((store, api = inject(StudentsApi), ctx = inject(TenantContext)) => {
    const id = () => store.student()!.id;
    const set = (student: Student) => patchState(store, { student });
    return {
      async update(patch: Partial<StudentProfileInput>): Promise<void> {
        set(await firstValueFrom(api.update(id(), patch)));
      },

      async archive(): Promise<void> {
        await firstValueFrom(api.archive(id()));
      },

      async placement(sectionId: string, rollNo: string): Promise<void> {
        const e = store.enrollment();
        if (!e) return;
        set(await firstValueFrom(api.placement(e.id, sectionId, rollNo)));
      },

      async enroll(classId: string, sectionId: string, rollNo: string): Promise<void> {
        const req: {
          academic_year_id: string;
          class_id: string;
          section_id?: string;
          roll_no?: string;
        } = {
          academic_year_id: ctx.academicYearId()!,
          class_id: classId,
        };
        if (sectionId) req.section_id = sectionId;
        if (rollNo.trim()) req.roll_no = rollNo.trim();
        set(await firstValueFrom(api.enroll(id(), req)));
      },

      /** Links an existing guardian, or creates one first. */
      async saveGuardian(
        guardian: { id: string } | GuardianFields,
        flags: LinkFlags,
      ): Promise<void> {
        const gid =
          'id' in guardian ? guardian.id : (await firstValueFrom(api.createGuardian(guardian))).id;
        set(await firstValueFrom(api.linkGuardian(id(), gid, flags)));
      },

      async invitePortal(guardianId: string): Promise<PortalStatus> {
        const status = await firstValueFrom(api.invitePortal(guardianId));
        const s = store.student()!;
        set({
          ...s,
          guardians: s.guardians.map((g) =>
            g.guardian_id === guardianId ? { ...g, portal_status: status } : g,
          ),
        });
        return status;
      },
      async loadDocuments(): Promise<void> {
        patchState(store, { docsLoading: true, docsError: null });
        try {
          patchState(store, {
            documents: await firstValueFrom(api.documents(id())),
            docsLoading: false,
          });
        } catch (e) {
          patchState(store, {
            docsLoading: false,
            docsError: toProblem(e).detail ?? 'Could not load documents',
          });
        }
      },

      async addDocument(
        type: DocumentType,
        fileId: string,
        file?: { name: string; size: number; type: string },
      ): Promise<void> {
        const doc = await firstValueFrom(api.addDocument(id(), type, fileId, file));
        patchState(store, { documents: [...store.documents(), doc] });
      },

      async verifyDocument(docId: string): Promise<void> {
        const doc = await firstValueFrom(api.verifyDocument(id(), docId));
        patchState(store, {
          documents: store.documents().map((d) => (d.id === docId ? doc : d)),
        });
      },

      async removeDocument(docId: string): Promise<void> {
        await firstValueFrom(api.removeDocument(id(), docId));
        patchState(store, { documents: store.documents().filter((d) => d.id !== docId) });
      },

      async unlinkGuardian(guardianId: string): Promise<void> {
        await firstValueFrom(api.unlinkGuardian(id(), guardianId));
        const s = store.student()!;
        set({ ...s, guardians: s.guardians.filter((g) => g.guardian_id !== guardianId) });
      },
    };
  }),
);
