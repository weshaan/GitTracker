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
    RAISE EXCEPTION 'mentor read students before any were enrolled';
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

-- Mentor-student assignment checks.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

DO $$
DECLARE
  cohort_id uuid;
  student_one uuid;
  student_two uuid;
  mentor_one uuid;
  mentor_two uuid;
  assigned public.mentor_students;
  active_count integer;
  history_count integer;
BEGIN
  SELECT id INTO cohort_id FROM public.cohorts WHERE name = 'Verification Cohort';
  IF cohort_id IS NULL THEN
    RAISE EXCEPTION 'verification cohort is missing';
  END IF;

  INSERT INTO public.students (cohort_id, github_username, full_name)
  VALUES (cohort_id, 'assigned-one', 'Assigned One')
  RETURNING id INTO student_one;

  INSERT INTO public.students (cohort_id, github_username, full_name)
  VALUES (cohort_id, 'assigned-two', 'Assigned Two')
  RETURNING id INTO student_two;

  SELECT id INTO mentor_one FROM public.mentors WHERE user_id = '33333333-3333-3333-3333-333333333333';
  SELECT id INTO mentor_two FROM public.mentors WHERE user_id = '55555555-5555-5555-5555-555555555555';

  assigned := public.assign_student_to_mentor(student_one, mentor_one);
  IF assigned.mentor_id <> mentor_one OR assigned.unassigned_at IS NOT NULL THEN
    RAISE EXCEPTION 'admin could not assign a student to a mentor';
  END IF;

  PERFORM public.assign_student_to_mentor(student_two, mentor_one);

  SELECT count(*) INTO active_count
  FROM public.mentor_students
  WHERE mentor_id = mentor_one AND unassigned_at IS NULL;
  IF active_count <> 2 THEN
    RAISE EXCEPTION 'admin could not assign multiple students to one mentor';
  END IF;

  BEGIN
    INSERT INTO public.mentor_students (mentor_id, student_id)
    VALUES (mentor_two, student_one);
    RAISE EXCEPTION 'a student received two active mentors';
  EXCEPTION
    WHEN unique_violation THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.mentor_students;
    RAISE EXCEPTION 'anon was able to read mentor_students';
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
  student_count integer;
  assignment_count integer;
  other_mentor uuid;
  assigned_student uuid;
  updated_count integer;
BEGIN
  SELECT count(*) INTO student_count FROM public.students;
  IF student_count <> 2 THEN
    RAISE EXCEPTION 'mentor could not read cohort students';
  END IF;

  BEGIN
    UPDATE public.students SET full_name = 'Hacked' WHERE github_username = 'assigned-one';
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    IF updated_count <> 0 THEN
      RAISE EXCEPTION 'mentor could update a student';
    END IF;
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  SELECT count(*) INTO assignment_count FROM public.mentor_students;
  IF assignment_count <> 2 THEN
    RAISE EXCEPTION 'mentor could not read only their own assignments';
  END IF;

  SELECT id INTO other_mentor FROM public.mentors WHERE user_id = '55555555-5555-5555-5555-555555555555';
  IF other_mentor IS NOT NULL THEN
    RAISE EXCEPTION 'mentor could read another mentor profile';
  END IF;

  SELECT id INTO assigned_student FROM public.students WHERE github_username = 'assigned-one';

  BEGIN
    PERFORM public.assign_student_to_mentor(assigned_student, public.current_mentor_id());
    RAISE EXCEPTION 'mentor could assign a student';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM = 'mentor could assign a student' THEN
        RAISE;
      END IF;
  END;

  BEGIN
    INSERT INTO public.mentor_students (mentor_id, student_id)
    VALUES (public.current_mentor_id(), assigned_student);
    RAISE EXCEPTION 'mentor could insert an assignment';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
    WHEN unique_violation THEN
      NULL;
  END;
END
$$;
RESET ROLE;

-- Contribution records for assigned students.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  student_one uuid;
  student_two uuid;
  repository_id uuid;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO student_two FROM public.students WHERE github_username = 'assigned-two';

  INSERT INTO public.repositories (github_repo_id, owner, name, full_name, html_url)
  VALUES (9001, 'example-org', 'tracker', 'example-org/tracker', 'https://github.com/example-org/tracker')
  RETURNING id INTO repository_id;

  INSERT INTO public.gsoc_organizations (name, participation_years, verified_owners)
  VALUES ('Org A', ARRAY[2025], ARRAY['example-org']);

  INSERT INTO public.gsoc_organizations (name, participation_years, verified_owners)
  VALUES ('Org B', ARRAY[2025], ARRAY['other-org']);

  INSERT INTO public.gsoc_repositories (organization_id, github_owner, github_repo)
  SELECT id, 'example-org', 'tracker'
  FROM public.gsoc_organizations
  WHERE name = 'Org A';

  INSERT INTO public.repositories (github_repo_id, owner, name, full_name, html_url)
  VALUES (9002, 'other-org', 'other', 'other-org/other', 'https://github.com/other-org/other');

  INSERT INTO public.gsoc_repositories (organization_id, github_owner, github_repo)
  SELECT id, 'other-org', 'other'
  FROM public.gsoc_organizations
  WHERE name = 'Org B';

  INSERT INTO public.pull_requests (
    github_pr_id, student_id, repository_id, number, title, state, is_merged,
    created_at_github, updated_at_github, html_url
  ) VALUES
    (9001, student_one, repository_id, 1, 'Assigned one PR', 'open', false, now(), now(), 'https://github.com/example-org/tracker/pull/1'),
    (9002, student_two, repository_id, 2, 'Assigned two PR', 'open', false, now(), now(), 'https://github.com/example-org/tracker/pull/2');

  INSERT INTO public.pull_requests (
    github_pr_id, student_id, repository_id, number, title, state, is_merged,
    created_at_github, updated_at_github, html_url
  )
  SELECT 9004, student_one, repositories.id, 1, 'Org B shared student PR', 'open', false, now(), now(), 'https://github.com/other-org/other/pull/1'
  FROM public.repositories
  WHERE full_name = 'other-org/other';

  PERFORM public.assign_organization_to_mentor(
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
    (SELECT id FROM public.mentors WHERE user_id = '33333333-3333-3333-3333-333333333333')
  );
  PERFORM public.assign_organization_to_mentor(
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org B'),
    (SELECT id FROM public.mentors WHERE user_id = '55555555-5555-5555-5555-555555555555')
  );

  INSERT INTO public.reviews (github_review_id, pull_request_id, state, submitted_at, html_url)
  SELECT 9001, id, 'COMMENTED', now(), 'https://github.com/example-org/tracker/pull/1#pullrequestreview-9001'
  FROM public.pull_requests
  WHERE title = 'Assigned one PR';

  INSERT INTO public.daily_snapshots (student_id, date, commits)
  VALUES (student_one, DATE '2026-12-22', 1);

  INSERT INTO public.sync_runs (status, total_students, successful_students, completed_at)
  VALUES ('completed', 1, 1, now());

  INSERT INTO public.student_sync_states (student_id, status, last_synced_at)
  VALUES (student_one, 'success', now());
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  pr_count integer;
  repo_count integer;
