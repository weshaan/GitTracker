-- Milestone 1: foundation schema for the Open Source Progress Tracker.
-- GitHub API sync is intentionally out of scope; these tables store public
-- contribution records collected in a later milestone.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_updated_at() IS
  'Keeps updated_at in sync on row updates.';

-- ---------------------------------------------------------------------------
-- admins
-- Allowlist of Auth users who may access application data.
-- The first administrator is inserted manually after creating the Auth user.
-- ---------------------------------------------------------------------------

CREATE TABLE public.admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admins_email_not_blank CHECK (char_length(btrim(email)) > 0)
);

COMMENT ON TABLE public.admins IS
  'Administrator allowlist. Only these Auth users may read or write application data.';

CREATE UNIQUE INDEX admins_email_lower_idx ON public.admins (lower(email));

-- ---------------------------------------------------------------------------
-- cohorts
-- ---------------------------------------------------------------------------

CREATE TABLE public.cohorts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cohorts_name_not_blank CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT cohorts_end_date_after_start CHECK (
    end_date IS NULL OR end_date >= start_date
  )
);

CREATE UNIQUE INDEX cohorts_name_lower_idx ON public.cohorts (lower(name));
CREATE INDEX cohorts_is_active_idx ON public.cohorts (is_active);

CREATE TRIGGER cohorts_set_updated_at
BEFORE UPDATE ON public.cohorts
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- students
-- github_user_id is the stable GitHub identity; usernames can change.
-- ---------------------------------------------------------------------------

CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES public.cohorts (id) ON DELETE RESTRICT,
  github_username text NOT NULL,
  github_user_id bigint,
  github_name text,
  avatar_url text,
  profile_url text,
  is_active boolean NOT NULL DEFAULT true,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT students_github_username_not_blank CHECK (
    char_length(btrim(github_username)) BETWEEN 1 AND 39
  ),
  CONSTRAINT students_github_user_id_positive CHECK (
    github_user_id IS NULL OR github_user_id > 0
  )
);

CREATE UNIQUE INDEX students_github_username_lower_idx
  ON public.students (lower(github_username));

CREATE UNIQUE INDEX students_github_user_id_key
  ON public.students (github_user_id)
  WHERE github_user_id IS NOT NULL;

CREATE INDEX students_cohort_id_idx ON public.students (cohort_id);
CREATE INDEX students_is_active_idx ON public.students (is_active);

CREATE TRIGGER students_set_updated_at
BEFORE UPDATE ON public.students
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- repositories
-- ---------------------------------------------------------------------------

CREATE TABLE public.repositories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  github_repo_id bigint NOT NULL,
  owner text NOT NULL,
  name text NOT NULL,
  full_name text NOT NULL,
  html_url text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT repositories_github_repo_id_positive CHECK (github_repo_id > 0),
  CONSTRAINT repositories_owner_not_blank CHECK (char_length(btrim(owner)) > 0),
  CONSTRAINT repositories_name_not_blank CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT repositories_full_name_not_blank CHECK (char_length(btrim(full_name)) > 0),
  CONSTRAINT repositories_html_url_not_blank CHECK (char_length(btrim(html_url)) > 0),
  CONSTRAINT repositories_github_repo_id_key UNIQUE (github_repo_id),
  CONSTRAINT repositories_full_name_key UNIQUE (full_name),
  CONSTRAINT repositories_owner_name_key UNIQUE (owner, name)
);

CREATE INDEX repositories_owner_idx ON public.repositories (owner);

CREATE TRIGGER repositories_set_updated_at
BEFORE UPDATE ON public.repositories
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- pull_requests
-- ---------------------------------------------------------------------------

CREATE TABLE public.pull_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  github_node_id text,
  github_pr_id bigint NOT NULL,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE CASCADE,
  repository_id uuid NOT NULL REFERENCES public.repositories (id) ON DELETE CASCADE,
  number integer NOT NULL,
  title text NOT NULL,
  state text NOT NULL,
  is_merged boolean NOT NULL DEFAULT false,
  is_draft boolean NOT NULL DEFAULT false,
  created_at_github timestamptz NOT NULL,
  updated_at_github timestamptz NOT NULL,
  closed_at timestamptz,
  merged_at timestamptz,
  additions integer NOT NULL DEFAULT 0,
  deletions integer NOT NULL DEFAULT 0,
  changed_files integer NOT NULL DEFAULT 0,
  html_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pull_requests_github_pr_id_positive CHECK (github_pr_id > 0),
  CONSTRAINT pull_requests_number_positive CHECK (number > 0),
  CONSTRAINT pull_requests_title_not_blank CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT pull_requests_state_valid CHECK (state IN ('open', 'closed')),
  CONSTRAINT pull_requests_additions_non_negative CHECK (additions >= 0),
  CONSTRAINT pull_requests_deletions_non_negative CHECK (deletions >= 0),
  CONSTRAINT pull_requests_changed_files_non_negative CHECK (changed_files >= 0),
  CONSTRAINT pull_requests_html_url_not_blank CHECK (char_length(btrim(html_url)) > 0),
  CONSTRAINT pull_requests_merged_requires_closed CHECK (
    is_merged = false OR (state = 'closed' AND merged_at IS NOT NULL)
  ),
  CONSTRAINT pull_requests_github_pr_id_key UNIQUE (github_pr_id),
  CONSTRAINT pull_requests_repository_number_key UNIQUE (repository_id, number)
);

