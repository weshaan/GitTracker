import { fetchAllRows, fetchAllRowsForIdChunks, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type {
  MentorGoalPriority,
  MentorGoalStatus,
  MentorNoteType,
  MentorStudentGoal,
  MentorStudentNote,
} from "@/types/database"

const NOTE_SELECT =
  "id, mentor_id, student_id, organization_id, note_type, title, content, created_by, created_at, updated_at"
const GOAL_SELECT =
  "id, mentor_id, student_id, organization_id, title, description, status, priority, due_date, completed_at, created_by, created_at, updated_at"

export type MentorNoteInput = {
  mentorId: string
  studentId: string
  organizationId: string
  noteType: MentorNoteType
  title: string
  content: string
}

export type MentorGoalInput = {
  mentorId: string
  studentId: string
  organizationId: string
  title: string
  description: string
  status: MentorGoalStatus
  priority: MentorGoalPriority
  dueDate: string
}

export async function listMentorStudentNotes(options?: {
  mentorId?: string
  studentId?: string
  studentIds?: string[]
  organizationId?: string | null
}): Promise<MentorStudentNote[]> {
  if (options?.studentIds && options.studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const loadPage = (studentIds: string[] | undefined, from: number, to: number) => {
    let request = client
      .from("mentor_student_notes")
      .select(NOTE_SELECT)
      .order("created_at", { ascending: false })
      .range(from, to)
    if (options?.mentorId) {
      request = request.eq("mentor_id", options.mentorId)
    }
    if (options?.studentId) {
      request = request.eq("student_id", options.studentId)
    }
    if (studentIds) {
      request = request.in("student_id", studentIds)
    }
    if (options?.organizationId) {
      request = request.eq("organization_id", options.organizationId)
    } else if (options?.organizationId === null) {
      request = request.is("organization_id", null)
    }
    return request
  }

  if (options?.studentIds) {
    return fetchAllRowsForIdChunks<MentorStudentNote>(options.studentIds, (chunk, from, to) =>
      loadPage(chunk, from, to),
    )
  }

  return fetchAllRows<MentorStudentNote>((from, to) => loadPage(undefined, from, to))
}

export async function listMentorStudentGoals(options?: {
  mentorId?: string
  studentId?: string
  studentIds?: string[]
  organizationId?: string | null
}): Promise<MentorStudentGoal[]> {
  if (options?.studentIds && options.studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const loadPage = (studentIds: string[] | undefined, from: number, to: number) => {
    let request = client
      .from("mentor_student_goals")
      .select(GOAL_SELECT)
      .order("updated_at", { ascending: false })
      .range(from, to)
    if (options?.mentorId) {
      request = request.eq("mentor_id", options.mentorId)
    }
    if (options?.studentId) {
      request = request.eq("student_id", options.studentId)
    }
    if (studentIds) {
      request = request.in("student_id", studentIds)
    }
    if (options?.organizationId) {
      request = request.eq("organization_id", options.organizationId)
    } else if (options?.organizationId === null) {
      request = request.is("organization_id", null)
    }
    return request
  }

  if (options?.studentIds) {
    return fetchAllRowsForIdChunks<MentorStudentGoal>(options.studentIds, (chunk, from, to) =>
      loadPage(chunk, from, to),
    )
  }

  return fetchAllRows<MentorStudentGoal>((from, to) => loadPage(undefined, from, to))
}

export async function createMentorStudentNote(input: MentorNoteInput): Promise<MentorStudentNote> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_student_notes")
    .insert({
      mentor_id: input.mentorId,
      student_id: input.studentId,
      organization_id: input.organizationId,
      note_type: input.noteType,
      title: input.title.trim() || null,
      content: input.content.trim(),
    })
    .select(NOTE_SELECT)
    .single()
  throwIfError(error, "Unable to save the mentoring note.")
  if (!data) {
    throw new Error("The mentoring note could not be saved.")
  }
  return data as MentorStudentNote
}

export async function updateMentorStudentNote(
  noteId: string,
  input: Pick<MentorNoteInput, "noteType" | "title" | "content">,
): Promise<MentorStudentNote> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_student_notes")
    .update({
      note_type: input.noteType,
      title: input.title.trim() || null,
      content: input.content.trim(),
    })
    .eq("id", noteId)
    .select(NOTE_SELECT)
    .single()
  throwIfError(error, "Unable to update the mentoring note.")
  if (!data) {
    throw new Error("The mentoring note could not be updated.")
  }
  return data as MentorStudentNote
}

export async function deleteMentorStudentNote(noteId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from("mentor_student_notes").delete().eq("id", noteId)
  throwIfError(error, "Unable to delete the mentoring note.")
}

export async function createMentorStudentGoal(input: MentorGoalInput): Promise<MentorStudentGoal> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_student_goals")
    .insert({
      mentor_id: input.mentorId,
      student_id: input.studentId,
      organization_id: input.organizationId,
      title: input.title.trim(),
      description: input.description.trim() || null,
      status: input.status,
      priority: input.priority,
      due_date: input.dueDate || null,
    })
    .select(GOAL_SELECT)
    .single()
  throwIfError(error, "Unable to save the goal.")
  if (!data) {
    throw new Error("The goal could not be saved.")
  }
  return data as MentorStudentGoal
}

export async function updateMentorStudentGoal(
  goalId: string,
  input: Omit<MentorGoalInput, "mentorId" | "studentId" | "organizationId">,
): Promise<MentorStudentGoal> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_student_goals")
    .update({
      title: input.title.trim(),
      description: input.description.trim() || null,
      status: input.status,
      priority: input.priority,
      due_date: input.dueDate || null,
    })
    .eq("id", goalId)
    .select(GOAL_SELECT)
    .single()
  throwIfError(error, "Unable to update the goal.")
  if (!data) {
    throw new Error("The goal could not be updated.")
  }
  return data as MentorStudentGoal
}

export async function deleteMentorStudentGoal(goalId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from("mentor_student_goals").delete().eq("id", goalId)
  throwIfError(error, "Unable to delete the goal.")
}
