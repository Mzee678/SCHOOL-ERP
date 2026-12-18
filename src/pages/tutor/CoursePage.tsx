import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Status from '../../components/Status';
import { useLiveCourses } from '../../hooks/useLiveCourses';
import { formatRange } from '../../lib/timetable';
import ClassLessons from './ClassLessons';
import CodeBox from './CodeBox';
import type { Msg } from './types';

/** A running course: its code, the End class button, and the lessons the tutor builds from templates. */
export default function CoursePage() {
  const { slotId = '' } = useParams();
  const nav = useNavigate();
  const { courses, error, endClass } = useLiveCourses();
  const [msg, setMsg] = useState<Msg | null>(null);
  const course = courses?.find((c) => c.slot_id === slotId);

  if (courses === null) return <div className="text-mute">Loading...</div>;
  if (!course) {
    return (
      <div>
        <Link to="/" className="text-xs text-accd">My classes</Link>
        <div className="card mt-3"><h1 className="m-0 text-base font-semibold">This course is not running now</h1>
          <p className="m-0 mt-1 text-[13px] text-mute">{error || 'It appears on your dashboard again when its next time comes, with a new code.'}</p></div>
      </div>
    );
  }

  const end = async () => {
    if (!window.confirm(`End ${course.class_name}? Your learners will be locked out of the course until you give them the next code.`)) return;
    const problem = await endClass(course.slot_id);
    if (problem) return setMsg({ ok: false, text: problem });
    nav('/');
  };

  return (
    <div>
      <Link to="/" className="text-xs text-accd">My classes</Link>
      <div className="mb-3.5 mt-2 flex flex-wrap items-center gap-3">
        <div className="min-w-[11rem] flex-1"><h1 className="m-0 text-xl font-semibold">{course.class_name}</h1>
          <div className="text-xs text-mute">{course.school_name ? `${course.school_name} · ` : ''}{formatRange(course.start_min, course.end_min)}</div></div>
        <Link to={`/class/${course.class_id}`} className="btn">Class page</Link>
        <button type="button" className="btn btn-primary" onClick={() => void end()}>End class</button>
      </div>
      <Status msg={msg} />
      <section className="card"><h2 className="mb-2 mt-0 text-sm font-semibold">Code for this class</h2><CodeBox course={course} /></section>
      <ClassLessons classId={course.class_id} classTitle={course.class_name} />
    </div>
  );
}