BEGIN
  SELECT count(*) INTO pr_count FROM public.pull_requests;
  IF pr_count <> 3 THEN
    RAISE EXCEPTION 'mentor could not read pull requests for assigned students';
  END IF;

  SELECT count(*) INTO repo_count FROM public.repositories WHERE full_name = 'example-org/tracker';
  IF repo_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not read a repository contributed to by an assigned student';
  END IF;

  BEGIN
    INSERT INTO public.pull_requests (
      github_pr_id, student_id, repository_id, number, title, state,
      created_at_github, updated_at_github, html_url
    )
    SELECT 9003, students.id, repositories.id, 3, 'Blocked PR', 'open', now(), now(), 'https://github.com/example-org/tracker/pull/3'
    FROM public.students, public.repositories
    WHERE students.github_username = 'assigned-one'
      AND repositories.full_name = 'example-org/tracker';
    RAISE EXCEPTION 'mentor could insert a pull request';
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
  review_count integer;
  snapshot_count integer;
  sync_count integer;
  sync_state_count integer;
BEGIN
  SELECT count(*) INTO review_count FROM public.reviews;
  IF review_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not read GitHub review records';
  END IF;

  SELECT count(*) INTO snapshot_count FROM public.daily_snapshots;
  IF snapshot_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not read daily snapshots';
  END IF;

  SELECT count(*) INTO sync_count FROM public.sync_runs;
  IF sync_count <> 0 THEN
    RAISE EXCEPTION 'mentor could read sync runs';
  END IF;

  SELECT count(*) INTO sync_state_count FROM public.student_sync_states;
  IF sync_state_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not read student sync states';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  student_count integer;
  pr_count integer;
BEGIN
  SELECT count(*) INTO student_count FROM public.students;
  IF student_count <> 2 THEN
    RAISE EXCEPTION 'another mentor could not read cohort students';
  END IF;

  SELECT count(*) INTO pr_count FROM public.pull_requests;
  IF pr_count <> 3 THEN
    RAISE EXCEPTION 'another mentor could not read cohort pull requests';
  END IF;
END
$$;
RESET ROLE;

-- Manual mentor pull request reviews.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  assigned_pr uuid;
  other_pr uuid;
  org_a uuid;
  org_b uuid;
  saved public.mentor_pr_reviews;
  review_count integer;
  event_count integer;
BEGIN
  SELECT id INTO assigned_pr FROM public.pull_requests WHERE title = 'Assigned one PR';
  SELECT id INTO other_pr FROM public.pull_requests WHERE title = 'Org B shared student PR';
  SELECT id INTO org_a FROM public.gsoc_organizations WHERE name = 'Org A';
  SELECT id INTO org_b FROM public.gsoc_organizations WHERE name = 'Org B';

  saved := public.set_mentor_pr_review_status(assigned_pr, true, org_a);
  IF saved.status IS NOT TRUE OR saved.reviewed_by <> '33333333-3333-3333-3333-333333333333' THEN
    RAISE EXCEPTION 'mentor could not mark an assigned student pull request reviewed';
  END IF;

  PERFORM public.set_mentor_pr_review_status(assigned_pr, false, org_a);
  saved := public.set_mentor_pr_review_status(assigned_pr, true, org_a);

  BEGIN
    PERFORM public.set_mentor_pr_review_status(other_pr, true, org_b);
    RAISE EXCEPTION 'mentor could review a pull request in an unassigned organization';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%unassigned organization%' THEN
        RAISE;
      END IF;
  END;

  SELECT count(*) INTO review_count FROM public.mentor_pr_reviews WHERE pull_request_id = assigned_pr;
  IF review_count <> 1 THEN
    RAISE EXCEPTION 'mentor review tracking created a duplicate record';
  END IF;

  SELECT count(*) INTO event_count
  FROM public.mentor_pr_review_events
  WHERE mentor_pr_review_id = saved.id;
  IF event_count <> 3 THEN
    RAISE EXCEPTION 'review history did not retain previous status changes';
  END IF;

  BEGIN
    INSERT INTO public.mentor_pr_reviews (mentor_id, student_id, pull_request_id, status)
    VALUES (saved.mentor_id, saved.student_id, other_pr, true);
    RAISE EXCEPTION 'mentor could insert a review record directly';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  assigned_pr uuid;
  review_count integer;
