export type DatePreset = "7d" | "30d" | "90d" | "all" | "custom"

export type DateRange = {
  preset: DatePreset
  start: string | null
  end: string | null
}

export function utcToday(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function addUtcDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function daysBetweenInclusive(start: string, end: string): number {
  const startMs = Date.parse(`${start}T00:00:00.000Z`)
  const endMs = Date.parse(`${end}T00:00:00.000Z`)
  return Math.floor((endMs - startMs) / 86_400_000) + 1
}

export function rangeFromPreset(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string,
  now = new Date(),
): DateRange {
  const end = utcToday(now)
  if (preset === "all") {
    return { preset, start: null, end: null }
  }
  if (preset === "custom") {
    return {
      preset,
      start: customStart || null,
      end: customEnd || end,
    }
  }
  const days = preset === "7d" ? 7 : preset === "90d" ? 90 : 30
  return { preset, start: addUtcDays(end, -(days - 1)), end }
}

export function previousRange(range: DateRange): DateRange | null {
  if (!range.start || !range.end) {
    return null
  }
  const length = daysBetweenInclusive(range.start, range.end)
  const end = addUtcDays(range.start, -1)
  const start = addUtcDays(end, -(length - 1))
  return { preset: "custom", start, end }
}

export function isDateInRange(value: string | null | undefined, range: DateRange): boolean {
  if (!value) {
    return false
  }
  const day = value.slice(0, 10)
  if (range.start && day < range.start) {
    return false
  }
  if (range.end && day > range.end) {
    return false
  }
  return true
}

export function formatUtcDate(value: string | null | undefined): string {
  if (!value) {
    return "—"
  }
  return value.slice(0, 10)
}

export function formatUtcDateTime(value: string | null | undefined): string {
  if (!value) {
    return "—"
  }
  return `${value.slice(0, 10)} ${value.slice(11, 16)} UTC`
}

export function eachUtcDate(start: string, end: string): string[] {
  const dates: string[] = []
  let current = start
  while (current <= end) {
    dates.push(current)
    current = addUtcDays(current, 1)
  }
  return dates
}

export function startOfUtcDay(isoDate: string): string {
  return `${isoDate}T00:00:00.000Z`
}

export function endOfUtcDay(isoDate: string): string {
  return `${isoDate}T23:59:59.999Z`
}
