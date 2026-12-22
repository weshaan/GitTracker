import { useState } from "react"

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
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { MentorProfile } from "@/types/mentors"

type AssignMentorDialogProps = {
  open: boolean
  studentName: string
  mentors: MentorProfile[]
  currentMentorId?: string | null
  submitting: boolean
  error: string | null
  onOpenChange: (open: boolean) => void
  onSubmit: (mentorId: string) => Promise<void>
}

export function AssignMentorDialog({
  open,
  studentName,
  mentors,
  currentMentorId,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: AssignMentorDialogProps) {
  const activeMentors = mentors.filter((mentor) => mentor.is_active)
  const [mentorId, setMentorId] = useState(currentMentorId ?? activeMentors[0]?.id ?? "")

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setMentorId(currentMentorId ?? activeMentors[0]?.id ?? "")
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{currentMentorId ? "Change mentor" : "Assign mentor"}</DialogTitle>
          <DialogDescription>
            Choose the primary mentor for {studentName}. Changing mentors keeps the previous
            assignment in history.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Unable to assign mentor</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {activeMentors.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add an active mentor before assigning students.</p>
        ) : (
          <div className="space-y-2">
            <Label>Mentor</Label>
            <Select value={mentorId} onValueChange={setMentorId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a mentor" />
              </SelectTrigger>
              <SelectContent>
                {activeMentors.map((mentor) => (
                  <SelectItem key={mentor.id} value={mentor.id}>
                    {mentor.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={submitting || !mentorId}
            onClick={() => {
              void onSubmit(mentorId)
            }}
          >
            {submitting ? "Saving..." : currentMentorId ? "Change mentor" : "Assign mentor"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
