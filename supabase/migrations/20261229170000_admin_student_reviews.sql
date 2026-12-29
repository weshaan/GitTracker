-- Admin-authored student reviews. Visible to administrators and mentors
-- who currently work with the student. Records stay with the admin who wrote them.

CREATE TABLE public.admin_student_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE RESTRICT,
  note_type text NOT NULL DEFAULT 'general',
  title text,
  content text NOT NULL,
  author_name text NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_student_reviews_type_valid CHECK (
    note_type IN ('general', 'meeting', 'progress', 'concern', 'achievement')
  ),
  CONSTRAINT admin_student_reviews_title_length CHECK (
    title IS NULL OR char_length(btrim(title)) BETWEEN 1 AND 200
  ),
  CONSTRAINT admin_student_reviews_content_length CHECK (
    char_length(btrim(content)) BETWEEN 1 AND 8000
  )
);

COMMENT ON TABLE public.admin_student_reviews IS
  'Administrator observations about a student. Separate from mentor mentoring notes.';

CREATE INDEX admin_student_reviews_student_id_idx
  ON public.admin_student_reviews (student_id, created_at DESC);

CREATE INDEX admin_student_reviews_created_by_idx
  ON public.admin_student_reviews (created_by, created_at DESC);

CREATE TRIGGER admin_student_reviews_set_updated_at
BEFORE UPDATE ON public.admin_student_reviews
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_admin_student_review_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = (SELECT auth.uid());
    IF NEW.created_by IS NULL THEN
      RAISE EXCEPTION 'A signed-in administrator is required to create admin reviews';
    END IF;
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only administrators can create admin reviews';
    END IF;
    SELECT COALESCE(NULLIF(btrim(full_name), ''), email)
    INTO NEW.author_name
    FROM public.admins
    WHERE user_id = NEW.created_by;
    IF NEW.author_name IS NULL THEN
      RAISE EXCEPTION 'Administrator profile not found';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.student_id <> OLD.student_id THEN
      RAISE EXCEPTION 'Admin review identity cannot be changed';
    END IF;
    IF NEW.created_by <> OLD.created_by THEN
      RAISE EXCEPTION 'Admin review identity cannot be changed';
    END IF;
  END IF;

  NEW.title = NULLIF(btrim(COALESCE(NEW.title, '')), '');
  NEW.content = btrim(NEW.content);

  RETURN NEW;
END;
$$;

CREATE TRIGGER admin_student_reviews_enforce_identity
BEFORE INSERT OR UPDATE ON public.admin_student_reviews
FOR EACH ROW
EXECUTE FUNCTION public.enforce_admin_student_review_identity();

ALTER TABLE public.admin_student_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_student_reviews FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.admin_student_reviews FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_student_reviews TO authenticated;

CREATE POLICY admin_student_reviews_admin_select
ON public.admin_student_reviews FOR SELECT TO authenticated
USING (public.is_admin());

CREATE POLICY admin_student_reviews_mentor_select
ON public.admin_student_reviews FOR SELECT TO authenticated
USING (
  public.current_mentor_id() IS NOT NULL
  AND (
    public.is_assigned_student(student_id)
    OR EXISTS (
      SELECT 1
      FROM public.mentor_additional_students AS mas
      WHERE mas.mentor_id = public.current_mentor_id()
        AND mas.student_id = admin_student_reviews.student_id
        AND mas.is_active
    )
  )
);

CREATE POLICY admin_student_reviews_admin_insert
ON public.admin_student_reviews FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

CREATE POLICY admin_student_reviews_admin_update
ON public.admin_student_reviews FOR UPDATE TO authenticated
USING (public.is_admin() AND created_by = (SELECT auth.uid()))
WITH CHECK (public.is_admin() AND created_by = (SELECT auth.uid()));

CREATE POLICY admin_student_reviews_admin_delete
ON public.admin_student_reviews FOR DELETE TO authenticated
USING (public.is_admin() AND created_by = (SELECT auth.uid()));