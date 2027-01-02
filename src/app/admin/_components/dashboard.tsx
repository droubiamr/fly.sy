"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { Download, TrendingDown, TrendingUp, X } from "lucide-react"
import { change } from "@/lib/analytics"
import { VIEW_COLUMNS } from "@/lib/stats-columns"
import {
  applyFilters,
  customPeriod,
  EVENT_LABEL,
  isDimension,
  rangePeriod,
  RANGES,
  series,
  totals,
  toVisits,
  type Dimension,
  type Filter,
  type Metric,
  type Range,
  type Visit,
} from "@/lib/stats"
import { cn } from "@/lib/utils"
import { big, capital, countryName, delta, duration, isoDay, languageName, num, pathName, pct, placeName, zoneName } from "./format"
import { BreakdownPanel, type Breakdown } from "./panel"
import { Accuracy, Actions, ComingBack, SpeedSection, When } from "./sections"
import { SetupNotice } from "./setup-notice"
import { TrendChart } from "./trend-chart"
import { MAX_ROWS, useStats } from "./use-stats"
import { Visits } from "./visits"

const RANGE_LABEL: Record<Range, string> = { today: "Today", yesterday: "Yesterday", "7d": "7 days", "30d": "30 days", "90d": "90 days", "12m": "12 months", all: "All time" }
const FILTER_LABEL: Record<Dimension, string> = {
  page: "Visited", route: "Route", locale: "Language", referrer: "Referring page", medium: "Medium", campaign: "Campaign", term: "Term", content: "Content",
  country: "Country", region: "Region", city: "City", language: "Browser language", timezone: "Time zone", network: "Network", ip: "IP", device: "Device",
  browser: "Browser", browserVersion: "Browser", os: "System", osVersion: "System", screen: "Screen", source: "From", channel: "Channel", entry: "Began on",
  exit: "Ended on", visitor: "Visitor", event: "Did",
}
const valueName = ({ dim, value }: Filter) =>
  dim === "country" ? countryName(value)
  : dim === "city" || dim === "region" ? placeName(value)
  : dim === "language" ? languageName(value)
  : dim === "device" ? capital(value)
  : dim === "visitor" ? value.slice(0, 8)
  : dim === "event" ? (EVENT_LABEL[value] ?? value)
  : pathName(value)

const open = (key: string) => key
const noTags = "No visit came through a link with this tag. Add ?utm_campaign=name to a link you share to see it here."
const PAGES: Breakdown[] = [
  { dim: "page", label: "Pages", head: "Page", by: "views", name: pathName, open, time: true },
  { dim: "route", label: "Routes asked", head: "From and to, both languages", by: "views", name: pathName, open, time: true },
  { dim: "entry", label: "First page", head: "Visits began on", by: "visits", name: pathName, open },
  { dim: "exit", label: "Last page", head: "Visits ended on", by: "visits", name: pathName, open },
  { dim: "locale", label: "Language", head: "Site language", by: "visitors" },
  { dim: "missing", label: "Not found", head: "Address that does not exist", by: "views", name: pathName, empty: "Nobody hit a missing page in this period." },
]
const SOURCES: Breakdown[] = [
  { dim: "channel", label: "Channels", head: "How they came", by: "visits" },
  { dim: "source", label: "Sites and apps", head: "Site or app", by: "visits" },
  { dim: "referrer", label: "Referring pages", head: "Page with the link", by: "visitors", empty: "No site told us the exact page. Most send only their name." },
  { dim: "campaign", label: "Campaigns", head: "utm_campaign", by: "visitors", empty: noTags },
  { dim: "medium", label: "Medium", head: "utm_medium", by: "visitors", empty: noTags },
  { dim: "term", label: "Term", head: "utm_term", by: "visitors", empty: noTags },
  { dim: "content", label: "Content", head: "utm_content", by: "visitors", empty: noTags },
]
const PLACES: Breakdown[] = [
  { dim: "country", label: "Countries", head: "Country", by: "visitors", name: countryName },
  { dim: "region", label: "Regions", head: "Region", by: "visitors", name: placeName },
  { dim: "city", label: "Cities", head: "City", by: "visitors", name: placeName },
  { dim: "language", label: "Languages", head: "Browser language", by: "visitors", name: languageName },
  { dim: "timezone", label: "Time zones", head: "Time zone", by: "visitors" },
  { dim: "network", label: "Networks", head: "Internet provider", by: "visitors", empty: "Cloudflare names the network on the live site only." },
  { dim: "ip", label: "IP", head: "Address", by: "visitors" },
]
const DEVICES: Breakdown[] = [
  { dim: "device", label: "Devices", head: "Device", by: "visitors", name: capital },
  { dim: "browser", label: "Browsers", head: "Browser", by: "visitors" },
  { dim: "browserVersion", label: "Versions", head: "Browser and version", by: "visitors" },
  { dim: "os", label: "Systems", head: "Operating system", by: "visitors" },
  { dim: "osVersion", label: "System versions", head: "System and version", by: "visitors" },
  { dim: "screen", label: "Screens", head: "Screen size", by: "visitors" },
]

