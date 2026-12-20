# Open Source Progress Tracker

Admin-only application for tracking public GitHub contributions of enrolled students.

This repository currently contains **Milestone 1** (foundation and database), **Milestone 2** (GitHub integration engine), **Milestone 3** (admin dashboard and analytics), and **Milestone 4** (automated GitHub synchronization). Production deployment belongs to Milestone 5.

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router
- Backend: Supabase PostgreSQL, Supabase Auth, Row Level Security
- Hosting: Vercel (frontend), Supabase (database and auth)

The frontend talks directly to Supabase. There is no separate application server.

## Repository layout

```text
frontend/                 React application
github-sync/              Python GitHub synchronization engine
supabase/migrations/      Version-controlled SQL migrations
supabase/seed.sql         Intentionally empty of mock GitHub data
supabase/verify_schema.sql
.env.example              Frontend and sync environment template
```

## Prerequisites

- Node.js 20+
- A Supabase project

## Local setup

1. Create a Supabase project at [https://supabase.com](https://supabase.com).

2. In the Supabase dashboard, open **Project Settings → API** and copy:
   - Project URL
   - `anon` / publishable key

   Do **not** copy the `service_role` key into this frontend.

3. Create the local environment file from the template:

   ```bash
   cp .env.example .env
   ```

   Then set:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
   ```

4. Apply the database migrations in the Supabase SQL editor, in filename order:

   - `supabase/migrations/20261219120000_initial_schema.sql`
   - `supabase/migrations/20261219120100_rls_policies.sql`
   - `supabase/migrations/20261220001000_milestone2_sync_compat.sql`
   - `supabase/migrations/20261220100000_milestone3_dashboard_indexes.sql`
   - `supabase/migrations/20261220120000_milestone4_sync_lock.sql`

   If you use the Supabase CLI:

   ```bash
   supabase db push
   ```

5. Disable public registration:

   - Open **Authentication → Providers → Email**
   - Turn **off** “Allow new users to sign up”
   - Keep anonymous sign-ins disabled

6. Create the administrator account:

   - Open **Authentication → Users → Add user**
   - Create the admin with email and password
   - Copy the user UUID

7. Allowlist that administrator. RLS only grants application access to users in `public.admins`:

   ```sql
   INSERT INTO public.admins (user_id, email)
   VALUES ('paste-auth-user-uuid', 'admin@example.com');
   ```

8. Install and run the frontend:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   The app reads `.env` from the repository root.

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

- Only administrators can sign in.
- There is no public signup page. `/signup` redirects to `/login`.
- Sessions persist in the browser across reloads.
- Unauthenticated users are redirected to `/login`.
- Authenticated users who are not on the `admins` allowlist are signed out.
- Every application table has RLS enabled.
- Unauthenticated (`anon`) clients have no table grants.
- Authenticated users can read or write application data only when `public.is_admin()` is true.

The frontend uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The service-role key must never be added to frontend code or `VITE_` environment variables.

## Database

Milestone 1 creates:

- `admins` — administrator allowlist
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

GitHub usernames are unique, but `students.github_user_id` is the long-term identity because usernames can change.

After applying migrations, you can run `supabase/verify_schema.sql` in the SQL editor to inspect tables, constraints, indexes, and policies.

## Deployment

### Vercel

- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

`frontend/vercel.json` rewrites client-side routes to `index.html`.

### Supabase

Apply the SQL migrations to the hosted project before using the deployed frontend. Add the Vercel URL to **Authentication → URL Configuration**.

## GitHub synchronization

See `github-sync/README.md` for setup, commands, and API limitations.

Apply `supabase/migrations/20261220001000_milestone2_sync_compat.sql` before running the sync engine.

## Admin dashboard

After signing in, administrators can:

- View contribution metrics, charts, student activity, and recent events
- Filter by UTC date range, cohort, student, contribution type, and repository
- Enroll, edit, deactivate, and CSV-import students
- Open a student profile with pull request, issue, commit, review, and repository history
- Create and update cohorts without deleting historical records
- Export CSV reports that respect the current filters

Dashboard totals and charts use `daily_snapshots` unless a repository filter is applied. Unsynchronized students are labeled separately from students with zero activity.

Apply `supabase/migrations/20261220100000_milestone3_dashboard_indexes.sql` for the additive dashboard indexes. The migration does not change tables, columns, or RLS policies.

## Automated synchronization

GitHub Actions runs `.github/workflows/daily-sync.yml` once daily at 02:00 AM IST (`cron: '30 20 * * *'` UTC). The workflow reuses `github-sync/sync_students.py`.

Configure these repository secrets:

- `GH_SYNC_TOKEN` — dedicated GitHub personal access token for public API reads and higher rate limits. GitHub does not allow a repository secret named `GITHUB_TOKEN`. Do not use the built-in Actions token for contribution collection.
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — workflow only. Never expose this to the frontend.

Optional repository variables:

- `SYNC_START_DATE` — inclusive UTC program start date used when a student has never synced successfully
- `SYNC_OVERLAP_DAYS` — incremental overlap window. Default: `2`

Apply `supabase/migrations/20261220120000_milestone4_sync_lock.sql` so only one synchronization run can be `running` at a time.

The first historical collection should be a manual workflow dispatch with mode `backfill` and the program start date. Later scheduled runs use incremental mode.

The admin dashboard can inspect synchronization health, history, and failed students. Manual triggers stay in GitHub Actions because the browser must not hold GitHub or service-role credentials.

## Current limitations

- GitHub profile validation happens during synchronization, not in the browser.
- Scheduled automation starts only after this workflow is on the default branch of the GitHub repository and the secrets above are configured.
- The first administrator must be created and allowlisted manually.
- Live login and sync checks require your Supabase and GitHub credentials.
- Production Vercel deployment belongs to Milestone 5.
