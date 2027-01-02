# Deployment

Exact procedure for putting the Open Source Progress Tracker on Vercel Free, using the existing Supabase Free project and GitHub Actions.

Do not claim the site is live until Vercel shows a successful production deployment and the production URL loads.

## Current production services

- GitHub repository: `https://github.com/weshaan/GitTracker`
- Supabase project ref: `lyiuhlskkfeovzmgcltm`
- Frontend host: Vercel Hobby, using the generated `*.vercel.app` domain
- Synchronization: GitHub Actions workflow `.github/workflows/daily-sync.yml`

No custom domain is required.

## 1. Confirm the repository is ready

From the repository root:

```bash
cd frontend
npm install
npm run lint
npm run test
npm run build
```

The production build must succeed. The frontend uses only:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Never add `SUPABASE_SERVICE_ROLE_KEY` or a GitHub token to Vercel environment variables.

## 2. Confirm hosted migrations

The hosted project already needs these migrations, in filename order:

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

Apply them with the Supabase CLI. Do not paste SQL into the dashboard, and do not reset the production database.

```bash
npx supabase login
npx supabase migration list --remote=lyiuhlskkfeovzmgcltm
npx supabase db push --remote=lyiuhlskkfeovzmgcltm --yes
```

If `db push` reports that the remote database is up to date, no migration work remains. Do not reset the hosted database.

Deploy the mentor provisioning function after the mentors migrations are applied:

```bash
npx supabase functions deploy provision-mentor --remote=lyiuhlskkfeovzmgcltm --yes
npx supabase functions deploy manage-admins --remote=lyiuhlskkfeovzmgcltm --yes
npx supabase functions deploy mentor-google-calendar --remote=lyiuhlskkfeovzmgcltm --yes --no-verify-jwt
npx supabase functions deploy slack-notify --remote=lyiuhlskkfeovzmgcltm --yes --no-verify-jwt
```

Slack notifications reuse `notification_events`. After `20270102180000_slack_notifications.sql` is applied, set the Edge Function secrets and the server-only invoke config. Do not put the webhook in Vercel or any `VITE_` variable.

The migration tries to enable `pg_net`. Hosted project `lyiuhlskkfeovzmgcltm` currently has `pg_net` available and not installed. If `net.http_post` is still missing after the migration, enable the `pg_net` extension, then continue.

```bash
npx supabase secrets set SLACK_WEBHOOK_URL=your-slack-webhook SLACK_NOTIFY_SECRET=your-long-random-secret GITTRACKER_APP_URL=https://algo-git-tracker.vercel.app --remote=lyiuhlskkfeovzmgcltm
```

Then store the same invoke secret and function URL in `slack_notify_config`. Use a hosted SQL query with write approval. Do not grant that table to `anon` or `authenticated`.

```sql
UPDATE public.slack_notify_config
SET
  function_url = 'https://lyiuhlskkfeovzmgcltm.supabase.co/functions/v1/slack-notify',
  invoke_secret = 'your-long-random-secret',
  updated_at = now()
WHERE id = true;
```

Events created before that config row is filled are marked skipped and are not retried. Configure Slack before creating the test notes, goals, comments, and remarks.


The calendar function must allow unauthenticated GET requests because Google redirects the OAuth callback to it. POST actions still verify the mentor JWT in the function.

Mentor meetings work without Google Calendar. To generate Meet links:

1. In Google Cloud Console, create or select a project.
2. Enable **Google Calendar API**.
3. Configure the OAuth consent screen. Add the scopes `https://www.googleapis.com/auth/calendar.events` and `https://www.googleapis.com/auth/userinfo.email`.
4. Create an OAuth client of type **Web application**.
5. Add this authorized redirect URI:
   - `https://lyiuhlskkfeovzmgcltm.supabase.co/functions/v1/mentor-google-calendar`
6. Store the client credentials as Edge Function secrets. Do not add them to Vercel or any `VITE_` variable.

```bash
npx supabase secrets set GOOGLE_CLIENT_ID=your-client-id GOOGLE_CLIENT_SECRET=your-client-secret --remote=lyiuhlskkfeovzmgcltm
```

