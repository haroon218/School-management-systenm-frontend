import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListResponse } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { AcademicsDemoBackend } from './academics.demo';
import type {
  Assignment,
  ClassInput,
  ClassLevel,
  CloneResult,
  Curriculum,
  CurriculumInput,
  RoomOption,
  SchoolClass,
  Section,
  SectionInput,
  Subject,
  SubjectInput,
  Teacher,
} from './academics.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);
type Params = Record<string, string | number | boolean | undefined>;

/** Classes, sections, subjects, curriculum and teacher assignments (M03), plus the lookups they need. */
@Injectable({ providedIn: 'root' })
export class AcademicsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: AcademicsDemoBackend;

  private demo<T>(fn: (d: AcademicsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new AcademicsDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private get<T>(path: string, params: Params = {}): Observable<T> {
    return this.http
      .get<ItemResponse<T>>(`${this.api}${path}`, { params: cleanParams(params) })
      .pipe(map((r) => r.data));
  }

  private send<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http
      .request<ItemResponse<T> | null>(method, `${this.api}${path}`, { body, context: silent() })
      .pipe(map((r) => r?.data as T));
  }

  // ── Lookups ─────────────────────────────────────────────────────────────
  levels(): Observable<ClassLevel[]> {
    return this.demo((d) => d.listLevels()) ?? this.get('/class-levels');
  }

  rooms(branchId?: string): Observable<RoomOption[]> {
    return this.demo((d) => d.listRooms(branchId)) ?? this.get('/rooms', { branch_id: branchId });
  }

  /** Active teaching staff of a branch (first 100, enough for pickers). */
  teachers(branchId?: string): Observable<Teacher[]> {
    return (
      this.demo((d) => d.listTeachers(branchId)) ??
      this.http
        .get<ListResponse<Teacher>>(`${this.api}/employees`, {
          params: cleanParams({
            branch_id: branchId,
            is_teaching: true,
            status: 'active',
            limit: 100,
          }),
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }

  // ── Classes & sections ──────────────────────────────────────────────────
  classes(branchId?: string): Observable<SchoolClass[]> {
    return (
      this.demo((d) => d.listClasses(branchId)) ?? this.get('/classes', { branch_id: branchId })
    );
  }

  saveClass(id: string | null, input: Partial<ClassInput>): Observable<SchoolClass> {
    if (id) {
      // PATCH: "" clears the level; branch can't change.
      const { branch_id: _b, ...patch } = input;
      const body = { ...patch, class_level_id: patch.class_level_id ?? '' };
      return this.demo((d) => d.saveClass(id, patch)) ?? this.send('PATCH', `/classes/${id}`, body);
    }
    return this.demo((d) => d.saveClass(null, input)) ?? this.send('POST', '/classes', input);
  }

  deleteClass(id: string): Observable<void> {
    return this.demo((d) => d.deleteClass(id)) ?? this.send('DELETE', `/classes/${id}`);
  }

  sections(yearId?: string, branchId?: string): Observable<Section[]> {
    return (
      this.demo((d) => d.listSections(yearId, branchId)) ??
      this.get('/sections', { academic_year_id: yearId, branch_id: branchId })
    );
  }

  saveSection(id: string | null, input: Partial<SectionInput>): Observable<Section> {
    if (id) {
      const body = {
        name: input.name,
        capacity: input.capacity ?? undefined,
        room_id: input.room_id ?? '',
      };
      return (
        this.demo((d) => d.saveSection(id, input)) ?? this.send('PATCH', `/sections/${id}`, body)
      );
    }
    return this.demo((d) => d.saveSection(null, input)) ?? this.send('POST', '/sections', input);
  }

  deleteSection(id: string): Observable<void> {
    return this.demo((d) => d.deleteSection(id)) ?? this.send('DELETE', `/sections/${id}`);
  }

  setClassTeacher(sectionId: string, employeeId: string | null): Observable<Section> {
    return (
      this.demo((d) => d.setClassTeacher(sectionId, employeeId)) ??
      this.send('PUT', `/sections/${sectionId}/class-teacher`, { employee_id: employeeId })
    );
  }

  clone(fromYearId: string, toYearId: string): Observable<CloneResult> {
    return (
      this.demo((d) => d.clone(fromYearId, toYearId)) ??
      this.send('POST', '/academics/clone-structure', {
        from_academic_year_id: fromYearId,
        to_academic_year_id: toYearId,
      })
    );
  }

  // ── Subjects ────────────────────────────────────────────────────────────
  subjects(): Observable<Subject[]> {
    return this.demo((d) => d.listSubjects()) ?? this.get('/subjects');
  }

  saveSubject(id: string | null, input: Partial<SubjectInput>): Observable<Subject> {
    return (
      this.demo((d) => d.saveSubject(id, input)) ??
      (id ? this.send('PATCH', `/subjects/${id}`, input) : this.send('POST', '/subjects', input))
    );
  }

  deleteSubject(id: string): Observable<void> {
    return this.demo((d) => d.deleteSubject(id)) ?? this.send('DELETE', `/subjects/${id}`);
  }

  // ── Curriculum ──────────────────────────────────────────────────────────
  curriculum(classId: string, yearId: string): Observable<Curriculum> {
    return (
      this.demo((d) => d.curriculum(classId, yearId)) ??
      this.get(`/classes/${classId}/curriculum`, { academic_year_id: yearId })
    );
  }

  setCurriculum(classId: string, input: CurriculumInput): Observable<Curriculum> {
    return (
      this.demo((d) => d.setCurriculum(classId, input)) ??
      this.send('PUT', `/classes/${classId}/curriculum`, input)
    );
  }

  // ── Teacher assignments ─────────────────────────────────────────────────
  assignments(yearId: string, sectionId?: string): Observable<Assignment[]> {
    return (
      this.demo((d) => d.listAssignments(yearId, sectionId)) ??
      this.get('/teacher-assignments', { academic_year_id: yearId, section_id: sectionId })
    );
  }

  assign(
    sectionId: string,
    subjectId: string,
    employeeId: string,
    role: Assignment['role'] = 'primary',
  ): Observable<Assignment> {
    return (
      this.demo((d) => d.assign(sectionId, subjectId, employeeId, role)) ??
      this.send('POST', '/teacher-assignments', {
        section_id: sectionId,
        subject_id: subjectId,
        employee_id: employeeId,
        role,
      })
    );
  }

  unassign(id: string): Observable<void> {
    return this.demo((d) => d.unassign(id)) ?? this.send('DELETE', `/teacher-assignments/${id}`);
  }
}
