-- Phase 11: persistent in-app notifications for admins and mentors.
-- Events are created by database triggers after notes, goals, comments, and
-- student profile remarks are inserted. Recipients never write these tables.

CREATE TABLE public.notification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  actor_display_name text NOT NULL,
  event_type text NOT NULL,
  student_id uuid REFERENCES public.students (id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.gsoc_organizations (id) ON DELETE SET NULL,
  mentor_id uuid REFERENCES public.mentors (id) ON DELETE SET NULL,
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  context_note_id uuid,
  context_goal_id uuid,
  student_display_name text NOT NULL,
  title text NOT NULL,
  summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_events_event_type_valid CHECK (
    event_type IN (
      'mentor_note_created',
      'mentor_goal_created',
      'mentor_note_commented',
      'mentor_goal_commented',
      'student_profile_remark_created'
    )
  ),
  CONSTRAINT notification_events_source_type_valid CHECK (
    source_type IN (
      'mentor_student_note',
      'mentor_student_goal',
      'mentor_note_admin_comment',
      'admin_student_review'
    )
  ),
  CONSTRAINT notification_events_actor_name_length CHECK (
    char_length(btrim(actor_display_name)) BETWEEN 1 AND 200
  ),
  CONSTRAINT notification_events_student_name_length CHECK (
    char_length(btrim(student_display_name)) BETWEEN 1 AND 200
  ),
  CONSTRAINT notification_events_title_length CHECK (
    char_length(btrim(title)) BETWEEN 1 AND 240
  )
);

COMMENT ON TABLE public.notification_events IS
  'Immutable activity events that back in-app notifications.';

CREATE UNIQUE INDEX notification_events_dedup_idx
  ON public.notification_events (event_type, source_type, source_id);

CREATE INDEX notification_events_created_at_idx
  ON public.notification_events (created_at DESC);

CREATE TABLE public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_event_id uuid NOT NULL REFERENCES public.notification_events (id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_notifications_read_pair CHECK (
    (is_read = false AND read_at IS NULL)
    OR (is_read = true AND read_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX user_notifications_event_recipient_idx
  ON public.user_notifications (notification_event_id, recipient_user_id);

CREATE INDEX user_notifications_recipient_unread_idx
  ON public.user_notifications (recipient_user_id, is_read, created_at DESC);

ALTER TABLE public.notification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.notification_events FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.user_notifications FROM anon, authenticated, PUBLIC;
GRANT SELECT ON TABLE public.notification_events TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.user_notifications TO authenticated;

CREATE POLICY notification_events_recipient_select
ON public.notification_events FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.user_notifications AS un
    WHERE un.notification_event_id = notification_events.id
      AND un.recipient_user_id = (SELECT auth.uid())
  )
);

CREATE POLICY user_notifications_own_select
ON public.user_notifications FOR SELECT TO authenticated
USING (recipient_user_id = (SELECT auth.uid()));

CREATE POLICY user_notifications_own_update
ON public.user_notifications FOR UPDATE TO authenticated
USING (recipient_user_id = (SELECT auth.uid()))
WITH CHECK (recipient_user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.notification_student_display_name(p_student_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(btrim(full_name), ''),
    NULLIF(btrim(github_name), ''),
    github_username,
    'Student'
  )
  FROM public.students
  WHERE id = p_student_id;
$$;

CREATE OR REPLACE FUNCTION public.notification_admin_recipient_ids(p_exclude_user_id uuid)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(user_id), ARRAY[]::uuid[])
  FROM public.admins
  WHERE is_active = true
    AND user_id IS DISTINCT FROM p_exclude_user_id;
$$;

CREATE OR REPLACE FUNCTION public.notification_all_mentor_recipient_ids(p_exclude_user_id uuid)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(user_id), ARRAY[]::uuid[])
  FROM public.mentors
  WHERE is_active = true
    AND user_id IS DISTINCT FROM p_exclude_user_id;
$$;

