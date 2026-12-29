import { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { ActivityTypeBadge } from "@/components/dashboard/ActivityTypeBadge"
import { MetricCards } from "@/components/dashboard/MetricCards"
import { ActiveBadge, StatusBadge } from "@/components/dashboard/StatusBadge"
import { TrendCharts } from "@/components/dashboard/TrendCharts"
import { DashboardFilters } from "@/components/filters/DashboardFilters"
import { GsocScopeNotice } from "@/components/gsoc/GsocScopeNotice"
import { FilterSelect } from "@/components/filters/FilterSelect"
import { GithubLink } from "@/components/layout/GithubLink"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAuth } from "@/hooks/auth-context"
import { useFilters } from "@/hooks/filter-context"
import { useGsocMode } from "@/hooks/gsoc-mode-context"
import { useAsync } from "@/hooks/useAsync"
import { aggregateSnapshotsByDate } from "@/lib/charts"
import { downloadCsv } from "@/lib/csv"
import { formatUtcDate, formatUtcDateTime } from "@/lib/dates"
import {
  buildStudentActivityRowsFromRecords,
  studentsWithActivity,
} from "@/lib/gsoc-metrics"
import {
  filterAdminDashboardMentorRows,
  sortAdminDashboardMentorRows,
  type MentorDashboardSortKey,
} from "@/lib/admin-dashboard-mentors"
import { sumSnapshots } from "@/lib/metrics"
import { paginate } from "@/lib/pagination"
import { studentSummaryCsv } from "@/lib/reports"
import { totalsFromRecords, trendsFromRecords } from "@/lib/repository-metrics"
import { scopedStudents } from "@/lib/scope"
import {
  buildStudentActivityRows,
  filterStudentRows,
  metricDisplay,
  sortStudentRows,
  studentDisplayName,
  type StudentSortKey,
} from "@/lib/students"
import { loadAdminDashboardMentorRows } from "@/services/admin-dashboard-mentors"
import { listRecentActivity } from "@/services/activity"
import { listCohorts } from "@/services/cohorts"
import { listContributionRecords, listRepositoryScopedRecords } from "@/services/contributions"
import { loadGsocClassification, scopedRepositoryIds } from "@/services/gsoc-scope"
import { listRepositories } from "@/services/repositories"
import { listMentorAdditionalStudents } from "@/services/mentor-additional-students"
import { listMentorOrganizationStudents } from "@/services/organizations"
import { listLifetimeActivitySnapshots, listSnapshots } from "@/services/snapshots"
import { listStudents } from "@/services/students"
import { formatSyncDuration } from "@/lib/sync"
import { getLastSuccessfulSyncRun, getLatestSyncRun } from "@/services/sync"

const PAGE_SIZE = 10

type DashboardPageProps = {
  audience?: "admin" | "mentor"
  studentProfileBasePath?: string
  studentsListPath?: string
}

