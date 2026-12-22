export function MentorStudentAvatar({
  name,
  avatarUrl,
}: {
  name: string
  avatarUrl: string | null
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        className="size-10 rounded-full object-cover ring-1 ring-foreground/10"
      />
    )
  }

  return (
    <div className="flex size-10 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
      {initials || "?"}
    </div>
  )
}
