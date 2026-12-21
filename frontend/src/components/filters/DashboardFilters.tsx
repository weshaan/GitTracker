import { FilterSelect } from "@/components/filters/FilterSelect"
import { Input } from "@/components/ui/input"
import { useFilters } from "@/hooks/filter-context"
import type { DatePreset } from "@/lib/dates"
import { studentLabelWithUsername } from "@/lib/students"
import type { Cohort, Repository, StudentWithRelations } from "@/types/database"

type DashboardFiltersProps = {
  cohorts: Cohort[]
  students: StudentWithRelations[]
  repositories: Repository[]
  showStudent?: boolean
  showType?: boolean
  showRepository?: boolean
}

export function DashboardFilters({
  cohorts,
  students,
  repositories,
  showStudent = true,
  showType = true,
  showRepository = true,
}: DashboardFiltersProps) {
  const {
    filters,
    setPreset,
    setCustomRange,
    setCohortId,
    setStudentId,
    setContributionType,
    setRepositoryId,
  } = useFilters()

  const visibleStudents =
    filters.cohortId === "all"
      ? students
      : students.filter((student) => student.cohort_id === filters.cohortId)

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <div className="flex flex-wrap gap-3">
        <FilterSelect
          label="Date range"
          value={filters.dateRange.preset}
          onChange={(value) => setPreset(value as DatePreset)}
          options={[
            { value: "7d", label: "Last 7 days" },
            { value: "30d", label: "Last 30 days" },
            { value: "90d", label: "Last 90 days" },
            { value: "all", label: "All time" },
            { value: "custom", label: "Custom range" },
          ]}
        />
        {filters.dateRange.preset === "custom" ? (
          <>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Start
              <Input
                type="date"
                value={filters.dateRange.start ?? ""}
                onChange={(event) =>
                  setCustomRange(event.target.value, filters.dateRange.end ?? event.target.value)
                }
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              End
              <Input
                type="date"
                value={filters.dateRange.end ?? ""}
                onChange={(event) =>
                  setCustomRange(filters.dateRange.start ?? event.target.value, event.target.value)
                }
              />
            </label>
          </>
        ) : null}
        <FilterSelect
          label="Cohort"
          value={filters.cohortId}
          onChange={setCohortId}
          options={[
            { value: "all", label: "All cohorts" },
            ...cohorts.map((cohort) => ({ value: cohort.id, label: cohort.name })),
          ]}
        />
        {showStudent ? (
          <FilterSelect
            label="Student"
            value={filters.studentId}
            onChange={setStudentId}
            options={[
              { value: "all", label: "All students" },
              ...visibleStudents.map((student) => ({
                value: student.id,
                label: studentLabelWithUsername(student),
              })),
            ]}
          />
        ) : null}
        {showType ? (
          <FilterSelect
            label="Contribution type"
            value={filters.contributionType}
            onChange={(value) =>
              setContributionType(value as typeof filters.contributionType)
            }
            options={[
              { value: "all", label: "All types" },
              { value: "pull_request", label: "Pull requests" },
              { value: "issue", label: "Issues" },
              { value: "commit", label: "Commits" },
              { value: "review", label: "Reviews" },
            ]}
          />
        ) : null}
        {showRepository ? (
          <FilterSelect
            label="Repository"
            value={filters.repositoryId}
            onChange={setRepositoryId}
            options={[
              { value: "all", label: "All repositories" },
              ...repositories.map((repository) => ({
                value: repository.id,
                label: repository.full_name,
              })),
            ]}
          />
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Dates use UTC calendar days, matching GitHub snapshot storage.
        {filters.dateRange.start && filters.dateRange.end
          ? ` Current range: ${filters.dateRange.start} to ${filters.dateRange.end}.`
          : " Current range: all synchronized history."}
      </p>
    </div>
  )
}
