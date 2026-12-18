import { useState } from 'react';
import { Link } from 'react-router-dom';
import Status from '../../components/Status';
import { useLiveCourses } from '../../hooks/useLiveCourses';
import { formatRange } from '../../lib/timetable';
import CodeBox from './CodeBox';
import type { Msg } from './types';

/** The top of the tutor's dashboard: the courses that are running now, each with its code. Empty outside course times. */
export default function LiveCourses() {
  const { courses, error, endClass } = useLiveCourses();
  const [msg, setMsg] = useState<Msg | null>(null);

  const end = async (slotId: string, name: string) => {
    if (!window.confirm(`End ${name}? Your learners will be locked out of the course until you give them the next code.`)) return;
    const problem = await endClass(slotId);
    setMsg(problem ? { ok: false, text: problem } : { ok: true, text: `${name} has ended. Your learners are locked out until the next code.` });
  };

  if (courses === null) return null;
  if (courses.length === 0) {
    return <section className="card max-w-[640px]" aria-label="Live now"><h2 className="m-0 text-sm font-semibold">Live now</h2>
      <p className="m-0 mt-1 text-xs text-mute">{error || 'No course is on right now. A course appears here, with its code, when its time comes.'}</p><Status msg={msg} /></section>;
  }
  return (
    <section aria-label="Live now"><h2 className="mb-2 mt-0 text-sm font-semibold">Live now</h2>
      {courses.map((c) => (
        <div key={c.slot_id} className="card" aria-label={c.class_name}>
          <div className="mb-2.5 flex flex-wrap items-center gap-3">
            <div className="min-w-[11rem] flex-1"><b className="block text-base">{c.class_name}</b>
              <div className="text-xs text-mute">{c.school_name ? `${c.school_name} · ` : ''}{formatRange(c.start_min, c.end_min)}</div></div>
            <Link to={`/course/${c.slot_id}`} className="btn btn-primary" aria-label={`Open course ${c.class_name}`}>Open course</Link>
            <button type="button" className="btn" aria-label={`End class ${c.class_name}`} onClick={() => void end(c.slot_id, c.class_name)}>End class</button>
          </div>
          <CodeBox course={c} />
        </div>
      ))}
      <Status msg={msg} />
    </section>
  );
}
