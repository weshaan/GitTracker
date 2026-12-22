import { useMemo, useState } from "react"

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
import { mentorStudentDisplayName } from "@/services/mentors"
import type { UnassignedStudent } from "@/types/mentors"

type AssignStudentsDialogProps = {
  open: boolean
  mentorName: string
  students: UnassignedStudent[]
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (studentIds: string[]) => Promise<void>
}

export function AssignStudentsDialog({
  open,
  mentorName,
  students,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: AssignStudentsDialogProps) {
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<string[]>([])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) {
      return students
    }
    return students.filter((student) => {
      const name = mentorStudentDisplayName(student).toLowerCase()
      return name.includes(query) || student.github_username.toLowerCase().includes(query)
    })
  }, [search, students])

  function toggle(studentId: string, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, studentId] : current.filter((id) => id !== studentId),
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setSearch("")
          setSelected([])
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign students</DialogTitle>
          <DialogDescription>
            Select one or more unassigned students for {mentorName}. A student can have only one
            active mentor.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Unable to assign students</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name or GitHub username"
        />
        <div className="max-h-72 space-y-2 overflow-auto rounded-lg border p-3">
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No unassigned students match this search.</p>
          ) : (
            filtered.map((student) => (
              <label key={student.id} className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={selected.includes(student.id)}
                  onCheckedChange={(checked) => toggle(student.id, checked === true)}
                />
                <span>
                  <span className="font-medium">{mentorStudentDisplayName(student)}</span>
                  <span className="block text-xs text-muted-foreground">
                    @{student.github_username} · {student.cohorts?.name ?? "No cohort"}
                  </span>
                </span>
              </label>
            ))
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={submitting || selected.length === 0}
            onClick={() => {
              void onSubmit(selected)
            }}
          >
            {submitting ? "Assigning..." : `Assign ${selected.length || ""}`.trim()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
