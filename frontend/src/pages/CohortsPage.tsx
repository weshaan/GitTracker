import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"

import { ActiveBadge } from "@/components/dashboard/StatusBadge"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
import { createCohort, listCohorts, updateCohort } from "@/services/cohorts"
import { listStudents } from "@/services/students"
import type { Cohort } from "@/types/database"

type CohortForm = {
  name: string
  startDate: string
  endDate: string
  isActive: boolean
}

const emptyForm: CohortForm = {
  name: "",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  isActive: true,
}

export function CohortsPage() {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Cohort | null>(null)
  const [form, setForm] = useState<CohortForm>(emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const state = useAsync(async () => {
    const [cohorts, students] = await Promise.all([listCohorts(), listStudents()])
    return { cohorts, students }
  }, "cohorts")

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setFormError(null)
    setOpen(true)
  }

  function openEdit(cohort: Cohort) {
    setEditing(cohort)
    setForm({
      name: cohort.name,
      startDate: cohort.start_date,
      endDate: cohort.end_date ?? "",
      isActive: cohort.is_active,
    })
    setFormError(null)
    setOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.name.trim()) {
      setFormError("Cohort name is required.")
      return
    }
    if (form.endDate && form.endDate < form.startDate) {
      setFormError("End date must be on or after the start date.")
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const input = {
        name: form.name,
        startDate: form.startDate,
        endDate: form.endDate || null,
        isActive: form.isActive,
      }
      if (editing) {
        await updateCohort(editing.id, input)
      } else {
        await createCohort(input)
      }
      setOpen(false)
      state.reload()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save the cohort.")
    } finally {
      setSaving(false)
    }
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Cohorts" description="Loading cohorts." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Cohorts" description="Create and manage student cohorts." />
        <ErrorState message={state.error ?? "Unable to load cohorts."} onRetry={state.reload} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cohorts"
        description="Cohorts group enrolled students. Deactivate a cohort to retire it without deleting historical student records."
        actions={<Button onClick={openCreate}>Create cohort</Button>}
      />

      {state.data.cohorts.length === 0 ? (
        <EmptyState
          title="No cohort selected"
          description="Create a cohort before enrolling students."
          actionLabel="Create cohort"
          onAction={openCreate}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Start</TableHead>
              <TableHead>End</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Students</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.data.cohorts.map((cohort) => {
              const count = state.data!.students.filter((student) => student.cohort_id === cohort.id).length
              return (
                <TableRow key={cohort.id}>
                  <TableCell>
                    <Link to={`/cohorts/${cohort.id}`} className="underline-offset-4 hover:underline">
                      {cohort.name}
                    </Link>
                  </TableCell>
                  <TableCell>{formatUtcDate(cohort.start_date)}</TableCell>
                  <TableCell>{formatUtcDate(cohort.end_date)}</TableCell>
                  <TableCell>
                    <ActiveBadge active={cohort.is_active} />
                  </TableCell>
                  <TableCell>{count}</TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => openEdit(cohort)}>
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      <Card size="sm">
        <CardHeader>
          <CardTitle>Historical records</CardTitle>
          <CardDescription>
            Cohorts are deactivated instead of deleted so student enrollment and contribution history remain intact.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit cohort" : "Create cohort"}</DialogTitle>
              <DialogDescription>Set the cohort name, dates, and active status.</DialogDescription>
            </DialogHeader>
            {formError ? (
              <Alert variant="destructive">
                <AlertTitle>Unable to save cohort</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="cohort-name">Name</Label>
              <Input
                id="cohort-name"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cohort-start">Start date</Label>
              <Input
                id="cohort-start"
                type="date"
                value={form.startDate}
                onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cohort-end">End date</Label>
              <Input
                id="cohort-end"
                type="date"
                value={form.endDate}
                onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.isActive}
                onCheckedChange={(checked) =>
                  setForm((current) => ({ ...current, isActive: checked === true }))
                }
              />
              Active cohort
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save cohort"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
