-- Local-only RLS checks. Run after local_auth_stub.sql and the migrations.

INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'user@example.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.admins (user_id, email)
VALUES ('11111111-1111-1111-1111-111111111111', 'admin@example.com')
ON CONFLICT (user_id) DO NOTHING;

-- Unauthenticated clients must not read application tables.
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.students;
    RAISE EXCEPTION 'anon was able to read students';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

-- Authenticated non-admins must not read application tables.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

DO $$
DECLARE
  student_count integer;
  admin_count integer;
BEGIN
  SELECT count(*) INTO student_count FROM public.students;
  IF student_count <> 0 THEN
    RAISE EXCEPTION 'non-admin authenticated user could read students';
  END IF;

  SELECT count(*) INTO admin_count FROM public.admins;
  IF admin_count <> 0 THEN
    RAISE EXCEPTION 'non-admin authenticated user could read another admin row';
  END IF;

  BEGIN
    INSERT INTO public.cohorts (name, start_date) VALUES ('Blocked Cohort', '2026-01-01');
    RAISE EXCEPTION 'non-admin authenticated user could insert a cohort';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
    WHEN check_violation THEN
      RAISE;
  END;
END
$$;
RESET ROLE;

-- Allowlisted administrators can read and write application data.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

DO $$
DECLARE
  admin_count integer;
  cohort_id uuid;
BEGIN
  SELECT count(*) INTO admin_count FROM public.admins;
  IF admin_count <> 1 THEN
    RAISE EXCEPTION 'admin could not read own allowlist row';
  END IF;

  INSERT INTO public.cohorts (name, start_date)
  VALUES ('Verification Cohort', '2026-01-01')
  RETURNING id INTO cohort_id;

  IF cohort_id IS NULL THEN
    RAISE EXCEPTION 'admin could not insert a cohort';
  END IF;
END
$$;
RESET ROLE;

-- Unauthenticated clients must not read GSoC organisations.
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.gsoc_organizations;
    RAISE EXCEPTION 'anon was able to read gsoc_organizations';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
DO $$
DECLARE
  organization_count integer;
BEGIN
  SELECT count(*) INTO organization_count FROM public.gsoc_organizations;
  IF organization_count <> 0 THEN
    RAISE EXCEPTION 'non-admin authenticated user could read gsoc_organizations';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  organization_id uuid;
BEGIN
  INSERT INTO public.gsoc_organizations (name, participation_years, verified_owners)
  VALUES ('Example Org', ARRAY[2022], ARRAY['fossasia'])
  RETURNING id INTO organization_id;

  IF organization_id IS NULL THEN
    RAISE EXCEPTION 'admin could not insert a GSoC organisation';
  END IF;

  INSERT INTO public.gsoc_repositories (organization_id, github_owner, github_repo, added_manually)
  VALUES (organization_id, 'fossasia', 'susi_android', true);
END
$$;
RESET ROLE;

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.gsoc_repositories;
    RAISE EXCEPTION 'anon was able to read gsoc_repositories';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
DO $$
DECLARE
  repository_count integer;
BEGIN
  SELECT count(*) INTO repository_count FROM public.gsoc_repositories;
  IF repository_count <> 0 THEN
    RAISE EXCEPTION 'non-admin authenticated user could read gsoc_repositories';
  END IF;
END
$$;
RESET ROLE;

SELECT 'rls checks passed' AS result;
