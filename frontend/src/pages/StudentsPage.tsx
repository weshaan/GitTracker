import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import { ActiveBadge, StatusBadge } from "@/components/dashboard/StatusBadge"
import { FilterSelect } from "@/components/filters/FilterSelect"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { CsvImportDialog } from "@/components/students/CsvImportDialog"
import { StudentFormDialog, type StudentFormValues } from "@/components/students/StudentFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { GsocScopeNotice } from "@/components/gsoc/GsocScopeNotice"
import { useFilters } from "@/hooks/filter-context"
import { useGsocMode } from "@/hooks/gsoc-mode-context"
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate } from "@/lib/dates"
import { buildStudentActivityRowsFromRecords } from "@/lib/gsoc-metrics"
import { paginate } from "@/lib/pagination"
import {
  buildStudentActivityRows,
  filterStudentRows,
  metricDisplay,
  sortStudentRows,
  studentDisplayName,
  type StudentSortKey,
} from "@/lib/students"
import { listCohorts } from "@/services/cohorts"
import { listContributionRecords } from "@/services/contributions"
import { loadGsocClassification, scopedRepositoryIds } from "@/services/gsoc-scope"
import { listLifetimeActivitySnapshots, listSnapshots } from "@/services/snapshots"
import { listRepositories } from "@/services/repositories"
import { enrollStudent, importStudents, listStudents, updateStudent } from "@/services/students"
import type { StudentWithRelations } from "@/types/database"
import type { CsvPreviewRow } from "@/lib/enrollment"

const PAGE_SIZE = 10

type StudentsPageProps = {
  readOnly?: boolean
  title?: string
  description?: string
  profileBasePath?: string
  gsocOrganizationsPath?: string
}

