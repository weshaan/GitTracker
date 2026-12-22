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

-- Mentor role checks.
INSERT INTO auth.users (id, email) VALUES
  ('33333333-3333-3333-3333-333333333333', 'mentor@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'inactive-mentor@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'other-mentor@example.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.mentors (user_id, full_name, email, is_active) VALUES
  ('33333333-3333-3333-3333-333333333333', 'Active Mentor', 'mentor@example.com', true),
  ('44444444-4444-4444-4444-444444444444', 'Inactive Mentor', 'inactive-mentor@example.com', false),
  ('55555555-5555-5555-5555-555555555555', 'Other Mentor', 'other-mentor@example.com', true)
ON CONFLICT (user_id) DO NOTHING;

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.mentors;
    RAISE EXCEPTION 'anon was able to read mentors';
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
  mentor_count integer;
BEGIN
  SELECT count(*) INTO mentor_count FROM public.mentors;
  IF mentor_count <> 0 THEN
    RAISE EXCEPTION 'unrelated authenticated user could read mentors';
  END IF;

  BEGIN
    INSERT INTO public.mentors (user_id, full_name, email)
    VALUES ('22222222-2222-2222-2222-222222222222', 'Intruder', 'user@example.com');
    RAISE EXCEPTION 'unrelated authenticated user could insert a mentor';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  mentor_count integer;
  own_name text;
  student_count integer;
  updated_count integer;
BEGIN
  SELECT count(*) INTO mentor_count FROM public.mentors;
  IF mentor_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not read only their own profile';
  END IF;

  SELECT full_name INTO own_name FROM public.mentors;
  IF own_name <> 'Active Mentor' THEN
    RAISE EXCEPTION 'mentor read the wrong profile';
  END IF;

  SELECT count(*) INTO student_count FROM public.students;
  IF student_count <> 0 THEN
    RAISE EXCEPTION 'mentor could read students';
  END IF;

  UPDATE public.mentors SET is_active = false, full_name = 'Hacked';
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 0 THEN
    RAISE EXCEPTION 'mentor could update a mentor row';
  END IF;

  IF public.is_admin() THEN
    RAISE EXCEPTION 'mentor was treated as an administrator';
  END IF;

  IF NOT public.is_active_mentor() THEN
    RAISE EXCEPTION 'active mentor was not recognized';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
DO $$
BEGIN
  IF public.is_active_mentor() THEN
    RAISE EXCEPTION 'inactive mentor was treated as active';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  mentor_count integer;
BEGIN
  SELECT count(*) INTO mentor_count FROM public.mentors;
  IF mentor_count < 3 THEN
    RAISE EXCEPTION 'admin could not read mentor records';
  END IF;

  UPDATE public.mentors
  SET full_name = 'Active Mentor'
  WHERE user_id = '33333333-3333-3333-3333-333333333333';

  BEGIN
    INSERT INTO public.mentors (user_id, full_name, email)
    VALUES ('11111111-1111-1111-1111-111111111111', 'Admin Mentor', 'admin@example.com');
    RAISE EXCEPTION 'administrator was also inserted as a mentor';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM = 'administrator was also inserted as a mentor' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SELECT 'rls checks passed' AS result;
