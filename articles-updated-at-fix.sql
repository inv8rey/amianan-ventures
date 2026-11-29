-- Page views must not change an article's "last updated" date.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
CREATE OR REPLACE FUNCTION public.articles_set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF (to_jsonb(NEW) - 'views' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'views' - 'updated_at') THEN
    NEW.updated_at = now();          -- the article itself changed
  ELSE
    NEW.updated_at = OLD.updated_at; -- only the view counter moved
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS articles_updated_at ON public.articles;
CREATE TRIGGER articles_updated_at
  BEFORE UPDATE ON public.articles
  FOR EACH ROW EXECUTE FUNCTION public.articles_set_updated_at();

-- Check: should list articles_updated_at using articles_set_updated_at
SELECT tgname AS trigger, tgfoid::regproc AS function
  FROM pg_trigger
 WHERE tgrelid = 'public.articles'::regclass AND NOT tgisinternal;
