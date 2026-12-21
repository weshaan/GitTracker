export const GSOC_MODE_STORAGE_KEY = "gittracker.gsocMode"

export function readStoredGsocMode(): boolean {
  if (typeof window === "undefined") {
    return false
  }
  return window.localStorage.getItem(GSOC_MODE_STORAGE_KEY) === "on"
}

export function writeStoredGsocMode(enabled: boolean): void {
  window.localStorage.setItem(GSOC_MODE_STORAGE_KEY, enabled ? "on" : "off")
}
