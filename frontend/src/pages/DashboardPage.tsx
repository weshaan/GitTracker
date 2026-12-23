import { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { ActivityTypeBadge } from "@/components/dashboard/ActivityTypeBadge"
import { MetricCards } from "@/components/dashboard/MetricCards"
import { StatusBadge } from "@/components/dashboard/StatusBadge"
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
import { useFilters } from "@/hooks/filter-context"
import { useGsocMode } from "@/hooks/gsoc-mode-context"
import { useAsync } from "@/hooks/useAsync"
import { aggregateSnapshotsByDate } from "@/lib/charts"
import { downloadCsv } from "@/lib/csv"
import { formatUtcDate, formatUtcDateTime, previousRange } from "@/lib/dates"
import {
  buildStudentActivityRowsFromRecords,
  studentsWithActivity,
} from "@/lib/gsoc-metrics"
import { CONTRIBUTION_STATUS_HELP, comparisonHint, sumSnapshots } from "@/lib/metrics"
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
import { listRecentActivity } from "@/services/activity"
import { listCohorts } from "@/services/cohorts"
import { listContributionRecords, listRepositoryScopedRecords } from "@/services/contributions"
import { loadGsocClassification, scopedRepositoryIds } from "@/services/gsoc-scope"
import { listRepositories } from "@/services/repositories"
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

  const queryKey = JSON.stringify({ filters, gsocMode })
  const state = useAsync(async () => {
    const [cohorts, students, repositories, latestSync, lastSuccessfulSync] = await Promise.all([
      listCohorts(),
      listStudents(),
      listRepositories(),
      isMentorView ? Promise.resolve(null) : getLatestSyncRun(),
      isMentorView ? Promise.resolve(null) : getLastSuccessfulSyncRun(),
    ])
    const scoped = scopedStudents(students, filters)
    const studentIds = scoped.map((student) => student.id)
    const previous = previousRange(filters.dateRange)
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
      const previousRecords = previous
        ? await listContributionRecords({
            studentIds,
            repositoryId: filters.repositoryId,
            repositoryIds,
            range: previous,
          })
        : null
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
        previousSnapshots: [],
        lifetimeSnapshots: [],
        totals: totalsFromRecords(currentRecords),
        previousTotals: previousRecords ? totalsFromRecords(previousRecords) : null,
        previousHasData: Boolean(
          previousRecords &&
            previousRecords.pullRequests.length +
              previousRecords.issues.length +
              previousRecords.commits.length +
              previousRecords.reviews.length >
              0,
        ),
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
      const previousRecords = previous
        ? await listRepositoryScopedRecords({
            studentIds,
            repositoryId: filters.repositoryId,
            range: previous,
          })
        : null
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
        previousSnapshots: [],
        lifetimeSnapshots: await listLifetimeActivitySnapshots(studentIds),
        totals: totalsFromRecords(currentRecords),
        previousTotals: previousRecords ? totalsFromRecords(previousRecords) : null,
        previousHasData: Boolean(previousRecords && (
          previousRecords.pullRequests.length +
          previousRecords.issues.length +
          previousRecords.commits.length +
          previousRecords.reviews.length
        ) > 0),
        trends: trendsFromRecords(currentRecords, filters.dateRange),
        activity,
        repositoryScoped: true,
        records: currentRecords,
        classification: null,
        gsocMode: false,
      }
    }

    const [snapshots, previousSnapshots, lifetimeSnapshots, activity] = await Promise.all([
      listSnapshots({ range: filters.dateRange, studentIds }),
      previous ? listSnapshots({ range: previous, studentIds }) : Promise.resolve([]),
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
      previousSnapshots,
      lifetimeSnapshots,
      totals: sumSnapshots(snapshots),
      previousTotals: previous ? sumSnapshots(previousSnapshots) : null,
      previousHasData: previousSnapshots.length > 0,
      trends: aggregateSnapshotsByDate(snapshots, filters.dateRange),
      activity,
      repositoryScoped: false,
      records: null,
      classification: null,
      gsocMode: false,
    }
  }, `${queryKey}-${audience}`)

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
  const unsyncedCount = data.scoped.filter(
    (student) => !student.student_sync_states || !(Array.isArray(student.student_sync_states)
      ? student.student_sync_states[0]?.last_successful_sync_at
      : student.student_sync_states.last_successful_sync_at),
  ).length
  const activeContributors = data.gsocMode
    ? String(studentsWithActivity(rows))
    : data.repositoryScoped
      ? "—"
      : String(
          data.scoped.filter((student) =>
            data.snapshots.some((snapshot) => snapshot.student_id === student.id && snapshot.total_activity > 0),
          ).length,
        )

  const previous = data.previousTotals
  const gsocActiveStudents =
    data.gsocMode && data.records
      ? studentsWithActivity(buildStudentActivityRowsFromRecords(data.scoped, data.records))
      : 0
  const metrics = [
    ...(data.gsocMode
      ? [
          {
            label: "Students with GSoC activity",
            value: String(gsocActiveStudents),
            hint: "Students with GSoC-classified contributions in the selected UTC range.",
          },
          {
            label: "GSoC repositories",
            value: String(data.classification?.gsocRepositories.length ?? 0),
            hint: "Stored repositories that match a registered GSoC repository or a verified GitHub owner.",
          },
          {
            label: "GSoC pull requests",
            value: String(data.totals.prsCreated),
            hint: "Pull requests counted with the tracker's existing date-range rules.",
          },
        ]
      : []),
    {
      label: "Total enrolled students",
      value: String(data.scoped.length),
      hint: `${data.students.length} enrolled overall`,
    },
    {
      label: "Active contributors",
      value: data.gsocMode ? String(gsocActiveStudents) : activeContributors,
      hint: data.gsocMode
        ? "Students with GSoC activity in the selected UTC range."
        : data.repositoryScoped
          ? "Contributor counts use daily snapshots and are hidden while a repository filter is applied."
          : "Students with snapshot activity in the selected UTC range.",
    },
    {
      label: "Total pull requests",
      value: String(data.totals.prsCreated),
      hint: comparisonHint(data.totals.prsCreated, previous?.prsCreated ?? null, data.previousHasData),
    },
    {
      label: "Merged pull requests",
      value: String(data.totals.prsMerged),
      hint: comparisonHint(data.totals.prsMerged, previous?.prsMerged ?? null, data.previousHasData),
    },
    {
      label: "Total issues",
      value: String(data.totals.issuesCreated),
      hint: comparisonHint(data.totals.issuesCreated, previous?.issuesCreated ?? null, data.previousHasData),
    },
    {
      label: "Total commits",
      value: String(data.totals.commits),
      hint: comparisonHint(data.totals.commits, previous?.commits ?? null, data.previousHasData),
    },
    {
      label: "Total reviews",
      value: String(data.totals.reviewsGiven),
      hint: comparisonHint(data.totals.reviewsGiven, previous?.reviewsGiven ?? null, data.previousHasData),
    },
  ]

  const pagedStudents = paginate(rows, studentPage, PAGE_SIZE)
  const pagedActivity = paginate(data.activity, activityPage, PAGE_SIZE)

  return (
    <div className="space-y-6">
      <PageHeader
        title={isMentorView ? "Overview" : "Dashboard"}
        description={
          isMentorView
            ? "Read-only cohort contribution activity. Mentors cannot change student records from this page."
            : data.gsocMode
              ? "GSoC mode shows activity in registered repositories and in every stored repository of a verified GitHub owner. Existing student and contribution records are reused."
              : "Monitor publicly observable GitHub contributions for enrolled students. Metrics use UTC daily snapshots unless a repository filter requires record-level queries."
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

      <DashboardFilters
        cohorts={data.cohorts}
        students={data.students}
        repositories={data.repositories}
      />

      {data.gsocMode && data.classification ? (
        <GsocScopeNotice
          organizationCount={data.classification.organizations.length}
          registeredRepositoryCount={data.classification.registeredRepositoryCount}
          verifiedOwnerCount={data.classification.verifiedOwnerCount}
          repositoryCount={data.classification.gsocRepositories.length}
        />
      ) : null}

      {data.students.length === 0 ? (
        <EmptyState
          title="No students enrolled"
          description="Add students before contribution analytics can be calculated."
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

      {unsyncedCount > 0 ? (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Synchronization coverage</CardTitle>
            <CardDescription>
              {unsyncedCount} student{unsyncedCount === 1 ? "" : "s"} in the current scope have not completed a successful GitHub sync. Missing data is shown as unsynchronized, not as zero activity.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <MetricCards items={metrics} />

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

      <Card>
        <CardHeader>
          <CardTitle>Student activity overview</CardTitle>
          <CardDescription>{CONTRIBUTION_STATUS_HELP}</CardDescription>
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
                    <TableHead>Last activity</TableHead>
                    <TableHead>Contribution status</TableHead>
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
                        {row.synced ? formatUtcDate(row.lastActivity) : "Not synchronized"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.status} />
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
              Daily collection runs at 02:00 AM IST. Open the synchronization page for history, failed students, and manual retry instructions.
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
