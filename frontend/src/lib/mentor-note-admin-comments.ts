import type { MentorNoteAdminComment } from "@/types/database"

function sortComments(comments: MentorNoteAdminComment[]): MentorNoteAdminComment[] {
  return [...comments].sort((left, right) => (left.created_at ?? "").localeCompare(right.created_at ?? ""))
}

export function applyMentorNoteAdminCommentPatches(
  comments: MentorNoteAdminComment[],
  saved: MentorNoteAdminComment[],
  deletedIds: string[],
): MentorNoteAdminComment[] {
  const deleted = new Set(deletedIds)
  const byId = new Map<string, MentorNoteAdminComment>()
  for (const comment of comments) {
    if (!deleted.has(comment.id)) {
      byId.set(comment.id, comment)
    }
  }
  for (const comment of saved) {
    if (!deleted.has(comment.id)) {
      byId.set(comment.id, comment)
    }
  }
  return sortComments([...byId.values()])
}

export function flattenMentorNoteAdminComments(
  commentsById: Record<string, MentorNoteAdminComment[]>,
): MentorNoteAdminComment[] {
  return Object.values(commentsById).flat()
}

export function groupMentorNoteAdminCommentsByNoteId(
  comments: MentorNoteAdminComment[],
): Record<string, MentorNoteAdminComment[]> {
  const grouped: Record<string, MentorNoteAdminComment[]> = {}
  for (const comment of comments) {
    if (!comment.note_id) {
      continue
    }
    const bucket = grouped[comment.note_id] ?? []
    bucket.push(comment)
    grouped[comment.note_id] = bucket
  }
  for (const noteId of Object.keys(grouped)) {
    grouped[noteId] = sortComments(grouped[noteId])
  }
  return grouped
}

export function groupMentorNoteAdminCommentsByGoalId(
  comments: MentorNoteAdminComment[],
): Record<string, MentorNoteAdminComment[]> {
  const grouped: Record<string, MentorNoteAdminComment[]> = {}
  for (const comment of comments) {
    if (!comment.goal_id) {
      continue
    }
    const bucket = grouped[comment.goal_id] ?? []
    bucket.push(comment)
    grouped[comment.goal_id] = bucket
  }
  for (const goalId of Object.keys(grouped)) {
    grouped[goalId] = sortComments(grouped[goalId])
  }
  return grouped
}

export function countPendingMentorNoteAdminComments(comments: MentorNoteAdminComment[]): number {
  return comments.filter((comment) => comment.acknowledged_at === null).length
}

export function mentoringRecordCommentHighlight(
  comments: MentorNoteAdminComment[],
  options?: { pendingOnly?: boolean },
): boolean {
  if (comments.length === 0) {
    return false
  }
  if (options?.pendingOnly) {
    return comments.some((comment) => comment.acknowledged_at === null)
  }
  return true
}