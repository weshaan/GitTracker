import { useState } from "react"
import { Link, useParams } from "react-router-dom"

import { ActiveBadge } from "@/components/dashboard/StatusBadge"
import { TrendCharts } from "@/components/dashboard/TrendCharts"
import { DashboardFilters } from "@/components/filters/DashboardFilters"
import { FilterSelect } from "@/components/filters/FilterSelect"
import { GsocScopeNotice } from "@/components/gsoc/GsocScopeNotice"
import { GithubLink } from "@/components/layout/GithubLink"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { AdminStudentReviews } from "@/components/admin/AdminStudentReviews"
import { MentorGoalsSection } from "@/components/mentors/MentorGoalsSection"
import { MentorMentoringHistory } from "@/components/mentors/MentorMentoringHistory"
import { StudentOrganizationSummary } from "@/components/students/StudentOrganizationSummary"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/hooks/auth-context"
import { useAdminComposeName } from "@/hooks/useAdminComposeName"
import { useLiveMentorNoteAdminComments } from "@/hooks/useLiveMentorNoteAdminComments"
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink"
import { useFilters } from "@/hooks/filter-context"
import { useGsocMode } from "@/hooks/gsoc-mode-context"
import { useAsync } from "@/hooks/useAsync"
import { aggregateSnapshotsByDate } from "@/lib/charts"
import { downloadCsv } from "@/lib/csv"
import { formatUtcDate, formatUtcDateTime } from "@/lib/dates"
import { classifyRepository, gsocMatchRules } from "@/lib/gsoc-classify"
import { totalsFromRecords, trendsFromRecords } from "@/lib/repository-metrics"
import { classifyPullRequest, sumSnapshots } from "@/lib/metrics"
import { paginate } from "@/lib/pagination"
import {
  commitHistoryCsv,
  issueHistoryCsv,
  pullRequestHistoryCsv,
  reviewHistoryCsv,
  studentReportCsv,
} from "@/lib/reports"
import { studentDisplayName, unwrapSyncState } from "@/lib/students"
import {
  groupMentorNoteAdminCommentsByGoalId,
  groupMentorNoteAdminCommentsByNoteId,
} from "@/lib/mentor-note-admin-comments"
import { listAdmins } from "@/services/admins"
import { listAdminStudentReviews } from "@/services/admin-student-reviews"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import { listGsocOrganizations } from "@/services/gsoc-organizations"
import { listMentorStudentGoals, listMentorStudentNotes } from "@/services/mentor-mentoring"
import { adminAuthorNames } from "@/lib/admin-author-names"
import { mentorAuthorNames } from "@/lib/mentor-author-names"
import { listMentors } from "@/services/mentors"
import { listMentorOrganizationStudents, listStudentOrganizationActivity } from "@/services/organizations"
import { listCohorts } from "@/services/cohorts"
import {
  countStudentPullRequestStates,
  listAllIssues,
  listAllPullRequests,
  listCommits,
  listContributionRecords,
  listContributedRepositories,
  listIssues,
  listPullRequests,
  listReviewsGiven,
  listReviewsReceived,
} from "@/services/contributions"
import { loadGsocClassification, scopedRepositoryIds } from "@/services/gsoc-scope"
import { listRepositories } from "@/services/repositories"
import { listSnapshots } from "@/services/snapshots"
import { getStudent, listStudents } from "@/services/students"

const PAGE_SIZE = 10

type StudentProfilePageProps = {
  readOnly?: boolean
  listPath?: string
  gsocOrganizationsPath?: string
}

function recordsHaveNoActivity(records: {
  pullRequests: unknown[]
  issues: unknown[]
  commits: unknown[]
  reviews: unknown[]
}): boolean {
  return (
    records.pullRequests.length + records.issues.length + records.commits.length + records.reviews.length === 0
  )
}

