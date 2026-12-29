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
import { NOTE_TYPE_OPTIONS } from "@/lib/mentor-mentoring"
import type { MentorNoteType } from "@/types/database"

export type MentorNoteFormValues = {
  noteType: MentorNoteType
  title: string
  content: string
}

export type MentorNoteFormSource = {
  id?: string
  note_type: MentorNoteType
  title: string | null
  content: string
}

function initialValues(note?: MentorNoteFormSource | null): MentorNoteFormValues {
  return {
    noteType: note?.note_type ?? "general",
    title: note?.title ?? "",
    content: note?.content ?? "",
  }
}

export function MentorNoteFormDialog({
  open,
  note,
  submitting,
  error,
  onOpenChange,
  onSubmit,
  addTitle = "Add remark",
  editTitle = "Edit remark",
  saveLabel = "Save note",
}: {
  open: boolean
  note?: MentorNoteFormSource | null
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: MentorNoteFormValues) => Promise<void>
  addTitle?: string
  editTitle?: string
  saveLabel?: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open ? (
          <MentorNoteFormFields
            key={note?.id ?? "new-note"}
            note={note}
            submitting={submitting}
            error={error}
            onOpenChange={onOpenChange}
            onSubmit={onSubmit}
            addTitle={addTitle}
            editTitle={editTitle}
            saveLabel={saveLabel}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function MentorNoteFormFields({
  note,
  submitting,
  error,
  onOpenChange,
  onSubmit,
  addTitle,
  editTitle,
  saveLabel,
}: {
  note?: MentorNoteFormSource | null
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: MentorNoteFormValues) => Promise<void>
  addTitle: string
  editTitle: string
  saveLabel: string
}) {
  const [values, setValues] = useState<MentorNoteFormValues>(() => initialValues(note))
  const isMeeting = values.noteType === "meeting"

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onSubmit(values)
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{note ? editTitle : addTitle}</DialogTitle>
        <DialogDescription>
          {isMeeting
            ? "Record the meeting title, discussion points, decisions, and follow-up actions. The saved time is the note timestamp."
            : "Each remark is stored as a separate entry in the mentoring history."}
        </DialogDescription>
      </DialogHeader>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to save note</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="note-category">Category</Label>
        <select
          id="note-category"
          className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
          value={values.noteType}
          onChange={(event) =>
            setValues((current) => ({ ...current, noteType: event.target.value as MentorNoteType }))
          }
        >
          {NOTE_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="note-title">{isMeeting ? "Meeting title" : "Title"}</Label>
        <Input
          id="note-title"
          value={values.title}
          onChange={(event) => setValues((current) => ({ ...current, title: event.target.value }))}
          placeholder={isMeeting ? "Weekly check-in" : "Optional title"}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="note-content">{isMeeting ? "Discussion, decisions, and follow-up" : "Note"}</Label>
        <Textarea
          id="note-content"
          value={values.content}
          onChange={(event) => setValues((current) => ({ ...current, content: event.target.value }))}
          required
          rows={6}
          placeholder={
            isMeeting
              ? "Discussion points:\nDecisions made:\nFollow-up actions:"
              : "Write the observation."
          }
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting || values.content.trim().length === 0}>
          {submitting ? "Saving..." : note ? saveLabel : addTitle}
        </Button>
      </DialogFooter>
    </form>
  )
}
