import { useState, type FormEvent } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Cohort, StudentWithRelations } from "@/types/database"

export type StudentFormValues = {
  fullName: string
  githubUsername: string
  cohortId: string
  enrolledAt: string
  isActive: boolean
}

type StudentFormDialogProps = {
  open: boolean
  mode: "create" | "edit"
  cohorts: Cohort[]
  student?: StudentWithRelations | null
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: StudentFormValues) => Promise<void>
}

function initialValues(
  cohorts: Cohort[],
  student?: StudentWithRelations | null,
): StudentFormValues {
  return {
    fullName: student?.full_name ?? "",
    githubUsername: student?.github_username ?? "",
    cohortId: student?.cohort_id ?? cohorts[0]?.id ?? "",
    enrolledAt: (student?.enrolled_at ?? new Date().toISOString()).slice(0, 10),
    isActive: student?.is_active ?? true,
  }
}

function StudentFormFields({
  mode,
  cohorts,
  student,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: Omit<StudentFormDialogProps, "open">) {
  const [values, setValues] = useState<StudentFormValues>(() => initialValues(cohorts, student))

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onSubmit(values)
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{mode === "create" ? "Add student" : "Edit student"}</DialogTitle>
        <DialogDescription>
          {mode === "create"
            ? "Enrollment stores the student name and GitHub username in Supabase. Profile validation happens during the next synchronization. GitHub tokens are never sent from the browser."
            : "Historical contribution records stay attached to this student if the username changes or the student is deactivated."}
        </DialogDescription>
      </DialogHeader>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to save student</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {cohorts.length === 0 ? (
        <Alert>
          <AlertTitle>No cohorts available</AlertTitle>
          <AlertDescription>Create a cohort before enrolling students.</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="student-name">Student name</Label>
        <Input
          id="student-name"
          value={values.fullName}
          onChange={(event) =>
            setValues((current) => ({ ...current, fullName: event.target.value }))
          }
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="github-username">GitHub username</Label>
        <Input
          id="github-username"
          value={values.githubUsername}
          onChange={(event) =>
            setValues((current) => ({ ...current, githubUsername: event.target.value }))
          }
          required
        />
      </div>
      <div className="space-y-2">
        <Label>Cohort</Label>
        <Select
          value={values.cohortId}
          onValueChange={(cohortId) => setValues((current) => ({ ...current, cohortId }))}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a cohort" />
          </SelectTrigger>
          <SelectContent>
            {cohorts.map((cohort) => (
              <SelectItem key={cohort.id} value={cohort.id}>
                {cohort.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="enrolled-at">Enrollment date</Label>
        <Input
          id="enrolled-at"
          type="date"
          value={values.enrolledAt}
          onChange={(event) =>
            setValues((current) => ({ ...current, enrolledAt: event.target.value }))
          }
          required
        />
      </div>
      {mode === "edit" ? (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={values.isActive}
            onCheckedChange={(checked) =>
              setValues((current) => ({ ...current, isActive: checked === true }))
            }
          />
          Active enrollment
        </label>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting || cohorts.length === 0}>
          {submitting ? "Saving..." : mode === "create" ? "Add student" : "Save changes"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function StudentFormDialog({
  open,
  mode,
  cohorts,
  student,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: StudentFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <StudentFormFields
            key={`${mode}-${student?.id ?? "new"}`}
            mode={mode}
            cohorts={cohorts}
            student={student}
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
