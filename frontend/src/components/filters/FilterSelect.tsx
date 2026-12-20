import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type Option = {
  value: string
  label: string
}

type FilterSelectProps = {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  className?: string
}

export function FilterSelect({ label, value, options, onChange, className }: FilterSelectProps) {
  return (
    <label className={className ?? "flex min-w-36 flex-col gap-1 text-xs text-muted-foreground"}>
      {label}
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full min-w-36 bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}
