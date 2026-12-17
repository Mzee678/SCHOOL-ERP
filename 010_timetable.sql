-- 010_timetable.sql
-- The weekly timetable. The platform administrator decides which tutor teaches which class, on which day and at what time.
-- Tutors see their own lessons, learners see their class's lessons. Nothing else is changed or removed.
-- Safe to run more than once.

create extension if not exists btree_gist;

-- True only for a signed-in platform administrator. Security definer so the check cannot be blocked by row rules on profiles.
create or replace function public.timetable_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;
revoke all on function public.timetable_is_admin() from public;
grant execute on function public.timetable_is_admin() to authenticated;

create table if not exists public.timetable_slots (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id)  on delete cascade,
  tutor_id    uuid not null references public.profiles(id) on delete cascade,
  course_id   uuid          references public.courses(id)  on delete set null,
  weekday     smallint not null check (weekday between 1 and 7),          -- 1 = Monday ... 7 = Sunday
  start_min   smallint not null check (start_min between 0 and 1439),     -- minutes after midnight, Nairobi time
  end_min     smallint not null check (end_min between 1 and 1440),
  room        text check (char_length(room) <= 60),
  note        text check (char_length(note) <= 200),
  created_by  uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  constraint timetable_ends_after_start check (end_min > start_min),
  -- a tutor cannot be in two lessons at once, and a class cannot have two lessons at once (back to back is fine)
  constraint timetable_tutor_no_overlap exclude using gist (tutor_id with =, weekday with =, int4range(start_min, end_min) with &&),
  constraint timetable_class_no_overlap exclude using gist (class_id with =, weekday with =, int4range(start_min, end_min) with &&)
);

create index if not exists timetable_slots_tutor_idx on public.timetable_slots (tutor_id);
create index if not exists timetable_slots_class_idx on public.timetable_slots (class_id);

alter table public.timetable_slots enable row level security;
grant select, insert, update, delete on public.timetable_slots to authenticated;

drop policy if exists timetable_admin_all on public.timetable_slots;
create policy timetable_admin_all on public.timetable_slots
  for all to authenticated
  using (public.timetable_is_admin())
  with check (public.timetable_is_admin());

drop policy if exists timetable_tutor_read on public.timetable_slots;
create policy timetable_tutor_read on public.timetable_slots
  for select to authenticated
  using (tutor_id = auth.uid());

drop policy if exists timetable_learner_read on public.timetable_slots;
create policy timetable_learner_read on public.timetable_slots
  for select to authenticated
  using (class_id in (select m.class_id from public.class_memberships m where m.student_id = auth.uid()));
