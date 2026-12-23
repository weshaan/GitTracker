import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
}

type ProvisionBody = {
  email?: unknown
  full_name?: unknown
  github_username?: unknown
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
    return jsonResponse(500, { error: "Mentor provisioning is not configured." })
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
    return jsonResponse(403, { error: "Only administrators can provision mentor accounts." })
  }

  let payload: ProvisionBody
  try {
    payload = (await req.json()) as ProvisionBody
  } catch {
    return jsonResponse(400, { error: "Request body must be JSON." })
  }

  const email = readTrimmedString(payload.email).toLowerCase()
  const fullName = readTrimmedString(payload.full_name)
  const githubUsernameRaw = readTrimmedString(payload.github_username)
  const githubUsername = githubUsernameRaw.length > 0 ? githubUsernameRaw : null
  const redirectTo = allowedRedirect(
    readTrimmedString(payload.redirect_to),
    req.headers.get("Origin"),
  )

  if (!isValidEmail(email)) {
    return jsonResponse(400, { error: "Enter a valid email address." })
  }

  if (fullName.length < 1 || fullName.length > 200) {
    return jsonResponse(400, { error: "Mentor name is required." })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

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
    return jsonResponse(409, { error: "A mentor with that email already exists." })
  }

  const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
    email,
    {
      redirectTo: redirectTo ?? undefined,
      data: { full_name: fullName },
    },
  )

  if (inviteError || !invited.user) {
    const message = inviteError?.message?.toLowerCase() ?? ""
    if (message.includes("already") || message.includes("registered")) {
      return jsonResponse(409, { error: "An account with that email already exists." })
    }
    return jsonResponse(500, {
      error:
        "Unable to send the mentor invitation. Confirm that Auth email delivery is configured.",
    })
  }

  const { data: mentor, error: insertError } = await adminClient
    .from("mentors")
    .insert({
      user_id: invited.user.id,
      full_name: fullName,
      github_username: githubUsername,
      email,
      is_active: true,
    })
    .select("id, user_id, full_name, github_username, email, is_active, created_at, updated_at")
    .single()

  if (insertError || !mentor) {
    await adminClient.auth.admin.deleteUser(invited.user.id)
    return jsonResponse(500, { error: "Unable to save the mentor record." })
  }

  return jsonResponse(201, {
    mentor,
    invitation_sent: true,
  })
})
