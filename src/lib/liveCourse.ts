/** A course that is running right now for a tutor, as returned by the my_live_courses database function. */
export interface LiveCourse {
  slot_id: string;
  class_id: string;
  class_name: string;
  school_name: string | null;
  course_id: string | null;
  course_title: string | null;
  start_min: number;
  end_min: number;
  code: string;
  expires_at: string;
  joined: number;
  class_size: number;
}

/** The database sends one list; anything else counts as no courses. */
export function parseLive(data: unknown): LiveCourse[] {
  return Array.isArray(data) ? (data as LiveCourse[]).filter((c) => c && typeof c.slot_id === 'string' && typeof c.code === 'string') : [];
}