const NOW_WINDOW = 5 * 60 * 1000
const WEEKS_8 = 8 * 7 * 24 * 60 * 60 * 1000

type Choice = { range: Range } | { from: string; to: string }
const parseDay = (s: string) => new Date(`${s}T00:00:00`).getTime()

/** The period and filters live in the address, so a view of the dashboard can be bookmarked. */
function readUrl(): { choice: Choice; filters: Filter[] } {
  const q = new URLSearchParams(location.search)
  const [from, to, range] = [q.get("from"), q.get("to"), q.get("range")]
  const custom = from && to && parseDay(from) <= parseDay(to)
  return {
    choice: custom ? { from, to } : { range: RANGES.includes(range as Range) ? (range as Range) : "7d" },
    filters: q.getAll("f").flatMap((f) => {
      const i = f.indexOf(":")
      const dim = f.slice(0, i)
      return i > 0 && isDimension(dim) ? [{ dim, value: f.slice(i + 1) }] : []
    }),
  }
}

/** Rendered in the browser only (see traffic.tsx): every date here is on the reader's own clock. */
export default function Dashboard() {
  const [{ choice, filters }, setView] = useState(readUrl)
  const [metric, setMetric] = useState<Metric>("visitors")
  const [weeks, setWeeks] = useState(false)
  const [openedAt] = useState(Date.now)
  const [pending, start] = useTransition()

  const all = "range" in choice && choice.range === "all"
  // What to fetch is settled by the day the page was opened on; the figures below move with the clock.
  const wanted = useMemo(() => {
    const p = "range" in choice ? rangePeriod(choice.range, openedAt) : customPeriod(parseDay(choice.from), parseDay(choice.to), openedAt)
    return Math.max(0, all ? 0 : Math.min(p.prevSince, weeks ? openedAt - WEEKS_8 - 7 * 864e5 : Infinity))
  }, [choice, all, weeks, openedAt])
  const { stats, problem, loaded } = useStats(wanted)
  const now = stats?.at ?? openedAt

  const visits = useMemo(() => (stats ? toVisits(stats.views, stats.events) : []), [stats])
  const period = useMemo(
    () => ("range" in choice ? rangePeriod(choice.range, now, visits[0]?.start ?? now) : customPeriod(parseDay(choice.from), parseDay(choice.to), now)),
    [choice, now, visits],
  )
  const filtered = useMemo(() => applyFilters(visits, filters), [visits, filters])
  const slice = useMemo(() => ({ visits: filtered, since: period.since, until: period.until }), [filtered, period])
  const cur = useMemo(() => totals(filtered, period.since, period.until), [filtered, period])
  const prev = useMemo(() => totals(filtered, period.prevSince, period.prevUntil), [filtered, period])
  const points = useMemo(() => series(filtered, period.since, period.until, period.bucket), [filtered, period])
  const prevPoints = useMemo(
    () => (period.prevEnd > period.prevSince ? series(filtered, period.prevSince, period.prevEnd, period.bucket) : []),
    [filtered, period],
  )
  const inPeriod = useMemo(
    () => filtered.filter((v) => v.start >= period.since && v.start < period.until).reverse(),
    [filtered, period],
  )
  const here = useMemo(() => new Set(visits.filter((v) => v.visitor && v.end > now - NOW_WINDOW).map((v) => v.visitor)).size, [visits, now])

  const update = (next: { choice?: Choice; filters?: Filter[] }) => {
    const v = { choice: next.choice ?? choice, filters: next.filters ?? filters }
    const q = new URLSearchParams()
    if (!("range" in v.choice)) {
      q.set("from", v.choice.from)
      q.set("to", v.choice.to)
    } else if (v.choice.range !== "7d") q.set("range", v.choice.range)
    for (const f of v.filters) q.append("f", `${f.dim}:${f.value}`)
    history.replaceState(history.state, "", q.size ? `/admin?${q}` : "/admin")
    start(() => setView(v))
  }
  const addFilter = (f: Filter) => {
    if (!filters.some((x) => x.dim === f.dim && x.value === f.value)) update({ filters: [...filters, f] })
  }

  // The tab says who is here while it sits in the background.
  useEffect(() => {
    document.title = stats ? `${here} now · fly.sy admin` : "Traffic · fly.sy admin"
  }, [here, stats])

  const covered = stats !== null && stats.from <= wanted
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="text-2xl font-bold tracking-tight">Traffic</h1>
        {stats && (
          <p className="inline-flex items-center gap-2 text-sm" title="Visitors with a page open and in use in the last five minutes">
            <span aria-hidden="true" className={cn("size-2 rounded-full", here ? "bg-status-open" : "bg-muted-foreground/50")} />
            <span className="font-semibold">{num(here)}</span> on the site now
          </p>
        )}
        <div className="ms-auto flex flex-wrap items-center gap-2 max-lg:ms-0 max-lg:w-full">
          <PeriodPicker choice={choice} since={period.since} until={period.until} today={isoDay(now)} onPick={(c) => update({ choice: c })} />
          <button
            type="button"
            disabled={!covered}
            onClick={() => exportCsv(inPeriod, period.since)}
            className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium hover:bg-secondary disabled:opacity-50"
          >
            <Download className="size-4" aria-hidden="true" /> CSV
          </button>
        </div>
      </div>

      {filters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Only visits where</span>
          {filters.map((f) => (
            <button
              key={`${f.dim}:${f.value}`}
              type="button"
              onClick={() => update({ filters: filters.filter((x) => x !== f) })}
              aria-label={`Remove filter ${FILTER_LABEL[f.dim]} ${valueName(f)}`}
              className="inline-flex h-9 max-w-full items-center gap-2 rounded-full bg-secondary ps-3.5 pe-2.5 text-secondary-foreground pointer-coarse:h-11"
            >
              <span className="truncate">{FILTER_LABEL[f.dim]} <bdi className="font-semibold">{valueName(f)}</bdi></span>
              <X className="size-4 shrink-0" aria-hidden="true" />
            </button>
          ))}
          {filters.length > 1 && (
            <button type="button" onClick={() => update({ filters: [] })} className="h-9 px-2 text-muted-foreground hover:text-foreground pointer-coarse:h-11">
              Clear all
            </button>
          )}
        </div>
      )}

      {problem?.reason === "signedOut" ? (
        <p className="rounded-xl border bg-card p-4 text-sm">
          Your session has ended, so these figures have stopped moving. <button type="button" onClick={() => location.reload()} className="font-semibold underline">Sign in again</button>
        </p>
      ) : problem?.reason === "tooMany" ? (
        <p className="rounded-xl border bg-card p-4 text-sm">This period has more than {num(MAX_ROWS)} page views, too many to count in a browser. Choose a shorter one.</p>
      ) : problem ? (
        <SetupNotice reason={problem.reason as "notConfigured" | "error"} message={problem.message} />
      ) : null}

      {!covered ? (
        !problem && <p role="status" className="py-24 text-center text-sm text-muted-foreground">{loaded ? `Loading, ${num(loaded)} page views so far` : "Loading"}</p>
      ) : (
        <div className={cn("flex flex-col gap-4 transition-opacity", pending && "opacity-60")}>
          <section aria-label="Overview" className="rounded-xl border bg-card p-4 sm:p-5">
            <div className="mb-5 grid grid-cols-2 gap-x-2 gap-y-3 sm:grid-cols-3 xl:grid-cols-6">
              <Tile label="Visitors" value={big(cur.visitors)} d={change(cur.visitors, prev.visitors)} hint={cur.visitors ? `${pct(cur.newVisitors / cur.visitors)} new` : undefined} active={metric === "visitors"} onClick={() => setMetric("visitors")} />
              <Tile label="Visits" value={big(cur.visits)} d={change(cur.visits, prev.visits)} active={metric === "visits"} onClick={() => setMetric("visits")} />
              <Tile label="Page views" value={big(cur.views)} d={change(cur.views, prev.views)} active={metric === "views"} onClick={() => setMetric("views")} />
              <Tile label="Pages per visit" value={cur.viewsPerVisit?.toFixed(1) ?? "–"} d={ratio(cur.viewsPerVisit, prev.viewsPerVisit)} />
              <Tile label="Time per visit" value={duration(cur.medianTime)} d={ratio(cur.medianTime, prev.medianTime)} title="The median: half of the visits were longer. Only time on screen and in use counts." />
              <Tile label="Left at once" value={cur.quickLeaves === null ? "–" : pct(cur.quickLeaves)} d={ratio(cur.quickLeaves, prev.quickLeaves)} lowIsGood title="Visits that saw one page for under ten seconds and clicked nothing" />
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-primary" /> This period</span>
              {prevPoints.length > 0 && (
                <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-muted-foreground/45" /> The one before; percentages compare up to the same time of day</span>
              )}
            </div>
            <TrendChart points={points} previous={prevPoints} bucket={period.bucket} metric={metric} now={now} />
          </section>

          {/* grid-cols-1 is minmax(0, 1fr): without it the one mobile column grows to a table's width. */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <BreakdownPanel title="Pages" items={PAGES} slice={slice} onFilter={addFilter} />
            <BreakdownPanel title="Where they come from" items={SOURCES} slice={slice} onFilter={addFilter} />
            <BreakdownPanel title="Where they are" items={PLACES} slice={slice} onFilter={addFilter} />
            <BreakdownPanel title="What they use" items={DEVICES} slice={slice} onFilter={addFilter} />
            <Actions slice={slice} onFilter={addFilter} />
            <When slice={slice} zone={zoneName()} />
            <SpeedSection slice={slice} />
            <ComingBack visits={filtered} now={now} ready={stats.from <= now - WEEKS_8} onLoad={() => setWeeks(true)} />
          </div>
          <Visits visits={inPeriod} onFilter={addFilter} />
          <Accuracy stats={stats} since={period.since} until={Math.min(period.until, now)} noCookie={cur.noCookie} views={cur.views} ips={cur.ips} />
          <p className="text-xs leading-relaxed text-muted-foreground">
            A visitor is one browser, recognised by its cookie: the same person on a phone and a laptop is two. Times are {zoneName()}. Your own visits from this
            browser are not counted; use a private window to try the count yourself. Updated every minute.
          </p>
        </div>
      )}
    </div>
  )
}

