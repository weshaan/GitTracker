import { queryErrorMessage } from "@/lib/errors"

const PAGE_SIZE = 1000

export async function fetchAllRows<T>(
  loadPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  let from = 0

  for (;;) {
    const { data, error } = await loadPage(from, from + PAGE_SIZE - 1)
    if (error) {
      throw new Error(queryErrorMessage(error))
    }
    const page = (Array.isArray(data) ? data : []) as T[]
    rows.push(...page)
    if (page.length < PAGE_SIZE) {
      break
    }
    from += PAGE_SIZE
  }

  return rows
}

export function throwIfError(error: { message: string } | null, fallback?: string): void {
  if (error) {
    throw new Error(queryErrorMessage(error, fallback))
  }
}

export function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) {
    return null
  }
  return Array.isArray(value) ? (value[0] ?? null) : value
}
