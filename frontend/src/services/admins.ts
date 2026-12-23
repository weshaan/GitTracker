import { fetchAllRows, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { AdminRecord } from "@/types/auth"

export class AdminManageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AdminManageError"
  }
}

const ADMIN_SELECT = "user_id, email, full_name, is_active, created_at"

export async function listAdmins(): Promise<AdminRecord[]> {
  const client = requireSupabase()
  return fetchAllRows<AdminRecord>((from, to) =>
    client.from("admins").select(ADMIN_SELECT).order("created_at").range(from, to),
  )
}

async function readFunctionError(error: unknown, data: unknown): Promise<string> {
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    return data.error
  }

  if (error && typeof error === "object" && "context" in error) {
    const context = (error as { context?: Response }).context
    if (context) {
      try {
        const payload = (await context.json()) as { error?: string }
        if (payload.error) {
          return payload.error
        }
      } catch {
        // Fall through to the generic function error.
      }
    }
  }

  if (error instanceof Error && error.message) {
    return error.message
  }

  return "Unable to update administrator access."
}

async function invokeAdminAction(body: Record<string, unknown>): Promise<AdminRecord | null> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke("manage-admins", { body })
  if (error) {
    throw new AdminManageError(await readFunctionError(error, data))
  }
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    throw new AdminManageError(data.error)
  }
  if (data && typeof data === "object" && "admin" in data) {
    return (data as { admin: AdminRecord }).admin
  }
  return null
}

export async function provisionAdmin(input: {
  email: string
  fullName: string
}): Promise<AdminRecord> {
  const email = input.email.trim()
  if (!email) {
    throw new AdminManageError("Email is required.")
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AdminManageError("Enter a valid email address.")
  }

  const admin = await invokeAdminAction({
    action: "provision",
    email,
    full_name: input.fullName.trim() || null,
    redirect_to: `${window.location.origin}/setup-password`,
  })
  if (!admin) {
    throw new AdminManageError("Unable to add the administrator.")
  }
  return admin
}

export async function setAdminActive(userId: string, isActive: boolean): Promise<void> {
  await invokeAdminAction({
    action: isActive ? "reactivate" : "deactivate",
    user_id: userId,
  })
}

export async function revokeAdmin(userId: string): Promise<void> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke("manage-admins", {
    body: { action: "revoke", user_id: userId },
  })
  if (error) {
    throw new AdminManageError(await readFunctionError(error, data))
  }
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    throw new AdminManageError(data.error)
  }
}

export async function getOwnAdminRecord(userId: string): Promise<AdminRecord | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("admins")
    .select(ADMIN_SELECT)
    .eq("user_id", userId)
    .maybeSingle()
  throwIfError(error, "Unable to load the administrator record.")
  return data
}
