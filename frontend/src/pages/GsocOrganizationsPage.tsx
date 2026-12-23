import { useMemo, useState } from "react"

import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { Badge } from "@/components/ui/badge"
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
import { repositoryIdentity } from "@/lib/gsoc-github"
import {
  buildGsocImportPreview,
  visibleRepositories,
  type GsocImportPreviewRow,
} from "@/lib/gsoc-import"
import { paginate } from "@/lib/pagination"
import { fetchGsocOrganizationsForImport } from "@/services/gsoc-api"
import {
  addGsocRepository,
  addGsocVerifiedOwner,
  listGsocOrganizations,
  organizationRepositoryCount,
  removeGsocRepository,
  removeGsocVerifiedOwner,
  saveImportedGsocOrganizations,
} from "@/services/gsoc-organizations"
import type { GsocOrganization, GsocRepository } from "@/types/database"

const PAGE_SIZE = 12

export function GsocOrganizationsPage({ readOnly = false }: { readOnly?: boolean }) {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewRows, setPreviewRows] = useState<GsocImportPreviewRow[]>([])
  const [importing, setImporting] = useState(false)
  const [savingImport, setSavingImport] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importSummary, setImportSummary] = useState<string | null>(null)
  const [editing, setEditing] = useState<GsocOrganization | null>(null)
  const [newRepository, setNewRepository] = useState("")
  const [newOwner, setNewOwner] = useState("")
  const [repositoryError, setRepositoryError] = useState<string | null>(null)
  const [savingRepository, setSavingRepository] = useState(false)

  const state = useAsync(() => listGsocOrganizations(), "gsoc-organizations")

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    const rows = state.data ?? []
    if (!query) {
      return rows
    }
    return rows.filter((row) => {
      if (row.name.toLowerCase().includes(query)) {
        return true
      }
      if ((row.verified_owners ?? []).some((owner) => owner.includes(query))) {
        return true
      }
      return visibleRepositories(row.gsoc_repositories).some((repository) =>
        repositoryIdentity(repository.github_owner, repository.github_repo).includes(query),
      )
    })
  }, [search, state.data])

  async function handlePreviewImport() {
    setImporting(true)
    setImportError(null)
    setImportSummary(null)
    try {
      const imported = await fetchGsocOrganizationsForImport()
      setPreviewRows(buildGsocImportPreview(imported, state.data ?? []))
      setPreviewOpen(true)
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : "Unable to fetch GSoC organisations.")
    } finally {
      setImporting(false)
    }
  }

  async function handleConfirmImport() {
    setSavingImport(true)
    setImportError(null)
    try {
      const result = await saveImportedGsocOrganizations(previewRows)
      setPreviewOpen(false)
      setImportSummary(
        `Imported ${previewRows.length} organisations: ${result.insertedOrganizations} new, ${result.updatedOrganizations} updated, ${result.insertedRepositories} repositories registered.`,
      )
      state.reload()
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : "Unable to save imported organisations.")
    } finally {
      setSavingImport(false)
    }
  }

  function openEditor(organization: GsocOrganization) {
    setEditing(organization)
    setNewRepository("")
    setNewOwner("")
    setRepositoryError(null)
  }

  async function refreshEditor(organizationId: string) {
    const refreshed = await listGsocOrganizations()
    setEditing(refreshed.find((row) => row.id === organizationId) ?? null)
    state.reload()
  }

  async function handleAddRepository() {
    if (!editing) {
      return
    }
    setSavingRepository(true)
    setRepositoryError(null)
    try {
      await addGsocRepository(editing.id, newRepository)
      setNewRepository("")
      await refreshEditor(editing.id)
    } catch (caught) {
      setRepositoryError(caught instanceof Error ? caught.message : "Unable to add the repository.")
    } finally {
      setSavingRepository(false)
    }
  }

  async function handleRemoveRepository(repository: GsocRepository) {
    if (!editing) {
      return
    }
    setSavingRepository(true)
    setRepositoryError(null)
    try {
      await removeGsocRepository(repository.id)
      await refreshEditor(editing.id)
    } catch (caught) {
      setRepositoryError(caught instanceof Error ? caught.message : "Unable to remove the repository.")
    } finally {
      setSavingRepository(false)
    }
  }

  async function handleAddOwner() {
    if (!editing) {
      return
    }
    setSavingRepository(true)
    setRepositoryError(null)
    try {
      await addGsocVerifiedOwner(editing.id, newOwner)
      setNewOwner("")
      await refreshEditor(editing.id)
    } catch (caught) {
      setRepositoryError(caught instanceof Error ? caught.message : "Unable to verify the GitHub owner.")
    } finally {
      setSavingRepository(false)
    }
  }

  async function handleRemoveOwner(owner: string) {
    if (!editing) {
      return
    }
    setSavingRepository(true)
    setRepositoryError(null)
    try {
      await removeGsocVerifiedOwner(editing.id, owner)
      await refreshEditor(editing.id)
    } catch (caught) {
      setRepositoryError(caught instanceof Error ? caught.message : "Unable to remove the verified GitHub owner.")
    } finally {
      setSavingRepository(false)
    }
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="GSoC organisations" description="Loading imported GSoC organisations." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="GSoC organisations"
          description={
            readOnly
              ? "Registered GSoC organisations, repositories, and verified GitHub owners."
              : "Import GSoC organisations and register repositories."
          }
        />
        <ErrorState message={state.error ?? "Unable to load GSoC organisations."} onRetry={state.reload} />
      </div>
    )
  }

  const paged = paginate(filtered, page, PAGE_SIZE)
  const registeredCount = state.data.reduce(
    (total, organization) => total + organizationRepositoryCount(organization),
    0,
  )
  const verifiedOwnerCount = state.data.reduce(
    (total, organization) => total + (organization.verified_owners?.length ?? 0),
    0,
  )
  const previewRepositoryCount = previewRows.reduce((total, row) => total + row.repositories.length, 0)
  const editingRepositories = visibleRepositories(editing?.gsoc_repositories)

  return (
    <div className="space-y-6">
      <PageHeader
        title="GSoC organisations"
        description={
          readOnly
            ? "View organisations that participated in GSoC from 2022 to 2026, including registered repositories and verified GitHub owners."
            : "Import organisations that participated in GSoC from 2022 to 2026, then register exact repositories or verify GitHub owners."
        }
        actions={
          readOnly ? undefined : (
            <Button onClick={() => void handlePreviewImport()} disabled={importing}>
              {importing ? "Fetching archive…" : "Import from GSoC API"}
            </Button>
          )
        }
      />

      {readOnly ? null : importError ? <ErrorState message={importError} onRetry={() => void handlePreviewImport()} /> : null}
      {readOnly || !importSummary ? null : <p className="text-sm text-muted-foreground">{importSummary}</p>}

      <p className="text-sm text-muted-foreground">
        {state.data.length} imported organisation{state.data.length === 1 ? "" : "s"} · {registeredCount} registered
        repositor{registeredCount === 1 ? "y" : "ies"} · {verifiedOwnerCount} verified owner
        {verifiedOwnerCount === 1 ? "" : "s"}. Exact registered repositories count as GSoC, and every stored repository
        of a verified owner also counts.
      </p>

      <label className="flex max-w-md flex-col gap-1 text-xs text-muted-foreground">
        Search
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
          placeholder="Organisation, repository, or owner"
        />
      </label>

      {state.data.length === 0 ? (
        <EmptyState
          title="No organisations imported"
          description={
            readOnly
              ? "An administrator has not imported GSoC organisations yet."
              : "Import 2022–2026 organisations from the GSoC Organizations API. Nothing is saved until you confirm the preview."
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matching organisations" description="Adjust the search to see imported organisations." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organisation</TableHead>
                <TableHead>Years</TableHead>
                <TableHead>Repositories</TableHead>
                <TableHead>Registered repositories</TableHead>
                <TableHead>Verified owners</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((organization) => {
                const repositories = visibleRepositories(organization.gsoc_repositories)
                return (
                  <TableRow key={organization.id}>
                    <TableCell>{organization.name}</TableCell>
                    <TableCell>{organization.participation_years.join(", ")}</TableCell>
                    <TableCell>{repositories.length}</TableCell>
                    <TableCell className="max-w-md truncate">
                      {repositories.length > 0
                        ? repositories
                            .map((repository) =>
                              repositoryIdentity(repository.github_owner, repository.github_repo),
                            )
                            .join(", ")
                        : "—"}
                    </TableCell>
                    <TableCell className="max-w-xs truncate">
                      {(organization.verified_owners ?? []).length > 0
                        ? organization.verified_owners.join(", ")
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" onClick={() => openEditor(organization)}>
                        {readOnly ? "View" : "Manage"}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <PaginationBar page={page} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
        </>
      )}

      {readOnly ? null : (
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[85vh] overflow-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Confirm GSoC import</DialogTitle>
            <DialogDescription>
              {previewRows.length} unique organisations and {previewRepositoryCount} extracted repositories from
              2022–2026. Re-importing updates years, adds new repositories, and keeps manually added or removed
              repositories.
            </DialogDescription>
          </DialogHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organisation</TableHead>
                <TableHead>Years</TableHead>
                <TableHead>Extracted repositories</TableHead>
                <TableHead>Existing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {previewRows.slice(0, 25).map((row) => (
                <TableRow key={row.name}>
                  <TableCell>{row.name}</TableCell>
                  <TableCell>{row.participation_years.join(", ")}</TableCell>
                  <TableCell>{row.repositories.length}</TableCell>
                  <TableCell>{row.existing ? "Update" : "New"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {previewRows.length > 25 ? (
            <p className="text-xs text-muted-foreground">Showing 25 of {previewRows.length} organisations.</p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleConfirmImport()} disabled={savingImport}>
              {savingImport ? "Saving…" : "Confirm import"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[85vh] overflow-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.name ?? "GSoC repositories"}</DialogTitle>
            <DialogDescription>
              {readOnly
                ? "Registered GitHub repositories and verified owners for this organisation."
                : "Register exact GitHub repositories, or verify a GitHub owner so every stored repository of that owner counts as GSoC."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {editingRepositories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No GitHub repository identified yet. Add one manually using owner/name or a GitHub URL.
              </p>
            ) : (
              editingRepositories.map((repository) => (
                <div key={repository.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {repositoryIdentity(repository.github_owner, repository.github_repo)}
                  </span>
                  <Badge variant={repository.added_manually ? "default" : "outline"}>
                    {repository.added_manually ? "Manual" : "Extracted"}
                  </Badge>
                  {repository.source_year ? (
                    <span className="text-xs text-muted-foreground">{repository.source_year}</span>
                  ) : null}
                  {repository.source_project ? (
                    <span className="max-w-xs truncate text-xs text-muted-foreground">{repository.source_project}</span>
                  ) : null}
                  {readOnly ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleRemoveRepository(repository)}
                      disabled={savingRepository}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              ))
            )}
            {readOnly ? null : (
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Add repository
                  <Input
                    value={newRepository}
                    onChange={(event) => setNewRepository(event.target.value)}
                    placeholder="owner/repository or GitHub URL"
                  />
                </label>
                <Button variant="outline" onClick={() => void handleAddRepository()} disabled={savingRepository}>
                  Add repository
                </Button>
              </div>
            )}
            <div className="space-y-2 border-t pt-3">
              <p className="text-sm font-medium">Verified owners</p>
              <p className="text-xs text-muted-foreground">
                All stored repositories of a verified owner count as GSoC, including repositories that were not
                registered individually.
              </p>
              {(editing?.verified_owners ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No verified owners yet.</p>
              ) : (
                (editing?.verified_owners ?? []).map((owner) => (
                  <div key={owner} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{owner}</span>
                    <Badge>Verified</Badge>
                    {readOnly ? null : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleRemoveOwner(owner)}
                        disabled={savingRepository}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                ))
              )}
              {readOnly ? null : (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    Verify GitHub owner
                    <Input
                      value={newOwner}
                      onChange={(event) => setNewOwner(event.target.value)}
                      placeholder="owner or GitHub URL"
                    />
                  </label>
                  <Button variant="outline" onClick={() => void handleAddOwner()} disabled={savingRepository}>
                    Verify owner
                  </Button>
                </div>
              )}
            </div>
            {repositoryError ? <p className="text-sm text-destructive">{repositoryError}</p> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
