-- Speed up GSoC repository mapping so organization and mentor views stay
-- under the authenticated statement timeout.

CREATE OR REPLACE FUNCTION public.gsoc_organization_id_for_identity(
  p_owner text,
  p_repo text
)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH registered AS (
    SELECT
      count(DISTINCT organization_id) AS org_count,
      (array_agg(DISTINCT organization_id))[1] AS organization_id
    FROM public.gsoc_repositories
    WHERE admin_removed = false
      AND lower(github_owner) = lower(btrim(p_owner))
      AND lower(github_repo) = lower(btrim(p_repo))
  ),
  verified AS (
    SELECT
      count(*) AS org_count,
      (array_agg(id))[1] AS organization_id
    FROM public.gsoc_organizations
    WHERE EXISTS (
      SELECT 1
      FROM unnest(verified_owners) AS owner_login
      WHERE lower(owner_login) = lower(btrim(p_owner))
    )
  )
  SELECT CASE
    WHEN p_owner IS NULL OR p_repo IS NULL OR btrim(p_owner) = '' OR btrim(p_repo) = '' THEN NULL
    WHEN registered.org_count = 1 THEN registered.organization_id
    WHEN registered.org_count > 1 THEN NULL
    WHEN verified.org_count = 1 THEN verified.organization_id
    ELSE NULL
  END
  FROM registered, verified;
$$;

COMMENT ON FUNCTION public.gsoc_organization_id_for_identity(text, text) IS
  'Returns the unique GSoC organization for a GitHub repository identity, or null when unmapped or ambiguous.';

CREATE OR REPLACE VIEW public.gsoc_repository_organizations
WITH (security_invoker = true) AS
WITH registered AS (
  SELECT
    lower(github_owner) AS owner,
    lower(github_repo) AS repo,
    count(DISTINCT organization_id) AS org_count,
    (array_agg(DISTINCT organization_id))[1] AS organization_id
  FROM public.gsoc_repositories
  WHERE admin_removed = false
  GROUP BY lower(github_owner), lower(github_repo)
),
verified AS (
  SELECT
    lower(owner_login) AS owner,
    count(*) AS org_count,
    (array_agg(id))[1] AS organization_id
  FROM public.gsoc_organizations
  CROSS JOIN LATERAL unnest(verified_owners) AS owner_login
  GROUP BY lower(owner_login)
)
SELECT
  repositories.id AS repository_id,
  repositories.owner,
  repositories.name,
  repositories.full_name,
  CASE
    WHEN registered.org_count = 1 THEN registered.organization_id
    WHEN coalesce(registered.org_count, 0) = 0 AND verified.org_count = 1 THEN verified.organization_id
    ELSE NULL
  END AS organization_id,
  CASE
    WHEN registered.org_count = 1 THEN 'mapped'
    WHEN coalesce(registered.org_count, 0) = 0 AND verified.org_count = 1 THEN 'mapped'
    WHEN coalesce(registered.org_count, 0) > 0 OR coalesce(verified.org_count, 0) > 0 THEN 'ambiguous'
    ELSE 'unmapped'
  END AS mapping_status
FROM public.repositories
LEFT JOIN registered
  ON registered.owner = lower(repositories.owner)
 AND registered.repo = lower(repositories.name)
LEFT JOIN verified
  ON verified.owner = lower(repositories.owner);

COMMENT ON VIEW public.gsoc_repository_organizations IS
  'Maps stored repositories to a unique GSoC organization. Ambiguous and unmapped repositories stay unassigned.';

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
        JOIN public.gsoc_repository_organizations AS mapped
          ON mapped.repository_id = pull_requests.repository_id
        WHERE pull_requests.student_id = p_student_id
          AND mapped.organization_id = p_organization_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.issues
        JOIN public.gsoc_repository_organizations AS mapped
          ON mapped.repository_id = issues.repository_id
        WHERE issues.student_id = p_student_id
          AND mapped.organization_id = p_organization_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.commits
        JOIN public.gsoc_repository_organizations AS mapped
          ON mapped.repository_id = commits.repository_id
        WHERE commits.student_id = p_student_id
          AND mapped.organization_id = p_organization_id
      )
    );
$$;

COMMENT ON FUNCTION public.student_has_organization_activity(uuid, uuid) IS
  'True when the student has a stored pull request, issue, or commit in a repository uniquely mapped to the organization.';

CREATE OR REPLACE VIEW public.student_gsoc_organization_activity
WITH (security_invoker = true) AS
WITH mapped AS MATERIALIZED (
  SELECT repository_id, organization_id
  FROM public.gsoc_repository_organizations
  WHERE organization_id IS NOT NULL
),
activity AS (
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
  JOIN mapped
    ON mapped.repository_id = pull_requests.repository_id
  WHERE pull_requests.student_id IS NOT NULL
  UNION ALL
  SELECT
    issues.student_id,
    mapped.organization_id,
    issues.repository_id,
    COALESCE(issues.closed_at, issues.created_at_github),
    NULL
  FROM public.issues
  JOIN mapped
    ON mapped.repository_id = issues.repository_id
  UNION ALL
  SELECT
    commits.student_id,
    mapped.organization_id,
    commits.repository_id,
    commits.authored_at,
    NULL
  FROM public.commits
  JOIN mapped
    ON mapped.repository_id = commits.repository_id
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

CREATE OR REPLACE VIEW public.unmapped_repository_activity
WITH (security_invoker = true) AS
WITH mapped AS MATERIALIZED (
  SELECT
    repository_id,
    full_name,
    owner,
    name,
    mapping_status
  FROM public.gsoc_repository_organizations
  WHERE organization_id IS NULL
),
activity AS (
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
)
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
FROM mapped
JOIN activity
  ON activity.repository_id = mapped.repository_id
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
REVOKE ALL ON TABLE public.unmapped_repository_activity FROM anon, authenticated, PUBLIC;
GRANT SELECT ON TABLE public.gsoc_repository_organizations TO authenticated;
GRANT SELECT ON TABLE public.student_gsoc_organization_activity TO authenticated;
GRANT SELECT ON TABLE public.unmapped_repository_activity TO authenticated;

REVOKE ALL ON FUNCTION public.gsoc_organization_id_for_identity(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.student_has_organization_activity(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gsoc_organization_id_for_identity(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_has_organization_activity(uuid, uuid) TO authenticated;
