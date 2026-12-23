import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AppBrand } from "@/components/layout/AppBrand"
import { FullPageStatus } from "@/components/layout/FullPageStatus"
import { useAuth } from "@/hooks/auth-context"
import { homePathForRole } from "@/lib/auth-errors"
import { requireSupabase } from "@/lib/supabase"

export function SetupPasswordPage() {
  const { status, role } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (status === "loading") {
    return <FullPageStatus title="Checking invitation" description="Please wait while we restore your session." />
  }

  if (status !== "authenticated" || !role) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-muted/40 px-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <AppBrand titleClassName="text-sm font-medium text-muted-foreground" />
            <CardTitle>Invitation required</CardTitle>
            <CardDescription>
              Open the invitation link from your email to set a password. If the link has expired,
              ask an administrator to send a new invitation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full" onClick={() => navigate("/login")}>
              Go to sign in
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const homePath = homePathForRole(role)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password.length < 8) {
      setError("Password must be at least 8 characters.")
      return
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const client = requireSupabase()
      const { error: updateError } = await client.auth.updateUser({ password })
      if (updateError) {
        throw new Error(updateError.message)
      }
      navigate(homePath, { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the password.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <AppBrand titleClassName="text-sm font-medium text-muted-foreground" />
          <CardTitle>Set your password</CardTitle>
          <CardDescription>
            Choose a password for your GitTracker account. Administrators never see this password.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
            {error ? (
              <Alert variant="destructive">
                <AlertTitle>Unable to save password</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? "Saving..." : "Save password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
