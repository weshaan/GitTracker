const FORMULA_PREFIX = /^[=+\-@\t\r]/

export function escapeCsvValue(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value)
  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }
  return text
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(escapeCsvValue).join(","),
    ...rows.map((row) => row.map(escapeCsvValue).join(",")),
  ]
  return `${lines.join("\n")}\n`
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export type CsvRow = Record<string, string>

export function parseCsv(text: string): { headers: string[]; rows: CsvRow[]; error: string | null } {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n")
  if (!normalized.trim()) {
    return { headers: [], rows: [], error: "The CSV file is empty." }
  }

  const records: string[][] = []
  let current = ""
  let row: string[] = []
  let inQuotes = false

  for (let index = 0; index < normalized.length; index += 1) {
    const char = normalized[index]
    const next = normalized[index + 1]
    if (inQuotes) {
      if (char === '"' && next === '"') {
        current += '"'
        index += 1
      } else if (char === '"') {
        inQuotes = false
      } else {
        current += char
      }
      continue
    }
    if (char === '"') {
      inQuotes = true
      continue
    }
    if (char === ",") {
      row.push(current)
      current = ""
      continue
    }
    if (char === "\n") {
      row.push(current)
      records.push(row)
      row = []
      current = ""
      continue
    }
    current += char
  }
  row.push(current)
  if (row.some((cell) => cell.length > 0) || records.length === 0) {
    records.push(row)
  }

  if (inQuotes) {
    return { headers: [], rows: [], error: "The CSV file has an unclosed quoted value." }
  }

  const headers = (records[0] ?? []).map((header) => header.trim())
  if (headers.length === 0 || headers.every((header) => !header)) {
    return { headers: [], rows: [], error: "The CSV file is missing a header row." }
  }

  const rows = records.slice(1).flatMap((record) => {
    if (record.every((cell) => !cell.trim())) {
      return []
    }
    const mapped: CsvRow = {}
    headers.forEach((header, index) => {
      mapped[header] = (record[index] ?? "").trim()
    })
    return [mapped]
  })

  return { headers, rows, error: null }
}
