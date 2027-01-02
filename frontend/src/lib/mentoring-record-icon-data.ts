import {
  AlertTriangle,
  ArrowDown,
  Ban,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  Gauge,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react"

import { isGoalOverdue } from "@/lib/mentor-mentoring"
import type { MentorGoalPriority, MentorNoteType, MentorStudentGoal } from "@/types/database"

export type MentoringRecordLegendEntry = {
  label: string
  Icon: LucideIcon
  iconClassName: string
}

export const NOTE_MARKS: Record<MentorNoteType, MentoringRecordLegendEntry> = {
  general: {
    label: "General observation",
    Icon: ClipboardList,
    iconClassName: "text-muted-foreground",
  },
  meeting: {
    label: "Meeting notes",
    Icon: Calendar,
    iconClassName: "text-sky-600 dark:text-sky-400",
  },
  progress: {
    label: "Progress update",
    Icon: TrendingUp,
    iconClassName: "text-blue-600 dark:text-blue-400",
  },
  concern: {
    label: "Concern",
    Icon: AlertTriangle,
    iconClassName: "text-destructive",
  },
  achievement: {
    label: "Achievement",
    Icon: Trophy,
    iconClassName: "text-emerald-600 dark:text-emerald-400",
  },
}

export const MENTORING_NOTE_LEGEND: MentoringRecordLegendEntry[] = [
  NOTE_MARKS.general,
  NOTE_MARKS.meeting,
  NOTE_MARKS.progress,
  NOTE_MARKS.concern,
  NOTE_MARKS.achievement,
]

export type GoalVisualKind = "completed" | "overdue" | "cancelled" | "high" | "medium" | "low"

export const GOAL_MARKS: Record<GoalVisualKind, MentoringRecordLegendEntry> = {
  completed: {
    label: "Completed goal",
    Icon: CheckCircle2,
    iconClassName: "text-emerald-600 dark:text-emerald-400",
  },
  overdue: {
    label: "Overdue goal",
    Icon: Clock,
    iconClassName: "text-destructive",
  },
  cancelled: {
    label: "Cancelled goal",
    Icon: Ban,
    iconClassName: "text-muted-foreground",
  },
  high: {
    label: "High priority",
    Icon: Flame,
    iconClassName: "text-orange-600 dark:text-orange-400",
  },
  medium: {
    label: "Medium priority",
    Icon: Gauge,
    iconClassName: "text-amber-600 dark:text-amber-400",
  },
  low: {
    label: "Low priority",
    Icon: ArrowDown,
    iconClassName: "text-muted-foreground",
  },
}

export const MENTORING_GOAL_LEGEND: MentoringRecordLegendEntry[] = [
  GOAL_MARKS.completed,
  GOAL_MARKS.overdue,
  GOAL_MARKS.high,
  GOAL_MARKS.medium,
  GOAL_MARKS.low,
  GOAL_MARKS.cancelled,
]

export function goalVisualKind(goal: Pick<MentorStudentGoal, "status" | "priority" | "due_date">): GoalVisualKind {
  if (goal.status === "completed") {
    return "completed"
  }
  if (goal.status === "cancelled") {
    return "cancelled"
  }
  if (isGoalOverdue(goal)) {
    return "overdue"
  }
  return goal.priority as MentorGoalPriority
}
