import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/auth-context"

const placeholderCards = [
  {
    title: "Students",
    description: "Enrollment and GitHub identity tracking will appear here.",
  },
  {
    title: "Contributions",
    description: "Pull requests, issues, commits, and reviews will appear here.",
  },
  {
    title: "Sync status",
    description: "GitHub synchronization health will appear here.",
  },
]

export function DashboardPage() {
  const { user } = useAuth()

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Welcome{user?.email ? `, ${user.email}` : ""}. This milestone provides
          the authenticated admin shell. Contribution data is not collected yet.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {placeholderCards.map((card) => (
          <Card key={card.title}>
            <CardHeader>
              <CardTitle>{card.title}</CardTitle>
              <CardDescription>{card.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">No data yet.</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
