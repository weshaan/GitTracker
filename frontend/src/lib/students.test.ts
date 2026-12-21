import { describe, expect, it } from "vitest"

import {
  buildStudentActivityRows,
  filterStudentRows,
  sortStudentRows,
} from "@/lib/students"
import type { DailySnapshot, StudentWithRelations } from "@/types/database"

function student(
  overrides: Partial<StudentWithRelations> & Pick<StudentWithRelations, "id" | "github_username" | "cohort_id">,
): StudentWithRelations {
  return {
    github_user_id: 1,
    full_name: overrides.full_name ?? overrides.github_username,
    github_name: overrides.github_username,
    avatar_url: null,
    profile_url: null,
    is_active: true,
    enrolled_at: "2026-01-01T00:00:00.000Z",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    cohorts: { id: overrides.cohort_id, name: "Alpha", is_active: true },
    student_sync_states: {
      student_id: overrides.id,
      last_synced_at: "2026-12-20T00:00:00.000Z",
      last_successful_sync_at: "2026-12-20T00:00:00.000Z",
      status: "success",
      error_message: null,
      retry_count: 0,
    },
    ...overrides,
  }
}

const snapshots: DailySnapshot[] = [
  {
    id: "1",
    student_id: "a",
    date: "2026-12-18",
    prs_created: 4,
    prs_merged: 2,
    prs_closed: 0,
    issues_created: 1,
    issues_closed: 0,
    commits: 8,
    reviews_given: 1,
    reviews_received: 0,
    total_activity: 16,
  },
  {
    id: "2",
    student_id: "b",
    date: "2026-12-19",
    prs_created: 1,
    prs_merged: 0,
    prs_closed: 0,
    issues_created: 0,
    issues_closed: 0,
    commits: 1,
    reviews_given: 0,
    reviews_received: 0,
    total_activity: 2,
  },
]

describe("student search, cohort filtering, and sorting", () => {
  const rows = buildStudentActivityRows(
    [
      student({
        id: "a",
        github_username: "octocat",
        full_name: "Ada Lovelace",
        github_name: "The Octocat",
        cohort_id: "c1",
      }),
      student({
        id: "b",
        github_username: "hubot",
        full_name: "Grace Hopper",
        github_name: "Hubot",
        cohort_id: "c2",
        is_active: false,
      }),
    ],
    snapshots,
    snapshots,
  )

  it("searches by student name or username", () => {
    expect(
      filterStudentRows(rows, {
        search: "ada",
        cohortId: "all",
        active: "all",
        activity: "all",
      }).map((row) => row.student.github_username),
    ).toEqual(["octocat"])
    expect(
      filterStudentRows(rows, {
        search: "octo",
        cohortId: "all",
        active: "all",
        activity: "all",
      }).map((row) => row.student.github_username),
    ).toEqual(["octocat"])
  })

  it("filters by cohort and active status", () => {
    expect(
      filterStudentRows(rows, {
        search: "",
        cohortId: "c2",
        active: "inactive",
        activity: "all",
      }).map((row) => row.student.id),
    ).toEqual(["b"])
  })

  it("sorts by contribution metrics", () => {
    expect(sortStudentRows(rows, "prs", "desc").map((row) => row.student.id)).toEqual(["a", "b"])
    expect(sortStudentRows(rows, "commits", "asc").map((row) => row.student.id)).toEqual(["b", "a"])
  })
})
