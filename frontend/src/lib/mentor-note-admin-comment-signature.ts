import type { MentorNoteAdminComment } from "@/types/database"

export function mentorNoteAdminCommentSignature(comments: MentorNoteAdminComment[]): string {
  return comments
    .map(
      (comment) =>
        `${comment.id}:${comment.acknowledged_at ?? ""}:${comment.updated_at ?? comment.created_at ?? ""}`,
    )
    .sort()
    .join("|")
}
