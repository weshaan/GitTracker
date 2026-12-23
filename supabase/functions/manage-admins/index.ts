import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
}

type ManageBody = {
  action?: unknown
  email?: unknown
  full_name?: unknown
  user_id?: unknown
  redirect_to?: unknown
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

function readTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function allowedRedirect(redirectTo: string, origin: string | null): string | null {
  if (!redirectTo) {
    return origin ? `${origin.replace(/\/$/, "")}/setup-password` : null
  }

  try {
    const url = new URL(redirectTo)
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null
    }
    if (origin) {
      const originUrl = new URL(origin)
      if (url.origin !== originUrl.origin) {
        return null
      }
    }
    return `${url.origin}/setup-password`
  } catch {
    return null
  }
}

async function findAuthUserByEmail(
  supabaseUrl: string,
  serviceRoleKey: string,
  email: string,
): Promise<{ id: string; email?: string } | null> {
  const response = await fetch(
    `${supabaseUrl.replace(/\/$/, "")}/auth/v1/admin/users?email=${encodeURIComponent(email)}`,
    {
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
      },
    },
  )
  if (!response.ok) {
    return null
  }
  const payload = (await response.json()) as {
    users?: Array<{ id: string; email?: string }>
    id?: string
    email?: string
  }
  if (payload.id && payload.email?.toLowerCase() === email) {
    return { id: payload.id, email: payload.email }
  }
  const match = payload.users?.find((user) => user.email?.toLowerCase() === email)
  return match ?? null
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." })
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? ""
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(500, { error: "Administrator management is not configured." })
  }

  const authHeader = req.headers.get("Authorization")
  if (!authHeader) {
    return jsonResponse(401, { error: "Authentication required." })
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser()

  if (userError || !user) {
    return jsonResponse(401, { error: "Authentication required." })
  }

  const { data: admin, error: adminError } = await userClient
    .from("admins")
    .select("user_id, is_active")
    .eq("user_id", user.id)
    .maybeSingle()

  if (adminError) {
    return jsonResponse(500, { error: "Unable to verify administrator access." })
  }

  if (!admin || admin.is_active === false) {
    return jsonResponse(403, { error: "Only administrators can manage administrator accounts." })
  }

  let payload: ManageBody
  try {
    payload = (await req.json()) as ManageBody
  } catch {
    return jsonResponse(400, { error: "Request body must be JSON." })
  }

  const action = readTrimmedString(payload.action)
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  if (action === "provision") {
    const email = readTrimmedString(payload.email).toLowerCase()
    const fullNameRaw = readTrimmedString(payload.full_name)
    const fullName = fullNameRaw.length > 0 ? fullNameRaw : null
    const redirectTo = allowedRedirect(
      readTrimmedString(payload.redirect_to),
      req.headers.get("Origin"),
    )

    if (!isValidEmail(email)) {
      return jsonResponse(400, { error: "Enter a valid email address." })
    }
    if (fullName && (fullName.length < 1 || fullName.length > 200)) {
      return jsonResponse(400, { error: "Administrator name must be 200 characters or fewer." })
    }
    if (email === (user.email ?? "").toLowerCase()) {
      return jsonResponse(400, { error: "You cannot promote your own account." })
    }

    const { data: existingAdmin, error: existingAdminError } = await adminClient
      .from("admins")
      .select("user_id")
      .ilike("email", email)
      .maybeSingle()
    if (existingAdminError) {
      return jsonResponse(500, { error: "Unable to check existing administrator accounts." })
    }
    if (existingAdmin) {
      return jsonResponse(409, { error: "That email already belongs to an administrator." })
    }

    const { data: existingMentor, error: existingMentorError } = await adminClient
      .from("mentors")
      .select("id")
      .ilike("email", email)
      .maybeSingle()
    if (existingMentorError) {
      return jsonResponse(500, { error: "Unable to check existing mentor accounts." })
    }
    if (existingMentor) {
      return jsonResponse(409, { error: "A mentor cannot also be an administrator." })
    }

    const existingUser = await findAuthUserByEmail(supabaseUrl, serviceRoleKey, email)
    let userId = existingUser?.id ?? null
    let invitationSent = false

    if (!userId) {
      const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
        email,
        {
          redirectTo: redirectTo ?? undefined,
          data: fullName ? { full_name: fullName } : undefined,
        },
      )
      if (inviteError || !invited.user) {
        const message = inviteError?.message?.toLowerCase() ?? ""
        if (message.includes("already") || message.includes("registered")) {
          return jsonResponse(409, { error: "An account with that email already exists." })
        }
        return jsonResponse(500, {
          error:
            "Unable to send the administrator invitation. Confirm that Auth email delivery is configured.",
        })
      }
      userId = invited.user.id
      invitationSent = true
    }

    const { data: created, error: insertError } = await adminClient
      .from("admins")
      .insert({
        user_id: userId,
        email,
        full_name: fullName,
        is_active: true,
      })
      .select("user_id, email, full_name, is_active, created_at")
      .single()

    if (insertError || !created) {
      if (invitationSent && userId) {
        await adminClient.auth.admin.deleteUser(userId)
      }
      return jsonResponse(500, { error: "Unable to save the administrator record." })
    }

    return jsonResponse(201, {
      admin: created,
      invitation_sent: invitationSent,
    })
  }

  const targetUserId = readTrimmedString(payload.user_id)
  if (!targetUserId) {
    return jsonResponse(400, { error: "Administrator account is required." })
  }

  const { data: target, error: targetError } = await adminClient
    .from("admins")
    .select("user_id, email, full_name, is_active, created_at")
    .eq("user_id", targetUserId)
    .maybeSingle()

  if (targetError) {
    return jsonResponse(500, { error: "Unable to load the administrator account." })
  }
  if (!target) {
    return jsonResponse(404, { error: "Administrator account not found." })
  }

  if (action === "deactivate" || action === "revoke") {
    const { count, error: countError } = await adminClient
      .from("admins")
      .select("user_id", { count: "exact", head: true })
      .eq("is_active", true)
    if (countError) {
      return jsonResponse(500, { error: "Unable to verify remaining administrators." })
    }
    if (target.is_active && (count ?? 0) <= 1) {
      return jsonResponse(409, {
        error: "The last active administrator cannot be deactivated or revoked.",
      })
    }
  }

  if (action === "deactivate") {
    const { data: updated, error: updateError } = await adminClient
      .from("admins")
      .update({ is_active: false })
      .eq("user_id", targetUserId)
      .select("user_id, email, full_name, is_active, created_at")
      .single()
    if (updateError || !updated) {
      const message = updateError?.message ?? ""
      if (message.includes("last active administrator")) {
        return jsonResponse(409, { error: "The last active administrator cannot be deactivated or revoked." })
      }
      return jsonResponse(500, { error: "Unable to deactivate the administrator." })
    }
    return jsonResponse(200, { admin: updated })
  }

  if (action === "reactivate") {
    const { data: updated, error: updateError } = await adminClient
      .from("admins")
      .update({ is_active: true })
      .eq("user_id", targetUserId)
      .select("user_id, email, full_name, is_active, created_at")
      .single()
    if (updateError || !updated) {
      return jsonResponse(500, { error: "Unable to reactivate the administrator." })
    }
    return jsonResponse(200, { admin: updated })
  }

  if (action === "revoke") {
    const { error: deleteError } = await adminClient
      .from("admins")
      .delete()
      .eq("user_id", targetUserId)
    if (deleteError) {
      const message = deleteError.message ?? ""
      if (message.includes("last active administrator")) {
        return jsonResponse(409, { error: "The last active administrator cannot be deactivated or revoked." })
      }
      return jsonResponse(500, { error: "Unable to revoke administrator access." })
    }
    return jsonResponse(200, { revoked: true, user_id: targetUserId })
  }

  return jsonResponse(400, { error: "Unknown administrator action." })
})
