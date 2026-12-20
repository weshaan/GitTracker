import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export type MetricCardItem = {
  label: string
  value: string
  hint?: string | null
}

export function MetricCards({ items }: { items: MetricCardItem[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <Card key={item.label} size="sm">
          <CardHeader>
            <CardDescription>{item.label}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{item.value}</CardTitle>
          </CardHeader>
          {item.hint ? (
            <CardContent>
              <p className="text-xs text-muted-foreground">{item.hint}</p>
            </CardContent>
          ) : null}
        </Card>
      ))}
    </div>
  )
}