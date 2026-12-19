import { Skeleton } from "@/components/ui/skeleton"

type FullPageStatusProps = {
  title: string
  description: string
}

export function FullPageStatus({ title, description }: FullPageStatusProps) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-3 text-center">
        <Skeleton className="mx-auto h-8 w-40" />
        <h1 className="text-lg font-medium">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}
