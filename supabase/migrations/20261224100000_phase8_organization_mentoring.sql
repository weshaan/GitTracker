-- Phase 8: organization-centric mentoring.
-- Migration plan:
-- 1. Keep mentor_students and its history. Do not drop it.
-- 2. Map a repository to a GSoC organization only when the mapping is unique.
--    Exact registered identity wins. A unique verified owner is used only when
--    the repository is not registered. Ambiguous or missing mappings stay unmapped.
-- 3. Add mentor_organizations as the source of truth for active mentoring.
--    Do not copy mentor_students into organization assignments.
-- 4. Add nullable organization_id to notes, goals, and reviews. Backfill only
--    when the organization can be determined confidently. Leave the rest unscoped.
-- 5. Compute mentor student membership from assigned organizations and activity.
-- 6. Scope mentoring writes to the assigned organization. Keep cohort reads.

-- ---------------------------------------------------------------------------
-- Repository to organization mapping
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.gsoc_organization_id_for_identity(
  p_owner text,
  p_repo text
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  registered_count integer;
  registered_org uuid;
  verified_count integer;
  verified_org uuid;
BEGIN
  IF p_owner IS NULL OR p_repo IS NULL OR btrim(p_owner) = '' OR btrim(p_repo) = '' THEN
    RETURN NULL;
  END IF;

  SELECT count(DISTINCT organization_id)
  INTO registered_count
  FROM public.gsoc_repositories
  WHERE admin_removed = false
    AND lower(github_owner) = lower(btrim(p_owner))
    AND lower(github_repo) = lower(btrim(p_repo));

  IF registered_count = 1 THEN
    SELECT DISTINCT organization_id
    INTO registered_org
    FROM public.gsoc_repositories
    WHERE admin_removed = false
      AND lower(github_owner) = lower(btrim(p_owner))
      AND lower(github_repo) = lower(btrim(p_repo));
    RETURN registered_org;
  END IF;

  IF registered_count > 1 THEN
    RETURN NULL;
  END IF;

  SELECT count(*)
  INTO verified_count
  FROM public.gsoc_organizations
  WHERE EXISTS (
    SELECT 1
    FROM unnest(verified_owners) AS owner_login
    WHERE lower(owner_login) = lower(btrim(p_owner))
  );

  IF verified_count = 1 THEN
    SELECT id
    INTO verified_org
    FROM public.gsoc_organizations
    WHERE EXISTS (
      SELECT 1
      FROM unnest(verified_owners) AS owner_login
      WHERE lower(owner_login) = lower(btrim(p_owner))
    );
    RETURN verified_org;
  END IF;

  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.gsoc_organization_id_for_identity(text, text) IS
  'Returns the unique GSoC organization for a GitHub repository identity, or null when unmapped or ambiguous.';

CREATE OR REPLACE FUNCTION public.gsoc_organization_id_for_repository(p_repository_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT public.gsoc_organization_id_for_identity(repositories.owner, repositories.name)
  FROM public.repositories
  WHERE repositories.id = p_repository_id;
$$;

COMMENT ON FUNCTION public.gsoc_organization_id_for_repository(uuid) IS
  'Returns the unique GSoC organization for a stored repository, or null when unmapped or ambiguous.';

REVOKE ALL ON FUNCTION public.gsoc_organization_id_for_identity(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gsoc_organization_id_for_repository(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gsoc_organization_id_for_identity(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gsoc_organization_id_for_repository(uuid) TO authenticated;

CREATE INDEX IF NOT EXISTS repositories_owner_name_lower_idx
  ON public.repositories (lower(owner), lower(name));

-- ---------------------------------------------------------------------------
-- Mentor organization assignments
-- ---------------------------------------------------------------------------

CREATE TABLE public.mentor_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES public.mentors (id) ON DELETE RESTRICT,
  organization_id uuid NOT NULL REFERENCES public.gsoc_organizations (id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  assigned_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  unassigned_at timestamptz,
  unassigned_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentor_organizations_unassigned_after_assigned CHECK (
    unassigned_at IS NULL OR unassigned_at >= assigned_at
  ),
  CONSTRAINT mentor_organizations_active_matches_unassigned CHECK (
    (is_active = true AND unassigned_at IS NULL)
    OR (is_active = false AND unassigned_at IS NOT NULL)
  )
);

COMMENT ON TABLE public.mentor_organizations IS
  'Mentor-to-organization assignments. Active rows are the source of truth for mentoring. Closed rows retain history.';

CREATE UNIQUE INDEX mentor_organizations_one_active_mentor_per_org
  ON public.mentor_organizations (organization_id)
  WHERE is_active = true;

CREATE UNIQUE INDEX mentor_organizations_active_pair_key
  ON public.mentor_organizations (mentor_id, organization_id)
  WHERE is_active = true;

CREATE INDEX mentor_organizations_mentor_id_idx
  ON public.mentor_organizations (mentor_id);

CREATE INDEX mentor_organizations_organization_id_idx
  ON public.mentor_organizations (organization_id);

CREATE INDEX mentor_organizations_active_mentor_idx
  ON public.mentor_organizations (mentor_id)
  WHERE is_active = true;

CREATE TRIGGER mentor_organizations_set_updated_at
BEFORE UPDATE ON public.mentor_organizations
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.set_mentor_organization_actor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.assigned_by = COALESCE(NEW.assigned_by, (SELECT auth.uid()));
    NEW.is_active = true;
    NEW.unassigned_at = NULL;
    NEW.unassigned_by = NULL;
  ELSIF TG_OP = 'UPDATE'
    AND OLD.is_active = true
    AND NEW.is_active = false THEN
    NEW.unassigned_at = COALESCE(NEW.unassigned_at, now());
    NEW.unassigned_by = COALESCE(NEW.unassigned_by, (SELECT auth.uid()));
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_organizations_set_actor
BEFORE INSERT OR UPDATE ON public.mentor_organizations
FOR EACH ROW
EXECUTE FUNCTION public.set_mentor_organization_actor();

ALTER TABLE public.mentor_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_organizations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mentor_organizations FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE ON TABLE public.mentor_organizations TO authenticated;

CREATE POLICY mentor_organizations_admin_select
ON public.mentor_organizations FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY mentor_organizations_admin_insert
ON public.mentor_organizations FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY mentor_organizations_admin_update
ON public.mentor_organizations FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY mentor_organizations_mentor_select
ON public.mentor_organizations FOR SELECT TO authenticated
USING (
  (SELECT public.is_active_mentor())
  AND (
    mentor_id = (SELECT public.current_mentor_id())
    OR is_active = true
  )
);

-- ---------------------------------------------------------------------------
-- Organization-scoped mentoring helpers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mentor_has_organization(p_organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT p_organization_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.mentor_organizations
      WHERE mentor_organizations.organization_id = p_organization_id
        AND mentor_organizations.is_active = true
        AND mentor_organizations.mentor_id = (SELECT public.current_mentor_id())
    );
$$;

COMMENT ON FUNCTION public.mentor_has_organization(uuid) IS
  'True when the signed-in active mentor is assigned to the organization.';

CREATE OR REPLACE FUNCTION public.student_has_organization_activity(
  p_student_id uuid,
  p_organization_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT p_student_id IS NOT NULL
    AND p_organization_id IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.pull_requests
        WHERE pull_requests.student_id = p_student_id
          AND public.gsoc_organization_id_for_repository(pull_requests.repository_id) = p_organization_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.issues
        WHERE issues.student_id = p_student_id
          AND public.gsoc_organization_id_for_repository(issues.repository_id) = p_organization_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.commits
        WHERE commits.student_id = p_student_id
          AND public.gsoc_organization_id_for_repository(commits.repository_id) = p_organization_id
      )
    );
$$;

COMMENT ON FUNCTION public.student_has_organization_activity(uuid, uuid) IS
  'True when the student has a stored pull request, issue, or commit in a repository uniquely mapped to the organization.';

CREATE OR REPLACE FUNCTION public.is_mentor_organization_student(
  p_student_id uuid,
  p_organization_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT public.mentor_has_organization(p_organization_id)
    AND public.student_has_organization_activity(p_student_id, p_organization_id);
$$;

COMMENT ON FUNCTION public.is_mentor_organization_student(uuid, uuid) IS
  'True when the student has qualifying activity in an organization assigned to the signed-in mentor.';

CREATE OR REPLACE FUNCTION public.is_assigned_student(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT p_student_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.mentor_organizations
      WHERE mentor_organizations.mentor_id = (SELECT public.current_mentor_id())
        AND mentor_organizations.is_active = true
        AND public.student_has_organization_activity(p_student_id, mentor_organizations.organization_id)
    );
$$;

COMMENT ON FUNCTION public.is_assigned_student(uuid) IS
  'True when the student has qualifying activity in at least one organization assigned to the signed-in mentor.';

REVOKE ALL ON FUNCTION public.mentor_has_organization(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.student_has_organization_activity(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_mentor_organization_student(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mentor_has_organization(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_has_organization_activity(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_mentor_organization_student(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Assignment RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.assign_organization_to_mentor(
  p_organization_id uuid,
  p_mentor_id uuid
)
RETURNS public.mentor_organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mentor_active boolean;
  organization_exists boolean;
  current_row public.mentor_organizations;
  inserted public.mentor_organizations;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE user_id = (SELECT auth.uid())
      AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Only administrators can assign organizations to mentors';
  END IF;

  SELECT is_active INTO mentor_active
  FROM public.mentors
  WHERE id = p_mentor_id;

  IF mentor_active IS NULL THEN
    RAISE EXCEPTION 'Mentor not found';
  END IF;

  IF mentor_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Organizations can only be assigned to an active mentor';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.gsoc_organizations WHERE id = p_organization_id
  ) INTO organization_exists;

  IF NOT organization_exists THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;

  SELECT * INTO current_row
  FROM public.mentor_organizations
  WHERE organization_id = p_organization_id
    AND is_active = true
  FOR UPDATE;

  IF current_row.id IS NOT NULL AND current_row.mentor_id = p_mentor_id THEN
    RETURN current_row;
  END IF;

  IF current_row.id IS NOT NULL THEN
    UPDATE public.mentor_organizations
    SET is_active = false,
        unassigned_at = now(),
        unassigned_by = (SELECT auth.uid())
    WHERE id = current_row.id;
  END IF;

  INSERT INTO public.mentor_organizations (mentor_id, organization_id, assigned_by)
  VALUES (p_mentor_id, p_organization_id, (SELECT auth.uid()))
  RETURNING * INTO inserted;

  RETURN inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.unassign_organization_from_mentor(
  p_organization_id uuid
)
RETURNS public.mentor_organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_row public.mentor_organizations;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE user_id = (SELECT auth.uid())
      AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Only administrators can remove organization assignments';
  END IF;

  SELECT * INTO current_row
  FROM public.mentor_organizations
  WHERE organization_id = p_organization_id
    AND is_active = true
  FOR UPDATE;

  IF current_row.id IS NULL THEN
    RAISE EXCEPTION 'Organization does not have an active mentor assignment';
  END IF;

  UPDATE public.mentor_organizations
  SET is_active = false,
      unassigned_at = now(),
      unassigned_by = (SELECT auth.uid())
  WHERE id = current_row.id
  RETURNING * INTO current_row;

  RETURN current_row;
END;
$$;

COMMENT ON FUNCTION public.assign_organization_to_mentor(uuid, uuid) IS
  'Assigns an organization to one active mentor and closes any previous active assignment.';

COMMENT ON FUNCTION public.unassign_organization_from_mentor(uuid) IS
  'Closes the active organization assignment without deleting history, the organization, or the mentor.';

REVOKE ALL ON FUNCTION public.assign_organization_to_mentor(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.unassign_organization_from_mentor(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_organization_to_mentor(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unassign_organization_from_mentor(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.set_mentor_organization_actor() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Organization context on mentoring records
-- ---------------------------------------------------------------------------

ALTER TABLE public.mentor_pr_reviews
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.gsoc_organizations (id) ON DELETE RESTRICT;

ALTER TABLE public.mentor_student_notes
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.gsoc_organizations (id) ON DELETE RESTRICT;

ALTER TABLE public.mentor_student_goals
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.gsoc_organizations (id) ON DELETE RESTRICT;

COMMENT ON COLUMN public.mentor_pr_reviews.organization_id IS
  'Organization context for the review. Null means a historical unscoped record.';

COMMENT ON COLUMN public.mentor_student_notes.organization_id IS
  'Organization context for the note. Null means a historical unscoped record.';

COMMENT ON COLUMN public.mentor_student_goals.organization_id IS
  'Organization context for the goal. Null means a historical unscoped record.';

UPDATE public.mentor_pr_reviews AS reviews
SET organization_id = public.gsoc_organization_id_for_repository(pull_requests.repository_id)
FROM public.pull_requests
WHERE pull_requests.id = reviews.pull_request_id
  AND reviews.organization_id IS NULL
  AND public.gsoc_organization_id_for_repository(pull_requests.repository_id) IS NOT NULL;

WITH student_orgs AS (
  SELECT student_id, organization_id
  FROM (
    SELECT pull_requests.student_id,
           public.gsoc_organization_id_for_repository(pull_requests.repository_id) AS organization_id
    FROM public.pull_requests
    WHERE pull_requests.student_id IS NOT NULL
    UNION
    SELECT issues.student_id,
           public.gsoc_organization_id_for_repository(issues.repository_id)
    FROM public.issues
    UNION
    SELECT commits.student_id,
           public.gsoc_organization_id_for_repository(commits.repository_id)
    FROM public.commits
  ) mapped
  WHERE organization_id IS NOT NULL
  GROUP BY student_id, organization_id
),
unique_student_orgs AS (
  SELECT student_id, (array_agg(organization_id))[1] AS organization_id
  FROM student_orgs
  GROUP BY student_id
  HAVING count(*) = 1
)
UPDATE public.mentor_student_notes AS notes
SET organization_id = unique_student_orgs.organization_id
FROM unique_student_orgs
WHERE notes.student_id = unique_student_orgs.student_id
  AND notes.organization_id IS NULL;

WITH student_orgs AS (
  SELECT student_id, organization_id
  FROM (
    SELECT pull_requests.student_id,
           public.gsoc_organization_id_for_repository(pull_requests.repository_id) AS organization_id
    FROM public.pull_requests
    WHERE pull_requests.student_id IS NOT NULL
    UNION
    SELECT issues.student_id,
           public.gsoc_organization_id_for_repository(issues.repository_id)
    FROM public.issues
    UNION
    SELECT commits.student_id,
           public.gsoc_organization_id_for_repository(commits.repository_id)
    FROM public.commits
  ) mapped
  WHERE organization_id IS NOT NULL
  GROUP BY student_id, organization_id
),
unique_student_orgs AS (
  SELECT student_id, (array_agg(organization_id))[1] AS organization_id
  FROM student_orgs
  GROUP BY student_id
  HAVING count(*) = 1
)
UPDATE public.mentor_student_goals AS goals
SET organization_id = unique_student_orgs.organization_id
FROM unique_student_orgs
WHERE goals.student_id = unique_student_orgs.student_id
  AND goals.organization_id IS NULL;

DROP INDEX IF EXISTS public.mentor_pr_reviews_mentor_pr_key;

CREATE UNIQUE INDEX mentor_pr_reviews_mentor_org_pr_key
  ON public.mentor_pr_reviews (mentor_id, organization_id, pull_request_id)
  WHERE organization_id IS NOT NULL;

CREATE UNIQUE INDEX mentor_pr_reviews_mentor_pr_unscoped_key
  ON public.mentor_pr_reviews (mentor_id, pull_request_id)
  WHERE organization_id IS NULL;

CREATE INDEX mentor_pr_reviews_organization_id_idx
  ON public.mentor_pr_reviews (organization_id);

CREATE INDEX mentor_student_notes_organization_id_idx
  ON public.mentor_student_notes (mentor_id, student_id, organization_id, created_at DESC);

CREATE INDEX mentor_student_goals_organization_id_idx
  ON public.mentor_student_goals (mentor_id, student_id, organization_id, status);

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
      OR NEW.pull_request_id <> OLD.pull_request_id
      OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'Review identity cannot be changed';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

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
    IF NEW.organization_id IS NULL THEN
      RAISE EXCEPTION 'Mentoring records require an organization';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.mentor_id <> OLD.mentor_id
      OR NEW.student_id <> OLD.student_id
      OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'Mentoring record identity cannot be changed';
    END IF;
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

DROP POLICY IF EXISTS mentor_student_notes_mentor_insert ON public.mentor_student_notes;
DROP POLICY IF EXISTS mentor_student_notes_mentor_update ON public.mentor_student_notes;
DROP POLICY IF EXISTS mentor_student_notes_mentor_delete ON public.mentor_student_notes;
DROP POLICY IF EXISTS mentor_student_goals_mentor_insert ON public.mentor_student_goals;
DROP POLICY IF EXISTS mentor_student_goals_mentor_update ON public.mentor_student_goals;
DROP POLICY IF EXISTS mentor_student_goals_mentor_delete ON public.mentor_student_goals;

CREATE POLICY mentor_student_notes_mentor_insert
ON public.mentor_student_notes FOR INSERT TO authenticated
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND organization_id IS NOT NULL
  AND (SELECT public.is_mentor_organization_student(student_id, organization_id))
);

CREATE POLICY mentor_student_notes_mentor_update
ON public.mentor_student_notes FOR UPDATE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (
    organization_id IS NULL
    OR (SELECT public.is_mentor_organization_student(student_id, organization_id))
  )
)
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND (
    organization_id IS NULL
    OR (SELECT public.is_mentor_organization_student(student_id, organization_id))
  )
);

CREATE POLICY mentor_student_notes_mentor_delete
ON public.mentor_student_notes FOR DELETE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (
    organization_id IS NULL
    OR (SELECT public.is_mentor_organization_student(student_id, organization_id))
  )
);

CREATE POLICY mentor_student_goals_mentor_insert
ON public.mentor_student_goals FOR INSERT TO authenticated
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND organization_id IS NOT NULL
  AND (SELECT public.is_mentor_organization_student(student_id, organization_id))
);

CREATE POLICY mentor_student_goals_mentor_update
ON public.mentor_student_goals FOR UPDATE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (
    organization_id IS NULL
    OR (SELECT public.is_mentor_organization_student(student_id, organization_id))
  )
)
WITH CHECK (
  mentor_id = (SELECT public.current_mentor_id())
  AND (
    organization_id IS NULL
    OR (SELECT public.is_mentor_organization_student(student_id, organization_id))
  )
);

CREATE POLICY mentor_student_goals_mentor_delete
ON public.mentor_student_goals FOR DELETE TO authenticated
USING (
  mentor_id = (SELECT public.current_mentor_id())
  AND (
    organization_id IS NULL
    OR (SELECT public.is_mentor_organization_student(student_id, organization_id))
  )
);

DROP FUNCTION IF EXISTS public.set_mentor_pr_review_status(uuid, boolean);

CREATE OR REPLACE FUNCTION public.set_mentor_pr_review_status(
  p_pull_request_id uuid,
  p_reviewed boolean,
  p_organization_id uuid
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
  pr_repository_id uuid;
  mapped_organization_id uuid;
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

  IF p_organization_id IS NULL THEN
    RAISE EXCEPTION 'Organization context is required';
  END IF;

  SELECT student_id, repository_id
  INTO pr_student_id, pr_repository_id
  FROM public.pull_requests
  WHERE id = p_pull_request_id;

  IF pr_student_id IS NULL THEN
    RAISE EXCEPTION 'Pull request not found';
  END IF;

  mapped_organization_id := public.gsoc_organization_id_for_repository(pr_repository_id);

  IF mapped_organization_id IS NULL OR mapped_organization_id <> p_organization_id THEN
    RAISE EXCEPTION 'Pull request does not belong to the selected organization';
  END IF;

  IF NOT public.mentor_has_organization(p_organization_id) THEN
    RAISE EXCEPTION 'Mentors can only review pull requests in assigned organizations';
  END IF;

  SELECT * INTO current_row
  FROM public.mentor_pr_reviews
  WHERE mentor_id = mentor
    AND pull_request_id = p_pull_request_id
    AND organization_id = p_organization_id
  FOR UPDATE;

  IF current_row.id IS NULL THEN
    INSERT INTO public.mentor_pr_reviews (
      mentor_id,
      student_id,
      pull_request_id,
      organization_id,
      status,
      reviewed_at,
      reviewed_by
    )
    VALUES (
      mentor,
      pr_student_id,
      p_pull_request_id,
      p_organization_id,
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

COMMENT ON FUNCTION public.set_mentor_pr_review_status(uuid, boolean, uuid) IS
  'Marks a stored pull request reviewed or pending for the current mentor in one assigned organization.';

REVOKE ALL ON FUNCTION public.set_mentor_pr_review_status(uuid, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_mentor_pr_review_status(uuid, boolean, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Directory and membership views
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.gsoc_repository_organizations
WITH (security_invoker = true) AS
SELECT
  repositories.id AS repository_id,
  repositories.owner,
  repositories.name,
  repositories.full_name,
  public.gsoc_organization_id_for_repository(repositories.id) AS organization_id,
  CASE
    WHEN public.gsoc_organization_id_for_repository(repositories.id) IS NOT NULL THEN 'mapped'
    WHEN EXISTS (
      SELECT 1
      FROM public.gsoc_repositories
      WHERE gsoc_repositories.admin_removed = false
        AND lower(gsoc_repositories.github_owner) = lower(repositories.owner)
        AND lower(gsoc_repositories.github_repo) = lower(repositories.name)
    ) OR EXISTS (
      SELECT 1
      FROM public.gsoc_organizations
      WHERE EXISTS (
        SELECT 1
        FROM unnest(gsoc_organizations.verified_owners) AS owner_login
        WHERE lower(owner_login) = lower(repositories.owner)
      )
    ) THEN 'ambiguous'
    ELSE 'unmapped'
  END AS mapping_status
FROM public.repositories;

COMMENT ON VIEW public.gsoc_repository_organizations IS
  'Maps stored repositories to a unique GSoC organization. Ambiguous and unmapped repositories stay unassigned.';

CREATE OR REPLACE VIEW public.student_gsoc_organization_activity
WITH (security_invoker = true) AS
WITH activity AS (
  SELECT
    pull_requests.student_id,
    mapped.organization_id,
    pull_requests.repository_id,
    pull_requests.updated_at_github AS activity_at,
    CASE
      WHEN pull_requests.is_merged THEN 'merged'
      WHEN pull_requests.state = 'open' THEN 'open'
      ELSE 'closed'
    END AS pull_request_state
  FROM public.pull_requests
  JOIN public.gsoc_repository_organizations AS mapped
    ON mapped.repository_id = pull_requests.repository_id
  WHERE pull_requests.student_id IS NOT NULL
    AND mapped.organization_id IS NOT NULL
  UNION ALL
  SELECT
    issues.student_id,
    mapped.organization_id,
    issues.repository_id,
    COALESCE(issues.closed_at, issues.created_at_github),
    NULL
  FROM public.issues
  JOIN public.gsoc_repository_organizations AS mapped
    ON mapped.repository_id = issues.repository_id
  WHERE mapped.organization_id IS NOT NULL
  UNION ALL
  SELECT
    commits.student_id,
    mapped.organization_id,
    commits.repository_id,
    commits.authored_at,
    NULL
  FROM public.commits
  JOIN public.gsoc_repository_organizations AS mapped
    ON mapped.repository_id = commits.repository_id
  WHERE mapped.organization_id IS NOT NULL
)
SELECT
  activity.student_id,
  activity.organization_id,
  count(*) FILTER (WHERE activity.pull_request_state = 'open') AS open_pull_requests,
  count(*) FILTER (WHERE activity.pull_request_state = 'merged') AS merged_pull_requests,
  count(*) FILTER (WHERE activity.pull_request_state = 'closed') AS closed_pull_requests,
  count(DISTINCT activity.repository_id) AS repository_count,
  max(activity.activity_at) AS last_activity_at
FROM activity
GROUP BY activity.student_id, activity.organization_id;

COMMENT ON VIEW public.student_gsoc_organization_activity IS
  'Unique student contribution summary for each mapped GSoC organization.';

CREATE OR REPLACE VIEW public.gsoc_organization_directory
WITH (security_invoker = true) AS
SELECT
  organizations.id AS organization_id,
  organizations.name,
  count(DISTINCT activity.student_id) AS student_count,
  COALESCE(sum(activity.open_pull_requests), 0) AS open_pull_requests,
  COALESCE(sum(activity.merged_pull_requests), 0) AS merged_pull_requests,
  COALESCE(sum(activity.closed_pull_requests), 0) AS closed_pull_requests,
  max(activity.last_activity_at) AS last_activity_at,
  assignments.mentor_id,
  mentors.full_name AS mentor_name
FROM public.gsoc_organizations AS organizations
JOIN public.student_gsoc_organization_activity AS activity
  ON activity.organization_id = organizations.id
LEFT JOIN public.mentor_organizations AS assignments
  ON assignments.organization_id = organizations.id
 AND assignments.is_active = true
LEFT JOIN public.mentors
  ON mentors.id = assignments.mentor_id
GROUP BY
  organizations.id,
  organizations.name,
  assignments.mentor_id,
  mentors.full_name;

COMMENT ON VIEW public.gsoc_organization_directory IS
  'GSoC organizations with enrolled-student contribution activity, unique student counts, and the active mentor.';

CREATE OR REPLACE VIEW public.mentor_organization_students
WITH (security_invoker = true) AS
SELECT
  assignments.mentor_id,
  assignments.organization_id,
  organizations.name AS organization_name,
  activity.student_id,
  activity.open_pull_requests,
  activity.merged_pull_requests,
  activity.closed_pull_requests,
  activity.last_activity_at
FROM public.mentor_organizations AS assignments
JOIN public.gsoc_organizations AS organizations
  ON organizations.id = assignments.organization_id
JOIN public.student_gsoc_organization_activity AS activity
  ON activity.organization_id = assignments.organization_id
WHERE assignments.is_active = true;

COMMENT ON VIEW public.mentor_organization_students IS
  'Dynamic mentor workspace membership computed from active organization assignments and student activity.';

CREATE OR REPLACE VIEW public.unmapped_repository_activity
WITH (security_invoker = true) AS
SELECT
  mapped.repository_id,
  mapped.full_name,
  mapped.owner,
  mapped.name,
  mapped.mapping_status,
  count(DISTINCT activity.student_id) AS student_count,
  count(*) FILTER (WHERE activity.pull_request_state = 'open') AS open_pull_requests,
  count(*) FILTER (WHERE activity.pull_request_state = 'merged') AS merged_pull_requests,
  count(*) FILTER (WHERE activity.pull_request_state = 'closed') AS closed_pull_requests,
  max(activity.activity_at) AS last_activity_at
FROM public.gsoc_repository_organizations AS mapped
JOIN (
  SELECT
    pull_requests.student_id,
    pull_requests.repository_id,
    pull_requests.updated_at_github AS activity_at,
    CASE
      WHEN pull_requests.is_merged THEN 'merged'
      WHEN pull_requests.state = 'open' THEN 'open'
      ELSE 'closed'
    END AS pull_request_state
  FROM public.pull_requests
  WHERE pull_requests.student_id IS NOT NULL
  UNION ALL
  SELECT issues.student_id, issues.repository_id, COALESCE(issues.closed_at, issues.created_at_github), NULL
  FROM public.issues
  UNION ALL
  SELECT commits.student_id, commits.repository_id, commits.authored_at, NULL
  FROM public.commits
) AS activity
  ON activity.repository_id = mapped.repository_id
WHERE mapped.organization_id IS NULL
GROUP BY
  mapped.repository_id,
  mapped.full_name,
  mapped.owner,
  mapped.name,
  mapped.mapping_status;

COMMENT ON VIEW public.unmapped_repository_activity IS
  'Contribution activity in repositories that cannot be uniquely mapped to a GSoC organization.';

REVOKE ALL ON TABLE public.gsoc_repository_organizations FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.student_gsoc_organization_activity FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.gsoc_organization_directory FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.mentor_organization_students FROM anon, authenticated, PUBLIC;
REVOKE ALL ON TABLE public.unmapped_repository_activity FROM anon, authenticated, PUBLIC;
GRANT SELECT ON TABLE public.gsoc_repository_organizations TO authenticated;
GRANT SELECT ON TABLE public.student_gsoc_organization_activity TO authenticated;
GRANT SELECT ON TABLE public.gsoc_organization_directory TO authenticated;
GRANT SELECT ON TABLE public.mentor_organization_students TO authenticated;
GRANT SELECT ON TABLE public.unmapped_repository_activity TO authenticated;
