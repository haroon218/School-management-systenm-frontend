import { Injectable, computed, signal } from '@angular/core';
import { storage } from '../../shared/utils/storage';
import type { AcademicYearSummary, BranchSummary, TenantSummary } from './auth.models';

/**
 * The current school / branch / academic-year context. Almost every screen is scoped by
 * branch + academic year, so feature stores read `branchId()` / `academicYearId()` from here.
 */
@Injectable({ providedIn: 'root' })
export class TenantContext {
  readonly tenant = signal<TenantSummary | null>(null);
  readonly branches = signal<BranchSummary[]>([]);
  readonly academicYears = signal<AcademicYearSummary[]>([]);

  private readonly selectedBranchId = signal<string | null>(storage.get('branch'));
  private readonly selectedYearId = signal<string | null>(storage.get('year'));

  readonly currency = computed(() => this.tenant()?.currency ?? 'PKR');
  readonly locale = computed(() => this.tenant()?.locale ?? 'en-PK');

  readonly branch = computed(() => {
    const list = this.branches();
    return (
      list.find((b) => b.id === this.selectedBranchId()) ??
      list.find((b) => b.is_main) ??
      list[0] ??
      null
    );
  });
  readonly branchId = computed(() => this.branch()?.id ?? null);

  readonly yearsForBranch = computed(() =>
    this.academicYears().filter((y) => y.branch_id === this.branchId()),
  );
  readonly academicYear = computed(() => {
    const list = this.yearsForBranch();
    return (
      list.find((y) => y.id === this.selectedYearId()) ??
      list.find((y) => y.status === 'active') ??
      list[0] ??
      null
    );
  });
  readonly academicYearId = computed(() => this.academicYear()?.id ?? null);

  selectBranch(id: string): void {
    this.selectedBranchId.set(id);
    this.selectedYearId.set(null);
    storage.set('branch', id);
    storage.set('year', null);
  }

  selectAcademicYear(id: string): void {
    this.selectedYearId.set(id);
    storage.set('year', id);
  }

  reset(): void {
    this.tenant.set(null);
    this.branches.set([]);
    this.academicYears.set([]);
  }
}
