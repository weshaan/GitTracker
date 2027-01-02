# Open Source Progress Tracker

Application for tracking public GitHub contributions of enrolled students. Administrators manage the tracker. Mentors sign in to a separate workspace.

This repository contains Milestone 1 (foundation and database), Milestone 2 (GitHub integration engine), Milestone 3 (admin dashboard and analytics), Milestone 4 (automated GitHub synchronization), and Milestone 5 (deployment and production readiness).

## Architecture

The frontend talks directly to Supabase. There is no separate application server.

```text
Browser (Vercel)
  -> Supabase Auth + Postgres with Row Level Security

GitHub Actions
  -> Python sync engine
  -> GitHub REST/GraphQL
  -> Supabase with the service-role key
```

Administrators and mentors sign in through the Vercel site. The browser never receives the GitHub token or the Supabase service-role key. GitHub Actions is the only production writer of contribution records. Mentor accounts are provisioned by a Supabase Edge Function that keeps the service-role key on the server.

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, Recharts
- Backend: Supabase PostgreSQL, Supabase Auth, Row Level Security
- Sync: Python 3.12, GitHub REST and GraphQL
- Hosting: Vercel Free for the frontend, Supabase Free for database and auth, GitHub Actions for daily sync

## Repository layout

```text
frontend/                 React application
github-sync/              Python GitHub synchronization engine
scripts/                  Backup helpers
supabase/migrations/      Version-controlled SQL migrations
.github/workflows/        Daily synchronization workflow
.env.example              Frontend and sync environment template
DEPLOYMENT.md             Exact Vercel and production procedure
versions.md               Version index
versions/version 1/       Version 1 notes, one file per commit
versions/version 2/       Version 2 notes, one file per commit
versions/version 3/       Version 3 notes, one file per commit
versions/version 4/       Version 4 notes, one file per commit
```

## Prerequisites

- Node.js 20+
- Python 3.12
- A Supabase project
- A GitHub personal access token that can read public data

## Local development setup

1. Create a Supabase project, or use the existing hosted project.

2. Copy the environment template:

   ```bash
   cp .env.example .env
   ```

   Set the frontend values from **Project Settings → API**:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
   ```

   Use the publishable key if the project uses the newer key format. Do not put the service-role key in any `VITE_` variable.

3. Copy the Python environment template and fill in sync secrets:

   ```bash
   cp github-sync/.env.example github-sync/.env
   ```

   ```env
   GITHUB_TOKEN=
   SUPABASE_URL=
   SUPABASE_SERVICE_ROLE_KEY=
   SYNC_START_DATE=
   SYNC_OVERLAP_DAYS=2
   SYNC_TIMEZONE=UTC
   ```

4. Apply migrations with the Supabase CLI:

   ```bash
   npx supabase login
   npx supabase db push --remote=your-project-ref
   ```

   Apply files in filename order if you are initializing a new database:

   - `supabase/migrations/20261219120000_initial_schema.sql`
   - `supabase/migrations/20261219120100_rls_policies.sql`
   - `supabase/migrations/20261220001000_milestone2_sync_compat.sql`
   - `supabase/migrations/20261220100000_milestone3_dashboard_indexes.sql`
   - `supabase/migrations/20261220120000_milestone4_sync_lock.sql`
   - `supabase/migrations/20261220220000_gsoc_organizations.sql`
   - `supabase/migrations/20261220230000_gsoc_repositories.sql`
   - `supabase/migrations/20261221010000_gsoc_verified_owners.sql`
   - `supabase/migrations/20261221100000_student_full_name.sql`
   - `supabase/migrations/20261222180000_mentors.sql`
   - `supabase/migrations/20261222190000_mentor_students.sql`
   - `supabase/migrations/20261222200000_mentor_workspace_rls.sql`
   - `supabase/migrations/20261222210000_mentor_pr_reviews.sql`
   - `supabase/migrations/20261222220000_mentor_student_notes_goals.sql`
   - `supabase/migrations/20261223120000_phase7_role_dashboards.sql`
   - `supabase/migrations/20261223130000_phase7_active_admin_rpcs.sql`
   - `supabase/migrations/20261224100000_phase8_organization_mentoring.sql`
   - `supabase/migrations/20261226120000_phase9_mentor_meetings.sql`
   - `supabase/migrations/20261226180000_mentor_default_meeting_url.sql`
   - `supabase/migrations/20261226200000_mentor_meeting_all_orgs.sql`
   - `supabase/migrations/20261228120000_phase10_additional_students.sql`
   - `supabase/migrations/20261228140000_additional_student_membership.sql`

5. Disable public registration in **Authentication → Providers → Email**. Keep anonymous sign-ins disabled.

6. Create the administrator in **Authentication → Users**, then allowlist that user:

   ```sql
   INSERT INTO public.admins (user_id, email)
   VALUES ('paste-auth-user-uuid', 'admin@example.com');
   ```

7. After the administrator can sign in, create the first mentor from `/mentors`. Additional administrators can be invited from `/admins`. The `provision-mentor` and `manage-admins` Edge Functions must already be deployed, Auth email delivery must be configured, and `/setup-password` must be listed in the Auth redirect URLs. Invited users set their own password and then sign in at `/login`.

   Mentor meetings work without Google Calendar. Mentors can save a master Meet link on Calendar and reuse it as the default for their meetings. To generate Google Meet links, enable the Google Calendar API, create an OAuth web client, set the Edge Function secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and deploy `mentor-google-calendar`. The authorized redirect URI is `https://your-project.supabase.co/functions/v1/mentor-google-calendar`. Do not put those Google secrets in any `VITE_` variable.