BEGIN
  SELECT id INTO assigned_pr FROM public.pull_requests WHERE title = 'Assigned one PR';

  SELECT count(*) INTO review_count FROM public.mentor_pr_reviews;
  IF review_count <> 0 THEN
    RAISE EXCEPTION 'another mentor could read review records';
  END IF;

  BEGIN
    PERFORM public.set_mentor_pr_review_status(
      assigned_pr,
      true,
      (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A')
    );
    RAISE EXCEPTION 'another mentor could review an unassigned student pull request';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%another mentor could review%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  review_count integer;
  event_count integer;
BEGIN
  SELECT count(*) INTO review_count FROM public.mentor_pr_reviews;
  IF review_count <> 1 THEN
    RAISE EXCEPTION 'admin could not inspect mentor review records';
  END IF;

  SELECT count(*) INTO event_count FROM public.mentor_pr_review_events;
  IF event_count <> 3 THEN
    RAISE EXCEPTION 'admin could not inspect mentor review history';
  END IF;
END
$$;
RESET ROLE;

-- Mentor notes and goals while both students are assigned to mentor one.
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.mentor_student_notes;
    RAISE EXCEPTION 'anon was able to read mentor_student_notes';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
  BEGIN
    PERFORM 1 FROM public.mentor_student_goals;
    RAISE EXCEPTION 'anon was able to read mentor_student_goals';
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
  student_one uuid;
  mentor_one uuid;
  saved_note public.mentor_student_notes;
  saved_goal public.mentor_student_goals;
  first_completed timestamptz;
  note_count integer;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  mentor_one := public.current_mentor_id();

  INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, title, content)
  VALUES (
    mentor_one,
    student_one,
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
    'progress',
    'First observation',
    'Opened a documentation pull request.'
  )
  RETURNING * INTO saved_note;

  IF saved_note.created_by <> '33333333-3333-3333-3333-333333333333' THEN
    RAISE EXCEPTION 'mentor note author was not set from the signed-in user';
  END IF;

  UPDATE public.mentor_student_notes
  SET content = 'Opened a documentation pull request and asked for review.'
  WHERE id = saved_note.id;

  INSERT INTO public.mentor_student_goals (mentor_id, student_id, organization_id, title, status, priority, due_date)
  VALUES (
    mentor_one,
    student_one,
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
    'Open a second pull request',
    'pending',
    'high',
    DATE '2026-12-01'
  )
  RETURNING * INTO saved_goal;

  UPDATE public.mentor_student_goals
  SET status = 'completed'
  WHERE id = saved_goal.id
  RETURNING completed_at INTO first_completed;

  IF first_completed IS NULL THEN
    RAISE EXCEPTION 'completing a goal did not set completed_at';
  END IF;

  UPDATE public.mentor_student_goals
  SET title = 'Open a second pull request'
  WHERE id = saved_goal.id;

  SELECT completed_at INTO first_completed
  FROM public.mentor_student_goals
  WHERE id = saved_goal.id;
  IF first_completed IS NULL THEN
    RAISE EXCEPTION 'completed goals did not retain completed_at';
  END IF;

  UPDATE public.mentor_student_goals
  SET status = 'in_progress'
  WHERE id = saved_goal.id;

  SELECT completed_at INTO first_completed
  FROM public.mentor_student_goals
  WHERE id = saved_goal.id;
  IF first_completed IS NOT NULL THEN
    RAISE EXCEPTION 'reopening a goal did not clear completed_at';
  END IF;

  BEGIN
    UPDATE public.mentor_student_notes
    SET mentor_id = '00000000-0000-0000-0000-000000000099'
    WHERE id = saved_note.id;
    RAISE EXCEPTION 'mentor could change a note mentor identity';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%mentor could change%' THEN
        RAISE;
      END IF;
  END;

  SELECT count(*) INTO note_count FROM public.mentor_student_notes;
  IF note_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not read their own notes';
  END IF;

  INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, content)
  VALUES (
    mentor_one,
    student_one,
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
    'general',
    'Temporary note for delete check.'
  );
  DELETE FROM public.mentor_student_notes
  WHERE content = 'Temporary note for delete check.';
  GET DIAGNOSTICS note_count = ROW_COUNT;
  IF note_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not delete their own note';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  student_one uuid;
  mentor_two uuid;
  note_count integer;
  goal_count integer;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  mentor_two := public.current_mentor_id();

  SELECT count(*) INTO note_count FROM public.mentor_student_notes;
  IF note_count <> 0 THEN
    RAISE EXCEPTION 'another mentor could read private notes';
  END IF;

  SELECT count(*) INTO goal_count FROM public.mentor_student_goals;
  IF goal_count <> 0 THEN
    RAISE EXCEPTION 'another mentor could read private goals';
  END IF;

  BEGIN
    INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, content)
    VALUES (
      mentor_two,
      student_one,
      (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
      'general',
      'Should not be stored.'
    );
    RAISE EXCEPTION 'another mentor could create a note for an unassigned student';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
    WHEN check_violation THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  student_one uuid;
  mentor_two uuid;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO mentor_two FROM public.mentors WHERE user_id = '55555555-5555-5555-5555-555555555555';

  BEGIN
    INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, content)
    VALUES (
      COALESCE(mentor_two, '00000000-0000-0000-0000-000000000099'),
      student_one,
      (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
      'general',
      'Forged mentor identity.'
    );
    RAISE EXCEPTION 'mentor could forge another mentor id on a note';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
    WHEN check_violation THEN
      NULL;
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%mentor could forge%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  note_count integer;
  goal_count integer;
BEGIN
  SELECT count(*) INTO note_count FROM public.mentor_student_notes;
  IF note_count <> 1 THEN
    RAISE EXCEPTION 'admin could not inspect mentor notes';
  END IF;

  SELECT count(*) INTO goal_count FROM public.mentor_student_goals;
  IF goal_count <> 1 THEN
    RAISE EXCEPTION 'admin could not inspect mentor goals';
  END IF;

  BEGIN
    INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, content)
    SELECT mentor_id, student_id, organization_id, 'general', 'Admin should not write notes.'
    FROM public.mentor_student_notes
    LIMIT 1;
    RAISE EXCEPTION 'admin could insert a mentoring note';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
    WHEN check_violation THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  student_one uuid;
  student_two uuid;
  mentor_two uuid;
  assigned public.mentor_students;
  active_count integer;
  history_count integer;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO student_two FROM public.students WHERE github_username = 'assigned-two';
  SELECT id INTO mentor_two FROM public.mentors WHERE user_id = '55555555-5555-5555-5555-555555555555';

  assigned := public.assign_student_to_mentor(student_one, mentor_two);
  IF assigned.mentor_id <> mentor_two THEN
    RAISE EXCEPTION 'admin could not change a student mentor';
  END IF;

  SELECT count(*) INTO history_count
  FROM public.mentor_students
  WHERE student_id = student_one AND unassigned_at IS NOT NULL;
  IF history_count <> 1 THEN
    RAISE EXCEPTION 'changing a mentor did not retain assignment history';
  END IF;

  PERFORM public.unassign_student_from_mentor(student_two);

  SELECT count(*) INTO active_count
  FROM public.mentor_students
  WHERE student_id = student_two AND unassigned_at IS NULL;
  IF active_count <> 0 THEN
    RAISE EXCEPTION 'admin could not remove a mentor assignment';
  END IF;

  SELECT count(*) INTO history_count
  FROM public.mentor_students
  WHERE student_id = student_two;
  IF history_count <> 1 THEN
    RAISE EXCEPTION 'removing an assignment deleted history';
  END IF;

  PERFORM public.assign_organization_to_mentor(
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
    mentor_two
  );
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  student_count integer;
BEGIN
  SELECT count(*) INTO student_count FROM public.students;
  IF student_count <> 2 THEN
    RAISE EXCEPTION 'mentor could not read cohort students after reassignment or removal';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  note_count integer;
  student_one uuid;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';

  SELECT count(*) INTO note_count FROM public.mentor_student_notes;
  IF note_count <> 1 THEN
    RAISE EXCEPTION 'previous mentor lost access to their own historical notes';
  END IF;

  SELECT count(*) INTO note_count
  FROM public.mentor_additional_students
  WHERE student_id = student_one AND is_active;
  IF note_count <> 1 THEN
    RAISE EXCEPTION 'student with mentoring history was not kept as an additional student after organization reassignment';
  END IF;

  UPDATE public.mentor_student_notes
  SET content = 'Changed after reassignment as an additional student.'
  WHERE student_id = COALESCE(student_one, (SELECT student_id FROM public.mentor_student_notes LIMIT 1));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'previous mentor could not continue notes after organization reassignment';
  END IF;

  INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, content)
  VALUES (
    public.current_mentor_id(),
    COALESCE(student_one, (SELECT student_id FROM public.mentor_student_notes LIMIT 1)),
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
    'general',
    'Additional student note after organization reassignment.'
  );
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  note_count integer;
  student_one uuid;
