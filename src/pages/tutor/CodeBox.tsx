import { useState } from 'react';
import { formatCode } from '../../lib/lessonCode';
import type { LiveCourse } from '../../lib/liveCourse';

const nairobiTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi', hour: '2-digit', minute: '2-digit' });

/** The code of a running course, big enough to read out, with how many learners have used it. */
export default function CodeBox({ course }: { course: LiveCourse }) {
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(course.code); setCopied(true); setProblem(''); setTimeout(() => setCopied(false), 2000); } catch { setProblem('Could not copy. Read the code out to your class instead.'); }
  };
  return (
    <div className="rounded-xl px-3.5 py-3 shadow-inset" aria-label={`Code for ${course.class_name}`}>
      <div className="flex flex-wrap items-center gap-3">
        <code className="text-[28px] font-semibold tracking-[0.2em]" aria-label={`Code ${course.code.split('').join(' ')}`}>{formatCode(course.code)}</code>
        <button type="button" className="btn" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy code'}</button>
      </div>
      <div className="mt-1.5 text-xs text-mute">Give this code to your class. Select End class when you finish, or it stops working at {nairobiTime(course.expires_at)}.</div>
      <div className="mt-0.5 text-xs text-mute" role="status">{course.joined} of {course.class_size} learners have unlocked it.</div>
      {problem && <div role="alert" className="mt-1 text-xs text-err">{problem}</div>}
    </div>
  );
}
