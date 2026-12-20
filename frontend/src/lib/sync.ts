import type { StudentSyncState, StudentWithRelations, SyncRun } from "@/types/database"
import { unwrapSyncState } from "@/lib/students"

export const SYNC_WORKFLOW_URL =
  "https://github.com/weshaan/GitTracker/actions/workflows/daily-sync.yml"

export function formatSyncDuration(
  startedAt: string | null | undefined,
  completedAt: string | null | undefined,
): string {
  if (!startedAt || !completedAt) {
    return "—"
  }
  const durationMs = Date.parse(completedAt) - Date.parse(startedAt)
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return "—"
  }
  const totalSeconds = Math.round(durationMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes === 0) {
    return `${seconds}s`
  }
  return `${minutes}m ${seconds}s`
}

export function lastSuccessfulRun(runs: SyncRun[]): SyncRun | null {
  return runs.find((run) => run.status === "success" || run.status === "completed") ?? null
}

export function failedStudentSyncs(students: StudentWithRelations[]): Array<{
  student: StudentWithRelations
  state: StudentSyncState
}> {
  return students.flatMap((student) => {
    const state = unwrapSyncState(student.student_sync_states)
    if (!state || state.status !== "failed") {
      return []
    }
    return [{ student, state }]
  })
}

export function syncErrorEntries(errorSummary: unknown): Array<{ username: string; message: string }> {
  if (!errorSummary || typeof errorSummary !== "object") {
    return []
  }
  const errors = (errorSummary as { errors?: unknown }).errors
  if (!errors || typeof errors !== "object") {
    return []
  }
  return Object.entries(errors as Record<string, unknown>).map(([username, message]) => ({
    username,
    message: String(message),
  }))
}

export function workflowDispatchCommand(options: {
  mode: "incremental" | "backfill"
  startDate?: string
  username?: string
  failedOnly?: boolean
}): string {
  const parts = [
    "gh workflow run daily-sync.yml",
    `-f mode=${options.mode}`,
  ]
  if (options.startDate) {
    parts.push(`-f start_date=${options.startDate}`)
  }
  if (options.username) {
    parts.push(`-f username=${options.username}`)
  }
  if (options.failedOnly) {
    parts.push("-f failed_only=true")
  }
  return parts.join(" ")
}
