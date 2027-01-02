import { GOAL_MARKS, NOTE_MARKS, goalVisualKind } from "@/lib/mentoring-record-icon-data"
import { cn } from "@/lib/utils"
import type { MentorNoteType, MentorStudentGoal } from "@/types/database"

export function NoteRecordTitleMark({
  noteType,
  className,
}: {
  noteType: MentorNoteType
  className?: string
}) {
  const { Icon, iconClassName } = NOTE_MARKS[noteType]
  return <Icon className={cn("mt-0.5 size-4 shrink-0", iconClassName, className)} aria-hidden />
}

export function GoalRecordTitleMark({
  goal,
  className,
}: {
  goal: Pick<MentorStudentGoal, "status" | "priority" | "due_date">
  className?: string
}) {
  const kind = goalVisualKind(goal)
  const { Icon, iconClassName } = GOAL_MARKS[kind]
  return <Icon className={cn("mt-0.5 size-4 shrink-0", iconClassName, className)} aria-hidden />
}
