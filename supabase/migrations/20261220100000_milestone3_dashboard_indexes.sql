-- Milestone 3: additive indexes for dashboard date-range queries.
-- No tables, columns, or policies are changed. Existing rows are preserved.

CREATE INDEX IF NOT EXISTS pull_requests_merged_at_idx
  ON public.pull_requests (merged_at);

CREATE INDEX IF NOT EXISTS pull_requests_closed_at_idx
  ON public.pull_requests (closed_at);

CREATE INDEX IF NOT EXISTS issues_closed_at_idx
  ON public.issues (closed_at);

CREATE INDEX IF NOT EXISTS daily_snapshots_date_student_idx
  ON public.daily_snapshots (date, student_id);

CREATE INDEX IF NOT EXISTS reviews_reviewer_submitted_idx
  ON public.reviews (reviewer_student_id, submitted_at DESC);
