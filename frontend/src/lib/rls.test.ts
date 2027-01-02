import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const repoRoot = path.resolve(import.meta.dirname, "../../..")

describe("RLS-protected data access", () => {
  it("keeps application tables behind administrator policies", () => {
    const policies = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261219120100_rls_policies.sql"),
      "utf8",
    )
    for (const table of [
      "cohorts",
      "students",
      "repositories",
      "pull_requests",
      "issues",
      "commits",
      "reviews",
      "daily_snapshots",
      "sync_runs",
      "student_sync_states",
    ]) {
      expect(policies).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`)
      expect(policies).toContain(`${table}_admin_select`)
    }
    expect(policies).toContain("public.is_admin()")
    expect(policies).toContain("REVOKE ALL ON TABLE public.students FROM anon, authenticated, PUBLIC")
  })

  it("keeps GSoC organisations behind administrator policies", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261220220000_gsoc_organizations.sql"),
      "utf8",
    )
    expect(migration).toContain("ALTER TABLE public.gsoc_organizations ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("gsoc_organizations_admin_select")
    expect(migration).toContain("public.is_admin()")
    expect(migration).toContain("REVOKE ALL ON TABLE public.gsoc_organizations FROM anon, authenticated, PUBLIC")
  })

  it("keeps GSoC repositories behind administrator policies", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261220230000_gsoc_repositories.sql"),
      "utf8",
    )
    expect(migration).toContain("ALTER TABLE public.gsoc_repositories ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("gsoc_repositories_admin_select")
    expect(migration).toContain("DROP COLUMN IF EXISTS github_owners")
    expect(migration).toContain("REVOKE ALL ON TABLE public.gsoc_repositories FROM anon, authenticated, PUBLIC")
  })

  it("stores verified GSoC owners on organisations", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261221010000_gsoc_verified_owners.sql"),
      "utf8",
    )
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS verified_owners text[]")
  })

  it("keeps mentor records behind administrator and self-read policies", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261222180000_mentors.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentors")
    expect(migration).toContain("ALTER TABLE public.mentors ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("mentors_admin_select")
    expect(migration).toContain("mentors_select_own")
    expect(migration).toContain("public.is_admin()")
    expect(migration).toContain("REVOKE ALL ON TABLE public.mentors FROM anon, authenticated, PUBLIC")
    expect(migration).not.toContain("mentors_self_update")
  })

  it("stores administrator-entered student names separately from GitHub profile names", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261221100000_student_full_name.sql"),
      "utf8",
    )
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS full_name text")
    expect(migration).toContain("students_full_name_not_blank")
  })

  it("does not place a service-role key in frontend source", () => {
    const envSource = readFileSync(path.join(repoRoot, "frontend/src/lib/env.ts"), "utf8")
    const supabaseSource = readFileSync(path.join(repoRoot, "frontend/src/lib/supabase.ts"), "utf8")
    expect(envSource).toContain("VITE_SUPABASE_ANON_KEY")
    expect(envSource).not.toContain("VITE_SUPABASE_SERVICE_ROLE")
    expect(supabaseSource).not.toContain("SERVICE_ROLE")
  })

  it("keeps mentor provisioning on the server", () => {
    const functionSource = readFileSync(
      path.join(repoRoot, "supabase/functions/provision-mentor/index.ts"),
      "utf8",
    )
    const frontendMentors = readFileSync(
      path.join(repoRoot, "frontend/src/services/mentors.ts"),
      "utf8",
    )
    expect(functionSource).toContain("SUPABASE_SERVICE_ROLE_KEY")
    expect(functionSource).toContain("Only administrators can provision mentor accounts.")
    expect(frontendMentors).toContain('functions.invoke("provision-mentor"')
    expect(frontendMentors).not.toContain("SERVICE_ROLE")
    expect(functionSource).toContain("inviteUserByEmail")
    expect(functionSource).not.toContain("createUser")
    expect(functionSource).not.toContain("payload.password")
    expect(frontendMentors).not.toContain("password:")
  })

  it("keeps mentor assignments behind administrator policies and mentor self-reads", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261222190000_mentor_students.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentor_students")
    expect(migration).toContain("mentor_students_one_active_mentor_per_student")
    expect(migration).toContain("unassigned_at")
    expect(migration).toContain("ALTER TABLE public.mentor_students ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("mentor_students_admin_insert")
    expect(migration).toContain("mentor_students_mentor_select")
    expect(migration).toContain("students_mentor_select")
    expect(migration).toContain("assign_student_to_mentor")
    expect(migration).toContain("unassign_student_from_mentor")
    expect(migration).toContain("FROM public.admins")
    expect(migration).toContain("REVOKE ALL ON TABLE public.mentor_students FROM anon, authenticated, PUBLIC")
    expect(migration).not.toContain("mentor_students_mentor_insert")
  })

  it("lets mentors read contribution records only for assigned students", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261222200000_mentor_workspace_rls.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.is_assigned_student")
    expect(migration).toContain("pull_requests_mentor_select")
    expect(migration).toContain("issues_mentor_select")
    expect(migration).toContain("commits_mentor_select")
    expect(migration).toContain("repositories_mentor_select")
    expect(migration).toContain("gsoc_organizations_mentor_select")
    expect(migration).toContain("gsoc_repositories_mentor_select")
    expect(migration).toContain("public.current_mentor_id()")
    expect(migration).not.toContain("pull_requests_mentor_insert")
    expect(migration).not.toContain("sync_runs_mentor_select")
  })

  it("lets mentors read cohort activity while keeping writes and admin management restricted", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261223120000_phase7_role_dashboards.sql"),
      "utf8",
    )
    const functionSource = readFileSync(
      path.join(repoRoot, "supabase/functions/manage-admins/index.ts"),
      "utf8",
    )
    const frontendAdmins = readFileSync(
      path.join(repoRoot, "frontend/src/services/admins.ts"),
      "utf8",
    )
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true")
    expect(migration).toContain("AND is_active = true")
    expect(migration).toContain("admins_admin_select")
    expect(migration).toContain("The last active administrator cannot be deactivated")
    expect(migration).toContain("students_mentor_select")
    expect(migration).toContain("reviews_mentor_select")
    expect(migration).toContain("daily_snapshots_mentor_select")
    expect(migration).toContain("student_sync_states_mentor_select")
    expect(migration).toContain("public.is_active_mentor()")
    expect(migration).not.toContain("students_mentor_update")
    expect(migration).not.toContain("sync_runs_mentor_select")
    expect(functionSource).toContain("SUPABASE_SERVICE_ROLE_KEY")
    expect(functionSource).toContain("Only administrators can manage administrator accounts.")
    expect(functionSource).toContain("You cannot promote your own account.")
    expect(functionSource).toContain("The last active administrator cannot be deactivated or revoked.")
    expect(frontendAdmins).toContain('functions.invoke("manage-admins"')
    expect(frontendAdmins).not.toContain("SERVICE_ROLE")
  })

  it("requires an active administrator for mentor assignment RPCs", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261223130000_phase7_active_admin_rpcs.sql"),
      "utf8",
    )
    expect(migration).toContain("assign_student_to_mentor")
    expect(migration).toContain("unassign_student_from_mentor")
    expect(migration).toContain("AND is_active = true")
    expect(migration).toContain("SECURITY DEFINER")
  })

  it("keeps mentor pull request reviews behind RLS and a secure status function", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261222210000_mentor_pr_reviews.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentor_pr_reviews")
    expect(migration).toContain("CREATE TABLE public.mentor_pr_review_events")
    expect(migration).toContain("mentor_pr_reviews_mentor_pr_key")
    expect(migration).toContain("ALTER TABLE public.mentor_pr_reviews ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("ALTER TABLE public.mentor_pr_review_events ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("mentor_pr_reviews_admin_select")
    expect(migration).toContain("mentor_pr_reviews_mentor_select")
    expect(migration).toContain("set_mentor_pr_review_status")
    expect(migration).toContain("GRANT SELECT ON TABLE public.mentor_pr_reviews TO authenticated")
    expect(migration).not.toContain("GRANT INSERT ON TABLE public.mentor_pr_reviews")
    expect(migration).not.toContain("GRANT UPDATE ON TABLE public.mentor_pr_reviews")
    expect(migration).toContain("Mentors can only review pull requests for currently assigned students")
  })

  it("keeps mentor notes and goals private to the writing mentor", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261222220000_mentor_student_notes_goals.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentor_student_notes")
    expect(migration).toContain("CREATE TABLE public.mentor_student_goals")
    expect(migration).toContain("ALTER TABLE public.mentor_student_notes ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("ALTER TABLE public.mentor_student_goals ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("mentor_student_notes_mentor_select")
    expect(migration).toContain("mentor_student_goals_mentor_select")
    expect(migration).toContain("mentor_id = (SELECT public.current_mentor_id())")
    expect(migration).toContain("public.is_assigned_student(student_id)")
    expect(migration).toContain("Mentoring record identity cannot be changed")
    expect(migration).toContain("GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mentor_student_notes TO authenticated")
    expect(migration).toContain("REVOKE ALL ON TABLE public.mentor_student_notes FROM anon, authenticated, PUBLIC")
    expect(migration).not.toContain("mentor_student_notes_admin_insert")
    expect(migration).not.toContain("mentor_student_goals_admin_update")
  })

  it("keeps mentor note admin comments scoped to administrators and the mentor author", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261230120000_mentor_note_admin_comments.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentor_note_admin_comments")
    expect(migration).toContain("acknowledge_mentor_note_admin_comment")
    expect(migration).toContain("mentor_note_admin_comments_admin_insert")
    expect(migration).toContain("mentor_note_admin_comments_mentor_select")
    expect(migration).toContain("acknowledged_at IS NULL")

    const goalMigration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261230160000_mentor_note_admin_comments_goals.sql"),
      "utf8",
    )
    expect(goalMigration).toContain("goal_id uuid")
    expect(goalMigration).toContain("mentor_note_admin_comments_target_check")

    const commentService = readFileSync(
      path.join(repoRoot, "frontend/src/services/mentor-note-admin-comments.ts"),
      "utf8",
    )
    expect(commentService).toContain("goal_id")
    expect(commentService).toContain("MENTOR_NOTE_ADMIN_COMMENT_SELECT")
  })

  it("keeps notifications recipient-specific and generated by database triggers", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261231140000_phase11_notifications.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.notification_events")
    expect(migration).toContain("CREATE TABLE public.user_notifications")
    expect(migration).toContain("notification_events_dedup_idx")
    expect(migration).toContain("user_notifications_event_recipient_idx")
    expect(migration).toContain("notification_events_recipient_select")
    expect(migration).toContain("user_notifications_own_select")
    expect(migration).toContain("user_notifications_own_update")
    expect(migration).toContain("mentor_student_notes_notify_created")
    expect(migration).toContain("mentor_student_goals_notify_created")
    expect(migration).toContain("mentor_note_admin_comments_notify_created")
    expect(migration).toContain("admin_student_reviews_notify_created")
    expect(migration).toContain("is_active = true")
    expect(migration).toContain("GRANT SELECT ON TABLE public.notification_events TO authenticated")
    expect(migration).toContain("GRANT SELECT, UPDATE ON TABLE public.user_notifications TO authenticated")
    expect(migration).not.toContain("GRANT INSERT ON TABLE public.user_notifications")
    expect(migration).toContain("mark_user_notification_read")
    expect(migration).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications")

    const acknowledgementMigration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20270102150000_comment_acknowledgement_notifications.sql"),
      "utf8",
    )
    expect(acknowledgementMigration).toContain("mentor_note_comment_acknowledged")
    expect(acknowledgementMigration).toContain("mentor_goal_comment_acknowledged")
    expect(acknowledgementMigration).toContain("mentor_note_admin_comments_notify_acknowledged")
    expect(acknowledgementMigration).toContain("AFTER UPDATE OF acknowledged_at")
    expect(acknowledgementMigration).toContain("NEW.created_by")

    const slackMigration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20270102180000_slack_notifications.sql"),
      "utf8",
    )
    expect(slackMigration).toContain("CREATE TABLE public.slack_notification_deliveries")
    expect(slackMigration).toContain("CREATE TABLE public.slack_notify_config")
    expect(slackMigration).toContain("notification_events_dispatch_slack")
    expect(slackMigration).toContain("AFTER INSERT ON public.notification_events")
    expect(slackMigration).toContain("mentor_note_created")
    expect(slackMigration).toContain("student_profile_remark_created")
    expect(slackMigration).not.toContain("mentor_note_comment_acknowledged")
    expect(slackMigration).toContain("REVOKE ALL ON TABLE public.slack_notify_config FROM anon, authenticated, PUBLIC")
    expect(slackMigration).toContain(
      "REVOKE ALL ON TABLE public.slack_notification_deliveries FROM anon, authenticated, PUBLIC",
    )

    const slackFunction = readFileSync(
      path.join(repoRoot, "supabase/functions/slack-notify/index.ts"),
      "utf8",
    )
    expect(slackFunction).toContain("SLACK_WEBHOOK_URL")
    expect(slackFunction).toContain("SLACK_NOTIFY_SECRET")
    expect(slackFunction).toContain("MENTORING NOTE")
    expect(slackFunction).toContain("NOTE COMMENT")
    expect(slackFunction).toContain("ADMIN REMARK")
  })

  it("makes organization assignments the source of truth for mentoring", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261224100000_phase8_organization_mentoring.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentor_organizations")
    expect(migration).toContain("mentor_organizations_one_active_mentor_per_org")
    expect(migration).toContain("gsoc_organization_id_for_identity")
    expect(migration).toContain("assign_organization_to_mentor")
    expect(migration).toContain("unassign_organization_from_mentor")
    expect(migration).toContain("mentor_organization_students")
    expect(migration).toContain("gsoc_organization_directory")
    expect(migration).toContain("Mentors can only review pull requests in assigned organizations")
    expect(migration).toContain("public.is_mentor_organization_student(student_id, organization_id)")
    expect(migration).not.toContain("DROP TABLE public.mentor_students")
    expect(migration).toContain("Only administrators can assign organizations to mentors")

    const mappingPerformance = readFileSync(
      path.join(repoRoot, "supabase/migrations/20270102161000_gsoc_mapping_query_performance.sql"),
      "utf8",
    )
    expect(mappingPerformance).toContain("CREATE OR REPLACE VIEW public.gsoc_repository_organizations")
    expect(mappingPerformance).toContain("WITH registered AS")
    expect(mappingPerformance).toContain("WITH mapped AS MATERIALIZED")
    expect(mappingPerformance).toContain("LANGUAGE sql")
    expect(mappingPerformance).not.toContain("gsoc_organization_id_for_repository(repositories.id)")
  })

  it("keeps mentor meetings organization-scoped and admin read-only", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261226120000_phase9_mentor_meetings.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentor_meetings")
    expect(migration).toContain("CREATE TABLE public.mentor_meeting_events")
    expect(migration).toContain("CREATE TABLE public.mentor_google_calendar_tokens")
    expect(migration).toContain("mentor_meetings_no_overlap")
    expect(migration).toContain("create_mentor_meeting")
    expect(migration).toContain("cancel_mentor_meeting")
    expect(migration).toContain("complete_mentor_meeting")
    expect(migration).toContain("public.is_mentor_organization_student")
    expect(migration).toContain("GRANT SELECT ON TABLE public.mentor_meetings TO authenticated")
    expect(migration).toContain("REVOKE ALL ON TABLE public.mentor_google_calendar_tokens FROM anon, authenticated, PUBLIC")
    expect(migration).not.toContain("GRANT INSERT ON TABLE public.mentor_meetings")
    expect(migration).not.toContain("GRANT UPDATE ON TABLE public.mentor_meetings")
    expect(migration).not.toContain("mentor_meetings_admin_insert")
    expect(migration).not.toContain("mentor_meetings_admin_update")
  })

  it("lets mentors save a master meeting link through an RPC", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261226180000_mentor_default_meeting_url.sql"),
      "utf8",
    )
    expect(migration).toContain("ADD COLUMN default_meeting_url")
    expect(migration).toContain("set_mentor_default_meeting_url")
    expect(migration).toContain("Only an active mentor can save a master meeting link")
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.set_mentor_default_meeting_url(text) TO authenticated")
    expect(migration).toContain("SELECT default_meeting_url")
  })

  it("lets mentor meetings cover all assigned organizations", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261226200000_mentor_meeting_all_orgs.sql"),
      "utf8",
    )
    expect(migration).toContain("ALTER COLUMN organization_id DROP NOT NULL")
    expect(migration).toContain("public.is_assigned_student(p_student_id)")
    expect(migration).toContain("require_mentor_meeting_write")
  })

  it("keeps additional mentoring students separate from organization membership", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261228120000_phase10_additional_students.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentor_additional_students")
    expect(migration).toContain("mentor_additional_students_one_active_per_mentor_student")
    expect(migration).toContain("add_mentor_additional_students")
    expect(migration).toContain("remove_mentor_additional_student")
    expect(migration).toContain("GRANT SELECT ON TABLE public.mentor_additional_students TO authenticated")
    expect(migration).toContain("public.is_additional_student(student_id)")
    expect(migration).toContain("public.is_mentor_student(p_student_id)")
    expect(migration).not.toContain("GRANT INSERT ON TABLE public.mentor_additional_students")
    expect(migration).not.toContain("DROP TABLE public.mentor_organizations")
  })

  it("keeps additional students aligned with organization membership changes", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261228140000_additional_student_membership.sql"),
      "utf8",
    )
    expect(migration).toContain("promote_mentor_history_to_additional_students")
    expect(migration).toContain("reconcile_mentor_additional_students")
    expect(migration).toContain("mentor_has_student_history")
    expect(migration).toContain("unassign_organization_from_mentor")
    expect(migration).toContain("assign_organization_to_mentor")
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.reconcile_mentor_additional_students(uuid) TO authenticated")
    expect(migration).not.toContain("GRANT INSERT ON TABLE public.mentor_additional_students")
    expect(migration).not.toContain(
      "GRANT EXECUTE ON FUNCTION public.promote_mentor_history_to_additional_students(uuid, boolean) TO authenticated",
    )
  })
})