CREATE OR REPLACE FUNCTION public.notification_insert_event(
  p_actor_user_id uuid,
  p_actor_display_name text,
  p_event_type text,
  p_student_id uuid,
  p_organization_id uuid,
  p_mentor_id uuid,
  p_source_type text,
  p_source_id uuid,
  p_context_note_id uuid,
  p_context_goal_id uuid,
  p_student_display_name text,
  p_title text,
  p_summary text,
  p_recipient_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id uuid;
  v_recipient uuid;
BEGIN
  INSERT INTO public.notification_events (
    actor_user_id,
    actor_display_name,
    event_type,
    student_id,
    organization_id,
    mentor_id,
    source_type,
    source_id,
    context_note_id,
    context_goal_id,
    student_display_name,
    title,
    summary
  )
  VALUES (
    p_actor_user_id,
    COALESCE(NULLIF(btrim(p_actor_display_name), ''), 'Someone'),
    p_event_type,
    p_student_id,
    p_organization_id,
    p_mentor_id,
    p_source_type,
    p_source_id,
    p_context_note_id,
    p_context_goal_id,
    COALESCE(NULLIF(btrim(p_student_display_name), ''), 'Student'),
    COALESCE(NULLIF(btrim(p_title), ''), 'Activity'),
    NULLIF(btrim(COALESCE(p_summary, '')), '')
  )
  ON CONFLICT (event_type, source_type, source_id) DO NOTHING
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    SELECT id
    INTO v_event_id
    FROM public.notification_events
    WHERE event_type = p_event_type
      AND source_type = p_source_type
      AND source_id = p_source_id;
  END IF;

  IF v_event_id IS NULL OR p_recipient_ids IS NULL THEN
    RETURN v_event_id;
  END IF;

  FOREACH v_recipient IN ARRAY p_recipient_ids
  LOOP
    IF v_recipient IS NULL OR v_recipient IS NOT DISTINCT FROM p_actor_user_id THEN
      CONTINUE;
    END IF;
    INSERT INTO public.user_notifications (notification_event_id, recipient_user_id)
    VALUES (v_event_id, v_recipient)
    ON CONFLICT (notification_event_id, recipient_user_id) DO NOTHING;
  END LOOP;

  RETURN v_event_id;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'notification_insert_event failed: %', SQLERRM;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.notification_student_display_name(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notification_admin_recipient_ids(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notification_all_mentor_recipient_ids(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notification_insert_event(
  uuid, text, text, uuid, uuid, uuid, text, uuid, uuid, uuid, text, text, text, uuid[]
) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.notify_mentor_student_note_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_user_id uuid;
  v_actor_name text;
BEGIN
  SELECT user_id, COALESCE(NULLIF(btrim(full_name), ''), email)
  INTO v_actor_user_id, v_actor_name
  FROM public.mentors
  WHERE id = NEW.mentor_id;

  PERFORM public.notification_insert_event(
    COALESCE(NEW.created_by, v_actor_user_id),
    COALESCE(v_actor_name, 'Mentor'),
    'mentor_note_created',
    NEW.student_id,
    NEW.organization_id,
    NEW.mentor_id,
    'mentor_student_note',
    NEW.id,
    NEW.id,
    NULL,
    public.notification_student_display_name(NEW.student_id),
    COALESCE(NULLIF(btrim(NEW.title), ''), 'Mentoring note'),
    NULL,
    public.notification_admin_recipient_ids(COALESCE(NEW.created_by, v_actor_user_id))
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_student_notes_notify_created
AFTER INSERT ON public.mentor_student_notes
FOR EACH ROW
EXECUTE FUNCTION public.notify_mentor_student_note_created();

CREATE OR REPLACE FUNCTION public.notify_mentor_student_goal_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_user_id uuid;
  v_actor_name text;
BEGIN
  SELECT user_id, COALESCE(NULLIF(btrim(full_name), ''), email)
  INTO v_actor_user_id, v_actor_name
  FROM public.mentors
  WHERE id = NEW.mentor_id;

  PERFORM public.notification_insert_event(
    COALESCE(NEW.created_by, v_actor_user_id),
    COALESCE(v_actor_name, 'Mentor'),
    'mentor_goal_created',
    NEW.student_id,
    NEW.organization_id,
    NEW.mentor_id,
    'mentor_student_goal',
    NEW.id,
    NULL,
    NEW.id,
    public.notification_student_display_name(NEW.student_id),
    btrim(NEW.title),
    NULL,
    public.notification_admin_recipient_ids(COALESCE(NEW.created_by, v_actor_user_id))
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_student_goals_notify_created
AFTER INSERT ON public.mentor_student_goals
FOR EACH ROW
EXECUTE FUNCTION public.notify_mentor_student_goal_created();

CREATE OR REPLACE FUNCTION public.notify_mentor_note_admin_comment_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record_title text;
  v_event_type text;
  v_mentor_user_id uuid;
  v_organization_id uuid;
BEGIN
  SELECT user_id
  INTO v_mentor_user_id
  FROM public.mentors
  WHERE id = NEW.mentor_id
    AND is_active = true;

  IF NEW.note_id IS NOT NULL THEN
    v_event_type := 'mentor_note_commented';
    SELECT
      COALESCE(NULLIF(btrim(title), ''), 'Mentoring note'),
      organization_id
    INTO v_record_title, v_organization_id
    FROM public.mentor_student_notes
    WHERE id = NEW.note_id;
  ELSE
    v_event_type := 'mentor_goal_commented';
    SELECT btrim(title), organization_id
    INTO v_record_title, v_organization_id
    FROM public.mentor_student_goals
    WHERE id = NEW.goal_id;
  END IF;

  PERFORM public.notification_insert_event(
    NEW.created_by,
    COALESCE(NULLIF(btrim(NEW.author_name), ''), 'Admin'),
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
      WHEN v_mentor_user_id IS NULL THEN ARRAY[]::uuid[]
      ELSE ARRAY[v_mentor_user_id]
    END
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_note_admin_comments_notify_created
AFTER INSERT ON public.mentor_note_admin_comments
FOR EACH ROW
EXECUTE FUNCTION public.notify_mentor_note_admin_comment_created();

CREATE OR REPLACE FUNCTION public.notify_admin_student_review_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recipients uuid[];
BEGIN
  SELECT COALESCE(array_agg(DISTINCT user_id), ARRAY[]::uuid[])
  INTO v_recipients
  FROM (
    SELECT user_id
    FROM public.admins
    WHERE is_active = true
      AND user_id IS DISTINCT FROM NEW.created_by
    UNION
    SELECT user_id
    FROM public.mentors
    WHERE is_active = true
      AND user_id IS DISTINCT FROM NEW.created_by
  ) AS recipients;

  PERFORM public.notification_insert_event(
    NEW.created_by,
    COALESCE(NULLIF(btrim(NEW.author_name), ''), 'Admin'),
    'student_profile_remark_created',
    NEW.student_id,
    NULL,
    NULL,
    'admin_student_review',
    NEW.id,
    NULL,
    NULL,
    public.notification_student_display_name(NEW.student_id),
    COALESCE(NULLIF(btrim(NEW.title), ''), left(btrim(NEW.content), 120)),
    left(btrim(NEW.content), 240),
    v_recipients
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER admin_student_reviews_notify_created
AFTER INSERT ON public.admin_student_reviews
FOR EACH ROW
EXECUTE FUNCTION public.notify_admin_student_review_created();

CREATE OR REPLACE FUNCTION public.mark_user_notification_read(p_notification_id uuid)
RETURNS public.user_notifications
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  result public.user_notifications;
BEGIN
  UPDATE public.user_notifications
  SET
    is_read = true,
    read_at = now()
  WHERE id = p_notification_id
    AND recipient_user_id = (SELECT auth.uid())
    AND is_read = false
  RETURNING * INTO result;

  IF result.id IS NULL THEN
    SELECT * INTO result
    FROM public.user_notifications
    WHERE id = p_notification_id
      AND recipient_user_id = (SELECT auth.uid());
  END IF;

  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Notification not found';
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_user_notification_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_user_notification_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_all_user_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE public.user_notifications
  SET
    is_read = true,
    read_at = now()
  WHERE recipient_user_id = (SELECT auth.uid())
    AND is_read = false;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_user_notifications_read() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_user_notifications_read() TO authenticated;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
