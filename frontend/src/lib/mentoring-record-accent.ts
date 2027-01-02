import { isGoalOverdue } from "@/lib/mentor-mentoring"
import { goalVisualKind } from "@/lib/mentoring-record-icon-data"
import type { MentorGoalPriority, MentorNoteType, MentorStudentGoal } from "@/types/database"

export type MentoringRecordControlAccent = {
  iconClassName: string
  buttonClassName: string
  buttonActiveClassName: string
  highlightClassName: string
}

const MUTED_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-muted-foreground",
  buttonClassName:
    "border-border text-muted-foreground hover:bg-muted hover:text-foreground dark:border-input",
  buttonActiveClassName: "border-foreground/40 bg-foreground text-background hover:bg-foreground/90",
  highlightClassName: "border-muted-foreground",
}

const SKY_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-sky-600 dark:text-sky-400",
  buttonClassName:
    "border-sky-500/50 text-sky-600 hover:bg-sky-500/10 hover:text-sky-700 dark:border-sky-400/50 dark:text-sky-400 dark:hover:bg-sky-500/15 dark:hover:text-sky-300",
  buttonActiveClassName:
    "border-sky-600 bg-sky-600 text-white hover:bg-sky-600/90 dark:border-sky-500 dark:bg-sky-500 dark:hover:bg-sky-500/90",
  highlightClassName: "border-sky-500 dark:border-sky-400",
}

const BLUE_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-blue-600 dark:text-blue-400",
  buttonClassName:
    "border-blue-500/50 text-blue-600 hover:bg-blue-500/10 hover:text-blue-700 dark:border-blue-400/50 dark:text-blue-400 dark:hover:bg-blue-500/15 dark:hover:text-blue-300",
  buttonActiveClassName:
    "border-blue-600 bg-blue-600 text-white hover:bg-blue-600/90 dark:border-blue-500 dark:bg-blue-500 dark:hover:bg-blue-500/90",
  highlightClassName: "border-blue-500 dark:border-blue-400",
}

const DESTRUCTIVE_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-destructive",
  buttonClassName:
    "border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive dark:border-destructive/50",
  buttonActiveClassName:
    "border-destructive bg-destructive text-white hover:bg-destructive/90 dark:text-white",
  highlightClassName: "border-destructive",
}

const EMERALD_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-emerald-600 dark:text-emerald-400",
  buttonClassName:
    "border-emerald-500/50 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-emerald-400/50 dark:text-emerald-400 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300",
  buttonActiveClassName:
    "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-600/90 dark:border-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-500/90",
  highlightClassName: "border-emerald-500 dark:border-emerald-400",
}

const AMBER_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-amber-600 dark:text-amber-400",
  buttonClassName:
    "border-amber-500/50 text-amber-600 hover:bg-amber-500/10 hover:text-amber-700 dark:border-amber-400/50 dark:text-amber-400 dark:hover:bg-amber-500/15 dark:hover:text-amber-300",
  buttonActiveClassName:
    "border-amber-600 bg-amber-600 text-white hover:bg-amber-600/90 dark:border-amber-500 dark:bg-amber-500 dark:hover:bg-amber-500/90",
  highlightClassName: "border-amber-500 dark:border-amber-400",
}

const ORANGE_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-orange-600 dark:text-orange-400",
  buttonClassName:
    "border-orange-500/50 text-orange-600 hover:bg-orange-500/10 hover:text-orange-700 dark:border-orange-400/50 dark:text-orange-400 dark:hover:bg-orange-500/15 dark:hover:text-orange-300",
  buttonActiveClassName:
    "border-orange-600 bg-orange-600 text-white hover:bg-orange-600/90 dark:border-orange-500 dark:bg-orange-500 dark:hover:bg-orange-500/90",
  highlightClassName: "border-orange-500 dark:border-orange-400",
}

const VIOLET_CONTROL: MentoringRecordControlAccent = {
  iconClassName: "text-violet-600 dark:text-violet-300",
  buttonClassName:
    "border-violet-500/50 text-violet-600 hover:bg-violet-500/10 hover:text-violet-700 dark:border-violet-400/50 dark:text-violet-300 dark:hover:bg-violet-500/15 dark:hover:text-violet-200",
  buttonActiveClassName:
    "border-violet-600 bg-violet-600 text-white hover:bg-violet-600/90 dark:border-violet-500 dark:bg-violet-500 dark:hover:bg-violet-500/90",
  highlightClassName: "border-violet-500 dark:border-violet-400",
}

