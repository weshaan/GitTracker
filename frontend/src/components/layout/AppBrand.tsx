import { APP_TITLE } from "@/lib/app-version"
import { cn } from "@/lib/utils"

type AppBrandProps = {
  className?: string
  iconClassName?: string
  titleClassName?: string
}

export function AppBrand({
  className,
  iconClassName,
  titleClassName,
}: AppBrandProps) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <img
        src="/favicon.svg"
        alt=""
        className={cn("size-8 shrink-0 rounded-md", iconClassName)}
      />
      <span className={cn("font-semibold", titleClassName)}>{APP_TITLE}</span>
    </div>
  )
}
