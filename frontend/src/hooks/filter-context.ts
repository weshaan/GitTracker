import { createContext, useContext } from "react"

import type { DatePreset } from "@/lib/dates"
import type { ActivityType } from "@/lib/activity"
import type { DashboardFilters } from "@/types/filters"

export type FilterContextValue = {
  filters: DashboardFilters
  setPreset: (preset: DatePreset) => void
  setCustomRange: (start: string, end: string) => void
  setCohortId: (cohortId: string) => void
  setStudentId: (studentId: string) => void
  setContributionType: (type: ActivityType | "all") => void
  setRepositoryId: (repositoryId: string) => void
}

export const FilterContext = createContext<FilterContextValue | null>(null)

export function useFilters(): FilterContextValue {
  const context = useContext(FilterContext)
  if (!context) {
    throw new Error("useFilters must be used within a FilterProvider.")
  }
  return context
}
