/** Permission sets used by the payroll routes and pages. */
export const SALARY_VIEW = ['payroll.salary.view', 'payroll.salary.manage'];
export const SALARY_MANAGE = ['payroll.salary.manage'];
export const SETUP = ['payroll.setup.manage'];
export const ANY_PAYROLL = ['payroll.setup.manage', 'payroll.salary.view', 'payroll.salary.manage'];
export const RUN_VIEW = ['payroll.run.view', 'payroll.run.manage', 'payroll.run.approve'];
export const RUN_MANAGE = ['payroll.run.manage'];
export const RUN_APPROVE = ['payroll.run.approve'];
export const OWN = ['payroll.payslip.own'];
export const LOAN_VIEW = ['payroll.loan.manage', 'payroll.salary.view', 'payroll.salary.manage'];
export const LOAN_MANAGE = ['payroll.loan.manage'];
export const CLAIM_OWN = ['payroll.claim.own'];
export const CLAIM_MANAGE = ['payroll.claim.manage'];
export const CLAIM_APPROVE = ['payroll.claim.approve'];
export const CLAIM_VIEW = ['payroll.claim.manage', 'payroll.claim.approve'];
