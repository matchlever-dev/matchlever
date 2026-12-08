-- Talent preferred hours (Full-Time / Part-Time) and job types
-- (Employee / Contract / Temporary / Internship). Multi-select like location_modes.
-- Job openings do not yet store employment type / hours; these talent fields are
-- the source of truth until employer job forms gain matching columns.

alter table public.talent_profiles
  add column if not exists hours_types text[] not null default array['full_time']::text[],
  add column if not exists job_types text[] not null default array['employee']::text[];

alter table public.talent_profiles
  drop constraint if exists talent_profiles_hours_types_check;
alter table public.talent_profiles
  add constraint talent_profiles_hours_types_check
  check (
    cardinality(hours_types) >= 1
    and hours_types <@ array['full_time', 'part_time']::text[]
  );

alter table public.talent_profiles
  drop constraint if exists talent_profiles_job_types_check;
alter table public.talent_profiles
  add constraint talent_profiles_job_types_check
  check (
    cardinality(job_types) >= 1
    and job_types <@ array['employee', 'contract', 'temporary', 'internship']::text[]
  );

comment on column public.talent_profiles.hours_types is
  'Talent preferred schedule: full_time and/or part_time.';
comment on column public.talent_profiles.job_types is
  'Talent preferred engagement types: employee, contract, temporary, internship.';
