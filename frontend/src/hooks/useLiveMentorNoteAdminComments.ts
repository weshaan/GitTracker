import { useEffect, useState } from "react"

import { COMMENT_LIVE_REFRESH_MS } from "@/lib/comment-live-refresh"
import { mentorNoteAdminCommentSignature } from "@/lib/mentor-note-admin-comment-signature"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import type { MentorNoteAdminComment } from "@/types/database"

export function useLiveMentorNoteAdminComments(
  loaded: MentorNoteAdminComment[] | undefined,
  studentId?: string | null,
  mentorId?: string | null,
): MentorNoteAdminComment[] {
  const loadedComments = loaded ?? []
  const loadedSignature = mentorNoteAdminCommentSignature(loadedComments)
  const [liveComments, setLiveComments] = useState<MentorNoteAdminComment[] | null>(null)
  const [seenLoadedSignature, setSeenLoadedSignature] = useState(loadedSignature)

  if (seenLoadedSignature !== loadedSignature) {
    setSeenLoadedSignature(loadedSignature)
    setLiveComments(null)
  }

  useEffect(() => {
    if (!studentId && !mentorId) {
      return
    }

    let cancelled = false
    const refresh = () => {
      void listMentorNoteAdminComments({
        studentId: studentId ?? undefined,
        mentorId: mentorId ?? undefined,
      })
        .then((rows) => {
          if (!cancelled) {
            setLiveComments(rows)
          }
        })
        .catch(() => {
          // Keep the last known comments if a live refresh fails.
        })
    }

    refresh()
    const timer = window.setInterval(refresh, COMMENT_LIVE_REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refresh()
      }
    }
    document.addEventListener("visibilitychange", onVisible)

    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [mentorId, studentId])

  return liveComments ?? loadedComments
}
