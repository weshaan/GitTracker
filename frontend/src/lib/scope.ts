import type { DailySnapshot, StudentWithRelations } from "@/types/database"
import type { DashboardFilters } from "@/types/filters"

export function scopedStudents(
  students: StudentWithRelations[],
  filters: Pick<DashboardFilters, "cohortId" | "studentId">,
): StudentWithRelations[] {
  return students.filter((student) => {
    if (filters.cohortId !== "all" && student.cohort_id !== filters.cohortId) {
      return false
    }
    if (filters.studentId !== "all" && student.id !== filters.studentId) {
      return false
    }
    return true
  })
}

export function snapshotsForStudents(
  snapshots: DailySnapshot[],
  studentIds: Set<string>,
): DailySnapshot[] {
  return snapshots.filter((snapshot) => studentIds.has(snapshot.student_id))
}
