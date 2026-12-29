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