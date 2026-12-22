import { requireSupabase } from "@/lib/supabase"
import type { MentorRecord } from "@/types/auth"

export type ProvisionMentorInput = {
  email: string
  password: string
  full_name: string
  github_username?: string | null
}

export class MentorProvisionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "MentorProvisionError"
  }
}

export async function provisionMentor(
  input: ProvisionMentorInput,
): Promise<MentorRecord> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke("provision-mentor", {
    body: {
      email: input.email,
      password: input.password,
      full_name: input.full_name,
      github_username: input.github_username ?? null,
    },
  })

  if (error) {
    throw new MentorProvisionError(error.message || "Unable to provision the mentor account.")
  }

  const mentor = data && typeof data === "object" && "mentor" in data
    ? (data as { mentor?: MentorRecord }).mentor
    : undefined

  if (!mentor) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Unable to provision the mentor account."
    throw new MentorProvisionError(message)
  }

  return mentor
}