8. Install and run the frontend:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   Vite reads `.env` from the repository root and usually serves `http://localhost:5173`.

## Environment variables

| Name | Where it belongs | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend `.env` and Vercel | Public Supabase URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend `.env` and Vercel | Public anon or publishable key |
| `GITHUB_TOKEN` | `github-sync/.env` only | Local public GitHub API access |
| `GH_SYNC_TOKEN` | GitHub Actions secret | Production public GitHub API access |
| `SUPABASE_URL` | `github-sync/.env` and GitHub Actions | Sync database URL |
| `SUPABASE_SERVICE_ROLE_KEY` | `github-sync/.env` and GitHub Actions | Sync writer key. Never expose to the frontend |
| `SYNC_START_DATE` | Optional sync/Actions variable | Inclusive UTC start date for first-time sync |
| `SYNC_OVERLAP_DAYS` | Optional sync/Actions variable | Incremental overlap window. Default `2` |
| `GOOGLE_CLIENT_ID` | Supabase Edge Function secret | Google Calendar OAuth client ID. Never expose to the frontend |
| `GOOGLE_CLIENT_SECRET` | Supabase Edge Function secret | Google Calendar OAuth client secret. Never expose to the frontend |
| `SLACK_WEBHOOK_URL` | Supabase Edge Function secret | Slack incoming webhook. Never expose to the frontend |
| `SLACK_NOTIFY_SECRET` | Supabase Edge Function secret | Shared secret used by the database trigger to call `slack-notify` |
| `GITTRACKER_APP_URL` | Supabase Edge Function secret | Public GitTracker site URL used in Slack links |

Frontend variables are public by design. RLS must protect every table.

## Scripts

