import { Button } from "@/components/ui/button"
import { useGsocMode } from "@/hooks/gsoc-mode-context"

export function GsocModeToggle() {
  const { gsocMode, setGsocMode } = useGsocMode()

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-xs text-muted-foreground sm:inline">
        {gsocMode ? "GSoC repositories" : "All open source"}
      </span>
      <Button
        type="button"
        size="sm"
        variant={gsocMode ? "default" : "outline"}
        aria-pressed={gsocMode}
        onClick={() => setGsocMode(!gsocMode)}
      >
        {gsocMode ? "GSoC mode on" : "GSoC mode off"}
      </Button>
    </div>
  )
}
