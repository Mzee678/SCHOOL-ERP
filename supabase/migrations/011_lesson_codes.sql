-- 011_lesson_codes.sql
-- Needs 010_timetable.sql first. Safe to run more than once.
--
--  1. When a lesson is put on the timetable, the class gets a course (made for the tutor if none was chosen), so it shows up
--     on the tutor's page and the tutor can add lessons inside it.
--  2. Ten minutes before a lesson starts, the system makes a one-off code for it and sends it to the tutor's notifications.
--  3. The tutor gives that code to the class. A learner of that class types it in and the course appears in My courses.
--     Every use of a code is recorded, so the tutor can see who joined.
-- Times are Nairobi time. A code works from 10 minutes before the lesson until 60 minutes after it ends.

-------------------------------------------------------------------------------------------------------------------
-- 1. A course for every timetabled class
-------------------------------------------------------------------------------------------------------------------
create or replace function public.timetable_prepare_course()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid := new.course_id;
  v_name   text;
  v_lang   text;
  v_mark   text := 'class-lessons:' || new.class_id::text;
begin
  -- a new tutor on the same class needs a course of their own, because tutors can only edit the lessons in courses they own
  if tg_op = 'UPDATE' and v_course is not null and new.tutor_id is distinct from old.tutor_id
     and exists (select 1 from public.courses c where c.id = v_course and c.description = v_mark and c.created_by = old.tutor_id) then
    v_course := null;
  end if;

  if v_course is null then
    select c.id into v_course from public.courses c where c.created_by = new.tutor_id and c.description = v_mark limit 1;
    if v_course is null then
      select name into v_name from public.classes where id = new.class_id;
      v_lang := case
        when lower(coalesce(v_name, '')) like '%scratch%'    then 'scratch'
        when lower(coalesce(v_name, '')) like '%python%'     then 'python'
        when lower(coalesce(v_name, '')) like '%arduino%'    then 'arduino'
        when lower(coalesce(v_name, '')) like '%javascript%' then 'javascript'
        when lower(coalesce(v_name, '')) like '%java%'       then 'java'
        when lower(coalesce(v_name, '')) like '%css%'        then 'css'
        else 'html' end;
      insert into public.courses (created_by, title, language, description)
      values (new.tutor_id, coalesce(v_name, 'Class') || ' lessons', v_lang, v_mark)
      returning id into v_course;
    end if;
    new.course_id := v_course;
  end if;

  insert into public.class_courses (class_id, course_id)
  select new.class_id, v_course
  where not exists (select 1 from public.class_courses cc where cc.class_id = new.class_id and cc.course_id = v_course);

  return new;
end;
$$;

drop trigger if exists timetable_prepare_course on public.timetable_slots;
create trigger timetable_prepare_course
  before insert or update of class_id, tutor_id, course_id on public.timetable_slots
  for each row execute function public.timetable_prepare_course();

-------------------------------------------------------------------------------------------------------------------
-- 2. Tables
-------------------------------------------------------------------------------------------------------------------
create table if not exists public.session_codes (
  id           uuid primary key default gen_random_uuid(),
  slot_id      uuid not null references public.timetable_slots(id) on delete cascade,
  class_id     uuid not null references public.classes(id)         on delete cascade,
  tutor_id     uuid not null references public.profiles(id)        on delete cascade,
  course_id    uuid          references public.courses(id)         on delete set null,
  session_date date not null,
  code         text not null,
  opens_at     timestamptz not null,
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now(),
  unique (slot_id, session_date),
  unique (code)
);

create table if not exists public.session_checkins (
  code_id    uuid not null references public.session_codes(id) on delete cascade,
  student_id uuid not null references public.profiles(id)      on delete cascade,
  class_id   uuid not null,
  course_id  uuid,
  created_at timestamptz not null default now(),
  primary key (code_id, student_id)
);
create index if not exists session_checkins_student_idx on public.session_checkins (student_id);

-- wrong guesses, so a learner cannot try codes one after another
create table if not exists public.code_attempts (
  student_id uuid not null references public.profiles(id) on delete cascade,
  at         timestamptz not null default now()
);
create index if not exists code_attempts_idx on public.code_attempts (student_id, at);

alter table public.session_codes    enable row level security;
alter table public.session_checkins enable row level security;
alter table public.code_attempts    enable row level security;   -- no policies: nobody reads it directly

grant select on public.session_codes, public.session_checkins to authenticated;

drop policy if exists session_codes_read on public.session_codes;
create policy session_codes_read on public.session_codes
  for select to authenticated
  using (tutor_id = auth.uid() or public.timetable_is_admin());      -- learners never read codes; they can only try one

