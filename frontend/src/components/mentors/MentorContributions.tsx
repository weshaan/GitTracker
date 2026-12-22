import { EmptyState } from "@/components/layout/EmptyState"
import { GithubLink } from "@/components/layout/GithubLink"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatUtcDateTime } from "@/lib/dates"
import type { MentorActivityEvent, StudentContributionStats } from "@/lib/mentor-workspace"
import type { Commit, Issue } from "@/types/database"

function activityLabel(type: MentorActivityEvent["type"]): string {
  switch (type) {
    case "pull_request":
      return "Pull request"
    case "issue":
      return "Issue"
    case "commit":
      return "Commit"
  }
}

export function MentorContributions({
  stats,
  issues,
  commits,
  recentActivity,
}: {
  stats: StudentContributionStats
  issues: Issue[]
  commits: Commit[]
  recentActivity: MentorActivityEvent[]
}) {
  const recentIssues = issues.slice(0, 5)
  const recentCommits = commits.slice(0, 5)

  return (
    <section id="contributions" className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Contributions</h3>
        <p className="text-sm text-muted-foreground">
          Issues, commits, and recent GitHub activity from stored tracker records.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Issues opened", String(stats.totalIssues)],
          ["Issues closed", String(stats.closedIssues)],
          ["Recent commits", String(stats.totalCommits)],
          ["Last activity", stats.lastActivityAt ? formatUtcDateTime(stats.lastActivityAt) : "—"],
        ].map(([label, value]) => (
          <Card key={label} size="sm">
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-xl">{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      {recentIssues.length === 0 ? (
        <EmptyState title="No issues" description="This student has no stored issues." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Issue</TableHead>
              <TableHead>Repository</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentIssues.map((issue) => (
              <TableRow key={issue.id}>
                <TableCell className="max-w-xs truncate">
                  <GithubLink href={issue.html_url}>
                    #{issue.number} {issue.title}
                  </GithubLink>
                </TableCell>
                <TableCell>{issue.repositories?.full_name ?? "—"}</TableCell>
                <TableCell>{issue.state}</TableCell>
                <TableCell>{formatUtcDateTime(issue.created_at_github)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {recentCommits.length === 0 ? (
        <EmptyState title="No commits" description="This student has no stored commits." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Commit</TableHead>
              <TableHead>Repository</TableHead>
              <TableHead>Authored</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentCommits.map((commit) => (
              <TableRow key={commit.id}>
                <TableCell className="max-w-xs truncate">
                  <GithubLink href={commit.html_url}>
                    {commit.message.split("\n")[0] || commit.github_sha.slice(0, 7)}
                  </GithubLink>
                </TableCell>
                <TableCell>{commit.repositories?.full_name ?? "—"}</TableCell>
                <TableCell>{formatUtcDateTime(commit.authored_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {recentActivity.length === 0 ? (
        <EmptyState
          title="No recent GitHub activity"
          description="This student has no stored pull requests, issues, or commits."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Activity</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Repository</TableHead>
              <TableHead>When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentActivity.map((event) => (
              <TableRow key={event.id}>
                <TableCell className="max-w-xs truncate">
                  <GithubLink href={event.htmlUrl}>{event.title}</GithubLink>
                </TableCell>
                <TableCell>{activityLabel(event.type)}</TableCell>
                <TableCell>{event.repository}</TableCell>
                <TableCell>{formatUtcDateTime(event.occurredAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}