export function StudentsPage({
  readOnly = false,
  title = "Students",
  description,
  profileBasePath = "/students",
  gsocOrganizationsPath = "/gsoc-organizations",
}: StudentsPageProps) {
  const navigate = useNavigate()
  const { filters } = useFilters()
  const { gsocMode } = useGsocMode()
  const [search, setSearch] = useState("")
  const [cohortId, setCohortId] = useState("all")
  const [organization, setOrganization] = useState("all")
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("all")
  const [activityFilter, setActivityFilter] = useState<"all" | "unsynced" | "sync_failed" | "none" | "low" | "moderate" | "high">("all")
  const [sortKey, setSortKey] = useState<StudentSortKey>("name")
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<"create" | "edit">("create")
  const [editing, setEditing] = useState<StudentWithRelations | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{
    succeeded: string[]
    failed: Array<{ username: string; error: string }>
  } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const state = useAsync(async () => {
    const [cohorts, students, repositories] = await Promise.all([
      listCohorts(),
      listStudents(),
      listRepositories(),
    ])
    const studentIds = students.map((student) => student.id)
    const organizationRepositoryIds =
      organization === "all"
        ? undefined
        : repositories.filter((repository) => repository.owner === organization).map((repository) => repository.id)
    if (gsocMode || organization !== "all") {
      const classification = gsocMode ? await loadGsocClassification() : null
      const records = await listContributionRecords({
        studentIds,
        repositoryIds: gsocMode
          ? scopedRepositoryIds(true, classification, "all")
          : organizationRepositoryIds,
        range: filters.dateRange,
      })
      return {
        cohorts,
        students,
        repositories,
        snapshots: [],
        lifetimeSnapshots: [],
        records,
        classification,
        gsocMode,
      }
    }
    const [snapshots, lifetimeSnapshots] = await Promise.all([
      listSnapshots({ range: filters.dateRange, studentIds }),
      listLifetimeActivitySnapshots(studentIds),
    ])
    return {
      cohorts,
      students,
      repositories,
      snapshots,
      lifetimeSnapshots,
      records: null,
      classification: null,
      gsocMode: false,
    }
  }, `${gsocMode}-${readOnly}-${organization}-${filters.dateRange.preset}-${filters.dateRange.start ?? ""}-${filters.dateRange.end ?? ""}`)

  const rows = useMemo(() => {
    if (!state.data) {
      return []
    }
    const built = state.data.records
      ? buildStudentActivityRowsFromRecords(state.data.students, state.data.records)
      : buildStudentActivityRows(state.data.students, state.data.snapshots, state.data.lifetimeSnapshots)
    return sortStudentRows(
      filterStudentRows(
        built,
        {
          search,
          cohortId,
          active: activeFilter,
          activity: activityFilter,
        },
      ),
      sortKey,
      "asc",
    )
  }, [state.data, search, cohortId, activeFilter, activityFilter, sortKey])

  async function handleSave(values: StudentFormValues) {
    if (!state.data) {
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const usernames = state.data.students.map((student) => student.github_username)
      if (formMode === "create") {
        await enrollStudent(
          {
            fullName: values.fullName,
            githubUsername: values.githubUsername,
            cohortId: values.cohortId,
            enrolledAt: values.enrolledAt,
          },
          usernames,
        )
      } else if (editing) {
        await updateStudent(
          editing.id,
          values,
          editing.github_username,
          usernames,
        )
      }
      setNotice(formMode === "create" ? "Student enrolled." : "Student details updated.")
      setFormOpen(false)
      state.reload()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save the student.")
    } finally {
      setSaving(false)
    }
  }

  async function handleImport(previewRows: CsvPreviewRow[]) {
    if (!state.data) {
      return
    }
    setImporting(true)
    try {
      const cohortByName = new Map(
        state.data.cohorts.map((cohort) => [cohort.name.toLowerCase(), cohort.id]),
      )
      const validRows = previewRows.filter((row) => row.valid)
      const invalidFailures = previewRows
        .filter((row) => !row.valid)
        .map((row) => ({
          username: row.githubUsername || `line ${row.line}`,
          error: row.errors.join(" "),
        }))
      const result = await importStudents(
        validRows.map((row) => ({
          fullName: row.fullName,
          githubUsername: row.githubUsername,
          cohortId: cohortByName.get(row.cohortName.toLowerCase()) ?? "",
          enrolledAt: row.enrolledAt,
        })),
      )
      setImportResult({
        succeeded: result.succeeded,
        failed: [...invalidFailures, ...result.failed],
      })
      setNotice(`Imported ${result.succeeded.length} student${result.succeeded.length === 1 ? "" : "s"}.`)
      state.reload()
    } finally {
      setImporting(false)
    }
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title={title} description="Loading enrolled students." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={title}
          description={description ?? "Manage enrolled students and GitHub identities."}
        />
        <ErrorState message={state.error ?? "Unable to load students."} onRetry={state.reload} />
      </div>
    )
  }

  const paged = paginate(rows, page, PAGE_SIZE)
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={
          description ??
          (state.data.gsocMode
            ? "Enroll, edit, and review students. Contribution summaries show GSoC-classified activity in the current dashboard date range."
            : "Enroll, edit, and review students. Contribution summaries use the current dashboard date range.")
        }
        actions={
          readOnly ? undefined : (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setImportResult(null)
                  setImportOpen(true)
                }}
              >
                Import CSV
              </Button>
              <Button
                onClick={() => {
                  setFormMode("create")
                  setEditing(null)
                  setFormError(null)
                  setFormOpen(true)
                }}
              >
                Add student
              </Button>
            </>
          )
        }
      />

      {notice ? (
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {state.data.gsocMode && state.data.classification ? (
        <GsocScopeNotice
          organizationCount={state.data.classification.organizations.length}
          registeredRepositoryCount={state.data.classification.registeredRepositoryCount}
          verifiedOwnerCount={state.data.classification.verifiedOwnerCount}
          repositoryCount={state.data.classification.gsocRepositories.length}
          organizationsPath={gsocOrganizationsPath}
          actionLabel={readOnly ? "View GSoC organisations" : "Manage GSoC organisations"}
        />
      ) : null}

      {state.data.cohorts.length === 0 ? (
        <EmptyState
          title="No cohort selected"
          description="Create a cohort before students can be enrolled."
          actionLabel={readOnly ? undefined : "Manage cohorts"}
          onAction={readOnly ? undefined : () => navigate("/cohorts")}
        />
      ) : null}

      <div className="flex flex-wrap gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-muted-foreground">
          Search
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Student name or GitHub username"
          />
        </label>
        <FilterSelect
          label="Cohort"
          value={cohortId}
          onChange={(value) => {
            setCohortId(value)
            setPage(1)
          }}
          options={[
            { value: "all", label: "All cohorts" },
            ...state.data.cohorts.map((cohort) => ({ value: cohort.id, label: cohort.name })),
          ]}
        />
        <FilterSelect
          label="Organization"
          value={organization}
          onChange={(value) => {
            setOrganization(value)
            setPage(1)
          }}
          options={[
            { value: "all", label: "All organizations" },
            ...[...new Set(state.data.repositories.map((repository) => repository.owner))]
              .sort((left, right) => left.localeCompare(right))
              .map((owner) => ({ value: owner, label: owner })),
          ]}
        />
        <FilterSelect
          label="Status"
          value={activeFilter}
          onChange={(value) => {
            setActiveFilter(value as typeof activeFilter)
            setPage(1)
          }}
          options={[
            { value: "all", label: "All" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
        <FilterSelect
          label="Activity level"
          value={activityFilter}
          onChange={(value) => {
            setActivityFilter(value as typeof activityFilter)
            setPage(1)
          }}
          options={[
            { value: "all", label: "All levels" },
            { value: "unsynced", label: "Not synchronized" },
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
            { value: "enrolled", label: "Enrollment date" },
            { value: "prs", label: "Pull requests" },
            { value: "commits", label: "Commits" },
          ]}
        />
      </div>

      {state.data.students.length === 0 ? (
        <EmptyState
          title="No students enrolled"
          description={
            readOnly
              ? "No students are enrolled in the cohort yet."
              : "Add a student by name and GitHub username, or import a CSV file."
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState title="No matching students" description="Adjust search or filters." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>GitHub username</TableHead>
                <TableHead>Cohort</TableHead>
                <TableHead>Enrolled</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>PRs</TableHead>
                <TableHead>Commits</TableHead>
                <TableHead>Activity</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((row) => (
                <TableRow key={row.student.id}>
                  <TableCell>
                    <button
                      type="button"
                      className="flex items-center gap-2 text-left"
                      onClick={() => navigate(`${profileBasePath}/${row.student.id}`)}
                    >
                      {row.student.avatar_url ? (
                        <img
                          src={row.student.avatar_url}
                          alt=""
                          className="size-7 rounded-full"
                        />
                      ) : (
                        <span className="flex size-7 items-center justify-center rounded-full bg-muted text-xs">
                          {row.student.github_username.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      {studentDisplayName(row.student)}
                    </button>
                  </TableCell>
                  <TableCell>{row.student.github_username}</TableCell>
                  <TableCell>{row.student.cohorts?.name ?? "—"}</TableCell>
                  <TableCell>{formatUtcDate(row.student.enrolled_at)}</TableCell>
                  <TableCell>
                    <ActiveBadge active={row.student.is_active} />
                  </TableCell>
                  <TableCell>{metricDisplay(row.synced, row.totals.prsCreated)}</TableCell>
                  <TableCell>{metricDisplay(row.synced, row.totals.commits)}</TableCell>
                  <TableCell>
                    <StatusBadge status={row.status} />
                  </TableCell>
                  <TableCell>
                    {readOnly ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`${profileBasePath}/${row.student.id}`)}
                      >
                        Open profile
                      </Button>
                    ) : (
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setFormMode("edit")
                            setEditing(row.student)
                            setFormError(null)
                            setFormOpen(true)
                          }}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PaginationBar page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />
        </>
      )}

      {readOnly ? null : (
      <>
      <StudentFormDialog
        open={formOpen}
        mode={formMode}
        cohorts={state.data.cohorts}
        student={editing}
        submitting={saving}
        error={formError}
        onOpenChange={setFormOpen}
        onSubmit={handleSave}
      />
      <CsvImportDialog
        open={importOpen}
        cohorts={state.data.cohorts}
        existingUsernames={state.data.students.map((student) => student.github_username)}
        importing={importing}
        result={importResult}
        onOpenChange={setImportOpen}
        onImport={handleImport}
      />
      </>
      )}
    </div>
  )
}
