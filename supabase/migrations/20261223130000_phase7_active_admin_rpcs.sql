-- Phase 7 follow-up: assignment RPCs must require an active administrator.
-- These functions are SECURITY DEFINER, so they cannot rely on is_admin()
-- table policies alone.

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
      AND is_active = true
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
      AND is_active = true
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
  'Assigns a student to one active mentor and closes any previous active assignment. Requires an active administrator.';

COMMENT ON FUNCTION public.unassign_student_from_mentor(uuid) IS
  'Closes the active mentor assignment without deleting history, the student, or the mentor. Requires an active administrator.';

REVOKE ALL ON FUNCTION public.assign_student_to_mentor(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.unassign_student_from_mentor(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_student_to_mentor(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unassign_student_from_mentor(uuid) TO authenticated;
