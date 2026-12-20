import { useMemo, useState, type ReactNode } from "react"

import { FilterContext } from "@/hooks/filter-context"
import type { ActivityType } from "@/lib/activity"
import { rangeFromPreset, type DatePreset } from "@/lib/dates"
import type { DashboardFilters } from "@/types/filters"

export function FilterProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<DashboardFilters>({
    dateRange: rangeFromPreset("30d"),
    cohortId: "all",
    studentId: "all",
    contributionType: "all",
    repositoryId: "all",
  })

  const value = useMemo(
    () => ({
      filters,
      setPreset: (preset: DatePreset) => {
        setFilters((current) => ({
          ...current,
          dateRange:
            preset === "custom"
              ? { ...current.dateRange, preset: "custom" }
              : rangeFromPreset(preset),
        }))
      },
      setCustomRange: (start: string, end: string) => {
        setFilters((current) => ({
          ...current,
          dateRange: rangeFromPreset("custom", start, end),
        }))
      },
      setCohortId: (cohortId: string) => {
        setFilters((current) => ({ ...current, cohortId, studentId: "all" }))
      },
      setStudentId: (studentId: string) => {
        setFilters((current) => ({ ...current, studentId }))
      },
      setContributionType: (contributionType: ActivityType | "all") => {
        setFilters((current) => ({ ...current, contributionType }))
      },
      setRepositoryId: (repositoryId: string) => {
        setFilters((current) => ({ ...current, repositoryId }))
      },
    }),
    [filters],
  )

  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>
}
