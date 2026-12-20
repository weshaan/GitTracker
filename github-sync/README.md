# GitHub Integration Engine

Python 3.12 synchronizer that collects publicly observable GitHub contributions for enrolled students and stores them in Supabase.

Milestone 4 schedules this engine with GitHub Actions. The dashboard reads synchronization history from Supabase and does not call GitHub.

## What it collects

- GitHub profile identity, including the stable numeric user ID
- Public pull requests authored by each student
- Public issues authored by each student
- Public default-branch commits attributed to each student
- Formal pull request reviews
- Repository metadata for every repository encountered

Private repositories are skipped.

## Setup

1. Apply the Milestone 1 migrations, then apply:

   - `supabase/migrations/20261220001000_milestone2_sync_compat.sql`
   - `supabase/migrations/20261220120000_milestone4_sync_lock.sql`

2. Create a GitHub personal access token that can read public data. A classic token with no extra scopes is enough. Do not grant write permissions.

3. Copy the environment template and fill in secrets:

   ```bash
   cp github-sync/.env.example .env
   ```

   Required variables:

   ```env
   GITHUB_TOKEN=
   SUPABASE_URL=
   SUPABASE_SERVICE_ROLE_KEY=
   SYNC_START_DATE=2026-01-01
   SYNC_OVERLAP_DAYS=2
   SYNC_TIMEZONE=UTC
   ```

   `SUPABASE_SERVICE_ROLE_KEY` must stay in the Python environment only. Never put it in frontend `VITE_` variables.

4. Install dependencies:

   ```bash
   cd github-sync
   python3.12 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

5. Enroll students in Supabase before syncing. The CLI looks up existing `students` rows; it does not create students.

## Commands

Synchronize one student:

```bash
python sync_students.py --username octocat --start-date 2026-01-01
```

Synchronize all active students:

```bash
python sync_students.py --all --start-date 2026-01-01
```

Initial historical backfill:

```bash
python sync_students.py --all --backfill --start-date 2026-01-01
```

Incremental sync after a successful run:

```bash
python sync_students.py --all
```

Retry students whose last synchronization failed:

```bash
python sync_students.py --failed-only
```

Incremental mode uses `last_successful_sync_at` minus `SYNC_OVERLAP_DAYS`. If a student has never synced successfully, `--start-date` or `SYNC_START_DATE` is required.

## Collection strategy

- REST `GET /users/{login}` and `GET /user/{id}` validate profiles and follow username changes.
- GraphQL `user.pullRequests` and `user.issues` paginate authored public PRs and issues without scanning every repository.
- GraphQL `contributionsCollection` is queried in windows of at most one year to find repositories with commit contributions and pull requests the student reviewed.
- GraphQL commit history on each contributed repository's default branch loads individual SHAs.
- GraphQL `pullRequest.reviews` loads formal submitted reviews. Issue comments are ignored.

Search API is not used as the primary collector because it caps results at 1,000 items.

## Snapshots

Daily snapshots are written only after a successful student sync. Dates use the UTC calendar day of each stored timestamp. A successful sync writes one row per student per date in the collected window, including genuine zeros. Failed syncs do not write snapshots.

Merged PRs increment `prs_merged` and do not increment `prs_closed`. `prs_closed` counts closed, unmerged PRs only.

## Tests

```bash
cd github-sync
pytest
```

Live GitHub profile checks run only when `GITHUB_TOKEN` is set:

```bash
GITHUB_TOKEN=... pytest tests/test_live_github.py
```

Unit tests mock GitHub and do not require network access.

## GitHub Actions

The scheduled workflow is `.github/workflows/daily-sync.yml`. It installs these dependencies, maps repository secrets into the process environment, and runs `python run_workflow_sync.py`.

Repository secrets:

- `GH_SYNC_TOKEN` — dedicated personal access token for public GitHub API access
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

GitHub does not allow a repository secret named `GITHUB_TOKEN`. The workflow copies `GH_SYNC_TOKEN` into the process `GITHUB_TOKEN` variable expected by this engine. The built-in Actions token is not used for contribution collection.

## Limitations

- GitHub contribution graphs count commits on the default branch or `gh-pages`. This engine stores those default-branch commits.
- Commits that cannot be attributed to the student's GitHub account are omitted.
- `contributionsCollection` accepts at most one year per query; longer backfills are split into windows.
- `commitContributionsByRepository` is requested with `maxRepositories: 100`. Extremely broad commit activity above that cap may be incomplete.
- `pullRequestReviewContributions` returns the latest review per pull request, so the engine then loads every formal review on those PRs.
- Deleted or newly private resources are left in the database; later syncs skip inaccessible GitHub objects instead of deleting history.
- Username uniqueness is case-insensitive in the existing schema. The numeric GitHub user ID remains the long-term identity.
