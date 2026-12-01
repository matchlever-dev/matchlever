-- Track the last time a reference invite/reminder email was resent
-- (admin Reference Audit or talent dashboard Resend Link).

alter table public.talent_references
  add column if not exists last_resent_at timestamptz;

comment on column public.talent_references.last_resent_at is
  'Timestamp of the most recent successful reference invite/reminder resend; null if never resent.';
