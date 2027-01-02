import { useState } from "react"
import { Link } from "react-router-dom"

import { MentorGoalsSection } from "@/components/mentors/MentorGoalsSection"
import { MentorMentoringHistory } from "@/components/mentors/MentorMentoringHistory"
import { Button } from "@/components/ui/button"
import {
  latestGoalsForStudent,
  latestNoteForStudent,
  type MentorRecentStudent,
} from "@/lib/mentor-recent-activity"
import type { MentorNoteAdminComment, MentorStudentGoal, MentorStudentNote } from "@/types/database"

export function MentorRecentNotesGoals({
  students,
  notes,
  goals,
  mentorId,
  mentorName,
  studentPath,
  noteAdminCommentsByNoteId = {},
  goalAdminCommentsByGoalId = {},
}: {
  students: MentorRecentStudent[]
  notes: MentorStudentNote[]
  goals: MentorStudentGoal[]
  mentorId: string
  mentorName: string
  studentPath: (studentId: string) => string
  noteAdminCommentsByNoteId?: Record<string, MentorNoteAdminComment[]>
  goalAdminCommentsByGoalId?: Record<string, MentorNoteAdminComment[]>
}) {
  const [openStudentId, setOpenStudentId] = useState<string | null>(null)

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        To view all goals and notes, visit the student's profile.
      </p>
      {students.length === 0 ? (
        <p className="text-sm text-muted-foreground">No students yet.</p>
      ) : (
        students.map((student) => {
          const open = openStudentId === student.studentId
          const recentGoals = latestGoalsForStudent(goals, student.studentId)
          const recentNote = latestNoteForStudent(notes, student.studentId)
          return (
            <div key={student.studentId} className="rounded-lg border">
              <Button
                type="button"
                variant="ghost"
                className="h-auto w-full justify-between rounded-lg px-3 py-2 text-left"
                aria-expanded={open}
                onClick={() => setOpenStudentId(open ? null : student.studentId)}
              >
                <span className="font-medium">{student.studentName}</span>
                <span className="text-muted-foreground">{open ? "Hide" : "Show"}</span>
              </Button>
              {open ? (
                <div className="space-y-6 border-t px-3 py-4">
                  <MentorGoalsSection
                    goals={recentGoals}
                    mentorId={mentorId}
                    studentId={student.studentId}
                    authorNames={{ [mentorId]: mentorName }}
                    authorName={mentorName}
                    canEdit={false}
                    sectionId={`recent-goals-${student.studentId}`}
                    emptyDescription="No goals yet."
                    goalAdminCommentsByGoalId={goalAdminCommentsByGoalId}
                  />
                  <MentorMentoringHistory
                    notes={recentNote ? [recentNote] : []}
                    mentorId={mentorId}
                    studentId={student.studentId}
                    authorNames={{ [mentorId]: mentorName }}
                    authorName={mentorName}
                    canEdit={false}
                    sectionId={`recent-notes-${student.studentId}`}
                    emptyDescription="No notes yet."
                    noteAdminCommentsByNoteId={noteAdminCommentsByNoteId}
                  />
                  <Link className="underline-offset-4 hover:underline" to={studentPath(student.studentId)}>
                    Open student profile
                  </Link>
                </div>
              ) : null}
            </div>
          )
        })
      )}
    </div>
  )
}