const ratio = (a: number | null, b: number | null) => (a === null || b === null ? null : change(a, b))

function Tile({ label, value, d, hint, title, active, onClick, lowIsGood }: {
  label: string
  value: string
  d: number | null
  hint?: string
  title?: string
  active?: boolean
  onClick?: () => void
  lowIsGood?: boolean
}) {
  const flat = d === null || Math.abs(d) < 0.005
  const Icon = d !== null && d < 0 ? TrendingDown : TrendingUp
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      {/* Proportional figures at display size; the body default is tabular. */}
      <span className="text-[26px] leading-tight font-semibold tracking-tight [font-feature-settings:normal]">{value}</span>
      <span className="flex min-h-4 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        {d !== null && (
          <span className={cn("inline-flex items-center gap-1", !flat && (d > 0 !== Boolean(lowIsGood) ? "text-status-open" : "text-status-closed"))}>
            {!flat && <Icon className="size-3.5" aria-hidden="true" />}
            {flat ? "No change" : delta(d)}
          </span>
        )}
        {hint}
      </span>
    </>
  )
  const box = "flex flex-col gap-0.5 rounded-lg px-3 py-2 text-start"
  return onClick ? (
    <button type="button" onClick={onClick} aria-pressed={active} title={title} className={cn(box, "transition-colors hover:bg-muted", active && "bg-secondary hover:bg-secondary")}>
      {body}
    </button>
  ) : (
    <div className={box} title={title}>{body}</div>
  )
}

