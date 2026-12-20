create table if not exists public.ironx_exercise_library (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_ar text not null,
  muscle_group text not null,
  equipment text,
  difficulty text default 'beginner',
  instructions_en text,
  instructions_ar text,
  mistakes_en text,
  mistakes_ar text,
  video_url text,
  thumbnail_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists ironx_exercise_muscle_idx
on public.ironx_exercise_library(muscle_group);

alter table public.ironx_exercise_library enable row level security;

revoke all on public.ironx_exercise_library from anon, authenticated;

grant select on public.ironx_exercise_library to authenticated;

drop policy if exists ironx_exercises_read
on public.ironx_exercise_library;

create policy ironx_exercises_read
on public.ironx_exercise_library
for select to authenticated
using (is_active = true);
