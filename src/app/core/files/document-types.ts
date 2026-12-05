/** What a student or applicant document is (backend D045: a closed list shared by Students and Admissions). */
export type DocumentType =
  | 'birth_certificate'
  | 'national_id'
  | 'photo'
  | 'previous_school_record'
  | 'leaving_certificate'
  | 'medical'
  | 'other';

export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  birth_certificate: 'Birth certificate',
  national_id: 'B-form / national ID',
  photo: 'Photograph',
  previous_school_record: 'Previous school record',
  leaving_certificate: 'Leaving certificate',
  medical: 'Medical record',
  other: 'Other',
};

export const DOCUMENT_TYPES = Object.keys(DOCUMENT_TYPE_LABEL) as DocumentType[];

/** Upload rules the server enforces for documents (PDF or images, 10 MB). */
export const DOCUMENT_ACCEPT = '.pdf,application/pdf,image/png,image/jpeg,image/webp';
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** "1.2 MB" / "340 KB". */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
