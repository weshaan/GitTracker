-- Slack delivery for existing mentoring notification events.
-- In-app notification_events stay the source of truth. Slack failures must not
-- roll back the note, goal, comment, or remark that created the event.

CREATE TABLE public.slack_notify_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  function_url text,
  invoke_secret text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT slack_notify_config_function_url_length CHECK (
    function_url IS NULL OR char_length(btrim(function_url)) BETWEEN 1 AND 500
  ),
  CONSTRAINT slack_notify_config_invoke_secret_length CHECK (
    invoke_secret IS NULL OR char_length(btrim(invoke_secret)) BETWEEN 16 AND 200
  )
);

COMMENT ON TABLE public.slack_notify_config IS
  'Server-only Slack Edge Function URL and invoke secret. Not readable by clients.';

INSERT INTO public.slack_notify_config (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.slack_notification_deliveries (
  notification_event_id uuid PRIMARY KEY REFERENCES public.notification_events (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  attempted_at timestamptz,
  sent_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT slack_notification_deliveries_status_valid CHECK (
    status IN ('pending', 'sending', 'sent', 'failed', 'skipped')
  )
);

COMMENT ON TABLE public.slack_notification_deliveries IS
  'One Slack delivery attempt record per notification event.';

CREATE INDEX slack_notification_deliveries_status_idx
  ON public.slack_notification_deliveries (status, created_at DESC);

ALTER TABLE public.slack_notify_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slack_notify_config FORCE ROW LEVEL SECURITY;
ALTER TABLE public.slack_notification_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slack_notification_deliveries FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.slack_notify_config FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.slack_notification_deliveries FROM anon, authenticated, PUBLIC;
GRANT SELECT, UPDATE ON TABLE public.slack_notification_deliveries TO service_role;

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_net is not available: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.slack_notify_supported_event(p_event_type text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_event_type IN (
    'mentor_note_created',
    'mentor_goal_created',
    'mentor_note_commented',
    'mentor_goal_commented',
    'student_profile_remark_created'
  );
$$;

REVOKE ALL ON FUNCTION public.slack_notify_supported_event(text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.dispatch_slack_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_function_url text;
  v_invoke_secret text;
  v_http_post regproc;
BEGIN
  IF NOT public.slack_notify_supported_event(NEW.event_type) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.slack_notification_deliveries (notification_event_id, status)
  VALUES (NEW.id, 'pending')
  ON CONFLICT (notification_event_id) DO NOTHING;

  SELECT NULLIF(btrim(function_url), ''), NULLIF(btrim(invoke_secret), '')
  INTO v_function_url, v_invoke_secret
  FROM public.slack_notify_config
  WHERE id = true;

  IF v_function_url IS NULL OR v_invoke_secret IS NULL THEN
    UPDATE public.slack_notification_deliveries
    SET
      status = 'skipped',
      attempted_at = now(),
      error_message = 'Slack notify is not configured.'
    WHERE notification_event_id = NEW.id
      AND status = 'pending';
    RETURN NEW;
  END IF;

  SELECT p.oid::regproc
  INTO v_http_post
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'net'
    AND p.proname = 'http_post'
  LIMIT 1;

  IF v_http_post IS NULL THEN
    UPDATE public.slack_notification_deliveries
    SET
      status = 'skipped',
      attempted_at = now(),
      error_message = 'pg_net is not available.'
    WHERE notification_event_id = NEW.id
      AND status = 'pending';
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := v_function_url,
    body := jsonb_build_object('notification_event_id', NEW.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_invoke_secret
    ),
    timeout_milliseconds := 10000
  );

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'dispatch_slack_notification failed: %', SQLERRM;
    BEGIN
      UPDATE public.slack_notification_deliveries
      SET
        status = 'failed',
        attempted_at = now(),
        error_message = left(SQLERRM, 500)
      WHERE notification_event_id = NEW.id
        AND status IN ('pending', 'sending');
    EXCEPTION
      WHEN OTHERS THEN
        NULL;
    END;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_slack_notification() FROM PUBLIC;

CREATE TRIGGER notification_events_dispatch_slack
AFTER INSERT ON public.notification_events
FOR EACH ROW
EXECUTE FUNCTION public.dispatch_slack_notification();
