-- Milestone 4: prevent overlapping GitHub synchronization runs.
-- Existing contribution rows are preserved. Abandoned running records older
-- than six hours are marked failed so a crashed job cannot block later syncs.

UPDATE public.sync_runs
SET
  status = 'failed',
  completed_at = COALESCE(completed_at, now()),
  error_summary = COALESCE(
    error_summary,
    jsonb_build_object(
      'errors',
      jsonb_build_object(
        '_run',
        'Marked failed because the run stayed in running past the stale timeout'
      )
    )
  )
WHERE status = 'running'
  AND started_at < now() - interval '6 hours';

CREATE UNIQUE INDEX IF NOT EXISTS sync_runs_one_running_idx
  ON public.sync_runs ((true))
  WHERE status = 'running';

COMMENT ON INDEX public.sync_runs_one_running_idx IS
  'Allows at most one sync_runs row with status running.';
