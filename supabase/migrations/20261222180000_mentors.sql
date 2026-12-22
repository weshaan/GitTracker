-- Phase 1: mentor accounts and role-aware access.
-- Administrators keep the existing allowlist and application policies.
-- Mentors may sign in, read their own profile, and use only the mentor workspace.

CREATE TABLE public.mentors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text NOT NULL,
  github_username text,
  email text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentors_full_name_not_blank CHECK (
    char_length(btrim(full_name)) BETWEEN 1 AND 200
  ),
  CONSTRAINT mentors_email_not_blank CHECK (char_length(btrim(email)) > 0),
  CONSTRAINT mentors_github_username_not_blank CHECK (
    github_username IS NULL OR char_length(btrim(github_username)) > 0
  )
);

COMMENT ON TABLE public.mentors IS
  'Mentor accounts. Role membership is stored here, not in Auth user metadata.';

COMMENT ON COLUMN public.mentors.user_id IS
  'Auth user who may sign in as this mentor. Unique and required.';

COMMENT ON COLUMN public.mentors.is_active IS
  'Inactive mentors cannot access the mentor workspace.';

CREATE UNIQUE INDEX mentors_email_lower_idx ON public.mentors (lower(email));

CREATE TRIGGER mentors_set_updated_at
BEFORE UPDATE ON public.mentors
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.is_active_mentor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.mentors
    WHERE user_id = (SELECT auth.uid())
      AND is_active = true
  );
$$;

COMMENT ON FUNCTION public.is_active_mentor() IS
  'True when the current Auth user is an active mentor.';

REVOKE ALL ON FUNCTION public.is_active_mentor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_mentor() TO authenticated;

CREATE OR REPLACE FUNCTION public.prevent_admin_mentor_overlap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'mentors' THEN
    IF EXISTS (
      SELECT 1
      FROM public.admins
      WHERE user_id = NEW.user_id
         OR lower(email) = lower(NEW.email)
    ) THEN
      RAISE EXCEPTION 'An administrator cannot also be a mentor';
    END IF;
  ELSIF TG_TABLE_NAME = 'admins' THEN
    IF EXISTS (
      SELECT 1
      FROM public.mentors
      WHERE user_id = NEW.user_id
         OR lower(email) = lower(NEW.email)
    ) THEN
      RAISE EXCEPTION 'A mentor cannot also be an administrator';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.prevent_admin_mentor_overlap() IS
  'Keeps administrator and mentor roles mutually exclusive.';

REVOKE ALL ON FUNCTION public.prevent_admin_mentor_overlap() FROM PUBLIC;

CREATE TRIGGER mentors_prevent_admin_overlap
BEFORE INSERT OR UPDATE OF user_id, email ON public.mentors
FOR EACH ROW
EXECUTE FUNCTION public.prevent_admin_mentor_overlap();

CREATE TRIGGER admins_prevent_mentor_overlap
BEFORE INSERT OR UPDATE OF user_id, email ON public.admins
FOR EACH ROW
EXECUTE FUNCTION public.prevent_admin_mentor_overlap();

ALTER TABLE public.mentors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentors FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mentors FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mentors TO authenticated;

CREATE POLICY mentors_admin_select
ON public.mentors FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY mentors_admin_insert
ON public.mentors FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY mentors_admin_update
ON public.mentors FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY mentors_admin_delete
ON public.mentors FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

-- Mentors may read their own profile, including inactive status, so the
-- application can deny workspace access. They cannot write mentor rows.
CREATE POLICY mentors_select_own
ON public.mentors FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));
