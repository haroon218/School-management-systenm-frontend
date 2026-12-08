/** Permission sets used by the exams routes and pages. */
export const VIEW = ['exams.exam.view', 'exams.exam.manage'];
export const MANAGE = ['exams.exam.manage'];
export const SETUP = ['exams.setup.manage'];
export const SETUP_VIEW = [...VIEW, ...SETUP];
export const MARKS = ['exams.marks.enter', 'exams.marks.approve', 'exams.exam.manage'];
export const ENTER = ['exams.marks.enter', 'exams.marks.approve'];
export const APPROVE = ['exams.marks.approve'];
export const RESULTS = ['exams.results.view', 'exams.results.manage'];
export const MANAGE_RESULTS = ['exams.results.manage'];
export const REMARK = ['exams.results.remark', 'exams.results.manage'];
export const QUESTIONS = ['exams.questions.manage'];
