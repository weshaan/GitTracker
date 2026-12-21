-- Administrator-entered student names. GitHub sync continues to write github_name
-- from the public profile and must not overwrite this column.

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS full_name text;

ALTER TABLE public.students
  DROP CONSTRAINT IF EXISTS students_full_name_not_blank;

ALTER TABLE public.students
  ADD CONSTRAINT students_full_name_not_blank CHECK (
    full_name IS NULL OR char_length(btrim(full_name)) BETWEEN 1 AND 200
  );

COMMENT ON COLUMN public.students.full_name IS
  'Administrator-entered student name. Displayed with the GitHub username. GitHub synchronization does not overwrite this value.';
