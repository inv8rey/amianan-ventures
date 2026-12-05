-- Funding amount for opportunities ("Up to ₱500,000" on funding cards).
-- Run once in the Supabase SQL Editor. Safe to run more than once.
ALTER TABLE public.opportunities
  ADD COLUMN IF NOT EXISTS funding_max NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS funding_currency TEXT NOT NULL DEFAULT 'PHP';

ALTER TABLE public.opportunities DROP CONSTRAINT IF EXISTS opportunities_funding_max_check;
ALTER TABLE public.opportunities
  ADD CONSTRAINT opportunities_funding_max_check CHECK (funding_max IS NULL OR funding_max > 0);

ALTER TABLE public.opportunities DROP CONSTRAINT IF EXISTS opportunities_funding_currency_check;
ALTER TABLE public.opportunities
  ADD CONSTRAINT opportunities_funding_currency_check CHECK (funding_currency IN ('PHP', 'USD'));

-- Make the new columns visible to the API straight away.
NOTIFY pgrst, 'reload schema';

-- Check: should list funding_max and funding_currency
SELECT column_name, data_type, column_default
  FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'opportunities' AND column_name LIKE 'funding%';
