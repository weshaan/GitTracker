import { useState, type FormEvent } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { GOAL_PRIORITY_OPTIONS, GOAL_STATUS_OPTIONS } from "@/lib/mentor-mentoring"
import type { MentorGoalPriority, MentorGoalStatus, MentorStudentGoal } from "@/types/database"

export type MentorGoalFormValues = {
  title: string
  description: string
  status: MentorGoalStatus
  priority: MentorGoalPriority
  dueDate: string
}

function initialValues(goal?: MentorStudentGoal | null): MentorGoalFormValues {
  return {
    title: goal?.title ?? "",
    description: goal?.description ?? "",
    status: goal?.status ?? "pending",
    priority: goal?.priority ?? "medium",
    dueDate: goal?.due_date ?? "",
  }
}

export function MentorGoalFormDialog({
  open,
  goal,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  goal?: MentorStudentGoal | null
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: MentorGoalFormValues) => Promise<void>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open ? (
          <MentorGoalFormFields
            key={goal?.id ?? "new-goal"}
            goal={goal}
            submitting={submitting}
            error={error}
            onOpenChange={onOpenChange}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function MentorGoalFormFields({
  goal,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: {
  goal?: MentorStudentGoal | null
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: MentorGoalFormValues) => Promise<void>
}) {
  const [values, setValues] = useState<MentorGoalFormValues>(() => initialValues(goal))

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onSubmit(values)
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{goal ? "Edit goal" : "Add goal"}</DialogTitle>
        <DialogDescription>Track a next step for this student, including status, priority, and an optional deadline.</DialogDescription>
      </DialogHeader>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to save goal</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="goal-title">Title</Label>
        <Input
          id="goal-title"
          value={values.title}
          onChange={(event) => setValues((current) => ({ ...current, title: event.target.value }))}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="goal-description">Description</Label>
        <Textarea
          id="goal-description"
          value={values.description}
          onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))}
          rows={4}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="goal-status">Status</Label>
          <select
            id="goal-status"
            className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
            value={values.status}
            onChange={(event) =>
              setValues((current) => ({ ...current, status: event.target.value as MentorGoalStatus }))
            }
          >
            {GOAL_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="goal-priority">Priority</Label>
          <select
            id="goal-priority"
            className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
            value={values.priority}
            onChange={(event) =>
              setValues((current) => ({ ...current, priority: event.target.value as MentorGoalPriority }))
            }
          >
            {GOAL_PRIORITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="goal-due-date">Due date</Label>
          <Input
            id="goal-due-date"
            type="date"
            value={values.dueDate}
            onChange={(event) => setValues((current) => ({ ...current, dueDate: event.target.value }))}
          />
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting || values.title.trim().length === 0}>
          {submitting ? "Saving..." : goal ? "Save goal" : "Add goal"}
        </Button>
      </DialogFooter>
    </form>
  )
}
