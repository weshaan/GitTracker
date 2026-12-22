-- Phase 4: manual mentor pull request review tracking.
-- Mentors mark stored pull requests reviewed or pending. GitHub review events
-- and reviewer identities are not used. Closing or reopening a pull request
-- does not delete review records or history.

CREATE TABLE public.mentor_pr_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES public.mentors (id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE RESTRICT,
  pull_request_id uuid NOT NULL REFERENCES public.pull_requests (id) ON DELETE CASCADE,
  status boolean NOT NULL DEFAULT false,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentor_pr_reviews_reviewed_at_matches_status CHECK (
    (status = true AND reviewed_at IS NOT NULL)
    OR (status = false AND reviewed_at IS NULL)
  )
);

COMMENT ON TABLE public.mentor_pr_reviews IS
  'Current manual mentor review status for a stored pull request. status true means reviewed.';

COMMENT ON COLUMN public.mentor_pr_reviews.status IS
  'True when the mentor has marked the pull request reviewed. Independent of GitHub open, closed, or merged state.';

CREATE UNIQUE INDEX mentor_pr_reviews_mentor_pr_key
  ON public.mentor_pr_reviews (mentor_id, pull_request_id);

CREATE INDEX mentor_pr_reviews_mentor_id_idx
  ON public.mentor_pr_reviews (mentor_id);

CREATE INDEX mentor_pr_reviews_student_id_idx
  ON public.mentor_pr_reviews (student_id);

CREATE INDEX mentor_pr_reviews_pull_request_id_idx
  ON public.mentor_pr_reviews (pull_request_id);

CREATE INDEX mentor_pr_reviews_status_idx
  ON public.mentor_pr_reviews (mentor_id, status);

CREATE TRIGGER mentor_pr_reviews_set_updated_at
BEFORE UPDATE ON public.mentor_pr_reviews
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.mentor_pr_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_pr_review_id uuid NOT NULL REFERENCES public.mentor_pr_reviews (id) ON DELETE CASCADE,
  action text NOT NULL,
  performed_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  performed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentor_pr_review_events_action_valid CHECK (
    action IN ('marked_reviewed', 'marked_pending')
  )
);

COMMENT ON TABLE public.mentor_pr_review_events IS
  'Append-only history of mentor pull request review status changes.';

CREATE INDEX mentor_pr_review_events_review_id_idx
  ON public.mentor_pr_review_events (mentor_pr_review_id, performed_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_mentor_pr_review_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  pr_student_id uuid;
BEGIN
  SELECT student_id INTO pr_student_id
  FROM public.pull_requests
  WHERE id = NEW.pull_request_id;

  IF pr_student_id IS NULL THEN
    RAISE EXCEPTION 'Pull request is not attached to a student';
  END IF;

  IF NEW.student_id <> pr_student_id THEN
    RAISE EXCEPTION 'Review student must match the pull request student';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.mentor_id <> OLD.mentor_id
      OR NEW.student_id <> OLD.student_id
      OR NEW.pull_request_id <> OLD.pull_request_id THEN
      RAISE EXCEPTION 'Review identity cannot be changed';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_pr_reviews_enforce_identity
BEFORE INSERT OR UPDATE ON public.mentor_pr_reviews
FOR EACH ROW
EXECUTE FUNCTION public.enforce_mentor_pr_review_identity();

CREATE OR REPLACE FUNCTION public.prevent_mentor_pr_review_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Review history cannot be changed';
END;
$$;

CREATE TRIGGER mentor_pr_review_events_immutable
BEFORE UPDATE ON public.mentor_pr_review_events
FOR EACH ROW
EXECUTE FUNCTION public.prevent_mentor_pr_review_event_mutation();

ALTER TABLE public.mentor_pr_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_pr_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_pr_review_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_pr_review_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mentor_pr_reviews FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.mentor_pr_review_events FROM anon, authenticated, PUBLIC;
GRANT SELECT ON TABLE public.mentor_pr_reviews TO authenticated;
GRANT SELECT ON TABLE public.mentor_pr_review_events TO authenticated;

CREATE POLICY mentor_pr_reviews_admin_select
ON public.mentor_pr_reviews FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY mentor_pr_reviews_mentor_select
ON public.mentor_pr_reviews FOR SELECT TO authenticated
USING (mentor_id = (SELECT public.current_mentor_id()));

CREATE POLICY mentor_pr_review_events_admin_select
ON public.mentor_pr_review_events FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY mentor_pr_review_events_mentor_select
ON public.mentor_pr_review_events FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.mentor_pr_reviews
    WHERE mentor_pr_reviews.id = mentor_pr_review_events.mentor_pr_review_id
      AND mentor_pr_reviews.mentor_id = (SELECT public.current_mentor_id())
  )
);

CREATE OR REPLACE FUNCTION public.set_mentor_pr_review_status(
  p_pull_request_id uuid,
  p_reviewed boolean
)
RETURNS public.mentor_pr_reviews
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid;
  mentor uuid;
  pr_student_id uuid;
  current_row public.mentor_pr_reviews;
  saved public.mentor_pr_reviews;
BEGIN
  actor := (SELECT auth.uid());
  mentor := (SELECT public.current_mentor_id());

  IF actor IS NULL OR mentor IS NULL THEN
    RAISE EXCEPTION 'Only an active mentor can update pull request reviews';
  END IF;

  IF p_reviewed IS NULL THEN
    RAISE EXCEPTION 'Review status is required';
  END IF;

  SELECT student_id INTO pr_student_id
  FROM public.pull_requests
  WHERE id = p_pull_request_id;

  IF pr_student_id IS NULL THEN
    RAISE EXCEPTION 'Pull request not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.mentor_students
    WHERE mentor_students.student_id = pr_student_id
      AND mentor_students.mentor_id = mentor
      AND mentor_students.unassigned_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Mentors can only review pull requests for currently assigned students';
  END IF;

  SELECT * INTO current_row
  FROM public.mentor_pr_reviews
  WHERE mentor_id = mentor
    AND pull_request_id = p_pull_request_id
  FOR UPDATE;

  IF current_row.id IS NULL THEN
    INSERT INTO public.mentor_pr_reviews (
      mentor_id,
      student_id,
      pull_request_id,
      status,
      reviewed_at,
      reviewed_by
    )
    VALUES (
      mentor,
      pr_student_id,
      p_pull_request_id,
      p_reviewed,
      CASE WHEN p_reviewed THEN now() ELSE NULL END,
      actor
    )
    RETURNING * INTO saved;
  ELSE
    IF current_row.status = p_reviewed THEN
      RETURN current_row;
    END IF;

    UPDATE public.mentor_pr_reviews
    SET status = p_reviewed,
        reviewed_at = CASE WHEN p_reviewed THEN now() ELSE NULL END,
        reviewed_by = actor
    WHERE id = current_row.id
    RETURNING * INTO saved;
  END IF;

  INSERT INTO public.mentor_pr_review_events (
    mentor_pr_review_id,
    action,
    performed_by
  )
  VALUES (
    saved.id,
    CASE WHEN p_reviewed THEN 'marked_reviewed' ELSE 'marked_pending' END,
    actor
  );

  RETURN saved;
END;
$$;

COMMENT ON FUNCTION public.set_mentor_pr_review_status(uuid, boolean) IS
  'Marks a stored pull request reviewed or pending for the current mentor and appends an audit event.';

REVOKE ALL ON FUNCTION public.set_mentor_pr_review_status(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_mentor_pr_review_status(uuid, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.enforce_mentor_pr_review_identity() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_mentor_pr_review_event_mutation() FROM PUBLIC;
