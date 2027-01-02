"use client"

import { useMemo, useState } from "react"
import { Check, CircleAlert, TriangleAlert } from "lucide-react"
import { adRows, cohorts, coverage, EVENT_LABEL, eventRows, heatmap, speed, type EventRow, type Filter, type Visit } from "@/lib/stats"
import { cn } from "@/lib/utils"
import { fmtDay, num, pathName, pct, pctFine } from "./format"
import { Empty, More, PanelTabs, Section, type Slice } from "./panel"
import type { Stats } from "./use-stats"

// ——— What people do ———

const PASSPORT: Record<string, string> = { sy: "Syrian", voa: "Visa on arrival", res: "Pre-approval" }
const eventValue = (e: EventRow) =>
  e.name === "passport" ? (PASSPORT[e.value] ?? e.value) : e.name === "ad_click" ? offerName(e.value) : e.name === "link" ? pathName(e.value) : e.value
const offerName = (o: string) => ({ flights: "Flights", taxi: "Airport taxi", visa: "Visa", umrah: "Umrah" })[o] ?? (o || "Unknown")

export function Actions({ slice, onFilter }: { slice: Slice; onFilter: (f: Filter) => void }) {
  const rows = useMemo(() => eventRows(slice.visits, slice.since, slice.until), [slice])
  const ads = useMemo(() => adRows(slice.visits, slice.since, slice.until), [slice])
  const byName = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of rows) m.set(r.name, (m.get(r.name) ?? 0) + r.count)
    return Object.keys(EVENT_LABEL).filter((n) => m.has(n)).map((name) => ({ name, count: m.get(name)! })).sort((a, b) => b.count - a.count)
  }, [rows])
  const list = (...names: string[]) => rows.filter((r) => names.includes(r.name))

  return (
    <Section title="What people do">
      <PanelTabs
        tabs={[
          { id: "all", label: "Everything" },
          { id: "ad", label: "Homs Reisen ad" },
          { id: "links", label: "Links out" },
          { id: "search", label: "Searches" },
          { id: "missed", label: "Not found in search" },
          { id: "passport", label: "Passport" },
          { id: "errors", label: "Errors" },
        ]}
      >
        {(id) => {
          if (id === "ad") return <Ads rows={ads} />
          if (id !== "all") {
            const names = { links: ["link", "whatsapp", "contact"], search: ["search"], missed: ["search_none"], passport: ["passport"], errors: ["error"] }[id]!
            return <EventList rows={list(...names)} />
          }
          if (!byName.length) return <Empty>Nothing was clicked or searched in this period.</Empty>
          return (
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="pb-1.5 text-start font-medium">Action</th>
                  <th scope="col" className="pb-1.5 text-end font-medium">Times</th>
                </tr>
              </thead>
              <tbody>
                {byName.map((r) => (
                  <tr key={r.name} className="border-t">
                    <td>
                      <button type="button" onClick={() => onFilter({ dim: "event", value: r.name })} className="h-9 text-start hover:underline pointer-coarse:h-11">
                        {EVENT_LABEL[r.name]}
                      </button>
                    </td>
                    <td className="text-end font-medium">{num(r.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }}
      </PanelTabs>
    </Section>
  )
}

function EventList({ rows }: { rows: EventRow[] }) {
  const [all, setAll] = useState(false)
  if (!rows.length) return <Empty />
  return (
    <>
      <table className="w-full table-fixed text-sm tabular-nums">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="pb-1.5 text-start font-medium">What</th>
            <th scope="col" className="w-16 pb-1.5 text-end font-medium">Visitors</th>
            <th scope="col" className="w-16 pb-1.5 text-end font-medium">Times</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, all ? 500 : 9).map((r) => (
            <tr key={`${r.name} ${r.value}`} className="border-t">
              <td className="h-9 truncate pe-2" title={eventValue(r)}><bdi>{eventValue(r)}</bdi></td>
              <td className="text-end text-muted-foreground">{num(r.visitors)}</td>
              <td className="text-end font-medium">{num(r.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 9 && <More open={all} onToggle={() => setAll(!all)} count={rows.length} limit={500} />}
    </>
  )
}

function Ads({ rows }: { rows: ReturnType<typeof adRows> }) {
  if (!rows.length) return <Empty>The ad has not come into view in this period.</Empty>
  const total = rows.reduce((t, r) => ({ seen: t.seen + r.seen, clicks: t.clicks + r.clicks }), { seen: 0, clicks: 0 })
  return (
    <table className="w-full text-sm tabular-nums">
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="pb-1.5 text-start font-medium">Ad</th>
          <th scope="col" className="pb-1.5 text-end font-medium" title="Pages where at least half of the ad was on screen for a second. A page that showed both ads counts once for each.">Seen</th>
          <th scope="col" className="pb-1.5 text-end font-medium">Clicks</th>
          <th scope="col" className="pb-1.5 text-end font-medium">Click rate</th>
        </tr>
      </thead>
      <tbody>
        {[...rows.map((r) => ({ ...r, name: offerName(r.offer) })), { ...total, name: "All ads" }].map((r, i) => (
          <tr key={r.name} className={cn("border-t", i === rows.length && "font-semibold")}>
            <td className="h-10">{r.name}</td>
            <td className="text-end">{num(r.seen)}</td>
            <td className="text-end">{num(r.clicks)}</td>
            <td className="text-end">{r.seen ? pctFine(r.clicks / r.seen) : "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ——— When ———

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export function When({ slice, zone }: { slice: Slice; zone: string }) {
  const grid = useMemo(() => heatmap(slice.visits, slice.since, slice.until), [slice])
  const [at, setAt] = useState<[number, number] | null>(null)
  const max = Math.max(...grid.flat())
  let best: [number, number] = [0, 0]
  grid.forEach((row, d) => row.forEach((n, h) => n > grid[best[0]][best[1]] && (best = [d, h])))
  const [d, h] = at ?? best
  return (
    <Section title="When they come" note={`Page views by weekday and hour, ${zone} time.`}>
      {max === 0 ? (
        <Empty />
      ) : (
        <>
          <p className="mb-3 text-sm">
            <span className="font-semibold">{num(grid[d][h])} views</span>{" "}
            <span className="text-muted-foreground">
              {DAYS[d]} {String(h).padStart(2, "0")}:00 to {String((h + 1) % 24).padStart(2, "0")}:00{at ? "" : ", the busiest hour"}
            </span>
          </p>
          <table className="w-full table-fixed border-separate border-spacing-[2px]" onPointerLeave={() => setAt(null)}>
            <caption className="sr-only">Page views by weekday and hour</caption>
            <thead>
              <tr>
                <td className="w-8" />
                {grid[0].map((_, i) => (
                  <th key={i} scope="col" className="text-[10px] font-normal text-muted-foreground tabular-nums">
                    <span className={i % 6 ? "sr-only" : ""}>{String(i).padStart(2, "0")}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.map((row, i) => (
                <tr key={DAYS[i]}>
                  <th scope="row" className="text-start text-[11px] font-normal text-muted-foreground">{DAYS[i]}</th>
                  {row.map((n, j) => (
                    <td
                      key={j}
                      onPointerEnter={() => setAt([i, j])}
                      onPointerDown={() => setAt([i, j])}
                      className={cn("h-6 rounded-[3px] sm:h-7", at?.[0] === i && at[1] === j && "outline-2 outline-foreground")}
                      style={{ background: n ? `color-mix(in oklab, var(--primary) ${Math.round(12 + (n / max) * 88)}%, var(--card))` : "var(--muted)" }}
                    >
                      <span className="sr-only">{n}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Section>
  )
}

// ——— Speed ———

const RATING = {
  good: { text: "Good", cls: "text-status-open", Icon: Check },
  fair: { text: "Could be faster", cls: "text-status-caution", Icon: CircleAlert },
  poor: { text: "Slow", cls: "text-status-closed", Icon: TriangleAlert },
}
export function SpeedSection({ slice }: { slice: Slice }) {
  const rows = useMemo(() => speed(slice.visits, slice.since, slice.until), [slice])
  return (
    <Section title="Speed for real visitors" note="Three out of four page loads were at least this good, rated by Google's Core Web Vitals limits.">
      <table className="w-full text-sm tabular-nums">
        <tbody>
          {rows.map((r) => {
            const rating = r.rating && RATING[r.rating]
            return (
              <tr key={r.key} className="border-t first:border-t-0">
                <th scope="row" className="h-11 text-start font-normal">
                  {r.name} <span className="text-xs text-muted-foreground">{r.code}</span>
                </th>
                <td className="text-end font-semibold whitespace-nowrap" title={`${num(r.samples)} page loads`}>
                  {r.p75 === null ? "–" : r.key === "cls" ? r.p75.toFixed(2) : r.p75 < 1000 ? `${Math.round(r.p75)} ms` : `${(r.p75 / 1000).toFixed(1)} s`}
                </td>
                <td className="w-36 ps-4 text-xs">
                  {rating ? (
                    <span className={cn("inline-flex items-center gap-1.5 font-medium", rating.cls)}>
                      <rating.Icon className="size-3.5" aria-hidden="true" /> {rating.text}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Not measured yet</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Section>
  )
}

// ——— Coming back ———

/** The one section that looks past the chosen period: eight weeks, fetched only when asked for. */
export function ComingBack({ visits, ready, onLoad, now }: { visits: Visit[]; ready: boolean; onLoad: () => void; now: number }) {
  const rows = useMemo(() => (ready ? cohorts(visits, now).filter((c) => c.size > 0) : []), [visits, ready, now])
  return (
    <Section title="Do they come back" note="New visitors by the week they first came, and the share of them seen again in each week after.">
      {!ready ? (
        <button type="button" onClick={onLoad} className="h-11 rounded-lg bg-secondary px-4 text-sm font-medium text-secondary-foreground">
          Load the last 8 weeks
        </button>
      ) : !rows.length ? (
        <Empty>No new visitors in the last 8 weeks.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-separate border-spacing-[2px] text-xs tabular-nums">
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="text-start font-medium">Week from</th>
                <th scope="col" className="pe-2 text-end font-medium">New</th>
                {rows[0].back.map((_, i) => (
                  <th key={i} scope="col" className="font-medium">+{i + 1}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.week}>
                  <th scope="row" className="h-8 text-start font-normal whitespace-nowrap">{fmtDay(c.week)}</th>
                  <td className="pe-2 text-end font-medium">{num(c.size)}</td>
                  {c.back.map((b, i) => (
                    <td
                      key={i}
                      className="rounded-[3px] text-center"
                      // Kept light enough at every step for the number on it to stay readable.
                      style={b === null ? undefined : { background: b ? `color-mix(in oklab, var(--primary) ${Math.round(10 + Math.min(b, 0.5) * 60)}%, var(--card))` : "var(--muted)" }}
                    >
                      {b === null ? "" : pct(b)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  )
}

// ——— Accuracy ———

export function Accuracy({ stats, since, until, noCookie, views, ips }: { stats: Stats; since: number; until: number; noCookie: number; views: number; ips: number }) {
  const c = useMemo(() => coverage(stats.loads, stats.views, since, until), [stats, since, until])
  const [all, setAll] = useState(false)
  return (
    <Section title="Bots, and what is not counted" note="Bots are never in the figures above. Whole days, UTC.">
      <dl className="mb-4 flex flex-col gap-2 text-sm">
        <div className="flex gap-4">
          <dt className="me-auto">
            Page loads that reached these figures
            <span className="block text-xs text-muted-foreground">The rest blocked the count, left before it ran, or were bots posing as browsers.</span>
          </dt>
          <dd className="font-semibold tabular-nums">{c.pagesSent ? pct(Math.min(1, c.pagesCounted / c.pagesSent)) : "–"}</dd>
        </div>
        <div className="flex gap-4">
          <dt className="me-auto">
            Views without a visitor
            <span className="block text-xs text-muted-foreground">The browser asked not to be tracked (Global Privacy Control), so it gets no cookie.</span>
          </dt>
          <dd className="font-semibold tabular-nums">{num(noCookie)} <span className="text-xs font-normal text-muted-foreground">of {num(views)}</span></dd>
        </div>
        <div className="flex gap-4">
          <dt className="me-auto">IP addresses</dt>
          <dd className="font-semibold tabular-nums">{num(ips)}</dd>
        </div>
      </dl>
      {c.bots.length === 0 ? (
        <Empty>No bots yet. They are counted on the live site, not in development.</Empty>
      ) : (
        <>
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="pb-1.5 text-start font-medium">Bot</th>
                <th scope="col" className="pb-1.5 text-end font-medium">Pages read</th>
              </tr>
            </thead>
            <tbody>
              {c.bots.slice(0, all ? 100 : 6).map((b) => (
                <tr key={b.name} className="border-t">
                  <td className="h-9">{b.name}</td>
                  <td className="text-end font-medium">{num(b.loads)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {c.bots.length > 6 && <More open={all} onToggle={() => setAll(!all)} count={c.bots.length} limit={100} />}
        </>
      )}
    </Section>
  )
}

