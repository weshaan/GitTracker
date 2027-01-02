import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1"

const SLACK_EVENT_LABELS: Record<string, string> = {
  mentor_note_created: "MENTORING NOTE",
  mentor_goal_created: "GOAL",
  mentor_note_commented: "NOTE COMMENT",
  mentor_goal_commented: "GOAL COMMENT",
  student_profile_remark_created: "ADMIN REMARK",
}

const DEFAULT_APP_URL = "https://algo-git-tracker.vercel.app"

type NotificationEvent = {
  id: string
  actor_display_name: string
  event_type: string
  student_id: string | null
  organization_id: string | null
  mentor_id: string | null
  source_type: string
  source_id: string
  context_note_id: string | null
  context_goal_id: string | null
  student_display_name: string
  title: string
  summary: string | null
  created_at: string
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function readBearer(header: string | null): string {
  if (!header) {
    return ""
  }
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() ?? ""
}

function escapeSlack(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
}

function clip(value: string, max = 2800): string {
  const trimmed = value.trim()
  if (trimmed.length <= max) {
    return trimmed
  }
  return `${trimmed.slice(0, max - 1)}…`
}

function formatIst(iso: string): string {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso))
  return `${formatted} IST`
}

function appBaseUrl(): string {
  const configured = Deno.env.get("GITTRACKER_APP_URL")?.trim()
  return (configured || DEFAULT_APP_URL).replace(/\/$/, "")
}

function deepLink(event: NotificationEvent): string | null {
  if (!event.student_id) {
    return null
  }
  const base = appBaseUrl()
  if (event.event_type === "student_profile_remark_created") {
    return `${base}/students/${event.student_id}?openReview=${event.source_id}`
  }
  if (!event.mentor_id) {
    const path = `${base}/students/${event.student_id}`
    if (event.event_type === "mentor_note_created") {
      return `${path}?openNote=${event.source_id}`
    }
    if (event.event_type === "mentor_goal_created") {
      return `${path}?openGoal=${event.source_id}`
    }
    return path
  }
  const path = `${base}/mentors/${event.mentor_id}/students/${event.student_id}`
  if (event.event_type === "mentor_note_created") {
    return `${path}?openNote=${event.source_id}`
  }
  if (event.event_type === "mentor_goal_created") {
    return `${path}?openGoal=${event.source_id}`
  }
  if (event.event_type === "mentor_note_commented" && event.context_note_id) {
    return `${path}?openNote=${event.context_note_id}&focusComment=${event.source_id}`
  }
  if (event.event_type === "mentor_goal_commented" && event.context_goal_id) {
    return `${path}?openGoal=${event.context_goal_id}&focusComment=${event.source_id}`
  }
  return path
}

