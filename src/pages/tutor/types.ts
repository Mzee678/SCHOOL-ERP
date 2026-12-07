import type { Tab } from '../../lib/workspace';

export interface Member { student_id: string; profiles: { display_name: string; username: string } | null }
export interface ManagedClass {
  id: string; name: string; grade_level: number | null; workspace_tabs: Tab[]; workspace_html: string; announcement: string; tools?: string[];
  class_codes: { code: string; is_active: boolean }[];
  class_memberships: Member[];
  class_courses: { course_id: string }[];
}
export interface Msg { ok: boolean; text: string }
