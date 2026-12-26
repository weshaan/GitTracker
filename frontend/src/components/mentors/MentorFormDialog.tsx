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
import type { MentorFormValues, MentorProfile } from "@/types/mentors"

type MentorFormDialogProps = {
  open: boolean
  mode: "create" | "edit"
  mentor?: MentorProfile | null
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: MentorFormValues) => Promise<void>
  onStatusAction?: () => void
}

function initialValues(mentor?: MentorProfile | null): MentorFormValues {
  return {
    fullName: mentor?.full_name ?? "",
    email: mentor?.email ?? "",
    githubUsername: mentor?.github_username ?? "",
  }
}

function MentorFormFields({
  mode,
  mentor,
  submitting,
  error,
  onOpenChange,
  onSubmit,
  onStatusAction,
}: Omit<MentorFormDialogProps, "open">) {
  const [values, setValues] = useState<MentorFormValues>(() => initialValues(mentor))

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onSubmit(values)
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{mode === "create" ? "Add mentor" : "Edit mentor"}</DialogTitle>
        <DialogDescription>
          {mode === "create"
            ? "The mentor receives an email invitation to set their own password. Passwords are never shown to administrators."
            : "Update the mentor name and GitHub username. Email stays tied to the invited login."}
        </DialogDescription>
      </DialogHeader>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to save mentor</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="mentor-name">Full name</Label>
        <Input
          id="mentor-name"
          value={values.fullName}
          onChange={(event) => setValues((current) => ({ ...current, fullName: event.target.value }))}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="mentor-email">Email</Label>
        <Input
          id="mentor-email"
          type="email"
          value={values.email}
          onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))}
          disabled={mode === "edit"}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="mentor-github">GitHub username</Label>
        <Input
          id="mentor-github"
          value={values.githubUsername}
          onChange={(event) =>
            setValues((current) => ({ ...current, githubUsername: event.target.value }))
          }
        />
      </div>
      <DialogFooter className={mode === "edit" && onStatusAction ? "sm:justify-between" : undefined}>
        {mode === "edit" && onStatusAction ? (
          <Button type="button" variant="outline" onClick={onStatusAction}>
            {mentor?.is_active ? "Deactivate mentor" : "Reactivate mentor"}
          </Button>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving..." : mode === "create" ? "Send invitation" : "Save changes"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  )
}

export function MentorFormDialog({
  open,
  mode,
  mentor,
  submitting,
  error,
  onOpenChange,
  onSubmit,
  onStatusAction,
}: MentorFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <MentorFormFields
            key={`${mode}-${mentor?.id ?? "new"}`}
            mode={mode}
            mentor={mentor}
            submitting={submitting}
            error={error}
            onOpenChange={onOpenChange}
            onSubmit={onSubmit}
            onStatusAction={onStatusAction}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
