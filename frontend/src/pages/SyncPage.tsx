import { useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import { formatUtcDateTime } from "@/lib/dates"
import { validateGithubUsername } from "@/lib/github-username"
import { studentDisplayName } from "@/lib/students"
import {
  SYNC_WORKFLOW_URL,
  failedStudentSyncs,
  formatSyncDuration,
  lastSuccessfulRun,
  syncErrorEntries,
  workflowDispatchCommand,
} from "@/lib/sync"
import { listStudents } from "@/services/students"
import { getLastSuccessfulSyncRun, getLatestSyncRun, listSyncRuns } from "@/services/sync"

function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "success" || status === "completed") {
    return "secondary"
  }
  if (status === "failed" || status === "partial_failure" || status === "partial") {
    return "destructive"
  }
  return "outline"
}

export function SyncPage() {
  const [mode, setMode] = useState<"incremental" | "backfill">("incremental")
  const [startDate, setStartDate] = useState("")
  const [username, setUsername] = useState("")
  const [copied, setCopied] = useState<string | null>(null)
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null)

  const state = useAsync(async () => {
    const [latestSync, lastSuccessful, runs, students] = await Promise.all([
      getLatestSyncRun(),
      getLastSuccessfulSyncRun(),
      listSyncRuns(),
      listStudents(),
    ])
    return { latestSync, lastSuccessful, runs, students }
  }, "sync-health")

  const failedStudents = useMemo(
    () => (state.data ? failedStudentSyncs(state.data.students) : []),
    [state.data],
  )

  const usernameError = username.trim() ? validateGithubUsername(username) : null
  const manualCommand = workflowDispatchCommand({
    mode,
    startDate: startDate.trim() || undefined,
    username: username.trim() || undefined,
  })
  const retryCommand = workflowDispatchCommand({
    mode: "incremental",
    failedOnly: true,
  })

  async function copyCommand(command: string) {
    await navigator.clipboard.writeText(command)
    setCopied(command)
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Synchronization" description="Loading synchronization health from Supabase." />
        <LoadingBlock rows={8} />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Synchronization" description="Inspect GitHub synchronization health and history." />
        <ErrorState message={state.error ?? "Unable to load synchronization status."} onRetry={state.reload} />
      </div>
    )
  }

  const { latestSync, lastSuccessful, runs } = state.data
  const successfulFromHistory = lastSuccessful ?? lastSuccessfulRun(runs)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Synchronization"
        description="Daily GitHub collection runs in GitHub Actions. This page reads sync history from Supabase and never uses GitHub or service-role credentials in the browser."
        actions={
          <Button variant="outline" onClick={() => state.reload()}>
            Refresh status
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Last successful sync</CardTitle>
            <CardDescription>
              {successfulFromHistory
                ? formatUtcDateTime(successfulFromHistory.completed_at ?? successfulFromHistory.started_at)
                : "No successful synchronization has been recorded yet."}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Last attempted sync</CardTitle>
            <CardDescription>
              {latestSync
                ? formatUtcDateTime(latestSync.started_at)
                : "No synchronization has been attempted yet."}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Current status</CardTitle>
            <CardDescription>
              {latestSync ? (
                <Badge variant={statusVariant(latestSync.status)}>{latestSync.status}</Badge>
              ) : (
                "No synchronization history is available yet."
              )}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Successfully synchronized students</CardTitle>
            <CardDescription>
              {latestSync ? String(latestSync.successful_students) : "—"}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Failed students</CardTitle>
            <CardDescription>{latestSync ? String(latestSync.failed_students) : "—"}</CardDescription>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Last sync duration</CardTitle>
            <CardDescription>
              {latestSync
                ? formatSyncDuration(latestSync.started_at, latestSync.completed_at)
                : "—"}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Manual synchronization</CardTitle>
          <CardDescription>
            Administrators trigger synchronization from GitHub Actions. The dashboard does not run Python
            and does not store a GitHub personal access token or the Supabase service-role key.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <label className="flex min-w-40 flex-col gap-1 text-xs text-muted-foreground">
              Mode
              <select
                className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
                value={mode}
                onChange={(event) => setMode(event.target.value as "incremental" | "backfill")}
              >
                <option value="incremental">Incremental</option>
                <option value="backfill">Backfill</option>
              </select>
            </label>
            <label className="flex min-w-40 flex-col gap-1 text-xs text-muted-foreground">
              Start date
              <Input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </label>
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-muted-foreground">
              Student username
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Optional enrolled GitHub username"
              />
            </label>
          </div>
          {usernameError ? <p className="text-sm text-destructive">{usernameError}</p> : null}
          <p className="rounded-lg bg-muted px-3 py-2 font-mono text-xs break-all">{manualCommand}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                void copyCommand(manualCommand)
              }}
              disabled={Boolean(usernameError) || (mode === "backfill" && !startDate.trim())}
            >
              Copy manual sync command
            </Button>
            <Button variant="outline" asChild>
              <a href={SYNC_WORKFLOW_URL} target="_blank" rel="noreferrer">
                Open GitHub Actions
              </a>
            </Button>
          </div>
          {copied === manualCommand ? (
            <p className="text-xs text-muted-foreground">Manual sync command copied.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Failed student synchronizations</CardTitle>
          <CardDescription>
            Inspect the last error for each student, then retry only the failed students through GitHub Actions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {failedStudents.length === 0 ? (
            <EmptyState
              title="No failed students"
              description="Every recorded student synchronization is idle, in progress, or successful."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>GitHub username</TableHead>
                  <TableHead>Last attempted</TableHead>
                  <TableHead>Retry count</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {failedStudents.map(({ student, state: syncState }) => (
                  <TableRow key={student.id}>
                    <TableCell>
                      <Link to={`/students/${student.id}`} className="underline-offset-4 hover:underline">
                        {studentDisplayName(student)}
                      </Link>
                    </TableCell>
                    <TableCell>{student.github_username}</TableCell>
                    <TableCell>{formatUtcDateTime(syncState.last_synced_at)}</TableCell>
                    <TableCell>{syncState.retry_count}</TableCell>
                    <TableCell className="max-w-md whitespace-normal">
                      {syncState.error_message ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="rounded-lg bg-muted px-3 py-2 font-mono text-xs break-all">{retryCommand}</p>
          <Button
            variant="outline"
            onClick={() => {
              void copyCommand(retryCommand)
            }}
            disabled={failedStudents.length === 0}
          >
            Retry failed students
          </Button>
          {copied === retryCommand ? (
            <p className="text-xs text-muted-foreground">Failed-student retry command copied.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Synchronization history</CardTitle>
          <CardDescription>Each GitHub Actions or CLI run is recorded in sync_runs.</CardDescription>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <EmptyState
              title="No synchronization history"
              description="Run the first backfill from GitHub Actions or the Python CLI to populate this table."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Run ID</TableHead>
                  <TableHead>Start time</TableHead>
                  <TableHead>Completion time</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Successful students</TableHead>
                  <TableHead>Failed students</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run) => {
                  const errors = syncErrorEntries(run.error_summary)
                  return (
                    <TableRow key={run.id}>
                      <TableCell className="font-mono text-xs">{run.id}</TableCell>
                      <TableCell>{formatUtcDateTime(run.started_at)}</TableCell>
                      <TableCell>{formatUtcDateTime(run.completed_at)}</TableCell>
                      <TableCell>{formatSyncDuration(run.started_at, run.completed_at)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(run.status)}>{run.status}</Badge>
                      </TableCell>
                      <TableCell>{run.successful_students}</TableCell>
                      <TableCell>{run.failed_students}</TableCell>
                      <TableCell>
                        {errors.length > 0 ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setExpandedRunId((current) => (current === run.id ? null : run.id))
                            }
                          >
                            {expandedRunId === run.id ? "Hide errors" : "Inspect failures"}
                          </Button>
                        ) : (
                          "—"
                        )}
                        {expandedRunId === run.id ? (
                          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                            {errors.map((entry) => (
                              <li key={`${run.id}-${entry.username}`}>
                                {entry.username}: {entry.message}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
