import { useCallback, useMemo } from "react"
import { useSearchParams } from "react-router-dom"

export function useNotificationDeepLink() {
  const [searchParams, setSearchParams] = useSearchParams()
  const openNoteId = searchParams.get("openNote")
  const openGoalId = searchParams.get("openGoal")
  const openReviewId = searchParams.get("openReview")
  const focusCommentId = searchParams.get("focusComment")

  const clearDeepLink = useCallback(() => {
    const next = new URLSearchParams(searchParams)
    next.delete("openNote")
    next.delete("openGoal")
    next.delete("openReview")
    next.delete("focusComment")
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  return useMemo(
    () => ({
      openNoteId,
      openGoalId,
      openReviewId,
      focusCommentId,
      clearDeepLink,
    }),
    [clearDeepLink, focusCommentId, openGoalId, openNoteId, openReviewId],
  )
}
