-- Simple GSoC mode: one organisation table used only for classification.
-- Existing students, repositories, contributions, and snapshots are unchanged.

CREATE TABLE public.gsoc_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  participation_years integer[] NOT NULL DEFAULT '{}',
  github_owners jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gsoc_organizations_name_not_blank CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT gsoc_organizations_years_present CHECK (cardinality(participation_years) > 0),
  CONSTRAINT gsoc_organizations_years_in_scope CHECK (
    participation_years <@ ARRAY[2022, 2023, 2024, 2025, 2026]
  ),
  CONSTRAINT gsoc_organizations_github_owners_array CHECK (jsonb_typeof(github_owners) = 'array')
);

COMMENT ON TABLE public.gsoc_organizations IS
  'GSoC organisations from 2022-2026. github_owners stores suggested and verified GitHub logins.';

COMMENT ON COLUMN public.gsoc_organizations.participation_years IS
  'Years in 2022-2026 when the organisation participated. One year is enough to qualify.';

COMMENT ON COLUMN public.gsoc_organizations.github_owners IS
  'JSON array of {login, verified, source}. Only verified logins classify repositories.';

CREATE UNIQUE INDEX gsoc_organizations_name_lower_idx
  ON public.gsoc_organizations (lower(name));

CREATE TRIGGER gsoc_organizations_set_updated_at
BEFORE UPDATE ON public.gsoc_organizations
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.gsoc_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gsoc_organizations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.gsoc_organizations FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gsoc_organizations TO authenticated;

CREATE POLICY gsoc_organizations_admin_select
ON public.gsoc_organizations FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY gsoc_organizations_admin_insert
ON public.gsoc_organizations FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY gsoc_organizations_admin_update
ON public.gsoc_organizations FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY gsoc_organizations_admin_delete
ON public.gsoc_organizations FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));