function PeriodPicker({ choice, since, until, today, onPick }: { choice: Choice; since: number; until: number; today: string; onPick: (c: Choice) => void }) {
  const custom = !("range" in choice)
  const from = custom ? choice.from : isoDay(since)
  const to = custom ? choice.to : isoDay(until - 1)
  const field = "h-9 rounded-full bg-transparent px-2 text-sm tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <div role="group" aria-label="Period" className="flex max-w-full overflow-x-auto rounded-full border bg-card p-1 [scrollbar-width:none]">
        {RANGES.map((r) => {
          const on = !custom && choice.range === r
          return (
            <button
              key={r}
              type="button"
              aria-pressed={on}
              onClick={() => onPick({ range: r })}
              className={cn("h-9 shrink-0 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground", on && "bg-primary text-primary-foreground hover:text-primary-foreground")}
            >
              {RANGE_LABEL[r]}
            </button>
          )
        })}
      </div>
      <div className={cn("flex items-center rounded-full border bg-card p-1", custom && "border-primary")}>
        <input type="date" aria-label="From" value={from} min="2026-01-01" max={to} onChange={(e) => e.target.value && e.target.validity.valid && onPick({ from: e.target.value, to })} className={field} />
        <span className="text-sm text-muted-foreground">to</span>
        <input type="date" aria-label="To" value={to} min={from} max={today} onChange={(e) => e.target.value && e.target.validity.valid && onPick({ from, to: e.target.value })} className={field} />
      </div>
    </div>
  )
}

/** The page views behind what is on screen, one line each, for a spreadsheet. */
function exportCsv(visits: Visit[], since: number) {
  // Some of these values come from strangers; a leading = + - @ would run as a formula in a spreadsheet.
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v)
    const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
  }
  const columns = VIEW_COLUMNS.filter((c) => c !== "ts")
  const lines = [["time", "visit", "channel", ...columns].join(",")]
  for (const visit of visits)
    for (const v of visit.views) lines.push([new Date(v.ts).toISOString(), visit.key, visit.channel, ...columns.map((c) => v[c])].map(cell).join(","))
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" }))
  a.download = `fly-sy-${isoDay(since)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
