import type { Msg } from '../pages/tutor/types';

/** A small message line for success or error. Always reserves its height so forms do not jump. */
export default function Status({ msg }: { msg: Msg | null }) {
  return <div role="status" className={`mt-2 min-h-5 text-[13px] ${msg?.ok ? 'text-ok' : 'text-err'}`}>{msg?.text}</div>;
}
