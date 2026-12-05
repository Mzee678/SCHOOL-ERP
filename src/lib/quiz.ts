export const UNANSWERED = -1;

/** One answer per question, in order. A question left blank is sent as -1, which never matches a right answer. */
export function collectAnswers(count: number, picked: Record<number, number>): number[] {
  return Array.from({ length: count }, (_, i) => picked[i] ?? UNANSWERED);
}

export function isLate(submittedAt: string, dueAt: string | null): boolean {
  return !!dueAt && new Date(submittedAt) > new Date(dueAt);
}

export const bestScore = (scores: number[]): number | null => (scores.length ? Math.max(...scores) : null);
