import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/auth-context"

export function MentorHomePage() {
  const { mentor, signOut } = useAuth()
  const mentorName = mentor?.full_name?.trim() || "Mentor"

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 px-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Welcome, {mentorName}</CardTitle>
          <CardDescription>
            This is your mentor workspace. Student assignments and tracking will
            appear here in a later phase.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            onClick={() => {
              void signOut()
            }}
          >
            Logout
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
