import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { BookOpen } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  PLAYBOOK_CHECKLIST_GROUPS,
  PLAYBOOK_CHECKLIST_ITEMS,
  PLAYBOOK_CLOSING,
  PLAYBOOK_ORG,
  PLAYBOOK_SECTIONS,
  PLAYBOOK_TITLE,
  type PlaybookBlock,
} from "@/content/playbook"
import { useAuth } from "@/hooks/auth-context"
import {
  countChecked,
  readChecklistState,
  writeChecklistState,
} from "@/lib/playbook-checklist"

function PlaybookTable({
  headers,
  rows,
}: {
  headers: string[]
  rows: string[][]
}) {
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-foreground/10">
      <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
        <thead className="bg-muted/60">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join("|")} className="border-t">
              {row.map((cell, index) => (
                <td
                  key={`${row[0]}-${index}`}
                  className="px-3 py-2 align-top text-muted-foreground first:font-medium first:text-foreground"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ContributionChecklist() {
  const [checked, setChecked] = useState<boolean[]>(() => readChecklistState())
  const completed = countChecked(checked)

  useEffect(() => {
    writeChecklistState(checked)
  }, [checked])

  function toggle(index: number, next: boolean) {
    setChecked((current) =>
      current.map((value, itemIndex) => (itemIndex === index ? next : value)),
    )
  }

  const groupedItems = PLAYBOOK_CHECKLIST_GROUPS.map((group, groupIndex) => {
    const start = PLAYBOOK_CHECKLIST_GROUPS.slice(0, groupIndex).reduce(
      (total, current) => total + current.items.length,
      0,
    )
    return {
      title: group.title,
      items: group.items.map((item, offset) => ({
        item,
        index: start + offset,
      })),
    }
  })

  return (
    <div className="space-y-5 rounded-xl bg-muted/40 p-4 ring-1 ring-foreground/10">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Contribution readiness</p>
          <p className="text-xs text-muted-foreground">
            Tick each item before you submit work. Progress stays on this device.
          </p>
        </div>
        <p className="text-2xl font-semibold tabular-nums">
          {completed}/{PLAYBOOK_CHECKLIST_ITEMS.length}
        </p>
      </div>
      {groupedItems.map((group) => (
        <div key={group.title} className="space-y-2">
          <h4 className="text-sm font-semibold">{group.title}</h4>
          <ul className="space-y-2">
            {group.items.map(({ item, index }) => {
              const id = `playbook-check-${index}`
              return (
                <li key={item} className="flex items-start gap-2">
                  <Checkbox
                    id={id}
                    checked={checked[index] === true}
                    onCheckedChange={(value) => toggle(index, value === true)}
                    className="mt-0.5"
                  />
                  <label htmlFor={id} className="text-sm leading-5">
                    {item}
                  </label>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function PlaybookBlocks({ blocks }: { blocks: PlaybookBlock[] }) {
  return (
    <div className="space-y-4">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`
        switch (block.type) {
          case "p":
            return (
              <p key={key} className="text-[0.95rem] leading-7 text-foreground/90">
                {block.text}
              </p>
            )
          case "lead":
            return (
              <p key={key} className="text-base font-semibold leading-7">
                {block.text}
              </p>
            )
          case "h3":
            return (
              <h3 key={key} className="pt-2 text-lg font-semibold tracking-tight">
                {block.text}
              </h3>
            )
          case "h4":
            return (
              <h4 key={key} className="pt-1 text-base font-semibold">
                {block.text}
              </h4>
            )
          case "ul":
            return (
              <ul key={key} className="list-disc space-y-1.5 pl-5 text-[0.95rem] leading-7">
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )
          case "ol":
            return (
              <ol key={key} className="list-decimal space-y-1.5 pl-5 text-[0.95rem] leading-7">
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
            )
          case "quote":
            return (
              <blockquote
                key={key}
                className="border-l-2 border-foreground/20 pl-4 text-[0.95rem] leading-7 italic"
              >
                {block.text}
              </blockquote>
            )
          case "example":
            return (
              <div
                key={key}
                className="space-y-2 rounded-xl bg-muted/50 p-4 ring-1 ring-foreground/10"
              >
                {block.label ? (
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {block.label}
                  </p>
                ) : null}
                {block.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-6">
                    {paragraph}
                  </p>
                ))}
              </div>
            )
          case "callout":
            return (
              <div
                key={key}
                className="rounded-xl bg-foreground px-4 py-3 text-background"
              >
                {block.title ? (
                  <p className="text-xs font-medium tracking-wide uppercase opacity-70">
                    {block.title}
                  </p>
                ) : null}
                <p className="mt-1 text-sm leading-6">{block.text}</p>
              </div>
            )
          case "table":
            return (
              <PlaybookTable
                key={key}
                headers={block.table.headers}
                rows={block.table.rows}
              />
            )
          case "link":
            return (
              <p key={key}>
                <a
                  href={block.href}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-sm underline underline-offset-4"
                >
                  {block.text}
                </a>
              </p>
            )
          case "checklist":
            return <ContributionChecklist key={key} />
        }
      })}
    </div>
  )
}

function ContentsNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Playbook contents" className="space-y-1">
      {PLAYBOOK_SECTIONS.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          onClick={onNavigate}
          className="block rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {section.number}. {section.title}
        </a>
      ))}
      <a
        href="#principle"
        onClick={onNavigate}
        className="block rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        The principle to remember
      </a>
    </nav>
  )
}

export function PlaybookPage() {
  const { status, isAdmin } = useAuth()
  const signedInAdmin = status === "authenticated" && isAdmin
  const sectionCount = useMemo(() => PLAYBOOK_SECTIONS.length, [])

  useEffect(() => {
    const previous = document.title
    document.title = PLAYBOOK_TITLE
    return () => {
      document.title = previous
    }
  }, [])

  return (
    <div className="min-h-svh bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 md:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-foreground text-background">
              <BookOpen className="size-4" />
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {PLAYBOOK_ORG}
              </p>
              <p className="text-sm font-semibold">{PLAYBOOK_TITLE}</p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to={signedInAdmin ? "/" : "/login"}>
              {signedInAdmin ? "Dashboard" : "Administrator login"}
            </Link>
          </Button>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-[16rem_minmax(0,1fr)] md:px-6">
        <aside className="md:sticky md:top-6 md:self-start">
          <details className="rounded-xl bg-background p-4 ring-1 ring-foreground/10 md:hidden">
            <summary className="cursor-pointer text-sm font-medium">
              Contents · {sectionCount} sections
            </summary>
            <div className="mt-3">
              <ContentsNav />
            </div>
          </details>
          <div className="hidden rounded-xl bg-background p-4 ring-1 ring-foreground/10 md:block">
            <p className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Contents
            </p>
            <ContentsNav />
          </div>
        </aside>

        <article className="rounded-2xl bg-background px-5 py-8 ring-1 ring-foreground/10 md:px-10">
          <p className="text-sm font-medium text-muted-foreground">{PLAYBOOK_ORG}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
            {PLAYBOOK_TITLE}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            A practical guide for students contributing to open source. Read it
            here on the site.
          </p>

          <div className="mt-10 space-y-12">
            {PLAYBOOK_SECTIONS.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-6">
                <h2 className="text-2xl font-semibold tracking-tight">
                  {section.number}. {section.title}
                </h2>
                <div className="mt-4">
                  <PlaybookBlocks blocks={section.blocks} />
                </div>
              </section>
            ))}

            <section id="principle" className="scroll-mt-6 border-t pt-10">
              <p className="text-sm font-medium text-muted-foreground">
                {PLAYBOOK_CLOSING.title}
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight">
                {PLAYBOOK_CLOSING.heading}
              </h2>
              <div className="mt-5 space-y-3">
                {PLAYBOOK_CLOSING.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="text-[0.95rem] leading-7">
                    {paragraph}
                  </p>
                ))}
                <p className="text-[0.95rem] leading-7 font-medium">
                  {PLAYBOOK_CLOSING.goal}
                </p>
                <p className="text-[0.95rem] leading-7">{PLAYBOOK_CLOSING.last}</p>
              </div>
            </section>
          </div>
        </article>
      </div>
    </div>
  )
}
