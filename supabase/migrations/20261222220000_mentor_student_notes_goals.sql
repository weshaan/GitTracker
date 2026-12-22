-- Phase 5: mentor remarks, meeting notes, and student goals.
-- Notes and goals belong to the mentor who wrote them. Reassignment does not
-- expose a previous mentor's private records to the new mentor.

CREATE TABLE public.mentor_student_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES public.mentors (id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE RESTRICT,
  note_type text NOT NULL,
  title text,
  content text NOT NULL,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentor_student_notes_type_valid CHECK (
    note_type IN ('general', 'meeting', 'progress', 'concern', 'achievement')
  ),
  CONSTRAINT mentor_student_notes_title_length CHECK (
    title IS NULL OR char_length(btrim(title)) BETWEEN 1 AND 200
  ),
  CONSTRAINT mentor_student_notes_content_length CHECK (
    char_length(btrim(content)) BETWEEN 1 AND 8000
  )
);

COMMENT ON TABLE public.mentor_student_notes IS
  'Separate mentor observations for a student. Each row is one note; previous notes are not overwritten.';

CREATE INDEX mentor_student_notes_mentor_id_idx
  ON public.mentor_student_notes (mentor_id, created_at DESC);

CREATE INDEX mentor_student_notes_student_id_idx
  ON public.mentor_student_notes (student_id, created_at DESC);

CREATE INDEX mentor_student_notes_type_idx
  ON public.mentor_student_notes (mentor_id, student_id, note_type);

CREATE TRIGGER mentor_student_notes_set_updated_at
BEFORE UPDATE ON public.mentor_student_notes
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.mentor_student_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES public.mentors (id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'pending',
  priority text NOT NULL DEFAULT 'medium',
  due_date date,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentor_student_goals_title_length CHECK (
    char_length(btrim(title)) BETWEEN 1 AND 200
  ),
  CONSTRAINT mentor_student_goals_description_length CHECK (
    description IS NULL OR char_length(btrim(description)) BETWEEN 1 AND 4000
  ),
  CONSTRAINT mentor_student_goals_status_valid CHECK (
    status IN ('pending', 'in_progress', 'completed', 'cancelled')
  ),
  CONSTRAINT mentor_student_goals_priority_valid CHECK (
    priority IN ('low', 'medium', 'high')
  ),
  CONSTRAINT mentor_student_goals_completed_at_matches_status CHECK (
    (status = 'completed' AND completed_at IS NOT NULL)
    OR (status <> 'completed' AND completed_at IS NULL)
  )
);

COMMENT ON TABLE public.mentor_student_goals IS
  'Mentor-authored goals and next steps for an assigned student.';

CREATE INDEX mentor_student_goals_mentor_id_idx
  ON public.mentor_student_goals (mentor_id, updated_at DESC);

CREATE INDEX mentor_student_goals_student_id_idx
  ON public.mentor_student_goals (student_id, status);

CREATE INDEX mentor_student_goals_due_date_idx
  ON public.mentor_student_goals (mentor_id, due_date)
  WHERE due_date IS NOT NULL AND status IN ('pending', 'in_progress');

CREATE TRIGGER mentor_student_goals_set_updated_at
BEFORE UPDATE ON public.mentor_student_goals
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_mentor_student_record_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = (SELECT auth.uid());
    IF NEW.created_by IS NULL THEN
      RAISE EXCEPTION 'A signed-in user is required to create mentoring records';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.mentor_id <> OLD.mentor_id OR NEW.student_id <> OLD.student_id THEN
      RAISE EXCEPTION 'Mentoring record identity cannot be changed';
    END IF;
    -- Allow auth.users ON DELETE SET NULL, but block reassignment of the author.
    IF NEW.created_by IS DISTINCT FROM OLD.created_by AND NEW.created_by IS NOT NULL THEN
      RAISE EXCEPTION 'Mentoring record identity cannot be changed';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'mentor_student_notes' THEN
    NEW.title = NULLIF(btrim(COALESCE(NEW.title, '')), '');
    NEW.content = btrim(NEW.content);
  ELSIF TG_TABLE_NAME = 'mentor_student_goals' THEN
    NEW.title = btrim(NEW.title);
    NEW.description = NULLIF(btrim(COALESCE(NEW.description, '')), '');
    IF NEW.status = 'completed' THEN
      IF TG_OP = 'UPDATE' AND OLD.status = 'completed' AND OLD.completed_at IS NOT NULL THEN
        NEW.completed_at = OLD.completed_at;
      ELSE
        NEW.completed_at = COALESCE(NEW.completed_at, now());
      END IF;
    ELSE
      NEW.completed_at = NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_student_notes_enforce_identity
BEFORE INSERT OR UPDATE ON public.mentor_student_notes
FOR EACH ROW
EXECUTE FUNCTION public.enforce_mentor_student_record_identity();

CREATE TRIGGER mentor_student_goals_enforce_identity
BEFORE INSERT OR UPDATE ON public.mentor_student_goals
FOR EACH ROW
EXECUTE FUNCTION public.enforce_mentor_student_record_identity();

ALTER TABLE public.mentor_student_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_student_notes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_student_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_student_goals FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mentor_student_notes FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.mentor_student_goals FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mentor_student_notes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mentor_student_goals TO authenticated;

CREATE POLICY mentor_student_notes_admin_select
ON public.mentor_student_notes FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY mentor_student_notes_mentor_select
ON public.mentor_student_notes FOR SELECT TO authenticated
USING (mentor_id = (SELECT public.current_mentor_id()));

CREATE POLICY mentor_student_notes_mentor_insert
ON public.mentor_student_notes FOR INSERT TO authenticated
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
);

CREATE POLICY mentor_student_notes_mentor_update
ON public.mentor_student_notes FOR UPDATE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
)
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
);

CREATE POLICY mentor_student_notes_mentor_delete
ON public.mentor_student_notes FOR DELETE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
);

CREATE POLICY mentor_student_goals_admin_select
ON public.mentor_student_goals FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY mentor_student_goals_mentor_select
ON public.mentor_student_goals FOR SELECT TO authenticated
USING (mentor_id = (SELECT public.current_mentor_id()));

CREATE POLICY mentor_student_goals_mentor_insert
ON public.mentor_student_goals FOR INSERT TO authenticated
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
);

CREATE POLICY mentor_student_goals_mentor_update
ON public.mentor_student_goals FOR UPDATE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
)
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
);

CREATE POLICY mentor_student_goals_mentor_delete
ON public.mentor_student_goals FOR DELETE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (SELECT public.is_assigned_student(student_id))
);

REVOKE ALL ON FUNCTION public.enforce_mentor_student_record_identity() FROM PUBLIC;