Until those secrets are set, mentors can still schedule meetings and paste a Meet URL manually.

The function uses the hosted `SUPABASE_SERVICE_ROLE_KEY` on the server. Do not add that key to Vercel or any `VITE_` variable. Adding a mentor sends an Auth invitation email. Configure Auth email delivery, and add these redirect URLs under **Authentication → URL Configuration**:

- `http://localhost:5173/setup-password`
- `https://your-project.vercel.app/setup-password`

## 3. Connect the GitHub repository to Vercel

1. Sign in at [https://vercel.com](https://vercel.com) with the GitHub account that can read `weshaan/GitTracker`.
2. Click **Add New… → Project**.
3. Import `weshaan/GitTracker`.
4. Set **Root Directory** to `frontend`.
5. Confirm the framework preset is **Vite**.
6. Confirm:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
7. Add environment variables for Production, Preview, and Development:
   - `VITE_SUPABASE_URL` = the Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` = the Supabase anon or publishable key
8. Click **Deploy**.
9. Wait until Vercel reports the deployment as Ready.
10. Open the generated URL, for example `https://your-project.vercel.app`.

If the Vercel project is created from the repository root instead of `frontend`, the root `vercel.json` builds `frontend` and serves `frontend/dist`. Prefer Root Directory `frontend`.

CLI alternative, after `npx vercel login`:

```bash
cd frontend
npx vercel --prod
```

Set the same two `VITE_` variables in the Vercel project before expecting login to work.

## 4. Point Supabase Auth at the Vercel URL

In the Supabase dashboard, open **Authentication → URL Configuration**.

1. Set **Site URL** to the Vercel production URL, for example `https://your-project.vercel.app`.
2. Add redirect URLs:
   - `https://your-project.vercel.app`
   - `https://your-project.vercel.app/**`
   - `https://your-project.vercel.app/setup-password`
   - `http://localhost:5173`
   - `http://localhost:5173/**`
   - `http://localhost:5173/setup-password`
3. Keep **Authentication → Providers → Email** enabled.
4. Keep **Allow new users to sign up** disabled.
5. Keep anonymous sign-ins disabled.

The first administrator must already exist in Auth and in `public.admins`.

To promote an existing Auth user to administrator, insert that user's UUID and email into `public.admins`. The same person cannot also be a mentor.

To create the first mentor:

1. Sign in as an administrator.
2. Open `/mentors` and choose **Add mentor**.
3. Enter the mentor name, email, and optional GitHub username.
4. Confirm that Auth email delivery is configured so the invitation can be sent.
5. The mentor opens the invitation, sets a password at `/setup-password`, and then signs in at `/login`.
6. Assign organizations from `/mentors`, the mentor detail page, or `/organizations`.

Mentor invitations need these Auth redirect URLs:

- `http://localhost:5173/setup-password`
- the production `/setup-password` URL

## 5. Verify the production URL

1. Open the Vercel URL.
2. Confirm `/login` loads.
3. Open `/dashboard`, `/students`, `/mentors`, `/cohorts`, `/sync`, and `/mentor` while signed out. Each protected path must redirect to `/login`.
4. Refresh `/login` and a nested path such as `/students`. Vercel must rewrite those routes to `index.html` instead of returning 404. `/gsoc-api/2025.json` must proxy to the GSoC Organizations API so the admin import can run in the browser.
5. Sign in with the administrator account.
6. Refresh the dashboard.
7. Open Students, a student profile, Mentors, Cohorts, Reports, and Sync.
8. Confirm the Sync page shows the latest GitHub Actions result.

## 6. GitHub Actions

Repository secrets must remain:

- `GH_SYNC_TOKEN`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Manual run:

```bash
gh workflow run daily-sync.yml --repo weshaan/GitTracker -f mode=incremental
```

The scheduled job runs at 02:00 AM IST (`cron: 30 20 * * *` UTC). GitHub can delay scheduled workflows.

## 7. After deployment

- Keep backup files in a private directory such as `~/GitTracker-backups`. Do not commit dumps.
- Recheck Vercel, Supabase, and GitHub Actions after the first production login.
- If the Vercel URL changes, update the Supabase Site URL and redirect URLs.
