/** Product modules (backend `internal/core/features`, D084). Core modules are always on. */
export interface ProductModule {
  code: string;
  name: string;
  core?: boolean;
}

export const PRODUCT_MODULES: ProductModule[] = [
  { code: 'M00', name: 'Platform & subscription', core: true },
  { code: 'M01', name: 'Users & roles', core: true },
  { code: 'M02', name: 'School setup', core: true },
  { code: 'M03', name: 'Classes & subjects', core: true },
  { code: 'M04', name: 'Students & guardians', core: true },
  { code: 'M05', name: 'Admissions' },
  { code: 'M06', name: 'Staff & leave' },
  { code: 'M07', name: 'Fees & billing' },
  { code: 'M08', name: 'Attendance' },
  { code: 'M09', name: 'Timetable' },
  { code: 'M10', name: 'Exams & results' },
  { code: 'M11', name: 'Homework & learning' },
  { code: 'M12', name: 'Communication' },
  { code: 'M13', name: 'Payroll' },
  { code: 'M14', name: 'Accounting' },
  { code: 'M15', name: 'Activities & events' },
  { code: 'M16', name: 'Library' },
  { code: 'M17', name: 'Transport' },
  { code: 'M18', name: 'Hostel' },
  { code: 'M19', name: 'Inventory & store' },
  { code: 'M20', name: 'Front office' },
  { code: 'M21', name: 'Health & discipline' },
  { code: 'M22', name: 'Documents & certificates' },
  { code: 'M23', name: 'Dashboards & reports', core: true },
  { code: 'M24', name: 'Files & imports' },
];

/** A plan's feature list ("*" = all) includes module code. */
export const inPlan = (features: string[], code: string) =>
  features.includes('*') || features.includes(code);
