import { useEffect } from "react"

export const DELETED_RECORD_NOTICE_MS = 4000

export function useDeletedRecordNotice(missing: boolean, onConsumed?: () => void) {
  useEffect(() => {
    if (!missing || !onConsumed) {
      return
    }
    const timer = window.setTimeout(() => {
      onConsumed()
    }, DELETED_RECORD_NOTICE_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [missing, onConsumed])
}
