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

const DISPLAY_TIMEZONE = "Asia/Kolkata"

function displayDate(value: string): Date | null {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00.000Z`) : new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function istParts(value: string): { date: string; time: string } | null {
  const parsed = displayDate(value)
  if (!parsed) {
    return null
  }
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: DISPLAY_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
  const parts = Object.fromEntries(formatter.formatToParts(parsed).map((part) => [part.type, part.value]))
  const hour = parts.hour === "24" ? "00" : parts.hour
  if (!parts.day || !parts.month || !parts.year || !hour || !parts.minute) {
    return null
  }
  return {
    date: `${parts.day}/${parts.month}/${parts.year}`,
    time: `${hour.padStart(2, "0")}:${parts.minute.padStart(2, "0")}`,
  }
}

export function formatUtcDate(value: string | null | undefined): string {
  if (!value) {
    return "—"
  }
  return istParts(value)?.date ?? value.slice(0, 10)
}

export function formatUtcDateTime(value: string | null | undefined): string {
  if (!value) {
    return "—"
  }
  const parts = istParts(value)
  if (!parts) {
    return "—"
  }
  return `${parts.date} ${parts.time} IST`
}

export function formatCommentTimestamp(
  value: string,
  now = new Date(),
): { display: string; full: string } {
  const full = formatUtcDateTime(value)
  const created = displayDate(value)
  if (!created) {
    return { display: full, full }
  }
  const diffMs = now.getTime() - created.getTime()
  if (diffMs < 60_000) {
    return { display: "Just now", full }
  }
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) {
    return { display: `${minutes}m ago`, full }
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return { display: `${hours}h ago`, full }
  }
  const days = Math.floor(hours / 24)
  if (days < 7) {
    return { display: `${days}d ago`, full }
  }
  const parts = istParts(value)
  return { display: parts?.date ?? full, full }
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
