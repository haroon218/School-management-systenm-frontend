/** Permission sets used by the admissions routes and pages. */
export const ENQUIRY = ['admissions.enquiry.manage'];
export const VIEW = [
  'admissions.application.view',
  'admissions.application.manage',
  'admissions.application.decide',
];
export const MANAGE = ['admissions.application.manage'];
export const DECIDE = ['admissions.application.decide'];
export const SETUP = ['admissions.setup.manage'];
export const ANY = [...ENQUIRY, ...VIEW, ...SETUP];
