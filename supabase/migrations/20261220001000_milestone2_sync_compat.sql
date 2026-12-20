-- Milestone 2 compatibility changes.
--
-- 1. pull_requests.student_id was NOT NULL, but enrolled students can review
--    public PRs authored by people who are not in the program. Those PRs still
--    need a row so reviews.pull_request_id can reference them.
-- 2. sync_runs.status used completed/partial. Milestone 2 records success and
--    partial_failure. Keep the original values so existing rows remain valid.

ALTER TABLE public.pull_requests
  ALTER COLUMN student_id DROP NOT NULL;

COMMENT ON COLUMN public.pull_requests.student_id IS
  'Enrolled author when the PR belongs to a tracked student; null when the PR is stored only because a student reviewed it.';

ALTER TABLE public.sync_runs
  DROP CONSTRAINT sync_runs_status_valid;

ALTER TABLE public.sync_runs
  ADD CONSTRAINT sync_runs_status_valid CHECK (
    status IN (
      'pending',
      'running',
      'completed',
      'success',
      'failed',
      'partial',
      'partial_failure'
    )
  );
