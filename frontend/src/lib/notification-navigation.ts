import type { NotificationEvent } from "@/types/notifications"

export { notificationActivityLine } from "@/lib/notification-labels"

export type NotificationDeepLink = {
  path: string
  openNoteId?: string
  openGoalId?: string
  openReviewId?: string
  focusCommentId?: string
}

function withSearch(path: string, params: Record<string, string | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) {
      search.set(key, value)
    }
  }
  const query = search.toString()
  return query ? `${path}?${query}` : path
}

export function buildNotificationDeepLink(
  event: NotificationEvent,
  audience: { isAdmin: boolean; isMentor: boolean },
): NotificationDeepLink {
  const studentId = event.student_id
  if (!studentId) {
    return { path: audience.isMentor ? "/mentor" : "/" }
  }

  if (event.event_type === "student_profile_remark_created") {
    const path = audience.isAdmin ? `/students/${studentId}` : `/mentor/activity/${studentId}`
    return {
      path: withSearch(path, { openReview: event.source_id }),
      openReviewId: event.source_id,
    }
  }

  if (event.event_type === "mentor_note_created" || event.event_type === "mentor_goal_created") {
    const mentorPath =
      audience.isAdmin && event.mentor_id
        ? `/mentors/${event.mentor_id}/students/${studentId}`
        : `/students/${studentId}`
    if (event.event_type === "mentor_note_created") {
      return {
        path: withSearch(mentorPath, { openNote: event.source_id }),
        openNoteId: event.source_id,
      }
    }
    return {
      path: withSearch(mentorPath, { openGoal: event.source_id }),
      openGoalId: event.source_id,
    }
  }

  if (
    event.event_type === "mentor_note_comment_acknowledged" ||
    event.event_type === "mentor_goal_comment_acknowledged"
  ) {
    const adminPath =
      audience.isAdmin && event.mentor_id
        ? `/mentors/${event.mentor_id}/students/${studentId}`
        : `/students/${studentId}`
    if (event.event_type === "mentor_note_comment_acknowledged") {
      const noteId = event.context_note_id ?? undefined
      return {
        path: withSearch(adminPath, {
          openNote: noteId,
          focusComment: event.source_id,
        }),
        openNoteId: noteId,
        focusCommentId: event.source_id,
      }
    }
    const goalId = event.context_goal_id ?? undefined
    return {
      path: withSearch(adminPath, {
        openGoal: goalId,
        focusComment: event.source_id,
      }),
      openGoalId: goalId,
      focusCommentId: event.source_id,
    }
  }

  const mentorStudentPath = event.organization_id
    ? `/mentor/organizations/${event.organization_id}/students/${studentId}`
    : `/mentor/students/${studentId}`

  if (event.event_type === "mentor_note_commented") {
    const noteId = event.context_note_id ?? undefined
    return {
      path: withSearch(mentorStudentPath, {
        openNote: noteId,
        focusComment: event.source_id,
      }),
      openNoteId: noteId,
      focusCommentId: event.source_id,
    }
  }

  const goalId = event.context_goal_id ?? undefined
  return {
    path: withSearch(mentorStudentPath, {
      openGoal: goalId,
      focusComment: event.source_id,
    }),
    openGoalId: goalId,
    focusCommentId: event.source_id,
  }
}
