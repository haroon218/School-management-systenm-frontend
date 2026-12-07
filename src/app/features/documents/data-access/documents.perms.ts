/** Permission sets used by the documents routes and pages. */
export const DESIGN = ['documents.template.manage'];
export const ISSUE = ['documents.certificate.issue'];
export const REVOKE = ['documents.certificate.revoke'];
export const VIEW = ['documents.certificate.view', ...ISSUE, ...REVOKE];
export const ANY = [...DESIGN, ...VIEW];
