"use client"

import { useMemo, useState } from "react"
import { ExternalLink } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { breakdown, type Dimension, type Filter, type Metric, type Row, type Visit } from "@/lib/stats"
import { cn } from "@/lib/utils"
import { duration, num, pct } from "./format"

const SHOWN = 8

export type Slice = { visits: Visit[]; since: number; until: number }
export type Breakdown = {
  dim: Dimension | "missing"
  /** What the tab says. */
  label: string
  /** What each row is, over the first column. */
  head: string
  /** The figure the rows are ranked by, and the bar behind them shows. */
  by: Metric
  name?: (key: string) => string
  /** Where the small arrow goes, for a row that is a page. */
  open?: (key: string) => string
  /** Median reading time beside the count. */
  time?: boolean
  empty?: string
}

export function Section({ title, note, children, className }: { title: string; note?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-xl border bg-card p-4 sm:p-5", className)}>
      <h2 className="font-semibold">{title}</h2>
      {note && <p className="mt-0.5 max-w-prose text-xs leading-relaxed text-muted-foreground">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** Tab names run past the edge on a phone and scroll there. */
export function PanelTabs({ tabs, children }: { tabs: { id: string; label: string }[]; children: (id: string) => React.ReactNode }) {
  return (
    <Tabs defaultValue={tabs[0].id} className="gap-3">
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-5 sm:px-5">
        <TabsList variant="line" className="min-w-full justify-start border-b pb-1 group-data-[orientation=horizontal]/tabs:h-11">
          {tabs.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="h-full flex-none text-[13px] after:bg-primary!">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map((t) => (
        <TabsContent key={t.id} value={t.id}>
          {children(t.id)}
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** A card of breakdowns. A click on a row narrows the whole dashboard to it. */
export function BreakdownPanel({ title, items, slice, onFilter }: { title: string; items: Breakdown[]; slice: Slice; onFilter: (f: Filter) => void }) {
  return (
    <Section title={title}>
      <PanelTabs tabs={items.map((b) => ({ id: b.dim, label: b.label }))}>
        {(id) => <BreakdownList b={items.find((x) => x.dim === id)!} slice={slice} onFilter={onFilter} />}
      </PanelTabs>
    </Section>
  )
}

function BreakdownList({ b, slice, onFilter }: { b: Breakdown; slice: Slice; onFilter: (f: Filter) => void }) {
  const rows = useMemo(() => breakdown(slice.visits, b.dim, slice.since, slice.until), [slice, b.dim])
  return <RowList rows={rows} b={b} onPick={(key) => onFilter({ dim: b.dim === "missing" ? "page" : b.dim, value: key })} />
}

function RowList({ rows, b, onPick }: { rows: Row[]; b: Breakdown; onPick: (key: string) => void }) {
  const [all, setAll] = useState(false)
  if (!rows.length) return <Empty>{b.empty}</Empty>
  const max = rows[0][b.by]
  const sum = rows.reduce((n, r) => n + r[b.by], 0)
  const second: Metric = b.by === "views" ? "visitors" : "views"
  const shown = rows.slice(0, all ? 500 : SHOWN)
  const label = (m: Metric) => (m === "views" ? "Views" : m === "visits" ? "Visits" : "Visitors")
  return (
    <>
      <table className="w-full table-fixed text-sm tabular-nums">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="pb-1.5 text-start font-medium">{b.head}</th>
            {b.time && <th scope="col" className="w-18 pb-1.5 text-end font-medium max-sm:hidden" title="Half of the views were on screen and in use for longer than this">Time</th>}
            <th scope="col" className="w-16 pb-1.5 text-end font-medium">{label(second)}</th>
            <th scope="col" className="w-16 pb-1.5 text-end font-medium">{label(b.by)}</th>
            <th scope="col" className="w-12 pb-1.5 text-end font-medium max-sm:hidden"><span className="sr-only">Share</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const name = b.name?.(r.key) ?? r.key
            return (
              <tr key={r.key} className="group/row">
                <td className="relative py-px pe-2">
                  <div className="relative flex items-center">
                    <span aria-hidden="true" className="absolute inset-y-0.5 start-0 rounded-[4px] bg-secondary" style={{ width: `${max ? Math.max((r[b.by] / max) * 100, 1) : 0}%` }} />
                    <button type="button" onClick={() => onPick(r.key)} title={name} className="relative h-9 min-w-0 truncate px-2 text-start hover:underline focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:h-11">
                      <bdi>{name}</bdi>
                    </button>
                    {b.open && (
                      <a
                        href={b.open(r.key)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${name}`}
                        className="relative grid size-9 shrink-0 place-items-center text-muted-foreground opacity-0 group-hover/row:opacity-100 max-sm:hidden hover:text-foreground focus-visible:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100"
                      >
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </td>
                {b.time && <td className="text-end text-muted-foreground max-sm:hidden">{duration(r.time)}</td>}
                <td className="text-end text-muted-foreground">{num(r[second])}</td>
                <td className="text-end font-medium">{num(r[b.by])}</td>
                <td className="text-end text-xs text-muted-foreground max-sm:hidden">{sum ? pct(r[b.by] / sum) : ""}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {rows.length > SHOWN && <More open={all} onToggle={() => setAll(!all)} count={rows.length} limit={500} />}
    </>
  )
}

export function More({ open, onToggle, count, limit }: { open: boolean; onToggle: () => void; count: number; limit: number }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className="mt-1 h-11 text-xs font-medium text-muted-foreground hover:text-foreground">
      {open ? "Show fewer" : count > limit ? `Show the top ${num(limit)} of ${num(count)}` : `Show all ${num(count)}`}
    </button>
  )
}

export const Empty = ({ children = "Nothing in this period." }: { children?: React.ReactNode }) => (
  <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>
)