BEGIN
  SELECT count(*) INTO note_count FROM public.mentor_student_notes;
  IF note_count <> 0 THEN
    RAISE EXCEPTION 'new mentor could read the previous mentor private notes';
  END IF;

  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, content)
  VALUES (
    public.current_mentor_id(),
    student_one,
    (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
    'meeting',
    'New mentor meeting note.'
  );
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  note_count integer;
BEGIN
  SELECT count(*) INTO note_count FROM public.mentor_student_notes;
  IF note_count <> 3 THEN
    RAISE EXCEPTION 'admin could not inspect notes after reassignment';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  student_count integer;
BEGIN
  SELECT count(*) INTO student_count FROM public.students WHERE github_username = 'assigned-two';
  IF student_count <> 1 THEN
    RAISE EXCEPTION 'another mentor could not read a cohort student after reassignment';
  END IF;

  SELECT count(*) INTO student_count FROM public.students WHERE github_username = 'assigned-one';
  IF student_count <> 1 THEN
    RAISE EXCEPTION 'the current mentor could not read the reassigned student';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  pr_count integer;
BEGIN
  SELECT count(*) INTO pr_count FROM public.pull_requests;
  IF pr_count <> 3 THEN
    RAISE EXCEPTION 'mentor could not read cohort pull requests after reassignment';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  pr_count integer;
BEGIN
  SELECT count(*) INTO pr_count
  FROM public.pull_requests
  WHERE title = 'Assigned one PR';
  IF pr_count <> 1 THEN
    RAISE EXCEPTION 'the current mentor could not read the reassigned student pull request';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  assigned_pr uuid;
BEGIN
  SELECT id INTO assigned_pr FROM public.pull_requests WHERE title = 'Assigned one PR';
  BEGIN
    PERFORM public.set_mentor_pr_review_status(
      COALESCE(assigned_pr, '00000000-0000-0000-0000-000000000001'),
      false,
      (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A')
    );
    RAISE EXCEPTION 'previous mentor could still change a reassigned student review';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%previous mentor could still%' THEN
        RAISE;
      END IF;
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  assigned_pr uuid;
  review_status boolean;
BEGIN
  SELECT id INTO assigned_pr FROM public.pull_requests WHERE title = 'Assigned one PR';

  UPDATE public.pull_requests
  SET state = 'closed', closed_at = now(), updated_at_github = now()
  WHERE id = assigned_pr;

  SELECT status INTO review_status
  FROM public.mentor_pr_reviews
  WHERE pull_request_id = assigned_pr;
  IF review_status IS NOT TRUE THEN
    RAISE EXCEPTION 'closing a pull request erased the mentor review record';
  END IF;

  UPDATE public.pull_requests
  SET state = 'open', closed_at = NULL, updated_at_github = now()
  WHERE id = assigned_pr;

  SELECT status INTO review_status
  FROM public.mentor_pr_reviews
  WHERE pull_request_id = assigned_pr;
  IF review_status IS NOT TRUE THEN
    RAISE EXCEPTION 'reopening a pull request erased the previous mentor review status';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  pr_count integer;
BEGIN
  SELECT count(*) INTO pr_count FROM public.pull_requests;
  IF pr_count <> 3 THEN
    RAISE EXCEPTION 'admin could not read pull requests after mentor workspace policies';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
DO $$
DECLARE
  student_count integer;
  note_count integer;
  goal_count integer;
  review_count integer;
BEGIN
  SELECT count(*) INTO student_count FROM public.students;
  IF student_count <> 0 THEN
    RAISE EXCEPTION 'inactive mentor could read students';
  END IF;

  SELECT count(*) INTO note_count FROM public.mentor_student_notes;
  IF note_count <> 0 THEN
    RAISE EXCEPTION 'inactive mentor could read mentoring notes';
  END IF;

  SELECT count(*) INTO goal_count FROM public.mentor_student_goals;
  IF goal_count <> 0 THEN
    RAISE EXCEPTION 'inactive mentor could read mentoring goals';
  END IF;

  SELECT count(*) INTO review_count FROM public.mentor_pr_reviews;
  IF review_count <> 0 THEN
    RAISE EXCEPTION 'inactive mentor could read pull request reviews';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
DO $$
DECLARE
  assignment_count integer;
BEGIN
  SELECT count(*) INTO assignment_count FROM public.mentor_students;
  IF assignment_count <> 0 THEN
    RAISE EXCEPTION 'unrelated authenticated user could read mentor assignments';
  END IF;
END
$$;
RESET ROLE;

-- Inactive administrators must not assign or unassign students through RPCs.
INSERT INTO auth.users (id, email) VALUES
  ('66666666-6666-6666-6666-666666666666', 'inactive-admin@example.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.admins (user_id, email, is_active)
VALUES ('66666666-6666-6666-6666-666666666666', 'inactive-admin@example.com', false)
ON CONFLICT (user_id) DO UPDATE SET is_active = false;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);
DO $$
DECLARE
  assigned_student uuid;
  mentor_one uuid;
BEGIN
  IF public.is_admin() THEN
    RAISE EXCEPTION 'inactive administrator was treated as an active admin';
  END IF;

  SELECT id INTO assigned_student FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO mentor_one FROM public.mentors WHERE user_id = '33333333-3333-3333-3333-333333333333';

  BEGIN
    PERFORM public.assign_student_to_mentor(assigned_student, mentor_one);
    RAISE EXCEPTION 'inactive administrator could assign a student';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM = 'inactive administrator could assign a student' THEN
        RAISE;
      END IF;
      IF SQLERRM NOT LIKE '%Only administrators can assign students%' THEN
        RAISE;
      END IF;
  END;

  BEGIN
    PERFORM public.unassign_student_from_mentor(assigned_student);
    RAISE EXCEPTION 'inactive administrator could unassign a student';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM = 'inactive administrator could unassign a student' THEN
        RAISE;
      END IF;
      IF SQLERRM NOT LIKE '%Only administrators can remove mentor assignments%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

-- Phase 7 administrator directory and last-admin protection.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  admin_count integer;
BEGIN
  SELECT count(*) INTO admin_count FROM public.admins;
  IF admin_count < 1 THEN
    RAISE EXCEPTION 'admin could not list administrator accounts';
  END IF;

  BEGIN
    UPDATE public.admins SET is_active = false WHERE user_id = '11111111-1111-1111-1111-111111111111';
    RAISE EXCEPTION 'last active administrator was deactivated';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
    WHEN raise_exception THEN
      IF SQLERRM = 'last active administrator was deactivated' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  admin_count integer;
BEGIN
  SELECT count(*) INTO admin_count FROM public.admins;
  IF admin_count <> 0 THEN
    RAISE EXCEPTION 'mentor could read administrator accounts';
  END IF;
END
$$;
RESET ROLE;

DO $$
BEGIN
  BEGIN
    UPDATE public.admins
    SET is_active = false
    WHERE user_id = '11111111-1111-1111-1111-111111111111';
    RAISE EXCEPTION 'last active administrator was deactivated';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM = 'last active administrator was deactivated' THEN
        RAISE;
      END IF;
      IF SQLERRM NOT LIKE '%last active administrator%' THEN
        RAISE;
      END IF;
  END;
END
$$;

-- Phase 8 organization mapping, assignment, and dynamic membership.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  org_a uuid;
  org_b uuid;
  mapped uuid;
  directory_count integer;
  unique_students integer;
  mentor_one uuid;
  assigned public.mentor_organizations;
BEGIN
  SELECT id INTO org_a FROM public.gsoc_organizations WHERE name = 'Org A';
  SELECT id INTO org_b FROM public.gsoc_organizations WHERE name = 'Org B';
  SELECT id INTO mentor_one FROM public.mentors WHERE user_id = '33333333-3333-3333-3333-333333333333';

  mapped := public.gsoc_organization_id_for_identity('example-org', 'tracker');
  IF mapped IS DISTINCT FROM org_a THEN
    RAISE EXCEPTION 'unique registered repository did not map to Org A';
  END IF;

  INSERT INTO public.gsoc_organizations (name, participation_years, verified_owners)
  VALUES ('Shared Owner One', ARRAY[2025], ARRAY['shared-owner']);
  INSERT INTO public.gsoc_organizations (name, participation_years, verified_owners)
  VALUES ('Shared Owner Two', ARRAY[2025], ARRAY['shared-owner']);
  mapped := public.gsoc_organization_id_for_identity('shared-owner', 'anything');
  IF mapped IS NOT NULL THEN
    RAISE EXCEPTION 'ambiguous verified owner was mapped to an organization';
  END IF;

  SELECT count(*) INTO directory_count FROM public.gsoc_organization_directory;
  IF directory_count < 2 THEN
    RAISE EXCEPTION 'organization directory missed organizations with student activity';
  END IF;

  SELECT gsoc_organization_directory.student_count INTO unique_students
  FROM public.gsoc_organization_directory
  WHERE organization_id = org_a;
  IF unique_students <> 2 THEN
    RAISE EXCEPTION 'organization directory student count was not unique';
  END IF;

  assigned := public.assign_organization_to_mentor(org_a, mentor_one);
  IF assigned.mentor_id <> mentor_one OR assigned.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'admin could not reassign Org A';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  membership_count integer;
  org_b_count integer;
BEGIN
  SELECT count(*) INTO membership_count
  FROM public.mentor_organization_students
  WHERE mentor_id = public.current_mentor_id();
  IF membership_count < 2 THEN
    RAISE EXCEPTION 'mentor workspace did not include students from the assigned organization';
  END IF;

  SELECT count(*) INTO org_b_count
  FROM public.mentor_organization_students
  WHERE mentor_id = public.current_mentor_id()
    AND organization_id = (SELECT id FROM public.gsoc_organizations WHERE name = 'Org B');
  IF org_b_count <> 0 THEN
    RAISE EXCEPTION 'mentor saw students from an unassigned organization';
  END IF;

  BEGIN
    PERFORM public.assign_organization_to_mentor(
      (SELECT id FROM public.gsoc_organizations WHERE name = 'Org B'),
      public.current_mentor_id()
    );
    RAISE EXCEPTION 'mentor could assign an organization to themselves';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%mentor could assign an organization%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
DO $$
DECLARE
  assignment_count integer;
BEGIN
  SELECT count(*) INTO assignment_count FROM public.mentor_organizations;
  IF assignment_count <> 0 THEN
    RAISE EXCEPTION 'unrelated authenticated user could read organization assignments';
  END IF;
END
$$;
RESET ROLE;

-- Phase 9 meetings: organization-scoped writes, history, and admin read-only access.
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.mentor_meetings;
    RAISE EXCEPTION 'anon was able to read mentor_meetings';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
  BEGIN
    PERFORM 1 FROM public.mentor_google_calendar_tokens;
    RAISE EXCEPTION 'anon was able to read mentor_google_calendar_tokens';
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
  student_one uuid;
  org_a uuid;
  org_b uuid;
  created public.mentor_meetings;
  overlap public.mentor_meetings;
  cancelled public.mentor_meetings;
  meeting_count integer;
  event_count integer;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO org_a FROM public.gsoc_organizations WHERE name = 'Org A';
  SELECT id INTO org_b FROM public.gsoc_organizations WHERE name = 'Org B';

  created := public.create_mentor_meeting(
    student_one,
    org_a,
    '1:1 session with Assigned One',
    timestamptz '2026-12-28 04:30:00+00',
    timestamptz '2026-12-28 05:00:00+00',
    'Asia/Kolkata',
    'Discuss open pull requests.',
    NULL
  );

  IF created.mentor_id <> public.current_mentor_id() OR created.status <> 'scheduled' THEN
    RAISE EXCEPTION 'mentor could not create an organization-scoped meeting';
  END IF;

  BEGIN
    overlap := public.create_mentor_meeting(
      student_one,
      org_a,
      'Overlapping session',
      timestamptz '2026-12-28 04:45:00+00',
      timestamptz '2026-12-28 05:15:00+00',
      'Asia/Kolkata',
      NULL,
      NULL
    );
    RAISE EXCEPTION 'overlapping meeting was created';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%overlapping meeting was created%' THEN
        RAISE;
      END IF;
  END;

  BEGIN
    PERFORM public.create_mentor_meeting(
      student_one,
      org_b,
      'Unassigned organization meeting',
      timestamptz '2026-12-28 06:00:00+00',
      timestamptz '2026-12-28 06:30:00+00',
      'Asia/Kolkata',
      NULL,
      NULL
    );
    RAISE EXCEPTION 'mentor created a meeting for an unassigned organization';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%unassigned organization meeting%' THEN
        RAISE;
      END IF;
  END;

  BEGIN
    INSERT INTO public.mentor_meetings (
      mentor_id, student_id, organization_id, title, start_at, end_at
    ) VALUES (
      public.current_mentor_id(),
      student_one,
      org_a,
      'Direct insert',
      timestamptz '2026-12-28 07:00:00+00',
      timestamptz '2026-12-28 07:30:00+00'
    );
    RAISE EXCEPTION 'mentor inserted a meeting row directly';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  cancelled := public.cancel_mentor_meeting(created.id);
  IF cancelled.status <> 'cancelled' OR cancelled.cancelled_at IS NULL THEN
    RAISE EXCEPTION 'cancelling a meeting did not keep a cancelled history row';
  END IF;

  SELECT count(*) INTO meeting_count FROM public.mentor_meetings WHERE id = created.id;
  IF meeting_count <> 1 THEN
    RAISE EXCEPTION 'cancelled meeting was deleted';
  END IF;

  SELECT count(*) INTO event_count
  FROM public.mentor_meeting_events
  WHERE meeting_id = created.id;
  IF event_count < 2 THEN
    RAISE EXCEPTION 'meeting history did not record creation and cancellation';
  END IF;

  created := public.create_mentor_meeting(
    student_one,
    org_a,
    'Replacement session',
    timestamptz '2026-12-28 04:30:00+00',
    timestamptz '2026-12-28 05:00:00+00',
    'Asia/Kolkata',
    NULL,
    'https://meet.google.com/example-meet'
  );
  IF created.google_calendar_sync_status <> 'manual' THEN
    RAISE EXCEPTION 'manual Meet URL was not stored';
  END IF;

  PERFORM public.set_mentor_default_meeting_url('https://meet.google.com/master-link');
  IF (
    SELECT default_meeting_url
    FROM public.mentors
    WHERE id = public.current_mentor_id()
  ) <> 'https://meet.google.com/master-link' THEN
    RAISE EXCEPTION 'mentor could not save a master meeting link';
  END IF;

  BEGIN
    UPDATE public.mentors
    SET default_meeting_url = 'https://meet.google.com/direct-write'
    WHERE id = public.current_mentor_id();
    IF FOUND THEN
      RAISE EXCEPTION 'mentor updated the master meeting link directly';
    END IF;
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  created := public.create_mentor_meeting(
    student_one,
    org_a,
    'Default link session',
    timestamptz '2026-12-28 08:00:00+00',
    timestamptz '2026-12-28 08:30:00+00',
    'Asia/Kolkata',
    NULL,
    NULL
  );
  IF created.meeting_url <> 'https://meet.google.com/master-link'
    OR created.google_calendar_sync_status <> 'manual' THEN
    RAISE EXCEPTION 'new meeting did not use the master meeting link';
  END IF;

  created := public.create_mentor_meeting(
    student_one,
    NULL,
    'All orgs session',
    timestamptz '2026-12-28 09:00:00+00',
    timestamptz '2026-12-28 09:30:00+00',
    'Asia/Kolkata',
    NULL,
    NULL
  );
  IF created.organization_id IS NOT NULL THEN
    RAISE EXCEPTION 'all orgs meeting stored an organization';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  meeting_count integer;
BEGIN
  SELECT count(*) INTO meeting_count FROM public.mentor_meetings;
  IF meeting_count <> 0 THEN
    RAISE EXCEPTION 'another mentor could read private meetings';
  END IF;

  BEGIN
    PERFORM public.cancel_mentor_meeting(
      (SELECT id FROM public.mentor_meetings LIMIT 1)
    );
    RAISE EXCEPTION 'another mentor cancelled a meeting';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%another mentor cancelled%' THEN
        RAISE;
      END IF;
    WHEN others THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  meeting_count integer;
  student_one uuid;
  org_a uuid;
BEGIN
  SELECT count(*) INTO meeting_count FROM public.mentor_meetings;
  IF meeting_count < 2 THEN
    RAISE EXCEPTION 'admin could not inspect mentor meetings';
  END IF;

  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO org_a FROM public.gsoc_organizations WHERE name = 'Org A';

  BEGIN
    PERFORM public.create_mentor_meeting(
      student_one,
      org_a,
      'Admin created meeting',
      timestamptz '2026-12-29 04:30:00+00',
      timestamptz '2026-12-29 05:00:00+00',
      'Asia/Kolkata',
      NULL,
      NULL
    );
    RAISE EXCEPTION 'admin created a meeting on behalf of a mentor';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%admin created a meeting%' THEN
        RAISE;
      END IF;
  END;

  BEGIN
    UPDATE public.mentor_meetings SET title = 'Admin edit';
    RAISE EXCEPTION 'admin updated a meeting row directly';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  BEGIN
    PERFORM public.set_mentor_default_meeting_url('https://meet.google.com/admin-link');
    RAISE EXCEPTION 'admin saved a mentor master meeting link';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%admin saved a mentor master meeting link%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

-- Phase 10 additional mentoring students.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
INSERT INTO public.students (cohort_id, github_username, full_name)
SELECT id, 'additional-one', 'Additional One'
FROM public.cohorts
WHERE name = 'Verification Cohort';
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  student_one uuid;
  additional_student uuid;
  mentor_one uuid;
  added public.mentor_additional_students;
  removed public.mentor_additional_students;
  note public.mentor_student_notes;
  goal public.mentor_student_goals;
  meeting public.mentor_meetings;
  relationship_count integer;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO additional_student FROM public.students WHERE github_username = 'additional-one';
  mentor_one := public.current_mentor_id();

  BEGIN
    INSERT INTO public.mentor_additional_students (mentor_id, student_id)
    VALUES (mentor_one, additional_student);
    RAISE EXCEPTION 'mentor inserted an additional student row directly';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  BEGIN
    PERFORM public.add_mentor_additional_students(ARRAY[student_one]);
    RAISE EXCEPTION 'mentor added an organization student as additional';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%organization student as additional%' THEN
        RAISE;
      END IF;
  END;

  SELECT * INTO added
  FROM public.add_mentor_additional_students(ARRAY[additional_student]);
  IF added.student_id <> additional_student OR added.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'mentor could not add an additional student';
  END IF;

  BEGIN
    PERFORM public.add_mentor_additional_students(ARRAY[additional_student]);
    RAISE EXCEPTION 'mentor added the same additional student twice';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%same additional student twice%' THEN
        RAISE;
      END IF;
  END;

  INSERT INTO public.mentor_student_notes (mentor_id, student_id, organization_id, note_type, content)
  VALUES (mentor_one, additional_student, NULL, 'general', 'Additional student note.')
  RETURNING * INTO note;
  IF note.organization_id IS NOT NULL THEN
    RAISE EXCEPTION 'additional student note required an organization';
  END IF;

  INSERT INTO public.mentor_student_goals (mentor_id, student_id, organization_id, title, status, priority)
  VALUES (mentor_one, additional_student, NULL, 'Additional student goal', 'pending', 'medium')
  RETURNING * INTO goal;
  IF goal.organization_id IS NOT NULL THEN
    RAISE EXCEPTION 'additional student goal required an organization';
  END IF;

  meeting := public.create_mentor_meeting(
    additional_student,
    NULL,
    '1:1 session with Additional One',
    timestamptz '2026-12-31 04:30:00+00',
    timestamptz '2026-12-31 05:00:00+00',
    'Asia/Kolkata',
    NULL,
    NULL
  );
  IF meeting.student_id <> additional_student OR meeting.organization_id IS NOT NULL THEN
    RAISE EXCEPTION 'mentor could not schedule a meeting for an additional student';
  END IF;

  SELECT count(*) INTO relationship_count
  FROM public.mentor_organization_students
  WHERE student_id = additional_student;
  IF relationship_count <> 0 THEN
    RAISE EXCEPTION 'additional student membership created organization membership';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  additional_student uuid;
  visible_count integer;
BEGIN
  SELECT id INTO additional_student FROM public.students WHERE github_username = 'additional-one';
  SELECT count(*) INTO visible_count
  FROM public.mentor_additional_students
  WHERE student_id = additional_student;
  IF visible_count <> 0 THEN
    RAISE EXCEPTION 'another mentor could read a private additional student relationship';
  END IF;

  PERFORM public.add_mentor_additional_students(ARRAY[additional_student]);
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  additional_student uuid;
  visible_count integer;
BEGIN
  SELECT id INTO additional_student FROM public.students WHERE github_username = 'additional-one';
  SELECT count(*) INTO visible_count
  FROM public.mentor_additional_students
  WHERE student_id = additional_student AND is_active;
  IF visible_count <> 2 THEN
    RAISE EXCEPTION 'admin could not inspect additional student relationships';
  END IF;

  BEGIN
    PERFORM public.add_mentor_additional_students(ARRAY[additional_student]);
    RAISE EXCEPTION 'admin added an additional student through the mentor RPC';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%admin added an additional student%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  additional_student uuid;
  mentor_one uuid;
  removed public.mentor_additional_students;
  note_count integer;
  active_count integer;
BEGIN
  SELECT id INTO additional_student FROM public.students WHERE github_username = 'additional-one';
  mentor_one := public.current_mentor_id();
  removed := public.remove_mentor_additional_student(additional_student);
  IF removed.is_active OR removed.removed_at IS NULL THEN
    RAISE EXCEPTION 'removing an additional student did not deactivate the relationship';
  END IF;

  SELECT count(*) INTO note_count
  FROM public.mentor_student_notes
  WHERE mentor_id = mentor_one AND student_id = additional_student;
  IF note_count < 1 THEN
    RAISE EXCEPTION 'removing an additional student deleted mentoring history';
  END IF;

  PERFORM public.add_mentor_additional_students(ARRAY[additional_student]);
  SELECT count(*) INTO active_count
  FROM public.mentor_additional_students
  WHERE mentor_id = mentor_one AND student_id = additional_student AND is_active;
  IF active_count <> 1 THEN
    RAISE EXCEPTION 'mentor could not add a previously removed additional student again';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
DECLARE
  org_a uuid;
  mentor_one uuid;
BEGIN
  SELECT id INTO org_a FROM public.gsoc_organizations WHERE name = 'Org A';
  SELECT id INTO mentor_one FROM public.mentors WHERE email = 'mentor@example.com';
  CREATE TEMP TABLE IF NOT EXISTS rls_mentor_ids (mentor_one uuid);
  DELETE FROM rls_mentor_ids;
  INSERT INTO rls_mentor_ids VALUES (mentor_one);
  GRANT SELECT ON TABLE rls_mentor_ids TO authenticated;
  PERFORM public.unassign_organization_from_mentor(org_a);
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  meeting_count integer;
  student_one uuid;
  org_a uuid;
BEGIN
  SELECT count(*) INTO meeting_count FROM public.mentor_meetings;
  IF meeting_count < 2 THEN
    RAISE EXCEPTION 'historical meetings disappeared after organization reassignment';
  END IF;

  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';
  SELECT id INTO org_a FROM public.gsoc_organizations WHERE name = 'Org A';

  SELECT count(*) INTO meeting_count
  FROM public.mentor_additional_students
  WHERE student_id = student_one AND is_active;
  IF meeting_count <> 1 THEN
    RAISE EXCEPTION 'student with mentoring history was not kept as an additional student after organization unassignment';
  END IF;

  SELECT count(*) INTO meeting_count
  FROM public.mentor_additional_students
  WHERE student_id = (SELECT id FROM public.students WHERE github_username = 'assigned-two')
    AND is_active;
  IF meeting_count <> 0 THEN
    RAISE EXCEPTION 'student without mentoring history was added as an additional student after organization unassignment';
  END IF;

  BEGIN
    PERFORM public.create_mentor_meeting(
      (SELECT id FROM public.students WHERE github_username = 'assigned-two'),
      org_a,
      'Meeting after unassignment',
      timestamptz '2026-12-30 04:30:00+00',
      timestamptz '2026-12-30 05:00:00+00',
      'Asia/Kolkata',
      NULL,
      NULL
    );
    RAISE EXCEPTION 'mentor created a meeting after organization unassignment';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%after organization unassignment%' THEN
        RAISE;
      END IF;
  END;

  PERFORM public.create_mentor_meeting(
    student_one,
    org_a,
    'Additional student organization meeting after unassignment',
    timestamptz '2026-12-30 04:30:00+00',
    timestamptz '2026-12-30 05:00:00+00',
    'Asia/Kolkata',
    NULL,
    NULL
  );

  PERFORM public.create_mentor_meeting(
    student_one,
    NULL,
    'Additional student meeting after unassignment',
    timestamptz '2026-12-30 09:00:00+00',
    timestamptz '2026-12-30 09:30:00+00',
    'Asia/Kolkata',
    NULL,
    NULL
  );
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
DO $$
DECLARE
  mentor_one uuid;
BEGIN
  SELECT rls_mentor_ids.mentor_one INTO mentor_one FROM rls_mentor_ids;
  BEGIN
    PERFORM public.reconcile_mentor_additional_students(mentor_one);
    RAISE EXCEPTION 'another mentor reconciled a private additional student list';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%private additional student list%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
SELECT public.assign_organization_to_mentor(
  (SELECT id FROM public.gsoc_organizations WHERE name = 'Org A'),
  (SELECT id FROM public.mentors WHERE email = 'mentor@example.com')
);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
DO $$
DECLARE
  student_one uuid;
  additional_count integer;
  organization_count integer;
BEGIN
  SELECT id INTO student_one FROM public.students WHERE github_username = 'assigned-one';

  SELECT count(*) INTO additional_count
  FROM public.mentor_additional_students
  WHERE student_id = student_one AND is_active;
  IF additional_count <> 1 THEN
    RAISE EXCEPTION 'additional student history was dropped after the organization was assigned again';
  END IF;

  SELECT count(*) INTO organization_count
  FROM public.mentor_organization_students
  WHERE student_id = student_one;
  IF organization_count < 1 THEN
    RAISE EXCEPTION 'reassigned organization student membership was not restored';
  END IF;

  BEGIN
    PERFORM public.add_mentor_additional_students(ARRAY[student_one]);
    RAISE EXCEPTION 'mentor added a current organization student as additional';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM LIKE '%current organization student as additional%' THEN
        RAISE;
      END IF;
  END;
END
$$;
RESET ROLE;

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.slack_notify_config;
    RAISE EXCEPTION 'anon was able to read slack_notify_config';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
  BEGIN
    PERFORM 1 FROM public.slack_notification_deliveries;
    RAISE EXCEPTION 'anon was able to read slack_notification_deliveries';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.slack_notify_config;
    RAISE EXCEPTION 'authenticated user was able to read slack_notify_config';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
  BEGIN
    PERFORM 1 FROM public.slack_notification_deliveries;
    RAISE EXCEPTION 'authenticated user was able to read slack_notification_deliveries';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END
$$;
RESET ROLE;

SELECT 'rls checks passed' AS result;
