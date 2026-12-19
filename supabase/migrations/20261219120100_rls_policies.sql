-- Milestone 1: Row Level Security for the admin-only application.
-- Unauthenticated clients receive no table grants. Authenticated users may
-- access application data only when they are present in public.admins.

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
  );
$$;

COMMENT ON FUNCTION public.is_admin() IS
  'True when the current Auth user is on the administrator allowlist.';

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Enable RLS on every application table before writing policies.
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pull_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_sync_states ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.admins FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cohorts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.students FORCE ROW LEVEL SECURITY;
ALTER TABLE public.repositories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pull_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.issues FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commits FORCE ROW LEVEL SECURITY;
ALTER TABLE public.reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE public.daily_snapshots FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sync_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.student_sync_states FORCE ROW LEVEL SECURITY;

-- Default grants in public often include anon and authenticated. Revoke them,
-- then grant back only the operations administrators need.
REVOKE ALL ON TABLE public.admins FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.cohorts FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.students FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.repositories FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.pull_requests FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.issues FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.commits FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.reviews FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.daily_snapshots FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.sync_runs FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.student_sync_states FROM anon, authenticated, PUBLIC;

GRANT SELECT ON TABLE public.admins TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cohorts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.students TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.repositories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pull_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.issues TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commits TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reviews TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_snapshots TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sync_runs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_sync_states TO authenticated;

-- Administrators may confirm their own allowlist membership. They cannot
-- modify the allowlist through the Data API.
CREATE POLICY admins_select_own
ON public.admins
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- Application tables: explicit policies for each operation.
CREATE POLICY cohorts_admin_select
ON public.cohorts FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY cohorts_admin_insert
ON public.cohorts FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY cohorts_admin_update
ON public.cohorts FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY cohorts_admin_delete
ON public.cohorts FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY students_admin_select
ON public.students FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY students_admin_insert
ON public.students FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY students_admin_update
ON public.students FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY students_admin_delete
ON public.students FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY repositories_admin_select
ON public.repositories FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY repositories_admin_insert
ON public.repositories FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY repositories_admin_update
ON public.repositories FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY repositories_admin_delete
ON public.repositories FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY pull_requests_admin_select
ON public.pull_requests FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY pull_requests_admin_insert
ON public.pull_requests FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY pull_requests_admin_update
ON public.pull_requests FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY pull_requests_admin_delete
ON public.pull_requests FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY issues_admin_select
ON public.issues FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY issues_admin_insert
ON public.issues FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY issues_admin_update
ON public.issues FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY issues_admin_delete
ON public.issues FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY commits_admin_select
ON public.commits FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY commits_admin_insert
ON public.commits FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY commits_admin_update
ON public.commits FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY commits_admin_delete
ON public.commits FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY reviews_admin_select
ON public.reviews FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY reviews_admin_insert
ON public.reviews FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY reviews_admin_update
ON public.reviews FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY reviews_admin_delete
ON public.reviews FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY daily_snapshots_admin_select
ON public.daily_snapshots FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY daily_snapshots_admin_insert
ON public.daily_snapshots FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY daily_snapshots_admin_update
ON public.daily_snapshots FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY daily_snapshots_admin_delete
ON public.daily_snapshots FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY sync_runs_admin_select
ON public.sync_runs FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY sync_runs_admin_insert
ON public.sync_runs FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY sync_runs_admin_update
ON public.sync_runs FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY sync_runs_admin_delete
ON public.sync_runs FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY student_sync_states_admin_select
ON public.student_sync_states FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY student_sync_states_admin_insert
ON public.student_sync_states FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY student_sync_states_admin_update
ON public.student_sync_states FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY student_sync_states_admin_delete
ON public.student_sync_states FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));
