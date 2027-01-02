import { fetchAllRows, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { MentorNoteAdminComment } from "@/types/database"

export const MENTOR_NOTE_ADMIN_COMMENT_SELECT =
  "id, note_id, goal_id, mentor_id, student_id, content, author_name, created_by, created_at, updated_at, acknowledged_at, acknowledged_by"

export async function listMentorNoteAdminComments(options?: {
  studentId?: string
  mentorId?: string
  noteIds?: string[]
}): Promise<MentorNoteAdminComment[]> {
  if (options?.noteIds && options.noteIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const loadPage = (from: number, to: number) => {
    let request = client
      .from("mentor_note_admin_comments")
      .select(MENTOR_NOTE_ADMIN_COMMENT_SELECT)
      .order("created_at", { ascending: true })
      .range(from, to)
    if (options?.studentId) {
      request = request.eq("student_id", options.studentId)
    }
    if (options?.mentorId) {
      request = request.eq("mentor_id", options.mentorId)
    }
    if (options?.noteIds) {
      request = request.in("note_id", options.noteIds)
    }
    return request
  }

  return fetchAllRows<MentorNoteAdminComment>(loadPage)
}

export async function countPendingMentorNoteAdminCommentsForMentor(
  mentorId: string,
): Promise<number> {
  const client = requireSupabase()
  const { count, error } = await client
    .from("mentor_note_admin_comments")
    .select("id", { count: "exact", head: true })
    .eq("mentor_id", mentorId)
    .is("acknowledged_at", null)
  throwIfError(error, "Unable to load administrator comments.")
  return count ?? 0
}

export async function createMentorNoteAdminComment(input: {
  noteId?: string
  goalId?: string
  content: string
}): Promise<MentorNoteAdminComment> {
  if (Boolean(input.noteId) === Boolean(input.goalId)) {
    throw new Error("A mentoring note or goal is required.")
  }
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_note_admin_comments")
    .insert({
      note_id: input.noteId ?? null,
      goal_id: input.goalId ?? null,
      content: input.content.trim(),
    })
    .select(MENTOR_NOTE_ADMIN_COMMENT_SELECT)
    .single()
  throwIfError(error, "Unable to save the comment.")
  if (!data) {
    throw new Error("The comment could not be saved.")
  }
  return data as MentorNoteAdminComment
}

export async function deleteMentorNoteAdminComment(commentId: string): Promise<void> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_note_admin_comments")
    .delete()
    .eq("id", commentId)
    .select("id")
  throwIfError(error, "Unable to delete the comment.")
  if (!data?.length) {
    throw new Error("Unable to delete the comment.")
  }
}

export async function acknowledgeMentorNoteAdminComment(
  commentId: string,
): Promise<MentorNoteAdminComment> {
  const client = requireSupabase()
  const { data, error } = await client.rpc("acknowledge_mentor_note_admin_comment", {
    p_comment_id: commentId,
  })
  throwIfError(error, "Unable to acknowledge the comment.")
  if (!data) {
    throw new Error("The comment could not be acknowledged.")
  }
  return data as MentorNoteAdminComment
}