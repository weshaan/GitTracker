import { useMemo, useState, type ReactNode } from "react"

import { GsocModeContext } from "@/hooks/gsoc-mode-context"
import { readStoredGsocMode, writeStoredGsocMode } from "@/lib/gsoc-mode"

export function GsocModeProvider({ children }: { children: ReactNode }) {
  const [gsocMode, setGsocModeState] = useState(readStoredGsocMode)

  const value = useMemo(
    () => ({
      gsocMode,
      setGsocMode: (enabled: boolean) => {
        writeStoredGsocMode(enabled)
        setGsocModeState(enabled)
      },
    }),
    [gsocMode],
  )

  return <GsocModeContext.Provider value={value}>{children}</GsocModeContext.Provider>
}
