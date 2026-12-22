-- Phase 2: mentor-student allocation with retained assignment history.
-- A student may have only one active primary mentor. Removing an assignment
-- closes the current row instead of deleting the student, mentor, or history.

CREATE TABLE public.mentor_students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES public.mentors (id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  assigned_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  unassigned_at timestamptz,
  unassigned_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  CONSTRAINT mentor_students_unassigned_after_assigned CHECK (
    unassigned_at IS NULL OR unassigned_at >= assigned_at
  )
);

COMMENT ON TABLE public.mentor_students IS
  'Mentor-student assignments. Active rows have unassigned_at IS NULL. Closed rows retain history.';

CREATE UNIQUE INDEX mentor_students_one_active_mentor_per_student
  ON public.mentor_students (student_id)
  WHERE unassigned_at IS NULL;

CREATE UNIQUE INDEX mentor_students_active_pair_key
  ON public.mentor_students (mentor_id, student_id)
  WHERE unassigned_at IS NULL;

CREATE INDEX mentor_students_mentor_id_idx
  ON public.mentor_students (mentor_id);

CREATE INDEX mentor_students_student_id_idx
  ON public.mentor_students (student_id);

CREATE INDEX mentor_students_active_mentor_idx
  ON public.mentor_students (mentor_id)
  WHERE unassigned_at IS NULL;

CREATE OR REPLACE FUNCTION public.current_mentor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT id
  FROM public.mentors
  WHERE user_id = (SELECT auth.uid())
    AND is_active = true
  LIMIT 1;
$$;

COMMENT ON FUNCTION public.current_mentor_id() IS
  'Mentor id for the current active mentor, or null.';

REVOKE ALL ON FUNCTION public.current_mentor_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_mentor_id() TO authenticated;

CREATE OR REPLACE FUNCTION public.set_mentor_assignment_actor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.assigned_by = COALESCE(NEW.assigned_by, (SELECT auth.uid()));
  ELSIF TG_OP = 'UPDATE'
    AND OLD.unassigned_at IS NULL
    AND NEW.unassigned_at IS NOT NULL THEN
    NEW.unassigned_by = COALESCE(NEW.unassigned_by, (SELECT auth.uid()));
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_students_set_actor
BEFORE INSERT OR UPDATE ON public.mentor_students
FOR EACH ROW
EXECUTE FUNCTION public.set_mentor_assignment_actor();

ALTER TABLE public.mentor_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_students FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mentor_students FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE ON TABLE public.mentor_students TO authenticated;

CREATE POLICY mentor_students_admin_select
ON public.mentor_students FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY mentor_students_admin_insert
ON public.mentor_students FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY mentor_students_admin_update
ON public.mentor_students FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY mentor_students_mentor_select
ON public.mentor_students FOR SELECT TO authenticated
USING (
  unassigned_at IS NULL
  AND mentor_id = (SELECT public.current_mentor_id())
);

-- Mentors may read only students currently assigned to them.
CREATE POLICY students_mentor_select
ON public.students FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.mentor_students
    WHERE mentor_students.student_id = students.id
      AND mentor_students.unassigned_at IS NULL
      AND mentor_students.mentor_id = (SELECT public.current_mentor_id())
  )
);

-- Mentors may read cohort names for those assigned students.
CREATE POLICY cohorts_mentor_select
ON public.cohorts FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.students
    JOIN public.mentor_students
      ON mentor_students.student_id = students.id
     AND mentor_students.unassigned_at IS NULL
    WHERE students.cohort_id = cohorts.id
      AND mentor_students.mentor_id = (SELECT public.current_mentor_id())
  )
);

CREATE OR REPLACE FUNCTION public.assign_student_to_mentor(
  p_student_id uuid,
  p_mentor_id uuid
)
RETURNS public.mentor_students
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mentor_active boolean;
  student_exists boolean;
  current_row public.mentor_students;
  inserted public.mentor_students;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE user_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'Only administrators can assign students to mentors';
  END IF;

  SELECT is_active INTO mentor_active
  FROM public.mentors
  WHERE id = p_mentor_id;

  IF mentor_active IS NULL THEN
    RAISE EXCEPTION 'Mentor not found';
  END IF;

  IF mentor_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Students can only be assigned to an active mentor';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.students WHERE id = p_student_id
  ) INTO student_exists;

  IF NOT student_exists THEN
    RAISE EXCEPTION 'Student not found';
  END IF;

  SELECT * INTO current_row
  FROM public.mentor_students
  WHERE student_id = p_student_id
    AND unassigned_at IS NULL
  FOR UPDATE;

  IF current_row.id IS NOT NULL AND current_row.mentor_id = p_mentor_id THEN
    RETURN current_row;
  END IF;

  IF current_row.id IS NOT NULL THEN
    UPDATE public.mentor_students
    SET unassigned_at = now(),
        unassigned_by = (SELECT auth.uid())
    WHERE id = current_row.id;
  END IF;

  INSERT INTO public.mentor_students (mentor_id, student_id, assigned_by)
  VALUES (p_mentor_id, p_student_id, (SELECT auth.uid()))
  RETURNING * INTO inserted;

  RETURN inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.unassign_student_from_mentor(
  p_student_id uuid
)
RETURNS public.mentor_students
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_row public.mentor_students;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE user_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'Only administrators can remove mentor assignments';
  END IF;

  SELECT * INTO current_row
  FROM public.mentor_students
  WHERE student_id = p_student_id
    AND unassigned_at IS NULL
  FOR UPDATE;

  IF current_row.id IS NULL THEN
    RAISE EXCEPTION 'Student does not have an active mentor assignment';
  END IF;

  UPDATE public.mentor_students
  SET unassigned_at = now(),
      unassigned_by = (SELECT auth.uid())
  WHERE id = current_row.id
  RETURNING * INTO current_row;

  RETURN current_row;
END;
$$;

COMMENT ON FUNCTION public.assign_student_to_mentor(uuid, uuid) IS
  'Assigns a student to one active mentor and closes any previous active assignment.';

COMMENT ON FUNCTION public.unassign_student_from_mentor(uuid) IS
  'Closes the active mentor assignment without deleting history, the student, or the mentor.';

REVOKE ALL ON FUNCTION public.assign_student_to_mentor(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.unassign_student_from_mentor(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_student_to_mentor(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unassign_student_from_mentor(uuid) TO authenticated;
