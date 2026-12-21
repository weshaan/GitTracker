import { createContext, useContext } from "react"

export type GsocModeContextValue = {
  gsocMode: boolean
  setGsocMode: (enabled: boolean) => void
}

export const GsocModeContext = createContext<GsocModeContextValue | null>(null)

export function useGsocMode(): GsocModeContextValue {
  const context = useContext(GsocModeContext)
  if (!context) {
    throw new Error("useGsocMode must be used within a GsocModeProvider.")
  }
  return context
}
