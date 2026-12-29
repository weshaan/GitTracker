import { fetchAllRows, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { MentorNoteType } from "@/types/database"
import type { AdminStudentReview } from "@/types/database"

const REVIEW_SELECT =
  "id, student_id, note_type, title, content, author_name, created_by, created_at, updated_at"

export type AdminStudentReviewInput = {
  studentId: string
  noteType: MentorNoteType
  title: string
  content: string
}

export async function listAdminStudentReviews(options?: {
  studentId?: string
  studentIds?: string[]
}): Promise<AdminStudentReview[]> {
  if (options?.studentIds && options.studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const loadPage = (from: number, to: number) => {
    let request = client
      .from("admin_student_reviews")
      .select(REVIEW_SELECT)
      .order("created_at", { ascending: false })
      .range(from, to)
    if (options?.studentId) {
      request = request.eq("student_id", options.studentId)
    }
    if (options?.studentIds) {
      request = request.in("student_id", options.studentIds)
    }
    return request
  }

  return fetchAllRows<AdminStudentReview>(loadPage)
}

export async function createAdminStudentReview(
  input: AdminStudentReviewInput,
): Promise<AdminStudentReview> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("admin_student_reviews")
    .insert({
      student_id: input.studentId,
      note_type: input.noteType,
      title: input.title.trim() || null,
      content: input.content.trim(),
    })
    .select(REVIEW_SELECT)
    .single()
  throwIfError(error, "Unable to save the admin review.")
  if (!data) {
    throw new Error("The admin review could not be saved.")
  }
  return data as AdminStudentReview
}

export async function updateAdminStudentReview(
  reviewId: string,
  input: Pick<AdminStudentReviewInput, "noteType" | "title" | "content">,
): Promise<AdminStudentReview> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("admin_student_reviews")
    .update({
      note_type: input.noteType,
      title: input.title.trim() || null,
      content: input.content.trim(),
    })
    .eq("id", reviewId)
    .select(REVIEW_SELECT)
    .single()
  throwIfError(error, "Unable to update the admin review.")
  if (!data) {
    throw new Error("The admin review could not be updated.")
  }
  return data as AdminStudentReview
}

export async function deleteAdminStudentReview(reviewId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from("admin_student_reviews").delete().eq("id", reviewId)
  throwIfError(error, "Unable to delete the admin review.")
}