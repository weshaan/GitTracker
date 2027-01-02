export function mentorDisplayName(mentor: {
  full_name?: string | null
  email?: string | null
  github_username?: string | null
}): string {
  return (
    mentor.full_name?.trim() ||
    mentor.email?.trim() ||
    mentor.github_username?.trim() ||
    "Mentor"
  )
}

export function mentorAuthorNames(
  mentors: Array<{
    id: string
    full_name?: string | null
    email?: string | null
    github_username?: string | null
  }>,
): Record<string, string> {
  return Object.fromEntries(mentors.map((mentor) => [mentor.id, mentorDisplayName(mentor)]))
}

export function mentoringRecordMentorLabel(
  recordMentorId: string,
  options: {
    authorNames?: Record<string, string>
    authorName?: string
    contextMentorId?: string
  },
): string {
  const mapped = options.authorNames?.[recordMentorId]?.trim()
  if (mapped) {
    return mapped
  }

  const contextName = options.authorName?.trim()
  if (contextName) {
    if (!options.authorNames || !options.contextMentorId || recordMentorId === options.contextMentorId) {
      return contextName
    }
  }

  return mentorDisplayName({})
}