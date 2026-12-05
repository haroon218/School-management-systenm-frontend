/** Teacher ↔ guardian conversations (M12, backend D042). */

export interface Participant {
  user_id: string;
  full_name: string;
  role: 'staff' | 'guardian';
}

export interface ThreadSummary {
  id: string;
  student_id: string | null;
  student_name: string;
  subject: string;
  /** The other participants' names. */
  with: string;
  last_message: string;
  last_sender: string;
  last_message_at: string;
  unread: number;
}

export interface Message {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  mine: boolean;
  created_at: string;
}

export interface Thread {
  id: string;
  student_id: string | null;
  student_name: string;
  subject: string;
  my_role: 'staff' | 'guardian';
  participants: Participant[];
  /** Newest 50, oldest first. */
  messages: Message[];
  /** Pages back through earlier messages; '' when there are none. */
  older_cursor: string;
  created_at: string;
}

export interface Recipients {
  student_name: string;
  as: 'staff' | 'guardian';
  to: Participant[];
}

export interface StartThread {
  student_id: string;
  subject?: string;
  body: string;
}

export interface StudentPick {
  id: string;
  full_name: string;
  admission_no: string;
  class_label?: string;
}

export const MESSAGE_MAX = 4000;

export const MESSAGE_ERRORS: Record<string, string> = {
  no_portal_guardians:
    "None of this student's guardians has a portal account yet, so there's nobody to message. Email or SMS them from a notice instead.",
  no_class_teacher: "This student's section has no class teacher with an account yet.",
};

/** A conversation's title: its subject, else who it's about. */
export function threadTitle(t: { subject: string; student_name: string }): string {
  return t.subject || (t.student_name ? `About ${t.student_name}` : 'Conversation');
}

/** Groups messages by calendar day (local time) for day separators. */
export function byDay(messages: Message[]): { day: string; messages: Message[] }[] {
  const out: { day: string; messages: Message[] }[] = [];
  for (const m of messages) {
    const d = new Date(m.created_at);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const last = out[out.length - 1];
    if (last?.day === day) last.messages.push(m);
    else out.push({ day, messages: [m] });
  }
  return out;
}