const NOTE_CONTROL: Record<MentorNoteType, MentoringRecordControlAccent> = {
  general: MUTED_CONTROL,
  meeting: SKY_CONTROL,
  progress: BLUE_CONTROL,
  concern: DESTRUCTIVE_CONTROL,
  achievement: EMERALD_CONTROL,
}

const GOAL_PRIORITY_CONTROL: Record<MentorGoalPriority, MentoringRecordControlAccent> = {
  low: MUTED_CONTROL,
  medium: AMBER_CONTROL,
  high: ORANGE_CONTROL,
}

const NOTE_HEADER_CLASS: Record<MentorNoteType, string> = {
  general: "bg-muted/70",
  meeting: "bg-sky-500/12 dark:bg-sky-950/45",
  progress: "bg-blue-500/10 dark:bg-blue-950/40",
  concern: "bg-destructive/10 dark:bg-destructive/20",
  achievement: "bg-emerald-500/12 dark:bg-emerald-950/40",
}

const GOAL_PRIORITY_HEADER_CLASS: Record<MentorGoalPriority, string> = {
  low: "bg-muted/70",
  medium: "bg-amber-500/12 dark:bg-amber-950/40",
  high: "bg-orange-500/14 dark:bg-orange-950/40",
}

export function noteRecordHeaderClass(noteType: MentorNoteType): string {
  return NOTE_HEADER_CLASS[noteType]
}

export function noteRecordControlAccent(noteType: MentorNoteType): MentoringRecordControlAccent {
  return NOTE_CONTROL[noteType]
}

export function goalRecordHeaderClass(goal: Pick<MentorStudentGoal, "status" | "priority" | "due_date">): string {
  if (goal.status === "completed") {
    return "bg-emerald-500/12 dark:bg-emerald-950/40"
  }
  if (goal.status === "cancelled") {
    return "bg-muted/60"
  }
  if (isGoalOverdue(goal)) {
    return "bg-destructive/10 dark:bg-destructive/20"
  }
  return GOAL_PRIORITY_HEADER_CLASS[goal.priority]
}

export function goalRecordControlAccent(
  goal: Pick<MentorStudentGoal, "status" | "priority" | "due_date">,
): MentoringRecordControlAccent {
  const kind = goalVisualKind(goal)
  if (kind === "completed") {
    return EMERALD_CONTROL
  }
  if (kind === "cancelled" || kind === "low") {
    return MUTED_CONTROL
  }
  if (kind === "overdue") {
    return DESTRUCTIVE_CONTROL
  }
  return GOAL_PRIORITY_CONTROL[kind]
}

/** Shared “administrator review” look — violet band + diagonal rule (not mentor amber). */
const ADMIN_REVIEW_HEADER_BASE =
  "border-violet-400/35 bg-violet-500/14 dark:border-violet-500/30 dark:bg-violet-950/55 [background-image:repeating-linear-gradient(-45deg,color-mix(in_oklch,var(--color-violet-500)_16%,transparent)_0,color-mix(in_oklch,var(--color-violet-500)_16%,transparent)_1px,transparent_1px,transparent_7px)]"

export const adminReviewCardBorderClass =
  "border-violet-300/90 ring-1 ring-violet-500/15 dark:border-violet-700/80 dark:ring-violet-400/10"

export const adminReviewCardBodyClass = "bg-violet-50/45 dark:bg-violet-950/20"

export const adminReviewMetaBorderClass = "border-violet-200/90 dark:border-violet-800/80"

export const adminReviewBadgeClass =
  "border-violet-600/35 bg-violet-100/90 text-violet-950 dark:border-violet-400/40 dark:bg-violet-900/70 dark:text-violet-50"

export const adminReviewControlAccent = VIOLET_CONTROL

export function adminReviewHeaderClass(noteType: MentorNoteType): string {
  if (noteType === "concern") {
    return `${ADMIN_REVIEW_HEADER_BASE} ring-1 ring-inset ring-destructive/25`
  }
  if (noteType === "achievement") {
    return `${ADMIN_REVIEW_HEADER_BASE} ring-1 ring-inset ring-emerald-500/30`
  }
  return ADMIN_REVIEW_HEADER_BASE
}