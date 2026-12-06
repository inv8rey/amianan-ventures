-- Leads: store the business email when the listing has one. Run once in the Supabase SQL editor.
alter table public.business_leads add column if not exists email text;
notify pgrst, 'reload schema';
