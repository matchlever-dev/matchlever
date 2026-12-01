-- Allow admin/superuser to set talent_profiles.status = 'matched'.
-- Active (actively_looking) | Matched | On Hold remain mutually exclusive lifecycle values.

alter table public.talent_profiles
  drop constraint if exists talent_profiles_status_check;

alter table public.talent_profiles
  add constraint talent_profiles_status_check
  check (status in ('actively_looking', 'on_hold', 'matched'));

comment on column public.talent_profiles.status is
  'actively_looking = visible/searchable; on_hold = snoozed/hidden; matched = admin-marked matched to a job opening.';
