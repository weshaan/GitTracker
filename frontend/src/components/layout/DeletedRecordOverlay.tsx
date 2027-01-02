import { createPortal } from "react-dom"

export function DeletedRecordOverlay({ message }: { message: string | null }) {
  if (!message) {
    return null
  }

  return createPortal(
    <div
      role="alert"
      className="fixed bottom-4 left-4 z-50 max-w-xs rounded-lg border border-red-500 bg-background px-3 py-2 text-sm shadow-md md:left-[17rem]"
    >
      {message}
    </div>,
    document.body,
  )
}
