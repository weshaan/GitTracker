import { DashboardFilters } from "@/components/filters/DashboardFilters"
import { GsocScopeNotice } from "@/components/gsoc/GsocScopeNotice"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useFilters } from "@/hooks/filter-context"
import { useGsocMode } from "@/hooks/gsoc-mode-context"
import { useAsync } from "@/hooks/useAsync"
import { downloadCsv } from "@/lib/csv"
import {
  cohortSummaryCsv,
  contributionActivityCsv,
  issueHistoryCsv,
  pullRequestHistoryCsv,
  studentReportCsv,
  studentSummaryCsv,
} from "@/lib/reports"
import { buildStudentActivityRowsFromRecords } from "@/lib/gsoc-metrics"
import { scopedStudents } from "@/lib/scope"
import { buildStudentActivityRows, studentLabelWithUsername } from "@/lib/students"
import { listCohorts } from "@/services/cohorts"
import { listAllIssues, listAllPullRequests, listContributionRecords } from "@/services/contributions"
import { loadGsocClassification, scopedRepositoryIds } from "@/services/gsoc-scope"
import { listRepositories } from "@/services/repositories"
import { listLifetimeActivitySnapshots, listSnapshots } from "@/services/snapshots"
import { listStudents } from "@/services/students"

export function ReportsPage() {
  const { filters } = useFilters()
  const { gsocMode } = useGsocMode()
  const state = useAsync(async () => {
    const [cohorts, students, repositories] = await Promise.all([
      listCohorts(),
      listStudents(),
      listRepositories(),
    ])
    const scoped = scopedStudents(students, filters)
    const studentIds = scoped.map((student) => student.id)
    const classification = gsocMode ? await loadGsocClassification() : null
    const repositoryIds = scopedRepositoryIds(gsocMode, classification, filters.repositoryId)
    const [snapshots, lifetimeSnapshots, pullRequests, issues, records] = await Promise.all([
      gsocMode ? Promise.resolve([]) : listSnapshots({ range: filters.dateRange, studentIds }),
      gsocMode ? Promise.resolve([]) : listLifetimeActivitySnapshots(studentIds),
      listAllPullRequests({
        studentIds,
        repositoryId: filters.repositoryId,
        repositoryIds,
        range: filters.dateRange,
      }),
      listAllIssues({
        studentIds,
        repositoryId: filters.repositoryId,
        repositoryIds,
        range: filters.dateRange,
      }),
      gsocMode
        ? listContributionRecords({
            studentIds,
            repositoryId: filters.repositoryId,
            repositoryIds,
            range: filters.dateRange,
          })
        : Promise.resolve(null),
    ])
    return {
      cohorts,
      students,
      repositories: gsocMode ? (classification?.gsocRepositories ?? []) : repositories,
      scoped,
      snapshots,
      lifetimeSnapshots,
      pullRequests,
      issues,
      records,
      classification,
      gsocMode,
    }
  }, JSON.stringify({ filters, gsocMode }))

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Reports" description="Loading exportable contribution data." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Reports" description="Export contribution data as CSV." />
        <ErrorState message={state.error ?? "Unable to load report data."} onRetry={state.reload} />
      </div>
    )
  }

  const rows = state.data.gsocMode && state.data.records
    ? buildStudentActivityRowsFromRecords(state.data.scoped, state.data.records)
    : buildStudentActivityRows(
        state.data.scoped,
        state.data.snapshots,
        state.data.lifetimeSnapshots,
      )
  const selectedStudent =
    filters.studentId === "all"
      ? null
      : state.data.scoped.find((student) => student.id === filters.studentId) ?? null
  const selectedCohort =
    filters.cohortId === "all"
      ? null
      : state.data.cohorts.find((cohort) => cohort.id === filters.cohortId) ?? null

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={
          state.data.gsocMode
            ? "CSV exports use GSoC-classified activity and the currently selected date range, cohort, student, and repository filters."
            : "CSV exports use the currently selected date range, cohort, student, and repository filters."
        }
      />
      <DashboardFilters
        cohorts={state.data.cohorts}
        students={state.data.students}
        repositories={state.data.repositories}
        showType={false}
      />
      {state.data.gsocMode && state.data.classification ? (
        <GsocScopeNotice
          organizationCount={state.data.classification.organizations.length}
          registeredRepositoryCount={state.data.classification.registeredRepositoryCount}
          verifiedOwnerCount={state.data.classification.verifiedOwnerCount}
          repositoryCount={state.data.classification.gsocRepositories.length}
        />
      ) : null}

      {state.data.students.length === 0 ? (
        <EmptyState
          title="No students enrolled"
          description="Enroll students before exporting contribution reports."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Student contribution summaries</CardTitle>
              <CardDescription>One row per student in the current scope.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() => downloadCsv("student-contribution-summaries.csv", studentSummaryCsv(rows))}
              >
                Export CSV
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Individual student report</CardTitle>
              <CardDescription>
                {selectedStudent
                  ? `Daily snapshot rows for ${studentLabelWithUsername(selectedStudent)}.`
                  : "Select a student in the filters to export an individual report."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                disabled={!selectedStudent || state.data.gsocMode}
                onClick={() => {
                  if (!selectedStudent) {
                    return
                  }
                  downloadCsv(
                    `${selectedStudent.github_username}-report.csv`,
                    studentReportCsv(selectedStudent, state.data!.snapshots),
                  )
                }}
              >
                Export CSV
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Cohort summary</CardTitle>
              <CardDescription>
                {selectedCohort
                  ? `Totals for ${selectedCohort.name}.`
                  : "Select a cohort in the filters to export a cohort summary."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                disabled={!selectedCohort}
                onClick={() => {
                  if (!selectedCohort) {
                    return
                  }
                  downloadCsv(
                    `${selectedCohort.name}-summary.csv`,
                    cohortSummaryCsv(selectedCohort.name, rows),
                  )
                }}
              >
                Export CSV
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Pull request history</CardTitle>
              <CardDescription>Authored pull requests in the selected range. Merged PRs are classified separately.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() =>
                  downloadCsv(
                    "pull-request-history.csv",
                    pullRequestHistoryCsv(state.data!.pullRequests, state.data!.scoped),
                  )
                }
              >
                Export CSV
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Issue history</CardTitle>
              <CardDescription>Issues are exported separately from pull requests.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() =>
                  downloadCsv("issue-history.csv", issueHistoryCsv(state.data!.issues, state.data!.scoped))
                }
              >
                Export CSV
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contribution activity</CardTitle>
              <CardDescription>
                {state.data.gsocMode
                  ? "GSoC mode exports student summaries from classified contribution records. Daily snapshot rows stay available when GSoC mode is off."
                  : "Daily snapshot rows for the selected range and students."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                disabled={state.data.gsocMode}
                onClick={() =>
                  downloadCsv(
                    "contribution-activity.csv",
                    contributionActivityCsv(state.data!.snapshots, state.data!.scoped),
                  )
                }
              >
                Export CSV
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
