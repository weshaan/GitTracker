-- Replace owner-based GSoC classification with exact repository identities.
-- The applied 20261220220000 migration is left unchanged.

ALTER TABLE public.gsoc_organizations
  DROP CONSTRAINT IF EXISTS gsoc_organizations_github_owners_array;

ALTER TABLE public.gsoc_organizations
  DROP COLUMN IF EXISTS github_owners;

COMMENT ON TABLE public.gsoc_organizations IS
  'GSoC organisations that participated in at least one year from 2022 to 2026.';

COMMENT ON COLUMN public.gsoc_organizations.participation_years IS
  'Years in 2022-2026 when the organisation participated. One year is enough to qualify.';

CREATE TABLE public.gsoc_repositories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.gsoc_organizations (id) ON DELETE CASCADE,
  github_owner text NOT NULL,
  github_repo text NOT NULL,
  source_year integer,
  source_project text,
  source_url text,
  added_manually boolean NOT NULL DEFAULT false,
  admin_removed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gsoc_repositories_owner_not_blank CHECK (char_length(btrim(github_owner)) > 0),
  CONSTRAINT gsoc_repositories_repo_not_blank CHECK (char_length(btrim(github_repo)) > 0),
  CONSTRAINT gsoc_repositories_source_year_in_scope CHECK (
    source_year IS NULL OR source_year IN (2022, 2023, 2024, 2025, 2026)
  )
);

COMMENT ON TABLE public.gsoc_repositories IS
  'Exact GitHub repositories registered under a GSoC organisation. Classification matches owner and repository name.';

COMMENT ON COLUMN public.gsoc_repositories.admin_removed IS
  'True when an administrator removed the repository. Re-import does not restore removed identities.';

CREATE UNIQUE INDEX gsoc_repositories_org_identity_idx
  ON public.gsoc_repositories (organization_id, lower(github_owner), lower(github_repo));

CREATE INDEX gsoc_repositories_identity_idx
  ON public.gsoc_repositories (lower(github_owner), lower(github_repo));

CREATE INDEX gsoc_repositories_organization_id_idx
  ON public.gsoc_repositories (organization_id);

ALTER TABLE public.gsoc_repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gsoc_repositories FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.gsoc_repositories FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gsoc_repositories TO authenticated;

CREATE POLICY gsoc_repositories_admin_select
ON public.gsoc_repositories FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY gsoc_repositories_admin_insert
ON public.gsoc_repositories FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY gsoc_repositories_admin_update
ON public.gsoc_repositories FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY gsoc_repositories_admin_delete
ON public.gsoc_repositories FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));
