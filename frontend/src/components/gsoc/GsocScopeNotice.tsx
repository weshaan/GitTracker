import { useNavigate } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"

export function GsocScopeNotice({
  organizationCount,
  registeredRepositoryCount,
  verifiedOwnerCount,
  organizationsPath = "/gsoc-organizations",
  actionLabel = "Manage GSoC organisations",
}: {
  organizationCount: number
  registeredRepositoryCount: number
  verifiedOwnerCount: number
  organizationsPath?: string
  actionLabel?: string
}) {
  const navigate = useNavigate()

  if (organizationCount === 0) {
    return (
      <EmptyState
        title="No GSoC organisations imported"
        description="Import organisations from the GSoC archive, then register repositories or verify GitHub owners."
        actionLabel={actionLabel}
        onAction={() => navigate(organizationsPath)}
      />
    )
  }

  if (registeredRepositoryCount === 0 && verifiedOwnerCount === 0) {
    return (
      <EmptyState
        title="No GSoC repositories or verified owners"
        description="GSoC mode counts exact registered repositories, plus every stored repository of a verified GitHub owner."
        actionLabel={actionLabel}
        onAction={() => navigate(organizationsPath)}
      />
    )
  }

  return null
}
