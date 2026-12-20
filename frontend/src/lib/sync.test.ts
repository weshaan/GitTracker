import { describe, expect, it } from "vitest"

import {
  failedStudentSyncs,
  formatSyncDuration,
  lastSuccessfulRun,
  syncErrorEntries,
  workflowDispatchCommand,
} from "@/lib/sync"
import type { StudentWithRelations, SyncRun } from "@/types/database"

function run(overrides: Partial<SyncRun>): SyncRun {
  return {
    id: "run-1",
    started_at: "2026-12-20T02:00:00.000Z",
    completed_at: "2026-12-20T02:04:12.000Z",
    status: "success",
    total_students: 2,
    successful_students: 2,
    failed_students: 0,
    error_summary: null,
    ...overrides,
  }
}

describe("sync helpers", () => {
  it("formats the last sync duration", () => {
    expect(formatSyncDuration("2026-12-20T02:00:00.000Z", "2026-12-20T02:04:12.000Z")).toBe("4m 12s")
  })

  it("selects the last successful run from history", () => {
    const runs = [
      run({ id: "latest", status: "partial_failure", successful_students: 1, failed_students: 1 }),
      run({ id: "ok", status: "success" }),
    ]
    expect(lastSuccessfulRun(runs)?.id).toBe("ok")
  })

  it("lists failed student synchronization details", () => {
    const students = [
      {
        id: "s1",
        github_username: "ghost",
        student_sync_states: {
          student_id: "s1",
          last_synced_at: "2026-12-20T02:00:00.000Z",
          last_successful_sync_at: null,
          status: "failed",
          error_message: "GitHub account not found",
          retry_count: 2,
        },
      },
      {
        id: "s2",
        github_username: "octocat",
        student_sync_states: {
          student_id: "s2",
          last_synced_at: "2026-12-20T02:00:00.000Z",
          last_successful_sync_at: "2026-12-20T02:00:00.000Z",
          status: "success",
          error_message: null,
          retry_count: 0,
        },
      },
    ] as StudentWithRelations[]

    expect(failedStudentSyncs(students)).toHaveLength(1)
    expect(failedStudentSyncs(students)[0]?.state.error_message).toBe("GitHub account not found")
  })

  it("reads per-student errors from a sync run summary", () => {
    expect(
      syncErrorEntries({
        errors: { ghost: "GitHub account not found" },
      }),
    ).toEqual([{ username: "ghost", message: "GitHub account not found" }])
  })

  it("builds a workflow dispatch command without embedding secrets", () => {
    const command = workflowDispatchCommand({
      mode: "backfill",
      startDate: "2026-01-01",
      failedOnly: true,
    })
    expect(command).toContain("gh workflow run daily-sync.yml")
    expect(command).toContain("-f mode=backfill")
    expect(command).toContain("-f failed_only=true")
    expect(command).not.toContain("GITHUB_TOKEN")
    expect(command).not.toContain("SERVICE_ROLE")
  })
})
