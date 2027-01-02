import type { AdminRecord } from "@/types/auth"

export function adminAuthorNames(admins: AdminRecord[]): Record<string, string> {
  return Object.fromEntries(
    admins.map((admin) => [admin.user_id, admin.full_name?.trim() || admin.email]),
  )
}

export function adminAuthorLabel(
  names: Record<string, string>,
  createdBy: string,
): string {
  return names[createdBy] || "Administrator"
}

export function adminStudentReviewAuthorLabel(
  review: { created_by: string; author_name: string },
  authorNames?: Record<string, string>,
): string {
  const mapped = authorNames?.[review.created_by]?.trim()
  if (mapped) {
    return mapped
  }
  const stored = review.author_name?.trim()
  if (stored) {
    return stored
  }
  return adminAuthorLabel(authorNames ?? {}, review.created_by)
}