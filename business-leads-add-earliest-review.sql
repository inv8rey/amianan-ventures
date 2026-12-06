-- Leads: date of the oldest Google review, a sign of how long the business has been around.
-- Run once in the Supabase SQL editor.
alter table public.business_leads add column if not exists earliest_review_at timestamptz;
notify pgrst, 'reload schema';