export function StudentProfilePage({
  readOnly = false,
  listPath = "/students",
  gsocOrganizationsPath = "/gsoc-organizations",
}: StudentProfilePageProps) {
  const { studentId } = useParams()
  const { filters } = useFilters()
  const { gsocMode } = useGsocMode()
  const { mentor, user } = useAuth()
  const adminCommentAuthorName = useAdminComposeName()
  const { openNoteId, openGoalId, openReviewId, clearDeepLink } = useNotificationDeepLink()
  const [prFilter, setPrFilter] = useState<"all" | "open" | "merged" | "closed">("all")
  const [prPage, setPrPage] = useState(1)
  const [issuePage, setIssuePage] = useState(1)
  const [commitPage, setCommitPage] = useState(1)
  const [reviewPage, setReviewPage] = useState(1)
  const [reviewReceivedPage, setReviewReceivedPage] = useState(1)

  const state = useAsync(async () => {
    if (!studentId) {
      throw new Error("Student not found.")
    }
    const student = await getStudent(studentId)
    if (!student) {
      throw new Error("Student not found.")
    }
    const range = filters.dateRange
    const classification = gsocMode ? await loadGsocClassification() : null
    const repositoryIds = scopedRepositoryIds(gsocMode, classification, filters.repositoryId)
    const [
      cohorts,
      students,
      repositories,
      snapshots,
      pullRequests,
      issues,
      commits,
      reviewsGiven,
      reviewsReceived,
      pullRequestCounts,
      contributed,
      records,
      mentorMembership,
      organizationActivity,
      gsocOrganizations,
      mentoringNotes,
      mentoringGoals,
      mentors,
      admins,
      adminReviews,
      noteAdminComments,
    ] = await Promise.all([
      listCohorts(),
      listStudents(),
      listRepositories(),
      gsocMode ? Promise.resolve([]) : listSnapshots({ range, studentIds: [student.id] }),
      listPullRequests({
        studentIds: [student.id],
        repositoryId: filters.repositoryId,
        repositoryIds,
        range,
        page: prPage,
        pageSize: PAGE_SIZE,
        classification: prFilter,
      }),
      listIssues({
        studentIds: [student.id],
        repositoryId: filters.repositoryId,
        repositoryIds,
        range,
        page: issuePage,
        pageSize: PAGE_SIZE,
      }),
      listCommits({
        studentIds: [student.id],
        repositoryId: filters.repositoryId,
        repositoryIds,
        range,
        page: commitPage,
        pageSize: PAGE_SIZE,
      }),
      listReviewsGiven({
        studentIds: [student.id],
        repositoryId: filters.repositoryId,
        repositoryIds,
        range,
        page: reviewPage,
        pageSize: PAGE_SIZE,
      }),
      listReviewsReceived(student.id, range, repositoryIds),
      countStudentPullRequestStates(student.id, repositoryIds),
      listContributedRepositories(student.id),
      gsocMode
        ? listContributionRecords({
            studentIds: [student.id],
            repositoryId: filters.repositoryId,
            repositoryIds,
            range,
          })
        : Promise.resolve(null),
      readOnly && mentor?.id ? listMentorOrganizationStudents(mentor.id) : Promise.resolve([]),
      listStudentOrganizationActivity(student.id),
      listGsocOrganizations(),
      readOnly ? Promise.resolve([]) : listMentorStudentNotes({ studentId: student.id }),
      readOnly ? Promise.resolve([]) : listMentorStudentGoals({ studentId: student.id }),
      readOnly ? Promise.resolve([]) : listMentors(),
      readOnly ? Promise.resolve([]) : listAdmins(),
      listAdminStudentReviews({ studentId: student.id }),
      readOnly ? Promise.resolve([]) : listMentorNoteAdminComments({ studentId: student.id }),
    ])

    const rules = classification
      ? gsocMatchRules(classification.registeredRepositories, classification.organizations)
      : null
    const visibleContributed = rules
      ? contributed.filter((repository) => classifyRepository(repository, rules) === "gsoc")
      : contributed

    return {
      student,
      cohorts,
      students,
      repositories: gsocMode ? (classification?.gsocRepositories ?? []) : repositories,
      snapshots,
      pullRequests,
      issues,
      commits,
      reviewsGiven,
      reviewsReceived,
      pullRequestCounts,
      contributed: visibleContributed,
      records,
      classification,
      gsocMode,
      mentorMembership: mentorMembership.filter((row) => row.student_id === student.id),
      organizationActivity,
      gsocOrganizations,
      mentoringNotes,
      mentoringGoals,
      mentorNames: mentorAuthorNames(mentors),
      adminAuthorNames: adminAuthorNames(admins),
      adminReviews,
      noteAdminComments,
    }
  }, `${studentId}-${readOnly}-${mentor?.id ?? ""}-${gsocMode}-${JSON.stringify(filters.dateRange)}-${filters.repositoryId}-${prFilter}-${prPage}-${issuePage}-${commitPage}-${reviewPage}`)
  const liveNoteAdminComments = useLiveMentorNoteAdminComments(
    state.data?.noteAdminComments,
    readOnly ? null : studentId,
  )
  const noteAdminCommentsByNoteId = groupMentorNoteAdminCommentsByNoteId(liveNoteAdminComments)
  const goalAdminCommentsByGoalId = groupMentorNoteAdminCommentsByGoalId(liveNoteAdminComments)

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Student profile" description="Loading contribution history." />
        <LoadingBlock rows={8} />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Student profile" description="Detailed contribution history." />
        <ErrorState
          title={state.error === "Student not found." ? "Student not found" : "Unable to load data"}
          message={state.error ?? "The student profile could not be loaded."}
          onRetry={state.reload}
        />
        <Button asChild variant="outline">
          <Link to={listPath}>Back to students</Link>
        </Button>
      </div>
    )
  }

  const { student } = state.data
  const mentoringPath =
    state.data.mentorMembership.length === 1
      ? `/mentor/organizations/${state.data.mentorMembership[0].organization_id}/students/${student.id}`
      : "/mentor/students"
  const syncState = unwrapSyncState(student.student_sync_states)
  const synced = Boolean(syncState?.last_successful_sync_at)
  const totals = state.data.gsocMode && state.data.records
    ? totalsFromRecords(state.data.records)
    : sumSnapshots(state.data.snapshots)
  const openPrs = state.data.pullRequestCounts.open
  const closedPrs = state.data.pullRequestCounts.closed
  const pagedPrs = state.data.pullRequests.rows
  const pagedReviewsReceived = paginate(state.data.reviewsReceived, reviewReceivedPage, PAGE_SIZE)
  const profileUrl = student.profile_url ?? `https://github.com/${student.github_username}`

  return (
    <div className="space-y-6">
      <DashboardFilters
        cohorts={state.data.cohorts}
        students={state.data.students}
        repositories={state.data.repositories}
        showStudent={false}
        showType={false}
      />

      <PageHeader
        title="Student profile"
        actions={
          readOnly ? (
            state.data.mentorMembership.length > 0 ? (
              <Button asChild variant="outline">
                <Link to={mentoringPath}>Open mentoring workspace</Link>
              </Button>
            ) : undefined
          ) : (
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `${student.github_username}-report.csv`,
                  studentReportCsv(student, state.data!.snapshots),
                )
              }
            >
              Export student report
            </Button>
          )
        }
      />

      {state.data.gsocMode && state.data.classification ? (
        <GsocScopeNotice
          organizationCount={state.data.classification.organizations.length}
          registeredRepositoryCount={state.data.classification.registeredRepositoryCount}
          verifiedOwnerCount={state.data.classification.verifiedOwnerCount}
          organizationsPath={gsocOrganizationsPath}
          actionLabel={readOnly ? "View GSoC organisations" : "Manage GSoC organisations"}
        />
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {student.avatar_url ? (
            <img src={student.avatar_url} alt="" className="size-16 rounded-full" />
          ) : (
            <div className="flex size-16 items-center justify-center rounded-full bg-muted text-lg">
              {student.github_username.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-medium">{studentDisplayName(student)}</h3>
              <ActiveBadge active={student.is_active} />
            </div>
            <p className="text-sm text-muted-foreground">
              @{student.github_username} · {student.cohorts?.name ?? "No cohort"} · enrolled{" "}
              {formatUtcDate(student.enrolled_at)}
            </p>
            <a href={profileUrl} target="_blank" rel="noreferrer" className="text-sm underline-offset-4 hover:underline">
              GitHub profile
            </a>
            {!synced ? (
              <p className="text-xs text-muted-foreground">
                {syncState?.status === "failed"
                  ? `Synchronization failed: ${syncState.error_message ?? "unknown error"}`
                  : "This student has not completed a successful GitHub sync. Missing contribution data is not treated as zero activity."}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {[
          ["Total PRs", synced ? totals.prsCreated : "—"],
          ["Merged PRs", synced ? totals.prsMerged : "—"],
          ["Open PRs", synced ? openPrs : "—"],
          ["Closed PRs", synced ? closedPrs : "—"],
          ["Issues opened", synced ? totals.issuesCreated : "—"],
          ["Issues closed", synced ? totals.issuesClosed : "—"],
          ["Commits", synced ? totals.commits : "—"],
          ["Reviews given", synced ? totals.reviewsGiven : "—"],
          ["Reviews received", synced ? totals.reviewsReceived : "—"],
        ].map(([label, value]) => (
          <Card key={String(label)} size="sm">
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      {readOnly ? null : (
        <>
          <MentorGoalsSection
            goals={state.data.mentoringGoals}
            studentId={student.id}
            canEdit={false}
            authorNames={state.data.mentorNames}
            emptyDescription="This student has no goals from mentors yet."
            goalAdminCommentsByGoalId={goalAdminCommentsByGoalId}
            currentUserId={user?.id}
            canAdminCommentOnGoals
            adminCommentAuthorName={adminCommentAuthorName}
            initialOpenGoalId={openGoalId}
            onDeepLinkConsumed={clearDeepLink}
            onGoalCommentsChanged={state.reload}
          />
          <AdminStudentReviews
            reviews={state.data.adminReviews}
            studentId={student.id}
            currentUserId={user?.id}
            authorNames={state.data.adminAuthorNames}
            canEdit
            initialOpenReviewId={openReviewId}
            onDeepLinkConsumed={clearDeepLink}
            onChanged={state.reload}
          />
          <MentorMentoringHistory
            notes={state.data.mentoringNotes}
            studentId={student.id}
            canEdit={false}
            authorNames={state.data.mentorNames}
            title="Mentoring notes"
            emptyDescription="This student has no mentoring notes from mentors yet."
            noteAdminCommentsByNoteId={noteAdminCommentsByNoteId}
            currentUserId={user?.id}
            canAdminCommentOnNotes
            adminCommentAuthorName={adminCommentAuthorName}
            initialOpenNoteId={openNoteId}
            onDeepLinkConsumed={clearDeepLink}
            onNoteCommentsChanged={state.reload}
          />
        </>
      )}

      {readOnly ? (
        <AdminStudentReviews
          reviews={state.data.adminReviews}
          studentId={student.id}
          currentUserId={user?.id}
          canEdit={false}
          initialOpenReviewId={openReviewId}
          onDeepLinkConsumed={clearDeepLink}
          emptyDescription="No administrator remarks on this student yet."
        />
      ) : null}

      {openReviewId && !state.data.adminReviews.some((review) => review.id === openReviewId) ? (
        <p className="text-sm text-muted-foreground">
          This remark is no longer available or you do not have access to it.
        </p>
      ) : null}

      <StudentOrganizationSummary
        rows={state.data.organizationActivity}
        organizations={state.data.gsocOrganizations}
        organizationBasePath={readOnly ? "/mentor/organizations" : "/organizations"}
      />

      {state.data.gsocMode && state.data.records ? (
        recordsHaveNoActivity(state.data.records) ? (
          <EmptyState
            title="No contributions found"
            description="No GSoC-classified activity exists for this student in the selected date range."
          />
        ) : (
          <TrendCharts data={trendsFromRecords(state.data.records, filters.dateRange)} />
        )
      ) : synced && state.data.snapshots.length === 0 ? (
        <EmptyState
          title="No contributions found"
          description="No snapshot activity exists for this student in the selected date range."
        />
      ) : (
        <TrendCharts data={aggregateSnapshotsByDate(state.data.snapshots, filters.dateRange)} />
      )}

      <Tabs defaultValue="prs">
        <TabsList>
          <TabsTrigger value="prs">Pull requests</TabsTrigger>
          <TabsTrigger value="issues">Issues</TabsTrigger>
          <TabsTrigger value="commits">Commits</TabsTrigger>
          <TabsTrigger value="reviews">Reviews</TabsTrigger>
          <TabsTrigger value="repos">Repositories</TabsTrigger>
        </TabsList>
        <TabsContent value="prs" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <FilterSelect
              label="PR state"
              value={prFilter}
              onChange={(value) => {
                setPrFilter(value as typeof prFilter)
                setPrPage(1)
              }}
              options={[
                { value: "all", label: "All" },
                { value: "open", label: "Open" },
                { value: "merged", label: "Merged" },
                { value: "closed", label: "Closed" },
              ]}
            />
            {readOnly ? null : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void listAllPullRequests({
                    studentIds: [student.id],
                    repositoryId: filters.repositoryId,
                    repositoryIds: state.data!.gsocMode
                      ? scopedRepositoryIds(true, state.data!.classification, filters.repositoryId)
                      : undefined,
                    range: filters.dateRange,
                  }).then((rows) =>
                    downloadCsv(`${student.github_username}-pull-requests.csv`, pullRequestHistoryCsv(rows, [student])),
                  )
                }}
              >
                Export PRs
              </Button>
            )}
          </div>
          {state.data.pullRequests.total === 0 ? (
            <EmptyState title="No contributions found" description="No pull requests match the current filters." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Repository</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Merged</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead>GitHub</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedPrs.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="max-w-xs truncate">
                        <GithubLink href={row.html_url}>{row.title}</GithubLink>
                      </TableCell>
                      <TableCell>
                        <GithubLink href={row.repositories?.html_url}>{row.repositories?.full_name ?? "—"}</GithubLink>
                      </TableCell>
                      <TableCell>{classifyPullRequest(row)}</TableCell>
                      <TableCell>{row.is_merged ? "Yes" : "No"}</TableCell>
                      <TableCell>{formatUtcDateTime(row.created_at_github)}</TableCell>
                      <TableCell>{formatUtcDateTime(row.updated_at_github)}</TableCell>
                      <TableCell>
                        <a href={row.html_url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                          Open
                        </a>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar page={prPage} pageSize={PAGE_SIZE} total={state.data.pullRequests.total} onPageChange={setPrPage} />
            </>
          )}
        </TabsContent>
        <TabsContent value="issues" className="space-y-3">
          {readOnly ? null : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void listAllIssues({
                  studentIds: [student.id],
                  repositoryId: filters.repositoryId,
                  repositoryIds: state.data!.gsocMode
                    ? scopedRepositoryIds(true, state.data!.classification, filters.repositoryId)
                    : undefined,
                  range: filters.dateRange,
                }).then((rows) =>
                  downloadCsv(`${student.github_username}-issues.csv`, issueHistoryCsv(rows, [student])),
                )
              }}
            >
              Export issues
            </Button>
          )}
          {state.data.issues.rows.length === 0 ? (
            <EmptyState title="No contributions found" description="No issues match the current filters." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Repository</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Closed</TableHead>
                    <TableHead>GitHub</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.data.issues.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="max-w-xs truncate">
                        <GithubLink href={row.html_url}>{row.title}</GithubLink>
                      </TableCell>
                      <TableCell>
                        <GithubLink href={row.repositories?.html_url}>{row.repositories?.full_name ?? "—"}</GithubLink>
                      </TableCell>
                      <TableCell>{row.state}</TableCell>
                      <TableCell>{formatUtcDateTime(row.created_at_github)}</TableCell>
                      <TableCell>{formatUtcDateTime(row.closed_at)}</TableCell>
                      <TableCell>
                        <a href={row.html_url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                          Open
                        </a>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                page={issuePage}
                pageSize={PAGE_SIZE}
                total={state.data.issues.total}
                onPageChange={setIssuePage}
              />
            </>
          )}
        </TabsContent>
        <TabsContent value="commits" className="space-y-3">
          {readOnly ? null : (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(`${student.github_username}-commits.csv`, commitHistoryCsv(state.data!.commits.rows))
              }
            >
              Export visible commits
            </Button>
          )}
          {state.data.commits.rows.length === 0 ? (
            <EmptyState title="No contributions found" description="No commits match the current filters." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Message</TableHead>
                    <TableHead>Repository</TableHead>
                    <TableHead>SHA</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>GitHub</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.data.commits.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="max-w-xs truncate">
                        <GithubLink href={row.html_url}>{row.message.split("\n")[0]}</GithubLink>
                      </TableCell>
                      <TableCell>
                        <GithubLink href={row.repositories?.html_url}>{row.repositories?.full_name ?? "—"}</GithubLink>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        <GithubLink href={row.html_url}>{row.github_sha.slice(0, 7)}</GithubLink>
                      </TableCell>
                      <TableCell>{formatUtcDateTime(row.authored_at)}</TableCell>
                      <TableCell>
                        <a href={row.html_url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                          Open
                        </a>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                page={commitPage}
                pageSize={PAGE_SIZE}
                total={state.data.commits.total}
                onPageChange={setCommitPage}
              />
            </>
          )}
        </TabsContent>
        <TabsContent value="reviews" className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Reviews given: {synced ? totals.reviewsGiven : "—"} in range. Reviews received: {state.data.reviewsReceived.length} stored reviews on this student's pull requests, excluding self-reviews.
          </p>
          {readOnly ? null : (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(`${student.github_username}-reviews.csv`, reviewHistoryCsv(state.data!.reviewsGiven.rows))
              }
            >
              Export visible reviews
            </Button>
          )}
          {state.data.reviewsGiven.rows.length === 0 ? (
            <EmptyState title="No contributions found" description="No reviews given match the current filters." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Associated PR</TableHead>
                    <TableHead>Repository</TableHead>
                    <TableHead>Review state</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>GitHub</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.data.reviewsGiven.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="max-w-xs truncate">
                        <GithubLink href={row.pull_requests?.html_url ?? row.html_url}>
                          {row.pull_requests?.title ?? "—"}
                        </GithubLink>
                      </TableCell>
                      <TableCell>
                        <GithubLink href={row.pull_requests?.repositories?.html_url}>
                          {row.pull_requests?.repositories?.full_name ?? "—"}
                        </GithubLink>
                      </TableCell>
                      <TableCell>{row.state}</TableCell>
                      <TableCell>{formatUtcDateTime(row.submitted_at)}</TableCell>
                      <TableCell>
                        {row.html_url || row.pull_requests?.html_url ? (
                          <a
                            href={row.html_url ?? row.pull_requests?.html_url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline-offset-4 hover:underline"
                          >
                            Open
                          </a>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                page={reviewPage}
                pageSize={PAGE_SIZE}
                total={state.data.reviewsGiven.total}
                onPageChange={setReviewPage}
              />
            </>
          )}
          {state.data.reviewsReceived.length === 0 ? (
            <EmptyState
              title="No reviews received"
              description="No stored reviews from other authors match the current date range."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Associated PR</TableHead>
                    <TableHead>Repository</TableHead>
                    <TableHead>Review state</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>GitHub</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedReviewsReceived.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="max-w-xs truncate">
                        <GithubLink href={row.pull_requests?.html_url ?? row.html_url}>
                          {row.pull_requests?.title ?? "—"}
                        </GithubLink>
                      </TableCell>
                      <TableCell>
                        <GithubLink href={row.pull_requests?.repositories?.html_url}>
                          {row.pull_requests?.repositories?.full_name ?? "—"}
                        </GithubLink>
                      </TableCell>
                      <TableCell>{row.state}</TableCell>
                      <TableCell>{formatUtcDateTime(row.submitted_at)}</TableCell>
                      <TableCell>
                        {row.html_url || row.pull_requests?.html_url ? (
                          <a
                            href={row.html_url ?? row.pull_requests?.html_url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline-offset-4 hover:underline"
                          >
                            Open
                          </a>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                page={reviewReceivedPage}
                pageSize={PAGE_SIZE}
                total={state.data.reviewsReceived.length}
                onPageChange={setReviewReceivedPage}
              />
            </>
          )}
        </TabsContent>
        <TabsContent value="repos">
          {state.data.contributed.length === 0 ? (
            <EmptyState
              title="No contributions found"
              description="No repositories are stored for this student's public contributions."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Repository</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>GitHub</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.data.contributed.map((repository) => (
                  <TableRow key={repository.id}>
                    <TableCell>
                      <GithubLink href={repository.html_url}>{repository.full_name}</GithubLink>
                    </TableCell>
                    <TableCell>{repository.owner}</TableCell>
                    <TableCell className="max-w-sm truncate">{repository.description ?? "—"}</TableCell>
                    <TableCell>
                      <a href={repository.html_url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                        Open
                      </a>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            These repositories are places the student contributed. Contribution does not imply ownership.
          </p>
        </TabsContent>
      </Tabs>

    </div>
  )
}
