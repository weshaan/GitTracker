export type ActivityType = "pull_request" | "issue" | "commit" | "review"

export type ActivityEvent = {
  id: string
  studentId: string | null
  studentName: string
  githubUsername: string
  type: ActivityType
  repository: string
  repositoryUrl: string | null
  title: string
  occurredAt: string
  htmlUrl: string | null
}

export function activityTypeLabel(type: ActivityType): string {
  switch (type) {
    case "pull_request":
      return "Pull request"
    case "issue":
      return "Issue"
    case "commit":
      return "Commit"
    case "review":
      return "Review"
  }
}

export function mergeActivityEvents(events: ActivityEvent[]): ActivityEvent[] {
  return [...events].sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
}

export function filterActivityEvents(
  events: ActivityEvent[],
  type: ActivityType | "all",
): ActivityEvent[] {
  if (type === "all") {
    return events
  }
  return events.filter((event) => event.type === type)
}