export function DashboardPage({
  audience = "admin",
  studentProfileBasePath = "/students",
  studentsListPath = "/students",
}: DashboardPageProps) {
  const navigate = useNavigate()
  const { mentor } = useAuth()
  const { filters } = useFilters()
  const { gsocMode } = useGsocMode()
  const isMentorView = audience === "mentor"
  const [search, setSearch] = useState("")
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("all")
  const [activityFilter, setActivityFilter] = useState<"all" | "unsynced" | "sync_failed" | "none" | "low" | "moderate" | "high">("all")
  const [sortKey, setSortKey] = useState<StudentSortKey>("prs")
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc")
  const [studentPage, setStudentPage] = useState(1)
  const [activityPage, setActivityPage] = useState(1)
  const [mentorSearch, setMentorSearch] = useState("")
  const [mentorActiveFilter, setMentorActiveFilter] = useState<"all" | "active" | "inactive">("all")
  const [mentorSortKey, setMentorSortKey] = useState<MentorDashboardSortKey>("name")
  const [mentorSortDirection, setMentorSortDirection] = useState<"asc" | "desc">("asc")
  const [mentorPage, setMentorPage] = useState(1)

  const queryKey = JSON.stringify({ filters, gsocMode, mentorId: mentor?.id ?? null })
  const state = useAsync(async () => {
    const [cohorts, allStudents, repositories, latestSync, lastSuccessfulSync, membership, additionalStudents] =
      await Promise.all([
        listCohorts(),
        listStudents(),
        listRepositories(),
        isMentorView ? Promise.resolve(null) : getLatestSyncRun(),
        isMentorView ? Promise.resolve(null) : getLastSuccessfulSyncRun(),
        isMentorView && mentor?.id ? listMentorOrganizationStudents(mentor.id) : Promise.resolve([]),
        isMentorView && mentor?.id ? listMentorAdditionalStudents(mentor.id) : Promise.resolve([]),
      ])
    const mentorStudentIds = new Set([
      ...membership.map((row) => row.student_id),
      ...additionalStudents.map((row) => row.student_id),
    ])
    const students = isMentorView ? allStudents.filter((student) => mentorStudentIds.has(student.id)) : allStudents
    const scoped = scopedStudents(students, filters)
    const studentIds = scoped.map((student) => student.id)
    const classification = gsocMode ? await loadGsocClassification() : null
    const repositoryIds = scopedRepositoryIds(gsocMode, classification, filters.repositoryId)
    const visibleRepositories = gsocMode ? (classification?.gsocRepositories ?? []) : repositories

    if (gsocMode) {
      const currentRecords = await listContributionRecords({
        studentIds,
        repositoryId: filters.repositoryId,
        repositoryIds,
        range: filters.dateRange,
      })
      const activity = await listRecentActivity({
        students: scoped,
        range: filters.dateRange,
        repositoryId: filters.repositoryId,
        repositoryIds,
        contributionType: filters.contributionType,
      })
      return {
        cohorts,
        students,
        repositories: visibleRepositories,
        latestSync,
        lastSuccessfulSync,
        scoped,
        snapshots: [],
        lifetimeSnapshots: [],
        totals: totalsFromRecords(currentRecords),
        trends: trendsFromRecords(currentRecords, filters.dateRange),
        activity,
        repositoryScoped: true,
        records: currentRecords,
        classification,
        gsocMode: true,
      }
    }

    if (filters.repositoryId !== "all") {
      const currentRecords = await listRepositoryScopedRecords({
        studentIds,
        repositoryId: filters.repositoryId,
        range: filters.dateRange,
      })
      const activity = await listRecentActivity({
        students: scoped,
        range: filters.dateRange,
        repositoryId: filters.repositoryId,
        contributionType: filters.contributionType,
      })
      return {
        cohorts,
        students,
        repositories,
        latestSync,
        lastSuccessfulSync,
        scoped,
        snapshots: [],
        lifetimeSnapshots: await listLifetimeActivitySnapshots(studentIds),
        totals: totalsFromRecords(currentRecords),
        trends: trendsFromRecords(currentRecords, filters.dateRange),
        activity,
        repositoryScoped: true,
        records: currentRecords,
        classification: null,
        gsocMode: false,
      }
    }

    const [snapshots, lifetimeSnapshots, activity] = await Promise.all([
      listSnapshots({ range: filters.dateRange, studentIds }),
      listLifetimeActivitySnapshots(studentIds),
      listRecentActivity({
        students: scoped,
        range: filters.dateRange,
        repositoryId: "all",
        contributionType: filters.contributionType,
      }),
    ])

    return {
      cohorts,
      students,
      repositories,
      latestSync,
      lastSuccessfulSync,
      scoped,
      snapshots,
      lifetimeSnapshots,
      totals: sumSnapshots(snapshots),
      trends: aggregateSnapshotsByDate(snapshots, filters.dateRange),
      activity,
      repositoryScoped: false,
      records: null,
      classification: null,
      gsocMode: false,
    }
  }, `${queryKey}-${audience}`)

  const mentorOverviewState = useAsync(async () => {
    if (isMentorView) {
      return []
    }
    return loadAdminDashboardMentorRows()
  }, isMentorView ? "mentor-overview-skip" : "admin-mentor-overview")

  const mentorRows = useMemo(() => {
    if (!mentorOverviewState.data) {
      return []
    }
    return sortAdminDashboardMentorRows(
      filterAdminDashboardMentorRows(mentorOverviewState.data, {
        search: mentorSearch,
        active: mentorActiveFilter,
      }),
      mentorSortKey,
      mentorSortDirection,
    )
  }, [
    mentorOverviewState.data,
    mentorSearch,
    mentorActiveFilter,
    mentorSortKey,
    mentorSortDirection,
  ])

  const rows = useMemo(() => {
    if (!state.data) {
      return []
    }
    const built = state.data.gsocMode && state.data.records
      ? buildStudentActivityRowsFromRecords(state.data.scoped, state.data.records)
      : buildStudentActivityRows(
          state.data.scoped,
          state.data.snapshots,
          state.data.lifetimeSnapshots,
        )
    return sortStudentRows(
      filterStudentRows(built, {
        search,
        cohortId: "all",
        active: activeFilter,
        activity: activityFilter,
      }),
      sortKey,
      sortDirection,
    )
  }, [state.data, search, activeFilter, activityFilter, sortKey, sortDirection])

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader
          title={isMentorView ? "Overview" : "Dashboard"}
          description="Loading contribution analytics from Supabase."
        />
        <LoadingBlock rows={8} />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={isMentorView ? "Overview" : "Dashboard"}
          description="Monitor enrolled students and public GitHub activity."
        />
        <ErrorState message={state.error ?? "The dashboard query failed."} onRetry={state.reload} />
      </div>
    )
  }

  const { data } = state
  const gsocActiveStudents =
    data.gsocMode && data.records
      ? studentsWithActivity(buildStudentActivityRowsFromRecords(data.scoped, data.records))
      : 0
  const activeContributors = data.gsocMode
    ? String(gsocActiveStudents)
    : data.repositoryScoped
      ? "—"
      : String(
          data.scoped.filter((student) =>
            data.snapshots.some((snapshot) => snapshot.student_id === student.id && snapshot.total_activity > 0),
          ).length,
        )

  const metrics = [
    {
      label: "Total enrolled students",
      value: String(data.scoped.length),
    },
    {
      label: data.gsocMode ? "Active GSoC contributors" : "Active contributors",
      value: activeContributors,
      hint:
        !data.gsocMode && data.repositoryScoped
          ? "Contributor counts use daily snapshots and are hidden while a repository filter is applied."
          : undefined,
    },
    {
      label: data.gsocMode ? "Total GSoC pull requests" : "Total pull requests",
      value: String(data.totals.prsCreated),
    },
    {
      label: data.gsocMode ? "Merged GSoC pull requests" : "Merged pull requests",
      value: String(data.totals.prsMerged),
    },
    {
      label: data.gsocMode ? "Total GSoC issues" : "Total issues",
      value: String(data.totals.issuesCreated),
    },
    {
      label: "Total commits",
      value: String(data.totals.commits),
    },
    {
      label: "Total reviews",
      value: String(data.totals.reviewsGiven),
    },
  ]

  const pagedStudents = paginate(rows, studentPage, PAGE_SIZE)
  const pagedActivity = paginate(data.activity, activityPage, PAGE_SIZE)
  const pagedMentors = paginate(mentorRows, mentorPage, PAGE_SIZE)

  return (
    <div className="space-y-6">
      <DashboardFilters
        cohorts={data.cohorts}
        students={data.students}
        repositories={data.repositories}
      />

      <PageHeader
        title={isMentorView ? "Overview" : "Dashboard"}
        description={
          data.gsocMode
            ? "GSoC mode shows activity in registered repositories and in every stored repository of a verified GitHub owner."
            : isMentorView
              ? "Monitor publicly observable GitHub contributions for your students."
              : "Monitor publicly observable GitHub contributions for all enrolled students."
        }
        actions={
          isMentorView ? undefined : (
            <Button
              variant="outline"
              onClick={() => downloadCsv("student-contribution-summaries.csv", studentSummaryCsv(rows))}
            >
              Export student summaries
            </Button>
          )
        }
      />

      {data.gsocMode && data.classification ? (
        <GsocScopeNotice
          organizationCount={data.classification.organizations.length}
          registeredRepositoryCount={data.classification.registeredRepositoryCount}
          verifiedOwnerCount={data.classification.verifiedOwnerCount}
        />
      ) : null}

      {data.students.length === 0 ? (
        <EmptyState
          title={isMentorView ? "No students yet" : "No students enrolled"}
          description={
            isMentorView
              ? "Students appear here from assigned organizations or your additional mentoring list."
              : "Add students before contribution analytics can be calculated."
          }
          actionLabel={isMentorView ? "View students" : "Manage students"}
          onAction={() => navigate(studentsListPath)}
        />
      ) : null}

      {filters.cohortId !== "all" && data.scoped.length === 0 ? (
        <EmptyState
          title="No students in this cohort"
          description="The selected cohort has no enrolled students, or the student filter excluded everyone."
        />
      ) : null}

      <MetricCards items={metrics} />

      {isMentorView ? null : (
        <Card>
          <CardHeader>
            <CardTitle>Mentor activity overview</CardTitle>
            <CardDescription>
              Mentoring workload and pull request review progress for each mentor.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {mentorOverviewState.status === "loading" ? <LoadingBlock rows={5} /> : null}
            {mentorOverviewState.status === "error" ? (
              <ErrorState
                message={mentorOverviewState.error ?? "Unable to load mentor activity."}
                onRetry={mentorOverviewState.reload}
              />
            ) : null}
            {mentorOverviewState.status === "success" ? (
              <>
                <div className="flex flex-wrap gap-3">
                  <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-muted-foreground">
                    Search
                    <Input
                      value={mentorSearch}
                      onChange={(event) => {
                        setMentorSearch(event.target.value)
                        setMentorPage(1)
                      }}
                      placeholder="Mentor name or email"
                    />
                  </label>
                  <FilterSelect
                    label="Status"
                    value={mentorActiveFilter}
                    onChange={(value) => {
                      setMentorActiveFilter(value as typeof mentorActiveFilter)
                      setMentorPage(1)
                    }}
                    options={[
                      { value: "all", label: "All mentors" },
                      { value: "active", label: "Active" },
                      { value: "inactive", label: "Inactive" },
                    ]}
                  />
                  <FilterSelect
                    label="Sort by"
                    value={mentorSortKey}
                    onChange={(value) => setMentorSortKey(value as MentorDashboardSortKey)}
                    options={[
                      { value: "name", label: "Name" },
                      { value: "organizations", label: "Organizations" },
                      { value: "students", label: "Students" },
                      { value: "meets", label: "Meets taken" },
                      { value: "totalPrs", label: "Total PRs" },
                      { value: "reviewedPrs", label: "Reviewed PRs" },
                      { value: "pendingPrs", label: "Pending PRs" },
                      { value: "notes", label: "Notes" },
                      { value: "goals", label: "Goals created" },
                      { value: "lastMentoring", label: "Last mentoring activity" },
                    ]}
                  />
                  <FilterSelect
                    label="Direction"
                    value={mentorSortDirection}
                    onChange={(value) => setMentorSortDirection(value as "asc" | "desc")}
                    options={[
                      { value: "asc", label: "Ascending" },
                      { value: "desc", label: "Descending" },
                    ]}
                  />
                </div>

                {mentorRows.length === 0 ? (
                  <EmptyState
                    title="No matching mentors"
                    description="Adjust search or filters to see mentor activity."
                  />
                ) : (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Mentor</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Organizations</TableHead>
                          <TableHead>Students</TableHead>
                          <TableHead>Meets taken</TableHead>
                          <TableHead>Total PRs</TableHead>
                          <TableHead>Reviewed PRs</TableHead>
                          <TableHead>Pending PRs</TableHead>
                          <TableHead>Notes</TableHead>
                          <TableHead>Goals created</TableHead>
                          <TableHead>Last mentoring activity</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedMentors.map((mentorRow) => (
                          <TableRow
                            key={mentorRow.mentor.id}
                            className="cursor-pointer"
                            onClick={() => navigate(`/mentors/${mentorRow.mentor.id}`)}
                          >
                            <TableCell>
                              <Link
                                to={`/mentors/${mentorRow.mentor.id}`}
                                className="font-medium underline-offset-4 hover:underline"
                                onClick={(event) => event.stopPropagation()}
                              >
                                {mentorRow.mentor.full_name}
                              </Link>
                            </TableCell>
                            <TableCell>
                              <ActiveBadge active={mentorRow.mentor.is_active} />
                            </TableCell>
                            <TableCell>{mentorRow.assignedOrganizationCount}</TableCell>
                            <TableCell>{mentorRow.studentCount}</TableCell>
                            <TableCell>{mentorRow.meetsTaken}</TableCell>
                            <TableCell>{mentorRow.totalPullRequests}</TableCell>
                            <TableCell>{mentorRow.reviewedPullRequests}</TableCell>
                            <TableCell>{mentorRow.pendingPullRequests}</TableCell>
                            <TableCell>{mentorRow.noteCount}</TableCell>
                            <TableCell>{mentorRow.goalCount}</TableCell>
                            <TableCell>
                              {mentorRow.lastMentoringActivity
                                ? formatUtcDateTime(mentorRow.lastMentoringActivity)
                                : "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <PaginationBar
                      page={mentorPage}
                      pageSize={PAGE_SIZE}
                      total={mentorRows.length}
                      onPageChange={setMentorPage}
                    />
                  </>
                )}
              </>
            ) : null}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Student activity overview</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-muted-foreground">
              Search
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setStudentPage(1)
                }}
                placeholder="Student name or GitHub username"
              />
            </label>
            <FilterSelect
              label="Enrollment"
              value={activeFilter}
              onChange={(value) => {
                setActiveFilter(value as typeof activeFilter)
                setStudentPage(1)
              }}
              options={[
                { value: "all", label: "All students" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
            />
            <FilterSelect
              label="Activity level"
              value={activityFilter}
              onChange={(value) => {
                setActivityFilter(value as typeof activityFilter)
                setStudentPage(1)
              }}
              options={[
                { value: "all", label: "All levels" },
                { value: "unsynced", label: "Not synchronized" },
                { value: "sync_failed", label: "Sync failed" },
                { value: "none", label: "No activity" },
                { value: "low", label: "Low" },
                { value: "moderate", label: "Moderate" },
                { value: "high", label: "High" },
              ]}
            />
            <FilterSelect
              label="Sort by"
              value={sortKey}
              onChange={(value) => setSortKey(value as StudentSortKey)}
              options={[
                { value: "name", label: "Name" },
                { value: "username", label: "Username" },
                { value: "prs", label: "Total PRs" },
                { value: "merged", label: "Merged PRs" },
                { value: "issues", label: "Issues" },
                { value: "commits", label: "Commits" },
                { value: "reviews", label: "Reviews" },
                { value: "lastActivity", label: "Last activity" },
              ]}
            />
            <FilterSelect
              label="Direction"
              value={sortDirection}
              onChange={(value) => setSortDirection(value as "asc" | "desc")}
              options={[
                { value: "desc", label: "Descending" },
                { value: "asc", label: "Ascending" },
              ]}
            />
          </div>

          {rows.length === 0 ? (
            <EmptyState
              title="No matching students"
              description="Adjust search or filters to see enrolled students."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>GitHub username</TableHead>
                    <TableHead>Total PRs</TableHead>
                    <TableHead>Merged PRs</TableHead>
                    <TableHead>Issues</TableHead>
                    <TableHead>Commits</TableHead>
                    <TableHead>Reviews given</TableHead>
                    <TableHead>Contribution status</TableHead>
                    <TableHead>Last activity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedStudents.map((row) => (
                    <TableRow
                      key={row.student.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`${studentProfileBasePath}/${row.student.id}`)}
                    >
                      <TableCell>{studentDisplayName(row.student)}</TableCell>
                      <TableCell>
                        <Link
                          to={`${studentProfileBasePath}/${row.student.id}`}
                          className="underline-offset-4 hover:underline"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {row.student.github_username}
                        </Link>
                      </TableCell>
                      <TableCell>{metricDisplay(row.synced, row.totals.prsCreated)}</TableCell>
                      <TableCell>{metricDisplay(row.synced, row.totals.prsMerged)}</TableCell>
                      <TableCell>{metricDisplay(row.synced, row.totals.issuesCreated)}</TableCell>
                      <TableCell>{metricDisplay(row.synced, row.totals.commits)}</TableCell>
                      <TableCell>{metricDisplay(row.synced, row.totals.reviewsGiven)}</TableCell>
                      <TableCell>
                        <StatusBadge status={row.status} />
                      </TableCell>
                      <TableCell>
                        {row.synced ? formatUtcDate(row.lastActivity) : "Not synchronized"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                page={studentPage}
                pageSize={PAGE_SIZE}
                total={rows.length}
                onPageChange={setStudentPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
          <CardDescription>
            Latest pull requests, issues, commits, and reviews in the selected range.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.activity.length === 0 ? (
            <EmptyState
              title="No contributions found"
              description="No recent contribution events match the current filters."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Activity type</TableHead>
                    <TableHead>Repository</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>GitHub</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedActivity.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell>
                        <div>{event.studentName}</div>
                        {event.githubUsername ? (
                          <div className="text-xs text-muted-foreground">{event.githubUsername}</div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <ActivityTypeBadge type={event.type} />
                      </TableCell>
                      <TableCell>
                        <GithubLink href={event.repositoryUrl}>{event.repository}</GithubLink>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        <GithubLink href={event.htmlUrl}>{event.title}</GithubLink>
                      </TableCell>
                      <TableCell>{formatUtcDateTime(event.occurredAt)}</TableCell>
                      <TableCell>
                        {event.htmlUrl ? (
                          <a
                            href={event.htmlUrl}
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
                page={activityPage}
                pageSize={PAGE_SIZE}
                total={data.activity.length}
                onPageChange={setActivityPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      {data.trends.every((point) => point.activity === 0) ? (
        <EmptyState
          title="No contributions found"
          description={
            data.gsocMode
              ? "No GSoC-classified activity was found for the selected filters."
              : "No snapshot or repository activity was found for the selected filters."
          }
        />
      ) : (
        <TrendCharts data={data.trends} />
      )}

      {data.gsocMode && data.classification && data.classification.gsocRepositories.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>GSoC repositories</CardTitle>
            <CardDescription>
              Stored repositories that match a registered GSoC repository or a verified GitHub owner.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Repository</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>GitHub</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.classification.gsocRepositories.map((repository) => (
                  <TableRow key={repository.id}>
                    <TableCell>
                      <GithubLink href={repository.html_url}>{repository.full_name}</GithubLink>
                    </TableCell>
                    <TableCell>{repository.owner}</TableCell>
                    <TableCell>
                      <a
                        href={repository.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-4 hover:underline"
                      >
                        Open
                      </a>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {isMentorView ? null : (
        <Card>
          <CardHeader>
            <CardTitle>Synchronization health</CardTitle>
            <CardDescription>
              Daily collection runs at 02:00 IST. Open the synchronization page for history, failed students, and manual retry instructions.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <p>Last successful sync: {data.lastSuccessfulSync ? formatUtcDateTime(data.lastSuccessfulSync.completed_at ?? data.lastSuccessfulSync.started_at) : "—"}</p>
            <p>Last attempted sync: {data.latestSync ? formatUtcDateTime(data.latestSync.started_at) : "—"}</p>
            <p>Current status: {data.latestSync?.status ?? "—"}</p>
            <p>Successfully synchronized students: {data.latestSync ? data.latestSync.successful_students : "—"}</p>
            <p>Failed students: {data.latestSync ? data.latestSync.failed_students : "—"}</p>
            <p>Last sync duration: {data.latestSync ? formatSyncDuration(data.latestSync.started_at, data.latestSync.completed_at) : "—"}</p>
            <div className="md:col-span-2 xl:col-span-3">
              <Button variant="outline" onClick={() => navigate("/sync")}>
                Open synchronization
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