function field(label: string, value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) {
    return null
  }
  return `*${label}:* ${escapeSlack(trimmed)}`
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." })
  }

  const invokeSecret = Deno.env.get("SLACK_NOTIFY_SECRET")?.trim() ?? ""
  if (!invokeSecret || readBearer(req.headers.get("Authorization")) !== invokeSecret) {
    return jsonResponse(401, { error: "Unauthorized." })
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim() ?? ""
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() ?? ""
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, { error: "Slack notify is not configured." })
  }

  let eventId = ""
  try {
    const body = await req.json()
    eventId = typeof body?.notification_event_id === "string" ? body.notification_event_id.trim() : ""
  } catch {
    return jsonResponse(400, { error: "Invalid request." })
  }
  if (!eventId) {
    return jsonResponse(400, { error: "notification_event_id is required." })
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: claimed, error: claimError } = await admin
    .from("slack_notification_deliveries")
    .update({
      status: "sending",
      attempted_at: new Date().toISOString(),
      error_message: null,
    })
    .eq("notification_event_id", eventId)
    .in("status", ["pending", "failed"])
    .select("notification_event_id, status")
    .maybeSingle()

  if (claimError) {
    return jsonResponse(500, { error: "Unable to claim Slack delivery." })
  }
  if (!claimed) {
    const { data: existing } = await admin
      .from("slack_notification_deliveries")
      .select("status")
      .eq("notification_event_id", eventId)
      .maybeSingle()
    if (existing?.status === "sent" || existing?.status === "skipped" || existing?.status === "sending") {
      return jsonResponse(200, { ok: true, duplicate: true })
    }
    return jsonResponse(404, { error: "Slack delivery not found." })
  }

  const mark = async (status: "sent" | "failed" | "skipped", errorMessage: string | null) => {
    await admin
      .from("slack_notification_deliveries")
      .update({
        status,
        sent_at: status === "sent" ? new Date().toISOString() : null,
        error_message: errorMessage,
      })
      .eq("notification_event_id", eventId)
  }

  const { data: event, error: eventError } = await admin
    .from("notification_events")
    .select(
      "id, actor_display_name, event_type, student_id, organization_id, mentor_id, source_type, source_id, context_note_id, context_goal_id, student_display_name, title, summary, created_at",
    )
    .eq("id", eventId)
    .maybeSingle()

  if (eventError || !event) {
    await mark("failed", "Notification event not found.")
    return jsonResponse(404, { error: "Notification event not found." })
  }

  const label = SLACK_EVENT_LABELS[event.event_type]
  if (!label) {
    await mark("skipped", "Event type is not sent to Slack.")
    return jsonResponse(200, { ok: true, skipped: true })
  }

  const webhookUrl = Deno.env.get("SLACK_WEBHOOK_URL")?.trim() ?? ""
  if (!webhookUrl) {
    await mark("skipped", "SLACK_WEBHOOK_URL is not set.")
    return jsonResponse(200, { ok: true, skipped: true })
  }

  let content = event.summary?.trim() || event.title
  let parentContext: string | null = null
  let organizationId = event.organization_id

  if (event.source_type === "mentor_student_note") {
    const { data: note } = await admin
      .from("mentor_student_notes")
      .select("title, content, organization_id")
      .eq("id", event.source_id)
      .maybeSingle()
    if (note) {
      content = [note.title, note.content].filter(Boolean).join("\n")
      organizationId = note.organization_id ?? organizationId
    }
  } else if (event.source_type === "mentor_student_goal") {
    const { data: goal } = await admin
      .from("mentor_student_goals")
      .select("title, description, organization_id")
      .eq("id", event.source_id)
      .maybeSingle()
    if (goal) {
      content = [goal.title, goal.description].filter(Boolean).join("\n")
      organizationId = goal.organization_id ?? organizationId
    }
  } else if (event.source_type === "mentor_note_admin_comment") {
    const { data: comment } = await admin
      .from("mentor_note_admin_comments")
      .select("content, note_id, goal_id")
      .eq("id", event.source_id)
      .maybeSingle()
    if (comment?.content) {
      content = comment.content
    }
    if (comment?.note_id || event.context_note_id) {
      const { data: note } = await admin
        .from("mentor_student_notes")
        .select("title, content, organization_id")
        .eq("id", comment?.note_id ?? event.context_note_id)
        .maybeSingle()
      if (note) {
        parentContext = [note.title || "Mentoring note", note.content].filter(Boolean).join("\n")
        organizationId = note.organization_id ?? organizationId
      }
    } else if (comment?.goal_id || event.context_goal_id) {
      const { data: goal } = await admin
        .from("mentor_student_goals")
        .select("title, description, organization_id")
        .eq("id", comment?.goal_id ?? event.context_goal_id)
        .maybeSingle()
      if (goal) {
        parentContext = [goal.title, goal.description].filter(Boolean).join("\n")
        organizationId = goal.organization_id ?? organizationId
      }
    }
  } else if (event.source_type === "admin_student_review") {
    const { data: review } = await admin
      .from("admin_student_reviews")
      .select("title, content")
      .eq("id", event.source_id)
      .maybeSingle()
    if (review) {
      content = [review.title, review.content].filter(Boolean).join("\n")
    }
  }

  let cohortName: string | null = null
  if (event.student_id) {
    const { data: student } = await admin
      .from("students")
      .select("cohort_id, cohorts(name)")
      .eq("id", event.student_id)
      .maybeSingle()
    const cohort = student?.cohorts as { name?: string } | { name?: string }[] | null
    cohortName = Array.isArray(cohort) ? cohort[0]?.name ?? null : cohort?.name ?? null
  }

  let organizationName: string | null = null
  if (organizationId) {
    const { data: organization } = await admin
      .from("gsoc_organizations")
      .select("name")
      .eq("id", organizationId)
      .maybeSingle()
    organizationName = organization?.name ?? null
  }

  const link = deepLink(event as NotificationEvent)
  const lines = [
    `*${label}*`,
    field("Student", event.student_display_name),
    field("Actor", event.actor_display_name),
    field("Content", clip(content || event.title)),
    parentContext ? field("Parent", clip(parentContext, 1200)) : null,
    field("Cohort", cohortName),
    field("Organization", organizationName),
    field("Time", formatIst(event.created_at)),
    link ? `<${link}|Open in GitTracker>` : null,
  ].filter((line): line is string => Boolean(line))

  try {
    const slackResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `${label} · ${event.student_display_name}`,
        blocks: [
          {
            type: "section",
            text: { type: "mrkdwn", text: lines.join("\n") },
          },
        ],
      }),
    })
    if (!slackResponse.ok) {
      await mark("failed", `Slack returned ${slackResponse.status}.`)
      return jsonResponse(502, { error: "Slack delivery failed." })
    }
  } catch {
    await mark("failed", "Slack request failed.")
    return jsonResponse(502, { error: "Slack delivery failed." })
  }

  await mark("sent", null)
  return jsonResponse(200, { ok: true })
})
