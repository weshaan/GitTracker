-- Administrator feedback on mentor mentoring notes. Mentors acknowledge comments
-- in-app so administrators can see whether feedback was received.

CREATE TABLE public.mentor_note_admin_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id uuid NOT NULL REFERENCES public.mentor_student_notes (id) ON DELETE CASCADE,
  mentor_id uuid NOT NULL REFERENCES public.mentors (id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE RESTRICT,
  content text NOT NULL,
  author_name text NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  CONSTRAINT mentor_note_admin_comments_content_length CHECK (
    char_length(btrim(content)) BETWEEN 1 AND 4000
  ),
  CONSTRAINT mentor_note_admin_comments_acknowledged_pair CHECK (
    (acknowledged_at IS NULL AND acknowledged_by IS NULL)
    OR (acknowledged_at IS NOT NULL AND acknowledged_by IS NOT NULL)
  )
);

COMMENT ON TABLE public.mentor_note_admin_comments IS
  'Administrator comments on a mentor mentoring note. Mentors acknowledge comments when they have addressed the feedback.';

CREATE INDEX mentor_note_admin_comments_note_id_idx
  ON public.mentor_note_admin_comments (note_id, created_at ASC);

CREATE INDEX mentor_note_admin_comments_mentor_pending_idx
  ON public.mentor_note_admin_comments (mentor_id)
  WHERE acknowledged_at IS NULL;

CREATE INDEX mentor_note_admin_comments_student_id_idx
  ON public.mentor_note_admin_comments (student_id, created_at DESC);

CREATE TRIGGER mentor_note_admin_comments_set_updated_at
BEFORE UPDATE ON public.mentor_note_admin_comments
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_mentor_note_admin_comment_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  note_mentor_id uuid;
  note_student_id uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT mentor_id, student_id
    INTO note_mentor_id, note_student_id
    FROM public.mentor_student_notes
    WHERE id = NEW.note_id;

    IF note_mentor_id IS NULL THEN
      RAISE EXCEPTION 'Mentoring note not found';
    END IF;

    NEW.mentor_id = note_mentor_id;
    NEW.student_id = note_student_id;
    NEW.created_by = (SELECT auth.uid());
    IF NEW.created_by IS NULL THEN
      RAISE EXCEPTION 'A signed-in administrator is required to comment on mentoring notes';
    END IF;
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only administrators can comment on mentoring notes';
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
    IF NEW.note_id <> OLD.note_id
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

CREATE TRIGGER mentor_note_admin_comments_enforce_identity
BEFORE INSERT OR UPDATE ON public.mentor_note_admin_comments
FOR EACH ROW
EXECUTE FUNCTION public.enforce_mentor_note_admin_comment_identity();

CREATE OR REPLACE FUNCTION public.acknowledge_mentor_note_admin_comment(p_comment_id uuid)
RETURNS public.mentor_note_admin_comments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mentor_user_id uuid;
  result public.mentor_note_admin_comments;
BEGIN
  IF p_comment_id IS NULL THEN
    RAISE EXCEPTION 'Comment is required';
  END IF;

  SELECT m.user_id
  INTO mentor_user_id
  FROM public.mentor_note_admin_comments AS c
  INNER JOIN public.mentors AS m ON m.id = c.mentor_id
  WHERE c.id = p_comment_id;

  IF mentor_user_id IS NULL THEN
    RAISE EXCEPTION 'Comment not found';
  END IF;

  IF mentor_user_id <> (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Only the mentor who wrote the note can acknowledge this comment';
  END IF;

  UPDATE public.mentor_note_admin_comments
  SET
    acknowledged_at = now(),
    acknowledged_by = (SELECT auth.uid())
  WHERE id = p_comment_id
    AND acknowledged_at IS NULL
  RETURNING * INTO result;

  IF result.id IS NULL THEN
    SELECT * INTO result
    FROM public.mentor_note_admin_comments
    WHERE id = p_comment_id;

    IF result.id IS NULL THEN
      RAISE EXCEPTION 'Comment not found';
    END IF;
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.acknowledge_mentor_note_admin_comment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.acknowledge_mentor_note_admin_comment(uuid) TO authenticated;

ALTER TABLE public.mentor_note_admin_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_note_admin_comments FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mentor_note_admin_comments FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, DELETE ON TABLE public.mentor_note_admin_comments TO authenticated;

CREATE POLICY mentor_note_admin_comments_admin_select
ON public.mentor_note_admin_comments FOR SELECT TO authenticated
USING (public.is_admin());

CREATE POLICY mentor_note_admin_comments_mentor_select
ON public.mentor_note_admin_comments FOR SELECT TO authenticated
USING (mentor_id = public.current_mentor_id());

CREATE POLICY mentor_note_admin_comments_admin_insert
ON public.mentor_note_admin_comments FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

CREATE POLICY mentor_note_admin_comments_admin_delete
ON public.mentor_note_admin_comments FOR DELETE TO authenticated
USING (
  public.is_admin()
  AND created_by = (SELECT auth.uid())
  AND acknowledged_at IS NULL
);