From `frontend/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Typecheck and create a production build |
| `npm run lint` | Run ESLint |
| `npm run test` | Run unit tests |
| `npm run preview` | Preview the production build |

## Authentication and access control

- Administrators and mentors use the same `/login` page.
- There is no public signup page. `/signup` redirects to `/login`.
- Public signup is disabled in the hosted Supabase project.
- Unauthenticated users are redirected to `/login`.
- Roles come from `public.admins` and `public.mentors`, not from Auth metadata.
- Administrators land on the existing dashboard and keep every current admin page.
- Active mentors land on `/mentor` and cannot open administrator routes.
- Inactive mentors cannot access the mentor workspace.
- Authenticated users who are neither administrators nor active mentors cannot read application records.
- Every application table has RLS enabled and forced.
- Unauthenticated (`anon`) clients have no table grants.
- Administrator access to tracker data still requires `public.is_admin()`.
- Mentor accounts are created only through the `provision-mentor` Edge Function. Mentors cannot create administrator accounts or change their own role.
- Administrators invite mentors from `/mentors`. The function sends an email invitation so the mentor sets their own password at `/setup-password`. Permanent passwords are never shown to administrators.
- Administrators assign GSoC organizations to mentors from `/mentors`, `/mentors/:mentorId`, `/organizations`, or `/organizations/:organizationId`. An organization can have only one active mentor. Removing or changing an assignment keeps the previous row as history.
- A student appears in a mentor workspace when that student has mapped pull request, issue, or commit activity in an organization assigned to the mentor. The same student can appear under more than one organization.
- Mentors can also add existing students as additional mentoring students. That relationship is separate from organization membership and does not grant organization pull request review permissions.
- Mentors can read cohort student activity and GSoC organisation mapping. Mentoring writes stay limited to organization students and the mentor's additional students.
- Mentors open `/mentor` for assigned-organization reviews and goals, `/mentor/activity` for cohort student activity, `/mentor/students` for organization students and additional students, `/mentor/calendar` for weekly student meetings, `/mentor/organizations` for assigned organizations, and `/mentor/gsoc-organizations` for the read-only GSoC organisation list. GSoC mode is available in the mentor header.
- Mentor meetings belong to one mentor and one student. A meeting can be mapped to one assigned organization or to All orgs. Cancelled meetings stay in history. Administrators can inspect a mentor calendar from `/mentors/:mentorId` and cannot create, edit, reschedule, cancel, or complete those meetings. A mentor can save one master Meet link and use it as the default for meetings.
- Mentors mark stored pull requests reviewed or pending from the organization-scoped student workspace. Review status is independent of GitHub open, closed, or merged state, and every change is kept in review history.
- Administrators can inspect mentor review progress from a mentor detail page.
- Mentors record separate remarks, meeting notes, and goals for students in assigned organizations. Notes stay with the mentor who wrote them, including after an organization is reassigned.
- Administrators can inspect mentoring notes and goals from a mentor detail page. Historical records that could not be mapped to an organization stay unscoped and remain visible to administrators.

## Database

Milestone 1 creates `admins`, `cohorts`, `students`, `repositories`, `pull_requests`, `issues`, `commits`, `reviews`, `daily_snapshots`, `sync_runs`, and `student_sync_states`. GSoC mode adds `gsoc_organizations` and `gsoc_repositories`. Mentor authentication adds `mentors`. Earlier student allocation added `mentor_students`. Organization allocation adds `mentor_organizations`. Manual mentor review tracking adds `mentor_pr_reviews` and `mentor_pr_review_events`. Mentoring records add `mentor_student_notes` and `mentor_student_goals`. Mentor meetings add `mentor_meetings` and `mentor_meeting_events`. Additional mentoring students add `mentor_additional_students`. Google Calendar tokens stay in `mentor_google_calendar_tokens`, which authenticated clients cannot read.

`students.github_user_id` is the long-term GitHub identity because usernames can change.

Do not reset the production database. Apply later migrations with `npx supabase db push`.

## GitHub token configuration

Create a classic personal access token with no extra scopes, or a fine-grained token that can read public repositories and profiles. Do not grant write permissions.

- Local sync uses `GITHUB_TOKEN` in `github-sync/.env`.
- GitHub Actions stores the same kind of token as `GH_SYNC_TOKEN`, because repository secrets cannot be named `GITHUB_TOKEN`.

## GitHub synchronization

See `github-sync/README.md` for commands and API limitations.

```bash
cd github-sync
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python sync_students.py --all --start-date 2026-12-14
```

The CLI looks up enrolled students. It does not create them.

## Admin dashboard

After signing in, administrators can:

- View contribution metrics, charts, student activity, and recent events
- Filter by UTC date range, cohort, student, contribution type, and repository
- Enroll, edit, deactivate, and CSV-import students by student name and GitHub username
- Open a student profile with paginated pull request, issue, commit, and review history
- Create and update cohorts without deleting historical records
- Export CSV reports that respect the current filters
- Inspect synchronization health, history, and failed students
- Import GSoC organisations from 2022–2026, register exact GitHub repositories, verify GitHub owners, and switch the tracker into GSoC mode

Dashboard totals and charts use `daily_snapshots` unless a repository filter is applied. Unsynchronized students are labeled separately from students with zero activity.

GSoC mode is a display filter over the same students and contribution records. Import organisations on `/gsoc-organizations`, register exact GitHub repositories or verify GitHub owners, then turn GSoC mode on. A repository counts as GSoC when its stored owner and name match a registered `owner/repository` identity, or when its owner is a verified GitHub owner. Other repositories stay general open source unless their owner is verified. Re-importing updates participation years and adds new extracted repositories without overwriting manually added repositories, removed repositories, or verified owners.

CSV exports prefix cells that start with `=`, `+`, `-`, or `@` so spreadsheet apps do not treat them as formulas.

## Automated synchronization

GitHub Actions runs `.github/workflows/daily-sync.yml` once daily at 02:00 AM IST (`cron: '30 20 * * *'` UTC).

Configure these repository secrets:

- `GH_SYNC_TOKEN`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Manual run:

```bash
gh workflow run daily-sync.yml --repo weshaan/GitTracker -f mode=incremental
```

The dashboard copies the same command. The browser does not dispatch the workflow.

A successful run writes `sync_runs` and `student_sync_states`. Partial failure exits with code 2 so Actions does not report success when some students failed.

## Vercel deployment

Follow `DEPLOYMENT.md`. Summary:

- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- SPA rewrites live in `frontend/vercel.json`

Use the generated `https://your-project.vercel.app` domain. Do not add a custom domain.

