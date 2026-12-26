import { Link } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { GsocOrganization } from "@/types/database"
import type { StudentOrganizationActivityRow } from "@/types/organizations"

export function StudentOrganizationSummary({
  rows,
  organizations,
  organizationBasePath,
}: {
  rows: StudentOrganizationActivityRow[]
  organizations: GsocOrganization[]
  organizationBasePath: string
}) {
  const names = new Map(organizations.map((organization) => [organization.id, organization.name]))
  const sorted = [...rows].sort((left, right) => right.merged_pull_requests - left.merged_pull_requests)

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold">GSoC Organizations</h3>
        <p className="text-sm text-muted-foreground">
          Organizations where this student has recorded contribution activity.
        </p>
      </div>
      {sorted.length === 0 ? (
        <EmptyState
          title="No GSoC organization activity"
          description="This student has no mapped contribution activity in a GSoC organization."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Organization</TableHead>
              <TableHead className="text-right">Open PRs</TableHead>
              <TableHead className="text-right">Merged PRs</TableHead>
              <TableHead className="text-right">Closed PRs</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((row) => (
              <TableRow key={row.organization_id}>
                <TableCell>
                  <Link
                    className="underline-offset-4 hover:underline"
                    to={`${organizationBasePath}/${row.organization_id}`}
                  >
                    {names.get(row.organization_id) ?? "Unknown organization"}
                  </Link>
                </TableCell>
                <TableCell className="text-right">{row.open_pull_requests}</TableCell>
                <TableCell className="text-right">{row.merged_pull_requests}</TableCell>
                <TableCell className="text-right">{row.closed_pull_requests}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}
