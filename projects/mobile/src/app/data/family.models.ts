/** Family endpoints the app reads (`/my/...`). */

export interface Attachment {
  id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
}

/** A notice addressed to the family (`/my/notices`). */
export interface Notice {
  id: string;
  title: string;
  body: string;
  attachments: Attachment[];
  requires_ack: boolean;
  published_at: string;
  expires_at: string | null;
  created_by_name: string;
  read_at: string | null;
  acknowledged_at: string | null;
}
