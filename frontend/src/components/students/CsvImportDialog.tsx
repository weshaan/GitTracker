import { useState } from "react"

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
import { previewCsvEnrollment, type CsvPreviewRow } from "@/lib/enrollment"
import type { Cohort } from "@/types/database"

type CsvImportDialogProps = {
  open: boolean
  cohorts: Cohort[]
  existingUsernames: string[]
  importing: boolean
  result: { succeeded: string[]; failed: Array<{ username: string; error: string }> } | null
  onOpenChange: (open: boolean) => void
  onImport: (rows: CsvPreviewRow[]) => Promise<void>
}

export function CsvImportDialog({
  open,
  cohorts,
  existingUsernames,
  importing,
  result,
  onOpenChange,
  onImport,
}: CsvImportDialogProps) {
  const [fileError, setFileError] = useState<string | null>(null)
  const [rows, setRows] = useState<CsvPreviewRow[]>([])

  async function handleFile(file: File | undefined) {
    setFileError(null)
    setRows([])
    if (!file) {
      return
    }
    const text = await file.text()
    const preview = previewCsvEnrollment(
      text,
      existingUsernames,
      cohorts.map((cohort) => cohort.name),
    )
    setFileError(preview.fileError)
    setRows(preview.rows)
  }

  const validRows = rows.filter((row) => row.valid)
  const invalidRows = rows.filter((row) => !row.valid)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import students from CSV</DialogTitle>
          <DialogDescription>
            Required columns: student_name, github_username, cohort_name, enrolled_at. Invalid rows stay visible and are not imported.
          </DialogDescription>
        </DialogHeader>
        <Input
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => {
            void handleFile(event.target.files?.[0])
          }}
        />
        {fileError ? (
          <Alert variant="destructive">
            <AlertTitle>CSV could not be read</AlertTitle>
            <AlertDescription>{fileError}</AlertDescription>
          </Alert>
        ) : null}
        {rows.length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {validRows.length} valid row{validRows.length === 1 ? "" : "s"}, {invalidRows.length} invalid.
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Line</TableHead>
                  <TableHead>Student name</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead>Cohort</TableHead>
                  <TableHead>Enrolled</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={`${row.line}-${row.githubUsername}`}>
                    <TableCell>{row.line}</TableCell>
                    <TableCell>{row.fullName || "—"}</TableCell>
                    <TableCell>{row.githubUsername || "—"}</TableCell>
                    <TableCell>{row.cohortName || "—"}</TableCell>
                    <TableCell>{row.enrolledAt || "—"}</TableCell>
                    <TableCell>{row.valid ? "Ready" : row.errors.join(" ")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {result ? (
          <Alert>
            <AlertTitle>Import summary</AlertTitle>
            <AlertDescription>
              {result.succeeded.length} imported, {result.failed.length} failed.
              {result.failed.length > 0
                ? ` Failures: ${result.failed.map((item) => `${item.username}: ${item.error}`).join("; ")}`
                : ""}
            </AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            disabled={importing || rows.length === 0}
            onClick={() => {
              void onImport(rows)
            }}
          >
            {importing ? "Importing..." : `Import ${validRows.length} valid rows`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