CREATE UNIQUE INDEX pull_requests_github_node_id_key
  ON public.pull_requests (github_node_id)
  WHERE github_node_id IS NOT NULL;

CREATE INDEX pull_requests_student_id_idx ON public.pull_requests (student_id);
CREATE INDEX pull_requests_repository_id_idx ON public.pull_requests (repository_id);
CREATE INDEX pull_requests_state_idx ON public.pull_requests (state);
CREATE INDEX pull_requests_created_at_github_idx ON public.pull_requests (created_at_github);
CREATE INDEX pull_requests_student_created_idx
  ON public.pull_requests (student_id, created_at_github DESC);

CREATE TRIGGER pull_requests_set_updated_at
BEFORE UPDATE ON public.pull_requests
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- issues
-- ---------------------------------------------------------------------------

CREATE TABLE public.issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  github_issue_id bigint NOT NULL,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE CASCADE,
  repository_id uuid NOT NULL REFERENCES public.repositories (id) ON DELETE CASCADE,
  number integer NOT NULL,
  title text NOT NULL,
  state text NOT NULL,
  comments_count integer NOT NULL DEFAULT 0,
  created_at_github timestamptz NOT NULL,
  closed_at timestamptz,
  html_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT issues_github_issue_id_positive CHECK (github_issue_id > 0),
  CONSTRAINT issues_number_positive CHECK (number > 0),
  CONSTRAINT issues_title_not_blank CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT issues_state_valid CHECK (state IN ('open', 'closed')),
  CONSTRAINT issues_comments_count_non_negative CHECK (comments_count >= 0),
  CONSTRAINT issues_html_url_not_blank CHECK (char_length(btrim(html_url)) > 0),
  CONSTRAINT issues_github_issue_id_key UNIQUE (github_issue_id),
  CONSTRAINT issues_repository_number_key UNIQUE (repository_id, number)
);

CREATE INDEX issues_student_id_idx ON public.issues (student_id);
CREATE INDEX issues_repository_id_idx ON public.issues (repository_id);
CREATE INDEX issues_state_idx ON public.issues (state);
CREATE INDEX issues_created_at_github_idx ON public.issues (created_at_github);
CREATE INDEX issues_student_created_idx
  ON public.issues (student_id, created_at_github DESC);

CREATE TRIGGER issues_set_updated_at
BEFORE UPDATE ON public.issues
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- commits
-- ---------------------------------------------------------------------------

CREATE TABLE public.commits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  github_sha text NOT NULL,
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE CASCADE,
  repository_id uuid NOT NULL REFERENCES public.repositories (id) ON DELETE CASCADE,
  message text NOT NULL,
  authored_at timestamptz NOT NULL,
  html_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commits_github_sha_not_blank CHECK (char_length(btrim(github_sha)) > 0),
  CONSTRAINT commits_html_url_not_blank CHECK (char_length(btrim(html_url)) > 0),
  CONSTRAINT commits_repository_sha_key UNIQUE (repository_id, github_sha)
);

CREATE INDEX commits_student_id_idx ON public.commits (student_id);
CREATE INDEX commits_repository_id_idx ON public.commits (repository_id);
CREATE INDEX commits_authored_at_idx ON public.commits (authored_at);
CREATE INDEX commits_student_authored_idx
  ON public.commits (student_id, authored_at DESC);

CREATE TRIGGER commits_set_updated_at
BEFORE UPDATE ON public.commits
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- reviews
-- The reviewer may not be an enrolled student.
-- ---------------------------------------------------------------------------

CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  github_review_id bigint NOT NULL,
  pull_request_id uuid NOT NULL REFERENCES public.pull_requests (id) ON DELETE CASCADE,
  reviewer_student_id uuid REFERENCES public.students (id) ON DELETE SET NULL,
  state text NOT NULL,
  submitted_at timestamptz,
  html_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reviews_github_review_id_positive CHECK (github_review_id > 0),
  CONSTRAINT reviews_state_valid CHECK (
    state IN ('APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED', 'PENDING')
  ),
  CONSTRAINT reviews_github_review_id_key UNIQUE (github_review_id)
);

