-- Allow any start/end work-hour pair on talent profiles (including overnight
-- windows where end <= start). Matching already scores wrap-around hours.

alter table public.talent_profiles
  drop constraint if exists talent_profiles_work_hours_order;

comment on column public.talent_profiles.work_hours_start is
  'Local clock start in the talent timezone. May be after work_hours_end for overnight windows.';
comment on column public.talent_profiles.work_hours_end is
  'Local clock end in the talent timezone. May be before work_hours_start for overnight windows.';
