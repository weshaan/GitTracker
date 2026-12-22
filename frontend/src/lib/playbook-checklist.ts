import { PLAYBOOK_CHECKLIST_ITEMS } from "@/content/playbook"

export const PLAYBOOK_CHECKLIST_STORAGE_KEY = "gittracker-playbook-checklist"

export function emptyChecklistState(): boolean[] {
  return PLAYBOOK_CHECKLIST_ITEMS.map(() => false)
}

export function readChecklistState(
  storage: Pick<Storage, "getItem"> | null = typeof window === "undefined"
    ? null
    : window.localStorage,
): boolean[] {
  const fallback = emptyChecklistState()
  if (!storage) {
    return fallback
  }

  try {
    const raw = storage.getItem(PLAYBOOK_CHECKLIST_STORAGE_KEY)
    if (!raw) {
      return fallback
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length !== fallback.length) {
      return fallback
    }
    return parsed.map((value) => value === true)
  } catch {
    return fallback
  }
}

export function writeChecklistState(
  checked: boolean[],
  storage: Pick<Storage, "setItem"> | null = typeof window === "undefined"
    ? null
    : window.localStorage,
): void {
  if (!storage) {
    return
  }
  storage.setItem(PLAYBOOK_CHECKLIST_STORAGE_KEY, JSON.stringify(checked))
}

export function countChecked(checked: boolean[]): number {
  return checked.filter(Boolean).length
}
