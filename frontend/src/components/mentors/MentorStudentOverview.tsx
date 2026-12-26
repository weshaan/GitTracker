import { GithubLink } from "@/components/layout/GithubLink"
import { MentorStudentAvatar } from "@/components/mentors/MentorStudentAvatar"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { mentorStudentDisplayName } from "@/services/mentors"
import type { MentorStudentDetail } from "@/services/mentor-workspace"
import type { StudentContributionStats } from "@/lib/mentor-workspace"

export function MentorStudentOverview({
  student,
  stats,
  organizationName,
  mentorName,
}: {
  student: MentorStudentDetail
  stats: StudentContributionStats
  organizationName: string
  mentorName?: string
}) {
  const displayName = mentorStudentDisplayName(student)
  const profileUrl = student.profile_url ?? `https://github.com/${student.github_username}`

  return (
    <section id="overview" className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-start gap-3">
          <MentorStudentAvatar name={displayName} avatarUrl={student.avatar_url} />
          <div className="min-w-0">
            <CardTitle>{displayName}</CardTitle>
            <CardDescription>
              <GithubLink href={profileUrl}>@{student.github_username}</GithubLink>
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [
            mentorName ? `Total PRs in ${mentorName} orgs` : `Total PRs in ${organizationName}`,
            String(stats.totalPullRequests),
          ],
          ["Merged PRs", String(stats.mergedPullRequests)],
          ["Total commits", String(stats.totalCommits)],
          ["Total issues", String(stats.totalIssues)],
        ].map(([label, value]) => (
          <Card key={label} size="sm">
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-xl">{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
    </section>
  )
}
