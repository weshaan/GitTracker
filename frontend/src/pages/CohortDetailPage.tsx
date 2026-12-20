import { Link, useNavigate, useParams } from "react-router-dom"

import { MetricCards } from "@/components/dashboard/MetricCards"
import { StatusBadge } from "@/components/dashboard/StatusBadge"
import { DashboardFilters } from "@/components/filters/DashboardFilters"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useFilters } from "@/hooks/filter-context"
import { useAsync } from "@/hooks/useAsync"
import { downloadCsv } from "@/lib/csv"
import { formatUtcDate } from "@/lib/dates"
import { sumSnapshots } from "@/lib/metrics"
import { cohortSummaryCsv } from "@/lib/reports"
import {
  buildStudentActivityRows,
  metricDisplay,
  studentDisplayName,
} from "@/lib/students"
import { getCohort, listCohorts } from "@/services/cohorts"
import { listRepositories } from "@/services/repositories"
import { listLifetimeActivitySnapshots, listSnapshots } from "@/services/snapshots"
import { listStudents } from "@/services/students"

export function CohortDetailPage() {
  const { cohortId } = useParams()
  const navigate = useNavigate()
  const { filters } = useFilters()

  const state = useAsync(async () => {
    if (!cohortId) {
      throw new Error("Cohort not found.")
    }
    const cohort = await getCohort(cohortId)
    if (!cohort) {
      throw new Error("Cohort not found.")
    }
    const [cohorts, students, repositories] = await Promise.all([
      listCohorts(),
      listStudents(),
      listRepositories(),
    ])
    const members = students.filter((student) => student.cohort_id === cohort.id)
    const studentIds = members.map((student) => student.id)
    const [snapshots, lifetimeSnapshots] = await Promise.all([
      listSnapshots({ range: filters.dateRange, studentIds }),
      listLifetimeActivitySnapshots(studentIds),
    ])
    return { cohort, cohorts, students, repositories, members, snapshots, lifetimeSnapshots }
  }, `${cohortId}-${JSON.stringify(filters.dateRange)}`)

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Cohort" description="Loading cohort details." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Cohort" description="Cohort contribution summary." />
        <ErrorState
          title={state.error === "Cohort not found." ? "Cohort not found" : "Unable to load data"}
          message={state.error ?? "The cohort could not be loaded."}
          onRetry={state.reload}
        />
      </div>
    )
  }

  const rows = buildStudentActivityRows(
    state.data.members,
    state.data.snapshots,
    state.data.lifetimeSnapshots,
  )
  const totals = sumSnapshots(state.data.snapshots)

  return (
    <div className="space-y-6">
      <PageHeader
        title={state.data.cohort.name}
        description={`${formatUtcDate(state.data.cohort.start_date)} to ${formatUtcDate(state.data.cohort.end_date)} · ${state.data.cohort.is_active ? "Active" : "Inactive"}`}
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("/cohorts")}>
              Back to cohorts
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `${state.data!.cohort.name}-summary.csv`,
                  cohortSummaryCsv(state.data!.cohort.name, rows),
                )
              }
            >
              Export cohort summary
            </Button>
          </>
        }
      />

      <DashboardFilters
        cohorts={state.data.cohorts}
        students={state.data.students}
        repositories={state.data.repositories}
        showStudent={false}
        showType={false}
        showRepository={false}
      />

      <MetricCards
        items={[
          { label: "Students", value: String(rows.length) },
          { label: "Pull requests", value: String(totals.prsCreated) },
          { label: "Merged pull requests", value: String(totals.prsMerged) },
          { label: "Issues", value: String(totals.issuesCreated) },
          { label: "Commits", value: String(totals.commits) },
          { label: "Reviews given", value: String(totals.reviewsGiven) },
        ]}
      />

      {rows.length === 0 ? (
        <EmptyState
          title="No students enrolled"
          description="This cohort does not have any students yet."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Username</TableHead>
              <TableHead>PRs</TableHead>
              <TableHead>Commits</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.student.id}>
                <TableCell>
                  <Link to={`/students/${row.student.id}`} className="underline-offset-4 hover:underline">
                    {studentDisplayName(row.student)}
                  </Link>
                </TableCell>
                <TableCell>{row.student.github_username}</TableCell>
                <TableCell>{metricDisplay(row.synced, row.totals.prsCreated)}</TableCell>
                <TableCell>{metricDisplay(row.synced, row.totals.commits)}</TableCell>
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
