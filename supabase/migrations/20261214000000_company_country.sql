-- ====================================================================
-- MIGRATION: Company country / jurisdiction (INT-01)
-- Adds ISO 3166-1 alpha-2 country to companies so product rules
-- (regulatory references, formats, tax IDs) can be resolved per tenant
-- instead of being hardcoded. Default 'AR' preserves current behavior.
-- ====================================================================

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'AR';

COMMENT ON COLUMN public.companies.country IS
  'ISO 3166-1 alpha-2 country code; drives jurisdiction config (locale, currency, regulatory references).';
