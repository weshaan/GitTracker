import { LogOut } from "lucide-react"

import { NotificationCentre } from "@/components/notifications/NotificationCentre"
import { Button } from "@/components/ui/button"

export function SidebarAccountFooter({
  userLabel,
  onSignOut,
}: {
  userLabel: string
  onSignOut: () => void
}) {
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{userLabel}</p>
        <NotificationCentre />
      </div>
      <Button
        variant="outline"
        className="w-full"
        onClick={() => {
          onSignOut()
        }}
      >
        <LogOut />
        Logout
      </Button>
    </div>
  )
}
