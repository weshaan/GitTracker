import type { MentorNoteType } from "@/types/database"

export type AdminStudentReviewInput = {
  studentId: string
  noteType: MentorNoteType
  title: string
  content: string
}