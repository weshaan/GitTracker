-- Notify the commenting administrator when a mentor acknowledges that comment.

ALTER TABLE public.notification_events
  DROP CONSTRAINT notification_events_event_type_valid;

ALTER TABLE public.notification_events
  ADD CONSTRAINT notification_events_event_type_valid CHECK (
    event_type IN (
      'mentor_note_created',
      'mentor_goal_created',
      'mentor_note_commented',
      'mentor_goal_commented',
      'mentor_note_comment_acknowledged',
      'mentor_goal_comment_acknowledged',
      'student_profile_remark_created'
    )
  );

CREATE OR REPLACE FUNCTION public.notify_mentor_note_admin_comment_acknowledged()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record_title text;
  v_event_type text;
  v_admin_user_id uuid;
  v_actor_user_id uuid;
  v_actor_name text;
  v_organization_id uuid;
BEGIN
  IF OLD.acknowledged_at IS NOT NULL OR NEW.acknowledged_at IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT user_id
  INTO v_admin_user_id
  FROM public.admins
  WHERE user_id = NEW.created_by
    AND is_active = true;

  SELECT
    user_id,
    COALESCE(NULLIF(btrim(full_name), ''), email)
  INTO v_actor_user_id, v_actor_name
  FROM public.mentors
  WHERE id = NEW.mentor_id;

  IF NEW.note_id IS NOT NULL THEN
    v_event_type := 'mentor_note_comment_acknowledged';
    SELECT
      COALESCE(NULLIF(btrim(title), ''), 'Mentoring note'),
      organization_id
    INTO v_record_title, v_organization_id
    FROM public.mentor_student_notes
    WHERE id = NEW.note_id;
  ELSE
    v_event_type := 'mentor_goal_comment_acknowledged';
    SELECT btrim(title), organization_id
    INTO v_record_title, v_organization_id
    FROM public.mentor_student_goals
    WHERE id = NEW.goal_id;
  END IF;

  PERFORM public.notification_insert_event(
    COALESCE(NEW.acknowledged_by, v_actor_user_id),
    COALESCE(v_actor_name, 'Mentor'),
    v_event_type,
    NEW.student_id,
    v_organization_id,
    NEW.mentor_id,
    'mentor_note_admin_comment',
    NEW.id,
    NEW.note_id,
    NEW.goal_id,
    public.notification_student_display_name(NEW.student_id),
    COALESCE(v_record_title, 'Mentoring record'),
    left(btrim(NEW.content), 240),
    CASE
      WHEN v_admin_user_id IS NULL THEN ARRAY[]::uuid[]
      ELSE ARRAY[v_admin_user_id]
    END
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_mentor_note_admin_comment_acknowledged() FROM PUBLIC;

DROP TRIGGER IF EXISTS mentor_note_admin_comments_notify_acknowledged
  ON public.mentor_note_admin_comments;

CREATE TRIGGER mentor_note_admin_comments_notify_acknowledged
AFTER UPDATE OF acknowledged_at ON public.mentor_note_admin_comments
FOR EACH ROW
EXECUTE FUNCTION public.notify_mentor_note_admin_comment_acknowledged();
