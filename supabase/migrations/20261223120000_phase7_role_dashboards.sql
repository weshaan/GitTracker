-- Phase 7: cohort-wide mentor reads, active administrator status, and
-- administrator directory access. Mentoring writes stay assignment-scoped.
-- Tracker writes stay administrator-only. GitHub sync tables are unchanged.

ALTER TABLE public.admins
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.admins
  DROP CONSTRAINT IF EXISTS admins_full_name_not_blank;

ALTER TABLE public.admins
  ADD CONSTRAINT admins_full_name_not_blank CHECK (
    full_name IS NULL OR char_length(btrim(full_name)) BETWEEN 1 AND 200
  );

COMMENT ON COLUMN public.admins.is_active IS
  'Inactive administrators cannot access the administrator console.';

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE user_id = (SELECT auth.uid())
      AND is_active = true
  );
$$;

COMMENT ON FUNCTION public.is_admin() IS
  'True when the current Auth user is an active administrator.';

CREATE OR REPLACE FUNCTION public.prevent_last_active_admin_loss()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  remaining integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_active THEN
      SELECT count(*) INTO remaining
      FROM public.admins
      WHERE is_active = true
        AND user_id <> OLD.user_id;
      IF remaining = 0 THEN
        RAISE EXCEPTION 'The last active administrator cannot be removed';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_active AND NEW.is_active = false THEN
    SELECT count(*) INTO remaining
    FROM public.admins
    WHERE is_active = true
      AND user_id <> OLD.user_id;
    IF remaining = 0 THEN
      RAISE EXCEPTION 'The last active administrator cannot be deactivated';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.prevent_last_active_admin_loss() IS
  'Blocks removal or deactivation of the last active administrator.';

DROP TRIGGER IF EXISTS admins_prevent_last_active_loss ON public.admins;
CREATE TRIGGER admins_prevent_last_active_loss
BEFORE UPDATE OF is_active OR DELETE ON public.admins
FOR EACH ROW
EXECUTE FUNCTION public.prevent_last_active_admin_loss();

DROP POLICY IF EXISTS admins_admin_select ON public.admins;
CREATE POLICY admins_admin_select
ON public.admins FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

-- Mentors may read every enrolled student and cohort. They still cannot
-- insert, update, or delete student or cohort rows.
DROP POLICY IF EXISTS students_mentor_select ON public.students;
CREATE POLICY students_mentor_select
ON public.students FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS cohorts_mentor_select ON public.cohorts;
CREATE POLICY cohorts_mentor_select
ON public.cohorts FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS pull_requests_mentor_select ON public.pull_requests;
CREATE POLICY pull_requests_mentor_select
ON public.pull_requests FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS issues_mentor_select ON public.issues;
CREATE POLICY issues_mentor_select
ON public.issues FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS commits_mentor_select ON public.commits;
CREATE POLICY commits_mentor_select
ON public.commits FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS repositories_mentor_select ON public.repositories;
CREATE POLICY repositories_mentor_select
ON public.repositories FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS reviews_mentor_select ON public.reviews;
CREATE POLICY reviews_mentor_select
ON public.reviews FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS daily_snapshots_mentor_select ON public.daily_snapshots;
CREATE POLICY daily_snapshots_mentor_select
ON public.daily_snapshots FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

DROP POLICY IF EXISTS student_sync_states_mentor_select ON public.student_sync_states;
CREATE POLICY student_sync_states_mentor_select
ON public.student_sync_states FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));
