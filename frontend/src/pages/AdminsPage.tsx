import { useState } from "react"

import { ActiveBadge } from "@/components/dashboard/StatusBadge"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate } from "@/lib/dates"
import { listAdmins, provisionAdmin, revokeAdmin, setAdminActive } from "@/services/admins"
import type { AdminRecord } from "@/types/auth"

export function AdminsPage() {
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [statusTarget, setStatusTarget] = useState<AdminRecord | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<AdminRecord | null>(null)
  const [revoking, setRevoking] = useState(false)

  const state = useAsync(() => listAdmins(), "admins")
  const admins = state.status === "success" && state.data ? state.data : []
  const activeCount = admins.filter((admin) => admin.is_active !== false).length

  async function handleProvision() {
    setSaving(true)
    setFormError(null)
    try {
      await provisionAdmin({ email, fullName })
      setNotice("Administrator invitation saved.")
      setFormOpen(false)
      setEmail("")
      setFullName("")
      state.reload()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to add the administrator.")
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange() {
    if (!statusTarget) {
      return
    }
    setStatusSaving(true)
    setActionError(null)
    try {
      const nextActive = statusTarget.is_active === false
      await setAdminActive(statusTarget.user_id, nextActive)
      setNotice(
        nextActive
          ? `${statusTarget.email} was reactivated.`
          : `${statusTarget.email} was deactivated.`,
      )
      setStatusTarget(null)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to update administrator status.")
    } finally {
      setStatusSaving(false)
    }
  }

  async function handleRevoke() {
    if (!revokeTarget) {
      return
    }
    setRevoking(true)
    setActionError(null)
    try {
      await revokeAdmin(revokeTarget.user_id)
      setNotice(`${revokeTarget.email} no longer has administrator access.`)
      setRevokeTarget(null)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to revoke administrator access.")
    } finally {
      setRevoking(false)
    }
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Admins" description="Loading administrator accounts." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error") {
    return (
      <div className="space-y-6">
        <PageHeader title="Admins" description="Manage administrator access." />
        <ErrorState message={state.error ?? "Unable to load administrators."} onRetry={state.reload} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admins"
        description="Add administrators by email and manage who can access the administrator console."
        actions={<Button onClick={() => setFormOpen(true)}>Add admin</Button>}
      />

      {notice ? (
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to update administrator</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      {admins.length === 0 ? (
        <EmptyState
          title="No administrators found"
          description="Add an administrator by email. Public registration stays disabled."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Added</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins.map((admin) => {
              const isLastActive = admin.is_active !== false && activeCount <= 1
              return (
                <TableRow key={admin.user_id}>
                  <TableCell>{admin.full_name?.trim() || "—"}</TableCell>
                  <TableCell>{admin.email}</TableCell>
                  <TableCell>
                    <ActiveBadge active={admin.is_active !== false} />
                  </TableCell>
                  <TableCell>{admin.created_at ? formatUtcDate(admin.created_at) : "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isLastActive && admin.is_active !== false}
                        onClick={() => {
                          setActionError(null)
                          setStatusTarget(admin)
                        }}
                      >
                        {admin.is_active === false ? "Reactivate" : "Deactivate"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isLastActive}
                        onClick={() => {
                          setActionError(null)
                          setRevokeTarget(admin)
                        }}
                      >
                        Revoke
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add admin</DialogTitle>
            <DialogDescription>
              The invitation is sent by a server-side process. Administrators set their own password.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="flex flex-col gap-1 text-sm">
              Email
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@example.com"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Name
              <Input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Optional"
              />
            </label>
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleProvision()} disabled={saving}>
              {saving ? "Saving…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.is_active === false ? "Reactivate administrator" : "Deactivate administrator"}
        description={
          statusTarget
            ? statusTarget.is_active === false
              ? `${statusTarget.email} will be able to sign in as an administrator again.`
              : `${statusTarget.email} will lose administrator access until reactivated.`
            : "This administrator account will be updated."
        }
        confirmLabel={statusTarget?.is_active === false ? "Reactivate" : "Deactivate"}
        confirmVariant={statusTarget?.is_active === false ? "default" : "destructive"}
        submitting={statusSaving}
        onOpenChange={(open) => {
          if (!open) {
            setStatusTarget(null)
          }
        }}
        onConfirm={handleStatusChange}
      />
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke administrator access"
        description={
          revokeTarget
            ? `${revokeTarget.email} will be removed from the administrator allowlist.`
            : "This administrator will lose access."
        }
        confirmLabel="Revoke access"
        confirmVariant="destructive"
        submitting={revoking}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeTarget(null)
          }
        }}
        onConfirm={handleRevoke}
      />
    </div>
  )
}
