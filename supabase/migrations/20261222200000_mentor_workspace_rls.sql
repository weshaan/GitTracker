-- Phase 3: mentors may read contribution records for students currently
-- assigned to them. Administrators keep the existing allowlist policies.
-- Mentors still cannot write tracker data or read unassigned students.

CREATE OR REPLACE FUNCTION public.is_assigned_student(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT p_student_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.mentor_students
      WHERE mentor_students.student_id = p_student_id
        AND mentor_students.unassigned_at IS NULL
        AND mentor_students.mentor_id = (SELECT public.current_mentor_id())
    );
$$;

COMMENT ON FUNCTION public.is_assigned_student(uuid) IS
  'True when the given student is currently assigned to the signed-in active mentor.';

REVOKE ALL ON FUNCTION public.is_assigned_student(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_assigned_student(uuid) TO authenticated;

CREATE POLICY pull_requests_mentor_select
ON public.pull_requests FOR SELECT TO authenticated
USING ((SELECT public.is_assigned_student(student_id)));

CREATE POLICY issues_mentor_select
ON public.issues FOR SELECT TO authenticated
USING ((SELECT public.is_assigned_student(student_id)));

CREATE POLICY commits_mentor_select
ON public.commits FOR SELECT TO authenticated
USING ((SELECT public.is_assigned_student(student_id)));

CREATE POLICY repositories_mentor_select
ON public.repositories FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.pull_requests
    WHERE pull_requests.repository_id = repositories.id
      AND public.is_assigned_student(pull_requests.student_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.issues
    WHERE issues.repository_id = repositories.id
      AND public.is_assigned_student(issues.student_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.commits
    WHERE commits.repository_id = repositories.id
      AND public.is_assigned_student(commits.student_id)
  )
);

-- Mentors need the GSoC mapping to distinguish registered organisations from
-- other GitHub owners. They cannot change that mapping.
CREATE POLICY gsoc_organizations_mentor_select
ON public.gsoc_organizations FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));

CREATE POLICY gsoc_repositories_mentor_select
ON public.gsoc_repositories FOR SELECT TO authenticated
USING ((SELECT public.is_active_mentor()));