After the first successful Vercel deployment, set the Supabase Site URL to that Vercel URL and add local plus production redirect URLs.

## Backup and recovery

Supabase Free does not include automatic backups. Export the application tables regularly to a private directory outside this repository.

```bash
python3.12 scripts/backup_database.py
```

The default destination is `~/GitTracker-backups/<utc-timestamp>`. The script refuses to write inside the Git repository.

To test restoration without touching production:

```bash
python3.12 scripts/restore_backup_test.py ~/GitTracker-backups/<utc-timestamp>
```

That command creates a temporary local Postgres database, applies the schema, inserts the backup rows, checks counts, and drops the temporary database.

Full recovery of the hosted project:

1. Keep the existing Supabase project. Do not create a replacement unless the current project is unusable.
2. If the schema is intact, restore table data from the JSON backup in foreign-key order: `cohorts`, `students`, `repositories`, `pull_requests`, `issues`, `commits`, `reviews`, `daily_snapshots`, `sync_runs`, `student_sync_states`, `gsoc_organizations`, `gsoc_repositories`.
3. Recreate Auth users separately. JSON backups do not include passwords.
4. Confirm the administrator row still exists in `public.admins`.
5. Sign in and confirm dashboard counts.

You can also dump SQL with the CLI after login:

```bash
npx supabase db dump --remote=your-project-ref --data-only --schema=public --file="$HOME/GitTracker-backups/public-data.sql"
```

Never commit dumps, `.env` files, or student exports.

## Operational checklist

| Check | Where to look |
| --- | --- |
| Frontend availability | Open the Vercel production URL and `/login` |
| Supabase connectivity | Sign in, then open the dashboard. Query errors appear on the page |
| Last successful synchronization | Dashboard health cards and `/sync` |
| Failed student synchronizations | `/sync` failed-student list |
| GitHub Actions status | [Daily sync workflow](https://github.com/weshaan/GitTracker/actions/workflows/daily-sync.yml) |
| Database storage usage | `npx supabase inspect db db-stats --remote=your-project-ref` |
| GitHub API rate limits | `GET https://api.github.com/rate_limit` with the sync token, or the Actions logs |

Troubleshooting:

- Login fails: confirm the Auth user exists, the password is correct, and the user is in `public.admins` or is an active row in `public.mentors`.
- Dashboard is empty after login: confirm RLS migrations were applied and the signed-in user is allowlisted.
- Direct URL refresh returns 404: confirm the Vercel project uses the Vite SPA rewrite.
- Sync fails for one student: open `/sync`, read the stored error, then retry with `failed_only=true`.
- Sync fails for every student: check Actions secrets, GitHub rate limits, and Supabase status.
- Free Supabase project paused: resume it from the Supabase dashboard. Free projects pause after about one week of inactivity.
- Actions job is red with exit code 2: the run finished as `partial_failure`. Inspect the failed usernames before re-running.

## Free-tier limits

These limits were current in December 2026. Recheck the vendor pages before relying on them.

- Vercel Hobby: 100 GB bandwidth, 1 million CDN requests, 100 deployments per day. Exceeding a Hobby limit pauses that feature.
- Supabase Free: 500 MB database, 5 GB egress, 2 active projects, no automatic backups, pause after about 1 week of inactivity.
- GitHub Actions: standard runners are free for this public repository. Private repositories on GitHub Free include a monthly compute allowance.
- GitHub API: an authenticated personal access token has 5,000 REST requests per hour. GraphQL has a separate point budget. The sync engine retries rate-limit responses.

The current dataset is far below the 500 MB database cap. Daily sync of about 30 students fits the GitHub API budget if the job is not run repeatedly in the same hour.

Scheduled GitHub Actions can start late. Treat 02:00 AM IST as the requested time, not a guaranteed start time.

## Current limitations

- GitHub profile validation happens during synchronization, not in the browser.
- The first administrator must be created and allowlisted manually.
- Production Vercel deployment requires a Vercel login and the two public `VITE_` environment variables.
- Live login checks require the administrator password.
- Supabase Free can pause an idle project and does not keep automatic backups.
