# Mentor features

GitTracker now has a mentor role alongside administrators. Mentors sign in with the same `/login` page, land on their own workspace, and work with enrolled students. Students still have no accounts. Contribution records continue to come from the existing GitHub sync.

## Roles and sign-in

- Administrators stay in `public.admins`. Mentors are stored in `public.mentors`.
- After sign-in, the app checks administrator first, then active mentor.
- Active mentors land on `/mentor`. Mentors who open administrator routes are sent back to `/mentor`.
- Inactive mentors are signed out and cannot use the workspace.
- Mentors cannot change their own role, profile, or active status.
- Public signup stays disabled. There is no mentor self-registration.

## Administrator mentor management

Administrators manage mentors from `/mentors`.

- Invite a mentor by email. `provision-mentor` sends an invitation, and the mentor sets a password at `/setup-password`.
- Edit mentor name and GitHub username, then deactivate or reactivate the account.
- Assign, change, or remove a student's primary mentor from `/mentors`, a mentor detail page, or student management.
- A student can have only one active primary mentor. Changing or removing an assignment keeps the previous row as history.
- Deactivating a mentor blocks workspace access. It does not automatically unassign students.

## Mentor workspace

Mentor navigation is:

- **Overview** (`/mentor`)
- **Student Activity** (`/mentor/activity`)
- **My Students** (`/mentor/students`)
- **GSoC organisations** (`/mentor/gsoc-organizations`)

The mentor header also has the GSoC mode toggle.

### Overview

Overview is the mentor's working dashboard. It shows:

- Cohort student count, open pull requests, and merged pull requests
- Assigned-student review totals: open, reviewed, awaiting review, and completion
- Pending pull request reviews
- Recently updated notes and goals
- Students to check in with
- Goals approaching a deadline, and overdue goals

Check-in reminders are prompts to follow up. They are not performance scores.

### Student Activity

Mentors can browse every cohort student, search and filter the list, and open a read-only student profile at `/mentor/activity/:studentId`. This view shows stored pull requests, issues, commits, repositories, and activity. Mentors cannot add, edit, deactivate, import, or assign students from this page.

### My Students

My Students is a grid of assigned-student cards. Each card shows the student name, GitHub username, open pull requests, pull requests awaiting review, open goals, and last activity. Clicking a card opens `/mentor/students/:studentId`.

### Assigned student profile

The assigned-student page is the mentoring workspace. It includes:

- Student overview and contribution stats
- Organisations and repositories, with GSoC organisations grouped separately
- Pull requests, with mentor review status
- Goals
- Mentoring history and notes
- Issues, commits, and recent activity

If the student is not assigned to the signed-in mentor, the page shows that the student is not available.

## Pull request reviews

Mentors mark stored pull requests reviewed or pending. This is a mentor record, not a GitHub review.

- Review status is independent of GitHub open, closed, or merged state.
- Closing or reopening a pull request does not erase the mentor review.
- Every status change is kept in review history.
- After reassignment, the new mentor starts those pull requests as unreviewed. The previous mentor's history stays stored.

## Notes and goals

Mentors keep separate notes for assigned students. Notes are chronological entries, not one overwritten field.

Note types:

- General Observation
- Meeting Notes
- Progress Update
- Concern
- Achievement

Goals have a title, optional description, status, priority, and optional due date. Statuses are pending, in progress, completed, and cancelled. Priorities are low, medium, and high.

Notes and goals stay with the mentor who wrote them, including after a student is reassigned. A new mentor cannot read the previous mentor's notes or goals. Mentors can add, edit, or delete these records only while the student is currently assigned to them.

## GSoC access for mentors

Mentors can turn GSoC mode on and view the imported GSoC organisation list. The mentor GSoC page is read-only. Import, repository registration, owner verification, and removal remain administrator actions.

## Administrator monitoring

Administrators keep the existing tracker pages and can inspect a mentor at `/mentors/:mentorId`. The mentor detail page has tabs for:

- Overview stats
- Assigned students
- Mentor-recorded pull request reviews
- Mentoring timeline from stored notes, goals, review events, and assignment history
- Informational health indicators
- Stored notes and goals

Health indicators are for monitoring. They are not scores or rankings. Administrators can read mentoring records and cannot write notes, goals, or review statuses as the mentor.

## Permissions

Permissions are enforced in the database, not only by hiding buttons.

Mentors can:

- Read cohort students and stored activity
- Read GSoC organisation mapping
- Write notes, goals, and pull request review statuses for currently assigned students

Mentors cannot:

- Write tracker contribution records
- Manage students, mentors, administrators, cohorts, sync, or GSoC registrations
- Read `sync_runs` or administrator records
- Read another mentor's notes, goals, or review records

GitHub sync is unchanged. Mentor dashboards read stored records and do not call GitHub.
