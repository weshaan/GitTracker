import { addUtcDays, utcToday } from "@/lib/dates"
import type {
  MentorGoalPriority,
  MentorGoalStatus,
  MentorNoteType,
  MentorStudentGoal,
  MentorStudentNote,
} from "@/types/database"

export const NOTE_TYPE_OPTIONS: Array<{ value: MentorNoteType; label: string }> = [
  { value: "general", label: "General Observation" },
  { value: "meeting", label: "Meeting Notes" },
  { value: "progress", label: "Progress Update" },
  { value: "concern", label: "Concern" },
  { value: "achievement", label: "Achievement" },
]

export const GOAL_STATUS_OPTIONS: Array<{ value: MentorGoalStatus; label: string }> = [
  { value: "pending", label: "Pending" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
]

export const GOAL_PRIORITY_OPTIONS: Array<{ value: MentorGoalPriority; label: string }> = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
]

export type NoteTypeFilter = "all" | MentorNoteType
export type GoalStatusFilter = "all" | MentorGoalStatus

export type MentoringSummary = {
  totalGoals: number
  completedGoals: number
  pendingGoals: number
  overdueGoals: number
  reviewedPullRequests: number
  totalNotes: number
  lastMentoringUpdate: string | null
}

export function noteTypeLabel(noteType: MentorNoteType): string {
  return NOTE_TYPE_OPTIONS.find((option) => option.value === noteType)?.label ?? noteType
}

export function goalStatusLabel(status: MentorGoalStatus): string {
  return GOAL_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status
}

export function goalPriorityLabel(priority: MentorGoalPriority): string {
  return GOAL_PRIORITY_OPTIONS.find((option) => option.value === priority)?.label ?? priority
}

export function sortNotesNewestFirst(notes: MentorStudentNote[]): MentorStudentNote[] {
  return [...notes].sort((left, right) => right.created_at.localeCompare(left.created_at))
}

export function filterNotesByType(notes: MentorStudentNote[], filter: NoteTypeFilter): MentorStudentNote[] {
  if (filter === "all") {
    return notes
  }
  return notes.filter((note) => note.note_type === filter)
}

export function filterGoalsByStatus(goals: MentorStudentGoal[], filter: GoalStatusFilter): MentorStudentGoal[] {
  if (filter === "all") {
    return goals
  }
  return goals.filter((goal) => goal.status === filter)
}

export function isGoalOpen(goal: Pick<MentorStudentGoal, "status">): boolean {
  return goal.status === "pending" || goal.status === "in_progress"
}

export function isGoalOverdue(
  goal: Pick<MentorStudentGoal, "status" | "due_date">,
  today = utcToday(),
): boolean {
  return Boolean(goal.due_date && isGoalOpen(goal) && goal.due_date < today)
}

export function isGoalApproachingDeadline(
  goal: Pick<MentorStudentGoal, "status" | "due_date">,
  today = utcToday(),
  withinDays = 7,
): boolean {
  if (!goal.due_date || !isGoalOpen(goal) || isGoalOverdue(goal, today)) {
    return false
  }
  return goal.due_date <= addUtcDays(today, withinDays)
}

export function latestNoteTimestamp(notes: Array<Pick<MentorStudentNote, "created_at" | "updated_at">>): string | null {
  let latest: string | null = null
  for (const note of notes) {
    const stamp = note.updated_at || note.created_at
    if (!latest || stamp > latest) {
      latest = stamp
    }
  }
  return latest
}

export function mentoringSummary(
  notes: MentorStudentNote[],
  goals: MentorStudentGoal[],
  today = utcToday(),
): MentoringSummary {
  return {
    totalGoals: goals.length,
    completedGoals: goals.filter((goal) => goal.status === "completed").length,
    pendingGoals: goals.filter((goal) => goal.status === "pending").length,
    overdueGoals: goals.filter((goal) => isGoalOverdue(goal, today)).length,
    reviewedPullRequests: 0,
    totalNotes: notes.length,
    lastMentoringUpdate: latestNoteTimestamp(notes),
  }
}

export function needsMentoringCheckIn(
  lastNoteAt: string | null,
  now = new Date(),
  thresholdDays = 7,
): boolean {
  if (!lastNoteAt) {
    return true
  }
  const elapsedMs = now.getTime() - Date.parse(lastNoteAt)
  return Number.isNaN(elapsedMs) || elapsedMs >= thresholdDays * 86_400_000
}

export function latestRecordTimestamp(
  notes: Array<Pick<MentorStudentNote, "updated_at" | "created_at">>,
  goals: Array<Pick<MentorStudentGoal, "updated_at" | "created_at">>,
): string | null {
  let latest: string | null = null
  for (const row of [...notes, ...goals]) {
    const stamp = row.updated_at || row.created_at
    if (!latest || stamp > latest) {
      latest = stamp
    }
  }
  return latest
}
