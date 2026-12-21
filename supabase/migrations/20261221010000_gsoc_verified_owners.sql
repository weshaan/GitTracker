-- Optional verified GitHub owners. All stored repositories of a verified owner
-- classify as GSoC, in addition to exact registered repositories.

ALTER TABLE public.gsoc_organizations
  ADD COLUMN IF NOT EXISTS verified_owners text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.gsoc_organizations.verified_owners IS
  'Administrator-verified GitHub owners. Every stored repository of these owners counts as GSoC.';
