-- GSoC-mapped repositories only, ranked by enrolled-student activity.
-- Mirrors gsoc_organization_id_for_identity without calling restricted functions.

WITH registered_identity_orgs AS (
  SELECT
    lower(github_owner) AS owner_key,
    lower(github_repo) AS repo_key,
    count(DISTINCT organization_id) AS org_count,
    min(organization_id::text)::uuid AS organization_id
  FROM public.gsoc_repositories
  WHERE admin_removed = false
  GROUP BY lower(github_owner), lower(github_repo)
  HAVING count(DISTINCT organization_id) = 1
),
owner_verified_orgs AS (
  SELECT
    lower(owner_login) AS owner_key,
    count(*) AS org_count,
    min(org.id::text)::uuid AS organization_id
  FROM public.gsoc_organizations AS org
  CROSS JOIN LATERAL unnest(org.verified_owners) AS owner_login
  GROUP BY lower(owner_login)
  HAVING count(*) = 1
),
gsoc_repos AS (
  SELECT
    r.id AS repository_id,
    r.full_name,
    r.owner,
    r.name AS repo_name,
    rio.organization_id,
    org.name AS gsoc_organization,
    'registered'::text AS mapping_status
  FROM public.repositories r
  INNER JOIN registered_identity_orgs rio
    ON rio.owner_key = lower(r.owner)
   AND rio.repo_key = lower(r.name)
  INNER JOIN public.gsoc_organizations org ON org.id = rio.organization_id
  UNION ALL
  SELECT
    r.id,
    r.full_name,
    r.owner,
    r.name,
    ovo.organization_id,
    org.name,
  'verified_owner'::text
  FROM public.repositories r
  INNER JOIN owner_verified_orgs ovo ON ovo.owner_key = lower(r.owner)
  INNER JOIN public.gsoc_organizations org ON org.id = ovo.organization_id
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.gsoc_repositories gr
    WHERE gr.admin_removed = false
      AND lower(gr.github_owner) = lower(r.owner)
      AND lower(gr.github_repo) = lower(r.name)
  )
),
pr_stats AS (
  SELECT
    pr.repository_id,
    COUNT(*) AS total_prs,
    COUNT(*) FILTER (WHERE pr.is_merged) AS merged_prs,
    COUNT(*) FILTER (WHERE pr.state = 'open' AND NOT pr.is_merged) AS open_prs,
    COUNT(*) FILTER (WHERE pr.state = 'closed' AND NOT pr.is_merged) AS closed_prs,
    MAX(pr.updated_at_github) AS last_pr_at
  FROM public.pull_requests pr
  INNER JOIN public.students s ON s.id = pr.student_id
  INNER JOIN gsoc_repos g ON g.repository_id = pr.repository_id
  GROUP BY pr.repository_id
),
issue_stats AS (
  SELECT i.repository_id, COUNT(*) AS issues_opened
  FROM public.issues i
  INNER JOIN public.students s ON s.id = i.student_id
  INNER JOIN gsoc_repos g ON g.repository_id = i.repository_id
  GROUP BY i.repository_id
),
commit_stats AS (
  SELECT c.repository_id, COUNT(*) AS commits
  FROM public.commits c
  INNER JOIN public.students s ON s.id = c.student_id
  INNER JOIN gsoc_repos g ON g.repository_id = c.repository_id
  GROUP BY c.repository_id
),
review_stats AS (
  SELECT pr.repository_id, COUNT(*) AS reviews_given
  FROM public.reviews rv
  INNER JOIN public.pull_requests pr ON pr.id = rv.pull_request_id
  INNER JOIN public.students s ON s.id = rv.reviewer_student_id
  INNER JOIN gsoc_repos g ON g.repository_id = pr.repository_id
  WHERE rv.reviewer_student_id IS NOT NULL
  GROUP BY pr.repository_id
),
contributors AS (
  SELECT repository_id, COUNT(DISTINCT student_id) AS contributing_students
  FROM (
    SELECT pr.repository_id, pr.student_id
    FROM public.pull_requests pr
    INNER JOIN public.students s ON s.id = pr.student_id
    INNER JOIN gsoc_repos g ON g.repository_id = pr.repository_id
    UNION
    SELECT i.repository_id, i.student_id
    FROM public.issues i
    INNER JOIN public.students s ON s.id = i.student_id
    INNER JOIN gsoc_repos g ON g.repository_id = i.repository_id
    UNION
    SELECT c.repository_id, c.student_id
    FROM public.commits c
    INNER JOIN public.students s ON s.id = c.student_id
    INNER JOIN gsoc_repos g ON g.repository_id = c.repository_id
    UNION
    SELECT pr.repository_id, rv.reviewer_student_id AS student_id
    FROM public.reviews rv
    INNER JOIN public.pull_requests pr ON pr.id = rv.pull_request_id
    INNER JOIN public.students s ON s.id = rv.reviewer_student_id
    INNER JOIN gsoc_repos g ON g.repository_id = pr.repository_id
    WHERE rv.reviewer_student_id IS NOT NULL
  ) activity
  GROUP BY repository_id
),
combined AS (
  SELECT
    g.full_name AS repository,
    g.owner,
    g.repo_name,
    r.html_url,
    g.gsoc_organization,
    g.mapping_status,
    COALESCE(c.contributing_students, 0) AS contributing_students,
    COALESCE(ps.total_prs, 0) AS total_prs,
    COALESCE(ps.merged_prs, 0) AS merged_prs,
    COALESCE(ps.open_prs, 0) AS open_prs,
    COALESCE(ps.closed_prs, 0) AS closed_prs,
    COALESCE(iss.issues_opened, 0) AS issues_opened,
    COALESCE(cs.commits, 0) AS commits,
    COALESCE(rs.reviews_given, 0) AS reviews_given,
    (
      COALESCE(ps.merged_prs, 0) * 3
      + COALESCE(ps.total_prs, 0)
      + COALESCE(iss.issues_opened, 0)
      + COALESCE(cs.commits, 0)
      + COALESCE(rs.reviews_given, 0)
    ) AS activity_score,
    ps.last_pr_at AS last_pull_request_at
  FROM gsoc_repos g
  INNER JOIN public.repositories r ON r.id = g.repository_id
  LEFT JOIN contributors c ON c.repository_id = g.repository_id
  LEFT JOIN pr_stats ps ON ps.repository_id = g.repository_id
  LEFT JOIN issue_stats iss ON iss.repository_id = g.repository_id
  LEFT JOIN commit_stats cs ON cs.repository_id = g.repository_id
  LEFT JOIN review_stats rs ON rs.repository_id = g.repository_id
  WHERE
    COALESCE(ps.total_prs, 0)
    + COALESCE(iss.issues_opened, 0)
    + COALESCE(cs.commits, 0)
    + COALESCE(rs.reviews_given, 0) > 0
)
SELECT
  ROW_NUMBER() OVER (
    ORDER BY activity_score DESC, merged_prs DESC, total_prs DESC, repository ASC
  ) AS rank,
  repository,
  owner,
  repo_name,
  html_url,
  gsoc_organization,
  mapping_status,
  contributing_students,
  total_prs,
  merged_prs,
  open_prs,
  closed_prs,
  issues_opened,
  commits,
  reviews_given,
  activity_score,
  last_pull_request_at
FROM combined
ORDER BY rank;