CREATE INDEX reviews_pull_request_id_idx ON public.reviews (pull_request_id);
CREATE INDEX reviews_reviewer_student_id_idx ON public.reviews (reviewer_student_id);
CREATE INDEX reviews_submitted_at_idx ON public.reviews (submitted_at);

CREATE TRIGGER reviews_set_updated_at
BEFORE UPDATE ON public.reviews
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- daily_snapshots
-- ---------------------------------------------------------------------------

CREATE TABLE public.daily_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE CASCADE,
  date date NOT NULL,
  prs_created integer NOT NULL DEFAULT 0,
  prs_merged integer NOT NULL DEFAULT 0,
  prs_closed integer NOT NULL DEFAULT 0,
  issues_created integer NOT NULL DEFAULT 0,
  issues_closed integer NOT NULL DEFAULT 0,
  commits integer NOT NULL DEFAULT 0,
  reviews_given integer NOT NULL DEFAULT 0,
  reviews_received integer NOT NULL DEFAULT 0,
  total_activity integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_snapshots_prs_created_non_negative CHECK (prs_created >= 0),
  CONSTRAINT daily_snapshots_prs_merged_non_negative CHECK (prs_merged >= 0),
  CONSTRAINT daily_snapshots_prs_closed_non_negative CHECK (prs_closed >= 0),
  CONSTRAINT daily_snapshots_issues_created_non_negative CHECK (issues_created >= 0),
  CONSTRAINT daily_snapshots_issues_closed_non_negative CHECK (issues_closed >= 0),
  CONSTRAINT daily_snapshots_commits_non_negative CHECK (commits >= 0),
  CONSTRAINT daily_snapshots_reviews_given_non_negative CHECK (reviews_given >= 0),
  CONSTRAINT daily_snapshots_reviews_received_non_negative CHECK (reviews_received >= 0),
  CONSTRAINT daily_snapshots_total_activity_non_negative CHECK (total_activity >= 0),
  CONSTRAINT daily_snapshots_student_date_key UNIQUE (student_id, date)
);

CREATE INDEX daily_snapshots_date_idx ON public.daily_snapshots (date);
CREATE INDEX daily_snapshots_student_id_idx ON public.daily_snapshots (student_id);

CREATE TRIGGER daily_snapshots_set_updated_at
BEFORE UPDATE ON public.daily_snapshots
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- sync_runs
-- ---------------------------------------------------------------------------

CREATE TABLE public.sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  total_students integer NOT NULL DEFAULT 0,
  successful_students integer NOT NULL DEFAULT 0,
  failed_students integer NOT NULL DEFAULT 0,
  error_summary jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sync_runs_status_valid CHECK (
    status IN ('pending', 'running', 'completed', 'failed', 'partial')
  ),
  CONSTRAINT sync_runs_total_students_non_negative CHECK (total_students >= 0),
  CONSTRAINT sync_runs_successful_students_non_negative CHECK (successful_students >= 0),
  CONSTRAINT sync_runs_failed_students_non_negative CHECK (failed_students >= 0),
  CONSTRAINT sync_runs_completed_after_start CHECK (
    completed_at IS NULL OR completed_at >= started_at
  ),
  CONSTRAINT sync_runs_counts_within_total CHECK (
    successful_students + failed_students <= total_students
  )
);

CREATE INDEX sync_runs_started_at_idx ON public.sync_runs (started_at DESC);
CREATE INDEX sync_runs_status_idx ON public.sync_runs (status);

CREATE TRIGGER sync_runs_set_updated_at
BEFORE UPDATE ON public.sync_runs
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- student_sync_states
-- ---------------------------------------------------------------------------

CREATE TABLE public.student_sync_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students (id) ON DELETE CASCADE,
  last_synced_at timestamptz,
  last_successful_sync_at timestamptz,
  status text NOT NULL DEFAULT 'idle',
  error_message text,
  retry_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_sync_states_status_valid CHECK (
    status IN ('idle', 'syncing', 'success', 'failed')
  ),
  CONSTRAINT student_sync_states_retry_count_non_negative CHECK (retry_count >= 0),
  CONSTRAINT student_sync_states_student_id_key UNIQUE (student_id)
);

CREATE INDEX student_sync_states_status_idx ON public.student_sync_states (status);
CREATE INDEX student_sync_states_last_synced_at_idx
  ON public.student_sync_states (last_synced_at);

CREATE TRIGGER student_sync_states_set_updated_at
BEFORE UPDATE ON public.student_sync_states
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
