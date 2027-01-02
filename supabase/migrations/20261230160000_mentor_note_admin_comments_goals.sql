-- Allow administrator feedback on mentor goals as well as mentoring notes.

ALTER TABLE public.mentor_note_admin_comments
  ALTER COLUMN note_id DROP NOT NULL;

ALTER TABLE public.mentor_note_admin_comments
  ADD COLUMN goal_id uuid REFERENCES public.mentor_student_goals (id) ON DELETE CASCADE;

ALTER TABLE public.mentor_note_admin_comments
  ADD CONSTRAINT mentor_note_admin_comments_target_check CHECK (
    (note_id IS NOT NULL AND goal_id IS NULL)
    OR (note_id IS NULL AND goal_id IS NOT NULL)
  );

CREATE INDEX mentor_note_admin_comments_goal_id_idx
  ON public.mentor_note_admin_comments (goal_id, created_at ASC)
  WHERE goal_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enforce_mentor_note_admin_comment_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  record_mentor_id uuid;
  record_student_id uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.note_id IS NOT NULL THEN
      SELECT mentor_id, student_id
      INTO record_mentor_id, record_student_id
      FROM public.mentor_student_notes
      WHERE id = NEW.note_id;

      IF record_mentor_id IS NULL THEN
        RAISE EXCEPTION 'Mentoring note not found';
      END IF;
    ELSIF NEW.goal_id IS NOT NULL THEN
      SELECT mentor_id, student_id
      INTO record_mentor_id, record_student_id
      FROM public.mentor_student_goals
      WHERE id = NEW.goal_id;

      IF record_mentor_id IS NULL THEN
        RAISE EXCEPTION 'Mentoring goal not found';
      END IF;
    ELSE
      RAISE EXCEPTION 'A mentoring note or goal is required';
    END IF;

    NEW.mentor_id = record_mentor_id;
    NEW.student_id = record_student_id;
    NEW.created_by = (SELECT auth.uid());
    IF NEW.created_by IS NULL THEN
      RAISE EXCEPTION 'A signed-in administrator is required to comment on mentoring records';
    END IF;
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only administrators can comment on mentoring records';
    END IF;

    SELECT COALESCE(NULLIF(btrim(full_name), ''), email)
    INTO NEW.author_name
    FROM public.admins
    WHERE user_id = NEW.created_by;

    IF NEW.author_name IS NULL THEN
      RAISE EXCEPTION 'Administrator profile not found';
    END IF;

    NEW.content = btrim(NEW.content);
    NEW.acknowledged_at = NULL;
    NEW.acknowledged_by = NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.note_id IS DISTINCT FROM OLD.note_id
      OR NEW.goal_id IS DISTINCT FROM OLD.goal_id
      OR NEW.mentor_id <> OLD.mentor_id
      OR NEW.student_id <> OLD.student_id
      OR NEW.created_by <> OLD.created_by
      OR NEW.author_name <> OLD.author_name THEN
      RAISE EXCEPTION 'Comment identity cannot be changed';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON TABLE public.mentor_note_admin_comments IS
  'Administrator comments on a mentor mentoring note or goal. Mentors acknowledge comments when they have addressed the feedback.';