drop policy if exists session_checkins_read on public.session_checkins;
create policy session_checkins_read on public.session_checkins
  for select to authenticated
  using (
    student_id = auth.uid()
    or public.timetable_is_admin()
    or exists (select 1 from public.session_codes sc where sc.id = code_id and sc.tutor_id = auth.uid())
  );

-------------------------------------------------------------------------------------------------------------------
-- 3. Making codes
-------------------------------------------------------------------------------------------------------------------
-- six characters, with nothing that looks like another (no I, L, O, 0 or 1)
create or replace function public.timetable_new_code()
returns text
language plpgsql
volatile
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  result text := '';
  i int;
begin
  for i in 0..5 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
  end loop;
  return result;
end;
$$;

-- when a code starts and stops working for a lesson on a given day
create or replace function public.timetable_bounds(p_date date, p_start int, p_end int, out opens_at timestamptz, out closes_at timestamptz)
language sql
immutable
as $$
  select ((p_date + make_interval(mins => p_start - 10)) at time zone 'Africa/Nairobi'),
         ((p_date + make_interval(mins => p_end + 60))   at time zone 'Africa/Nairobi');
$$;

-- makes the code for one lesson on one day (once), and tells the tutor
create or replace function public.timetable_make_code(p_slot uuid, p_date date)
returns public.session_codes
language plpgsql
security definer
set search_path = public
as $$
declare
  s        public.timetable_slots;
  v_row    public.session_codes;
  v_open   timestamptz;
  v_close  timestamptz;
  v_class  text;
  v_tries  int := 0;
begin
  select * into s from public.timetable_slots where id = p_slot;
  if not found then raise exception 'That lesson was not found.'; end if;

  select * into v_row from public.session_codes where slot_id = p_slot and session_date = p_date;
  if found then return v_row; end if;

  select b.opens_at, b.closes_at into v_open, v_close from public.timetable_bounds(p_date, s.start_min, s.end_min) b;
  loop
    begin
      insert into public.session_codes (slot_id, class_id, tutor_id, course_id, session_date, code, opens_at, expires_at)
      values (s.id, s.class_id, s.tutor_id, s.course_id, p_date, public.timetable_new_code(), v_open, v_close)
      returning * into v_row;
      exit;
    exception when unique_violation then
      select * into v_row from public.session_codes where slot_id = p_slot and session_date = p_date;
      if found then return v_row; end if;          -- someone else made it a moment ago
      v_tries := v_tries + 1;
      if v_tries > 10 then raise exception 'Could not make a code. Please try again.'; end if;
    end;
  end loop;

  select name into v_class from public.classes where id = s.class_id;
  begin
    insert into public.notifications (user_id, title, body)
    values (
      s.tutor_id,
      'Lesson code for ' || coalesce(v_class, 'your class'),
      'Your lesson starts at ' || to_char(make_interval(mins => s.start_min), 'HH24:MI') || '. Give your learners this code to unlock it: '
        || substr(v_row.code, 1, 3) || '-' || substr(v_row.code, 4) || '. It works until '
        || to_char(v_close at time zone 'Africa/Nairobi', 'HH24:MI') || '.'
    );
  exception when others then
    raise warning 'timetable: the code was made but the notification could not be saved: %', sqlerrm;   -- the tutor can still see the code on the timetable page
  end;
  return v_row;
end;
$$;

