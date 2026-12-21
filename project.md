# Open Source Progress Tracker

GitTracker is an admin-only application for tracking public GitHub contributions of enrolled students. It is also used to review the same students through a GSoC-only view.

There are no student accounts and no mentor accounts. Administrators sign in, manage cohorts and students, inspect stored contribution history, and review synchronization health.

## What has been built

The project was built in stages on one application:

1. Foundation, database, and administrator authentication
2. Python GitHub synchronization engine
3. Admin dashboard, student and cohort management, charts, and CSV export
4. Automated daily GitHub synchronization with GitHub Actions
5. Deployment and production-readiness work
6. GSoC organisation import, repository registration, verified owners, and a global GSoC mode toggle

The frontend talks directly to Supabase. There is no separate application server. GitHub Actions is the production writer of contribution records.

## Architecture

```text
Browser (Vercel)
  -> Supabase Auth + Postgres with Row Level Security

GitHub Actions
  -> Python sync engine
  -> GitHub REST/GraphQL
  -> Supabase with the service-role key
```

- The browser never receives the GitHub token or the Supabase service-role key.
- The dashboard reads stored Supabase records. It does not call GitHub.
- Frontend environment variables are `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Sync secrets stay in `github-sync/.env` locally and in GitHub Actions secrets in production.

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, Recharts
- Backend: Supabase PostgreSQL, Supabase Auth, Row Level Security
- Sync: Python 3.12, GitHub REST and GraphQL
- Hosting: Vercel for the frontend, Supabase for database and auth, GitHub Actions for daily sync

## Access and security

- Only allowlisted administrators can use the app.
- Public signup is disabled. `/signup` redirects to `/login`.
- Signed-in users who are not in `public.admins` are signed out.
- Row Level Security is enabled on application tables.
- Anonymous users have no table grants.
- Authenticated reads and writes require `public.is_admin()`.
- The service-role key and GitHub token must never be placed in frontend or `VITE_` variables.

## Admin pages

### Login

Administrators sign in with email and password. Missing frontend configuration shows a setup screen instead of the app.

### Dashboard

- Summary metrics for the selected students and UTC date range
- Trend charts
- Student activity overview
- Recent activity
- Synchronization coverage and health
- CSV export of student summaries
- Filters for date range, cohort, student, contribution type, and repository
- Date presets: last 7, 30, and 90 days, all time, and a custom UTC range

Dashboard totals and charts use daily snapshots unless a repository filter requires record-level queries. Unsynchronized students are shown as not synchronized, not as zero activity. Merged pull requests are counted separately from closed pull requests. Reviews given are counted separately from reviews received.

### Students

- Enroll a student by student name, GitHub username, and cohort
- Edit student details
- Deactivate a student without deleting history
- Import students from CSV
- Search and filter the student list by student name or GitHub username
- Open a student profile

Enrollment stores the student name and GitHub username. GitHub profile validation happens during synchronization. A newly enrolled student stays unsynchronized until a sync succeeds. Synchronization updates the GitHub profile name and does not overwrite the stored student name.

CSV enrollment requires an existing cohort and the columns `student_name`, `github_username`, `cohort_name`, and `enrolled_at`. Invalid rows stay visible and are not imported.

### Student profile

- Contribution totals and trend charts
- Paginated pull request, issue, commit, review-given, and review-received history
- Filters for the current date range and repository
- CSV export of the student report and history tables

### Cohorts

- Create and update cohorts
- Deactivate a cohort without deleting historical records
- Open a cohort detail page with enrolled students and contribution summary

### Reports

CSV exports that respect the current filters:

- Student contribution summaries
- Individual student report
- Cohort summary
- Pull request history
- Issue history
- Contribution activity

Exports prefix cells that start with `=`, `+`, `-`, or `@` so spreadsheet apps do not treat them as formulas.

### Synchronization

- Last successful sync, last attempted sync, current status, success and failure counts, and duration
- Manual synchronization command
- Failed student list with the last error
- Retry command for failed students
- Synchronization history

The page copies `gh workflow run` commands. The browser does not dispatch the workflow.

### GSoC organisations

- Import organisations that participated in GSoC from 2022 through 2026
- Preview the import and confirm before saving
- Search organisations, repositories, and owners
- Register an exact GitHub repository as `owner/name` or a GitHub URL
- Remove an incorrectly registered repository
- Verify a GitHub owner on an organisation
- Remove a verified owner

Import fetches the public GSoC Organizations API through the same-origin `/gsoc-api` proxy. Organisations are merged by name, duplicates are removed, and participation years are kept. Organisations with no identified GitHub repository remain visible.

Repository identities are extracted from project `code_url` first, then from `project_url` only when that URL is a GitHub repository URL. Organisation names are not treated as GitHub usernames. Re-import updates years and adds newly extracted repositories. Manually added repositories, administrator-removed repositories, and verified owners are preserved.

## GSoC mode

The header has a GSoC mode toggle. The setting is stored in the browser and defaults to off.

When GSoC mode is off, the tracker shows all stored open-source activity.

When GSoC mode is on, a stored repository counts as GSoC if:

- its owner and name match a registered GSoC repository, or
- its owner is a verified GitHub owner on a GSoC organisation

Without a verified owner, matching uses both owner and repository name. Other repositories under the same GitHub owner stay general open source. After an owner is verified, every stored repository of that owner counts as GSoC, including repositories that were not registered individually.

GSoC mode reuses the existing students and contribution records. It does not create a separate sync pipeline. Metrics are rebuilt from contribution records for the same date range and counting rules as the rest of the tracker. Removed repository registrations do not classify activity.

A verified owner is a GitHub login that an administrator attaches to an organisation. The app does not look the login up on GitHub. Import does not auto-verify owners from archive URLs.

## GitHub synchronization

The Python engine in `github-sync/` collects public GitHub activity for enrolled students.

It stores:

- GitHub username, numeric user ID, display name, avatar, and profile URL
- Authored public pull requests
- Authored public issues, including comment count
- Default-branch commits attributed to the student
- Formal pull request reviews given and received
- Metadata for public repositories that appear in those records
- Daily UTC snapshots of contribution totals

It does not collect private repository activity, comment bodies, discussion threads, non-default-branch commits, stars, forks as a separate graph, gists, projects, packages, organization membership, or GitHub's contribution graph.

Sync behaviour:

- The CLI looks up enrolled students. It does not create them.
- Backfill and a first incremental sync use `--start-date` or `SYNC_START_DATE`.
- Later incremental runs use the last successful sync time minus `SYNC_OVERLAP_DAYS`.
- Longer backfills are split into windows of at most one year.
- Private repositories are skipped.
- Deleted or newly private GitHub objects stay in the database.
- If GitHub recreates a repository under the same name with a new ID, sync updates the stored repository row instead of inserting a duplicate name.
- A run with some student failures finishes as a partial failure.

Commands include syncing one username, all active students, backfill, and failed students only.

## Automated sync

GitHub Actions runs `.github/workflows/daily-sync.yml` once daily at 02:00 AM IST.

Manual runs can choose incremental or backfill mode, an optional start date, an optional username, and failed students only. The workflow uses repository secrets `GH_SYNC_TOKEN`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. A database lock prevents two sync runs from writing at the same time.

## Data model

Core tables:

- `admins`
- `cohorts`
- `students`
- `repositories`
- `pull_requests`
- `issues`
- `commits`
- `reviews`
- `daily_snapshots`
- `sync_runs`
- `student_sync_states`

GSoC tables:

- `gsoc_organizations`, including participation years and verified owners
- `gsoc_repositories`, including administrator-removed registrations

`students.github_user_id` is the stable GitHub identity because usernames can change.

## Repository layout

```text
frontend/                 React application
github-sync/              Python GitHub synchronization engine
scripts/                  Backup helpers
supabase/migrations/      Version-controlled SQL migrations
.github/workflows/        Daily synchronization workflow
.env.example              Frontend and sync environment template
README.md                 Setup and usage
DEPLOYMENT.md             Vercel and production procedure
```

## Deployment

- Frontend: Vercel
- Database and auth: Supabase
- Daily collection: GitHub Actions

Vercel needs the public frontend variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. GitHub Actions needs the sync secrets. After deploy, Supabase Auth Site URL and redirect URLs should include the production site.

Production site: [https://algo-git-tracker.vercel.app](https://algo-git-tracker.vercel.app)

## Current product scope

The tracker currently supports administrator login, cohort and student management, public GitHub contribution history, dashboard analytics, CSV reports, daily and manual synchronization, and a GSoC filter over the same stored activity.

It remains admin-only. Students do not sign in. Tracking uses public GitHub data only.