-- the tutor (or an administrator) asks for the code of a lesson that is on today
create or replace function public.timetable_issue_at(p_slot uuid, p_now timestamptz, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s       public.timetable_slots;
  v_date  date := (p_now at time zone 'Africa/Nairobi')::date;
  v_open  timestamptz;
  v_close timestamptz;
  v_row   public.session_codes;
begin
  select * into s from public.timetable_slots where id = p_slot;
  if not found then raise exception 'That lesson was not found.'; end if;
  if not (s.tutor_id = p_actor or exists (select 1 from public.profiles p where p.id = p_actor and p.role = 'admin')) then
    raise exception 'Only the tutor of this lesson can get its code.';
  end if;
  if extract(isodow from v_date)::int <> s.weekday then raise exception 'This lesson is not on today.'; end if;

  select b.opens_at, b.closes_at into v_open, v_close from public.timetable_bounds(v_date, s.start_min, s.end_min) b;
  if p_now < v_open  then raise exception 'The code is available 10 minutes before the lesson starts.'; end if;
  if p_now > v_close then raise exception 'This lesson is over, so its code has expired.'; end if;

  v_row := public.timetable_make_code(p_slot, v_date);
  return jsonb_build_object(
    'code', v_row.code,
    'session_date', v_row.session_date,
    'opens_at', v_row.opens_at,
    'expires_at', v_row.expires_at,
    'joined', (select count(*) from public.session_checkins c where c.code_id = v_row.id),
    'class_size', (select count(*) from public.class_memberships m where m.class_id = s.class_id)
  );
end;
$$;

create or replace function public.issue_session_code(p_slot uuid)
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.timetable_issue_at(p_slot, now(), auth.uid()); $$;

-- makes the codes for every lesson that is about to start; run every minute by the schedule below
create or replace function public.timetable_dispatch_at(p_now timestamptz)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date := (p_now at time zone 'Africa/Nairobi')::date;
  s      record;
  n      int := 0;
begin
  for s in
    select t.id from public.timetable_slots t
    where t.weekday = extract(isodow from v_date)::int
      and p_now >= (select b.opens_at  from public.timetable_bounds(v_date, t.start_min, t.end_min) b)
      and p_now <= (select b.closes_at from public.timetable_bounds(v_date, t.start_min, t.end_min) b)
      and not exists (select 1 from public.session_codes c where c.slot_id = t.id and c.session_date = v_date)
  loop
    perform public.timetable_make_code(s.id, v_date);
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function public.dispatch_session_codes()
returns int
language sql
security definer
set search_path = public
as $$ select public.timetable_dispatch_at(now()); $$;

-------------------------------------------------------------------------------------------------------------------
-- 4. A learner uses a code
-------------------------------------------------------------------------------------------------------------------
-- Always answers with a result instead of an error, so that a wrong guess is still counted.
create or replace function public.timetable_redeem_at(p_code text, p_now timestamptz, p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm  text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row   public.session_codes;
  v_fails int;
  v_title text;
  v_class text;
begin
  if p_uid is null then return jsonb_build_object('ok', false, 'reason', 'signin'); end if;

  delete from public.code_attempts where at < p_now - interval '1 day';
  select count(*) into v_fails from public.code_attempts where student_id = p_uid and at > p_now - interval '10 minutes';
  if v_fails >= 8 then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;

  -- only a code for one of the learner's own classes counts
  select sc.* into v_row
  from public.session_codes sc
  join public.class_memberships m on m.class_id = sc.class_id and m.student_id = p_uid
  where sc.code = v_norm
  limit 1;

  if not found then
    insert into public.code_attempts (student_id, at) values (p_uid, p_now);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if p_now < v_row.opens_at or p_now > v_row.expires_at then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;

  insert into public.session_checkins (code_id, student_id, class_id, course_id, created_at)
  values (v_row.id, p_uid, v_row.class_id, v_row.course_id, p_now)
  on conflict (code_id, student_id) do nothing;

  select title into v_title from public.courses where id = v_row.course_id;
  select name  into v_class from public.classes where id = v_row.class_id;
  return jsonb_build_object('ok', true, 'course_id', v_row.course_id, 'course_title', v_title, 'class_id', v_row.class_id, 'class_name', v_class);
end;
$$;

create or replace function public.redeem_session_code(p_code text)
returns jsonb
language sql
security definer
set search_path = public
as $$ select public.timetable_redeem_at(p_code, now(), auth.uid()); $$;

-------------------------------------------------------------------------------------------------------------------
-- 5. Who may call what. Only these two are open to signed-in users; the rest are internal.
-------------------------------------------------------------------------------------------------------------------
revoke all on function public.timetable_prepare_course()                    from public;
revoke all on function public.timetable_new_code()                          from public;
revoke all on function public.timetable_bounds(date, int, int)              from public;
revoke all on function public.timetable_make_code(uuid, date)               from public;
revoke all on function public.timetable_issue_at(uuid, timestamptz, uuid)   from public;
revoke all on function public.timetable_dispatch_at(timestamptz)            from public;
revoke all on function public.dispatch_session_codes()                      from public;
revoke all on function public.timetable_redeem_at(text, timestamptz, uuid)  from public;
revoke all on function public.issue_session_code(uuid)                      from public;
revoke all on function public.redeem_session_code(text)                     from public;
grant execute on function public.issue_session_code(uuid)  to authenticated;
grant execute on function public.redeem_session_code(text) to authenticated;
-- anything granted by default to the anon role is taken back as well
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.issue_session_code(uuid), public.redeem_session_code(text), public.dispatch_session_codes() from anon;
  end if;
end $$;

-------------------------------------------------------------------------------------------------------------------
-- 6. Run the dispatcher every minute (needs the pg_cron extension)
--    Supabase: Database > Extensions > turn on pg_cron, then run this file again.
--    Without it nothing breaks: the tutor still gets the code by opening My timetable once the lesson window opens.
-------------------------------------------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'timetable-dispatch';
    perform cron.schedule('timetable-dispatch', '* * * * *', 'select public.dispatch_session_codes()');
  else
    raise notice 'pg_cron is not turned on, so codes will not be sent automatically. Turn it on under Database > Extensions, then run this file again.';
  end if;
end $$;
