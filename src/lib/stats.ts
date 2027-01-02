import type { Nav } from "./beacon"
import { EVENT_COLUMNS, VIEW_COLUMNS } from "./stats-columns"

/**
 * Everything the dashboard counts, from raw page views, in the owner's browser. Pure functions, tested in
 * tests/stats.test.ts. What each figure means is in README → "Visitor analytics"; keep the two in step.
 */

// ——— Rows ———

export type View = {
  id: number
  ts: number
  path: string
  source: string | null
  referrer: string | null
  medium: string | null
  campaign: string | null
  term: string | null
  content: string | null
  nav: Nav | null
  missing: number | null
  ip: string | null
  country: string | null
  region: string | null
  city: string | null
  as_org: string | null
  user_agent: string | null
  device: string
  browser: string | null
  browser_v: string | null
  os: string | null
  os_v: string | null
  language: string | null
  timezone: string | null
  screen_w: number | null
  screen_h: number | null
  visitor_id: string | null
  new_visitor: number
  engaged_ms: number | null
  scroll: number | null
  ad: string | null
  lcp: number | null
  inp: number | null
  cls: number | null
  fcp: number | null
  ttfb: number | null
}
export type SiteEvent = { id: number; ts: number; view_id: number; name: string; value: string | null }
export type Load = { day: string; agent: string; loads: number }

const decode = <T>(columns: readonly string[], row: unknown[]) => Object.fromEntries(columns.map((c, i) => [c, row[i] ?? null])) as T
export const toView = (row: unknown[]) => decode<View>(VIEW_COLUMNS, row)
export const toEvent = (row: unknown[]) => decode<SiteEvent>(EVENT_COLUMNS, row)
export const toLoad = (row: unknown[]): Load => ({ day: row[0] as string, agent: row[1] as string, loads: row[2] as number })

// ——— Where a visit came from ———

export const CHANNELS = ["Direct", "Search", "AI assistant", "Social", "Messaging", "Email", "Paid", "Other site"] as const
export type Channel = (typeof CHANNELS)[number]

// First match wins, so a name that contains another comes first (gemini.google.com before google).
const SITES: readonly [RegExp, string, Channel][] = [
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$|^chatgpt$|^com\.openai\.chatgpt$/, "ChatGPT", "AI assistant"],
  [/^gemini\.google\.com$|^bard\.google\.com$/, "Gemini", "AI assistant"],
  [/(^|\.)perplexity\.ai$|^perplexity$/, "Perplexity", "AI assistant"],
  [/(^|\.)claude\.ai$/, "Claude", "AI assistant"],
  [/^copilot\.microsoft\.com$|^copilot\.com$/, "Copilot", "AI assistant"],
  [/(^|\.)deepseek\.com$/, "DeepSeek", "AI assistant"],
  [/^grok\.com$/, "Grok", "AI assistant"],
  [/(^|\.)meta\.ai$/, "Meta AI", "AI assistant"],
  [/^mail\.google\.com$|^com\.google\.android\.gm$/, "Gmail", "Email"],
  [/^outlook\.|^(com\.microsoft\.office\.outlook)$/, "Outlook", "Email"],
  [/^mail\.|^webmail\.|(^|\.)gmx\.net$|^navigator.*\.web\.de$/, "", "Email"],
  [/(^|\.)google\.[a-z.]{2,6}$|^google$|^com\.google\.android\.googlequicksearchbox$/, "Google", "Search"],
  [/(^|\.)bing\.com$|^bing$/, "Bing", "Search"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo", "Search"],
  [/(^|\.)yandex\.[a-z.]{2,6}$|^ya\.ru$/, "Yandex", "Search"],
  [/(^|\.)search\.yahoo\.com$|(^|\.)yahoo\.com$/, "Yahoo", "Search"],
  [/(^|\.)(ecosia\.org|qwant\.com|startpage\.com|baidu\.com|search\.brave\.com|naver\.com)$/, "", "Search"],
  [/(^|\.)facebook\.com$|^facebook$|^fb$|^fb\.me$|^com\.facebook\.katana$/, "Facebook", "Social"],
  [/(^|\.)instagram\.com$|^instagram$|^ig$|^com\.instagram\.android$/, "Instagram", "Social"],
  [/^t\.co$|^x\.com$|(^|\.)twitter\.com$|^twitter$|^x$|^com\.twitter\.android$/, "X", "Social"],
  [/(^|\.)tiktok\.com$|^tiktok$/, "TikTok", "Social"],
  [/(^|\.)youtube\.com$|^youtu\.be$|^youtube$/, "YouTube", "Social"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$|^linkedin$/, "LinkedIn", "Social"],
  [/(^|\.)reddit\.com$|^reddit$|^com\.reddit\.frontpage$/, "Reddit", "Social"],
  [/(^|\.)snapchat\.com$|^snapchat$/, "Snapchat", "Social"],
  [/(^|\.)threads\.(net|com)$|^threads$/, "Threads", "Social"],
  [/(^|\.)pinterest\.[a-z.]{2,6}$/, "Pinterest", "Social"],
  [/(^|\.)whatsapp\.com$|^wa\.me$|^whatsapp$|^com\.whatsapp(\.w4b)?$/, "WhatsApp", "Messaging"],
  [/(^|\.)telegram\.(org|me)$|^t\.me$|^telegram$|^org\.telegram\./, "Telegram", "Messaging"],
  [/(^|\.)messenger\.com$|^com\.facebook\.orca$/, "Messenger", "Messaging"],
  [/(^|\.)discord\.com$|^com\.discord$/, "Discord", "Messaging"],
]
const siteCache = new Map<string, { name: string; channel: Channel }>()
function site(source: string) {
  let s = siteCache.get(source)
  if (!s) {
    const hit = SITES.find(([re]) => re.test(source))
    s = { name: hit?.[1] || source, channel: hit?.[2] ?? "Other site" }
    siteCache.set(source, s)
  }
  return s
}
/** One name for the many addresses a site sends people from: l.facebook.com and m.facebook.com are Facebook. */
export const sourceName = (source: string | null) => (source === null ? "Direct" : site(source).name)
export function channelOf(source: string | null, medium: string | null): Channel {
  if (medium && /^(cpc|ppc|cpm|cpv|paid.*|ads?|display|banner)$/.test(medium)) return "Paid"
  if (medium && /^(e-?mail|newsletter)$/.test(medium)) return "Email"
  return source === null ? "Direct" : site(source).channel
}

// ——— Visits ———

/** A gap this long between a visitor's last sign of life and the next page starts a new visit. */
export const VISIT_GAP = 30 * 60 * 1000
/** A one-page visit shorter than this, with nothing clicked, left without reading. */
export const QUICK = 10_000

export type Visit = {
  key: string
  visitor: string | null
  /** Oldest first. */
  views: View[]
  events: SiteEvent[]
  start: number
  end: number
  /** Milliseconds on screen and in use, or null when no page of the visit reported it. */
  engaged: number | null
  source: string
  channel: Channel
}

/**
 * Groups views into visits. A view without a visitor id (Global Privacy Control) cannot be joined to another, so
 * it stands alone with `visitor: null` and is left out of every figure about visits and visitors.
 */
export function toVisits(views: readonly View[], events: readonly SiteEvent[]): Visit[] {
  const sorted = [...views].sort((a, b) => a.ts - b.ts || a.id - b.id)
  const open = new Map<string, Visit>()
  const byView = new Map<number, Visit>()
  const visits: Visit[] = []
  for (const v of sorted) {
    const until = v.ts + (v.engaged_ms ?? 0)
    let visit = v.visitor_id ? open.get(v.visitor_id) : undefined
    if (!visit || v.ts - visit.end > VISIT_GAP) {
      visit = {
        key: `${v.id}`,
        visitor: v.visitor_id,
        views: [],
        events: [],
        start: v.ts,
        end: until,
        engaged: null,
        source: sourceName(v.source),
        channel: channelOf(v.source, v.medium),
      }
      visits.push(visit)
      if (v.visitor_id) open.set(v.visitor_id, visit)
    }
    visit.views.push(v)
    visit.end = Math.max(visit.end, until)
    if (v.engaged_ms !== null) visit.engaged = (visit.engaged ?? 0) + v.engaged_ms
    byView.set(v.id, visit)
  }
  for (const e of [...events].sort((a, b) => a.ts - b.ts)) byView.get(e.view_id)?.events.push(e)
  return visits
}

// ——— Filters ———

/** What a figure can be narrowed by. A visit passes when any of its pages matches. */
export const DIMENSIONS = {
  page: (v: View) => v.path,
  route: (v: View) => routeOf(v.path),
  locale: (v: View) => (isEnglish(v.path) ? "English" : "Arabic"),
  referrer: (v: View) => v.referrer,
  medium: (v: View) => v.medium,
  campaign: (v: View) => v.campaign,
  term: (v: View) => v.term,
  content: (v: View) => v.content,
  country: (v: View) => v.country,
  region: (v: View) => (v.region ? `${v.region}, ${v.country ?? "?"}` : null),
  city: (v: View) => (v.city ? `${v.city}, ${v.country ?? "?"}` : null),
  language: (v: View) => v.language,
  timezone: (v: View) => v.timezone,
  network: (v: View) => v.as_org,
  ip: (v: View) => v.ip,
  device: (v: View) => v.device,
  browser: (v: View) => v.browser ?? "Unknown",
  browserVersion: (v: View) => (v.browser && v.browser_v ? `${v.browser} ${v.browser_v}` : null),
  os: (v: View) => v.os ?? "Unknown",
  osVersion: (v: View) => (v.os && v.os_v ? `${v.os} ${v.os_v}` : null),
  screen: (v: View) => (v.screen_w && v.screen_h ? `${v.screen_w} × ${v.screen_h}` : null),
} as const
export type ViewDimension = keyof typeof DIMENSIONS
export type VisitDimension = "source" | "channel" | "entry" | "exit" | "visitor" | "event"
export type Dimension = ViewDimension | VisitDimension
export type Filter = { dim: Dimension; value: string }

const isEnglish = (path: string) => path === "/en" || path.startsWith("/en/")
/** The planner question a page answers, the same for both languages, or null for any other page. */
export const routeOf = (path: string): string | null => path.match(/^(?:\/en)?(\/from\/[^/]+\/to\/[^/]+)$/)?.[1] ?? null

export const isDimension = (d: string): d is Dimension =>
  d in DIMENSIONS || ["source", "channel", "entry", "exit", "visitor", "event"].includes(d)

function matches(visit: Visit, { dim, value }: Filter): boolean {
  switch (dim) {
    case "source":
      return visit.source === value
    case "channel":
      return visit.channel === value
    case "entry":
      return visit.views[0].path === value
    case "exit":
      return visit.views[visit.views.length - 1].path === value
    case "visitor":
      return visit.visitor === value
    case "event":
      return visit.events.some((e) => e.name === value)
    default:
      return visit.views.some((v) => DIMENSIONS[dim](v) === value)
  }
}
export const applyFilters = (visits: Visit[], filters: readonly Filter[]) =>
  filters.length ? visits.filter((v) => filters.every((f) => matches(v, f))) : visits

// ——— Periods ———

export const RANGES = ["today", "yesterday", "7d", "30d", "90d", "12m", "all"] as const
export type Range = (typeof RANGES)[number]
export type Bucket = "hour" | "day" | "week" | "month"
export type Period = {
  since: number
  /** End of the chart: the end of today when the period includes it. */
  until: number
  prevSince: number
  /** Where the comparison stops: as far into the previous period as now is into this one. */
  prevUntil: number
  /** End of the previous period as a whole, for its line on the chart. */
  prevEnd: number
  bucket: Bucket
}

const DAY = 24 * 60 * 60 * 1000
const midnight = (t: number, days = 0) => {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime()
}
const shiftDays = (t: number, days: number) => {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, d.getHours(), d.getMinutes(), d.getSeconds()).getTime()
}

/** Whole calendar days on the reader's own clock, daylight saving included. */
export function customPeriod(firstDay: number, lastDay: number, now = Date.now()): Period {
  const since = midnight(firstDay)
  const until = midnight(lastDay, 1)
  const days = Math.max(1, Math.round((until - since) / DAY))
  const bucket: Bucket = days <= 2 ? "hour" : days <= 92 ? "day" : days <= 400 ? "week" : "month"
  return {
    since,
    until,
    prevSince: midnight(since, -days),
    prevUntil: now < until && now > since ? shiftDays(now, -days) : since,
    prevEnd: since,
    bucket,
  }
}
export function rangePeriod(range: Range, now = Date.now(), firstEver = now): Period {
  if (range === "yesterday") return customPeriod(midnight(now, -1), midnight(now, -1), now)
  if (range === "all") {
    const p = customPeriod(firstEver, now, now)
    return { ...p, prevSince: p.since, prevUntil: p.since, prevEnd: p.since }
  }
  const back = { today: 0, "7d": 6, "30d": 29, "90d": 89, "12m": 364 }[range]
  return customPeriod(midnight(now, -back), now, now)
}

/** The start of every bucket from `since` up to `until`. */
export function bucketStarts(since: number, until: number, bucket: Bucket): number[] {
  const out: number[] = []
  if (bucket === "hour") for (let t = since; t < until; t += 60 * 60 * 1000) out.push(t)
  else if (bucket === "day") for (let t = since; t < until; t = midnight(t, 1)) out.push(t)
  else if (bucket === "week") for (let t = since; t < until; t = midnight(t, 7)) out.push(t)
  else for (let t = since; t < until; t = new Date(new Date(t).getFullYear(), new Date(t).getMonth() + 1, 1).getTime()) out.push(t)
  return out
}

// ——— Figures ———

export type Totals = {
  views: number
  visitors: number
  newVisitors: number
  visits: number
  viewsPerVisit: number | null
  /** Share of visits that left from their first page within ten seconds, of those whose reading time is known. */
  quickLeaves: number | null
  /** Median time in use per visit. */
  medianTime: number | null
  noCookie: number
  ips: number
}
export type Metric = "visitors" | "visits" | "views"
export type Row = { key: string; visitors: number; visits: number; views: number; time: number | null; scroll: number | null }

const inside = (t: number, since: number, until: number) => t >= since && t < until
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null
  const s = values.slice().sort((a, b) => a - b)
  const at = (s.length - 1) * p
  const lo = Math.floor(at)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo)
}

/** Views and visitors by when the page was opened; visits by when they began. */
export function totals(visits: readonly Visit[], since: number, until: number): Totals {
  const visitors = new Set<string>()
  const fresh = new Set<string>()
  const ips = new Set<string>()
  const times: number[] = []
  let views = 0, began = 0, pages = 0, quick = 0, noCookie = 0
  for (const visit of visits) {
    for (const v of visit.views) {
      if (!inside(v.ts, since, until)) continue
      views++
      if (v.ip) ips.add(v.ip)
      if (!visit.visitor) noCookie++
      else {
        visitors.add(visit.visitor)
        if (v.new_visitor) fresh.add(visit.visitor)
      }
    }
    if (!visit.visitor || !inside(visit.start, since, until)) continue
    began++
    pages += visit.views.length
    if (visit.engaged !== null) {
      times.push(visit.engaged)
      if (visit.views.length === 1 && visit.engaged < QUICK && !visit.events.some((e) => e.name !== "error")) quick++
    }
  }
  return {
    views,
    visitors: visitors.size,
    newVisitors: fresh.size,
    visits: began,
    viewsPerVisit: began ? pages / began : null,
    quickLeaves: times.length ? quick / times.length : null,
    medianTime: percentile(times, 0.5),
    noCookie,
    ips: ips.size,
  }
}

export type Point = { t: number } & Record<Metric, number>
export function series(visits: readonly Visit[], since: number, until: number, bucket: Bucket): Point[] {
  const starts = bucketStarts(since, until, bucket)
  const points = starts.map((t) => ({ t, views: 0, visits: 0, visitors: new Set<string>() }))
  const at = (t: number) => {
    let lo = 0, hi = starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (starts[mid] <= t) lo = mid
      else hi = mid - 1
    }
    return points[lo]
  }
  for (const visit of visits) {
    if (visit.visitor && inside(visit.start, since, until)) at(visit.start).visits++
    for (const v of visit.views) {
      if (!inside(v.ts, since, until)) continue
      const p = at(v.ts)
      p.views++
      if (visit.visitor) p.visitors.add(visit.visitor)
    }
  }
  return points.map((p) => ({ ...p, visitors: p.visitors.size }))
}

type Tally = { visitors: Set<string>; visits: Set<string>; views: number; time: number[]; scroll: number[] }
class Table {
  private rows = new Map<string, Tally>()
  add(key: string | null, visit: Visit, v: View) {
    if (key === null) return
    let r = this.rows.get(key)
    if (!r) this.rows.set(key, (r = { visitors: new Set(), visits: new Set(), views: 0, time: [], scroll: [] }))
    r.views++
    if (visit.visitor) {
      r.visitors.add(visit.visitor)
      r.visits.add(visit.key)
    }
    if (v.engaged_ms !== null) r.time.push(v.engaged_ms)
    if (v.scroll !== null) r.scroll.push(v.scroll)
  }
  done(by: Metric): Row[] {
    return [...this.rows]
      .map(([key, r]) => ({
        key,
        visitors: r.visitors.size,
        visits: r.visits.size,
        views: r.views,
        time: percentile(r.time, 0.5),
        scroll: percentile(r.scroll, 0.5),
      }))
      .sort((a, b) => b[by] - a[by] || b.views - a.views || (a.key < b.key ? -1 : 1))
  }
}

/** One breakdown. Pages rank by views, everything about people by visitors. */
export function breakdown(visits: readonly Visit[], dim: Dimension | "missing", since: number, until: number): Row[] {
  const table = new Table()
  for (const visit of visits) {
    if (dim === "source" || dim === "channel" || dim === "entry" || dim === "exit") {
      if (!visit.visitor || !inside(visit.start, since, until)) continue
      const edge = dim === "exit" ? visit.views[visit.views.length - 1] : visit.views[0]
      const key = dim === "source" ? visit.source : dim === "channel" ? visit.channel : edge.path
      if (dim === "entry" || dim === "exit") table.add(key, visit, edge)
      else for (const v of visit.views) table.add(key, visit, v)
      continue
    }
    if (dim === "visitor" || dim === "event") continue
    for (const v of visit.views) {
      if (!inside(v.ts, since, until)) continue
      table.add(dim === "missing" ? (v.missing ? v.path : null) : DIMENSIONS[dim](v), visit, v)
    }
  }
  return table.done(["page", "route", "missing"].includes(dim) ? "views" : "visitors")
}

/** Page views by weekday (Monday first) and hour, on the reader's clock. */
export function heatmap(visits: readonly Visit[], since: number, until: number): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const visit of visits)
    for (const v of visit.views) {
      if (!inside(v.ts, since, until)) continue
      const d = new Date(v.ts)
      grid[(d.getDay() + 6) % 7][d.getHours()]++
    }
  return grid
}

// ——— Actions ———

export const EVENT_LABEL: Record<string, string> = {
  link: "Links to other sites",
  ad_click: "Ad clicks",
  whatsapp: "WhatsApp",
  contact: "Email and phone",
  search: "Searches",
  search_none: "Searches with nothing chosen",
  passport: "Passport chosen",
  report_sent: "Experiences sent",
  error: "Script errors",
}
export type EventRow = { name: string; value: string; count: number; visitors: number }
export function eventRows(visits: readonly Visit[], since: number, until: number): EventRow[] {
  const rows = new Map<string, { name: string; value: string; count: number; who: Set<string> }>()
  for (const visit of visits)
    for (const e of visit.events) {
      if (!inside(e.ts, since, until)) continue
      const key = `${e.name}\n${e.value ?? ""}`
      let r = rows.get(key)
      if (!r) rows.set(key, (r = { name: e.name, value: e.value ?? "", count: 0, who: new Set() }))
      r.count++
      if (visit.visitor) r.who.add(visit.visitor)
    }
  return [...rows.values()]
    .map(({ who, ...r }) => ({ ...r, visitors: who.size }))
    .sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : 1))
}

export type AdRow = { offer: string; seen: number; clicks: number }
/** Pages where the ad came on screen, and the clicks on it. */
export function adRows(visits: readonly Visit[], since: number, until: number): AdRow[] {
  const rows = new Map<string, AdRow>()
  const row = (offer: string) => {
    let r = rows.get(offer)
    if (!r) rows.set(offer, (r = { offer, seen: 0, clicks: 0 }))
    return r
  }
  for (const visit of visits) {
    for (const v of visit.views) if (v.ad && inside(v.ts, since, until)) for (const offer of v.ad.split(",")) row(offer).seen++
    for (const e of visit.events) if (e.name === "ad_click" && inside(e.ts, since, until)) row(e.value ?? "").clicks++
  }
  return [...rows.values()].sort((a, b) => b.seen - a.seen)
}

// ——— Speed ———

/** Google's own limits for "good" and "poor", judged at the 75th percentile (web.dev/articles/vitals). */
export const VITALS = [
  { key: "lcp", name: "Main content shown", code: "LCP", good: 2500, poor: 4000 },
  { key: "inp", name: "Reacts to a tap", code: "INP", good: 200, poor: 500 },
  { key: "cls", name: "Layout stays still", code: "CLS", good: 0.1, poor: 0.25 },
  { key: "fcp", name: "First content shown", code: "FCP", good: 1800, poor: 3000 },
  { key: "ttfb", name: "Server answers", code: "TTFB", good: 800, poor: 1800 },
] as const
export type Speed = { key: string; name: string; code: string; p75: number | null; samples: number; rating: "good" | "fair" | "poor" | null }
export function speed(visits: readonly Visit[], since: number, until: number): Speed[] {
  return VITALS.map(({ key, name, code, good, poor }) => {
    const values: number[] = []
    for (const visit of visits) for (const v of visit.views) if (v[key] !== null && inside(v.ts, since, until)) values.push(v[key])
    const p75 = percentile(values, 0.75)
    return { key, name, code, p75, samples: values.length, rating: p75 === null ? null : p75 <= good ? "good" : p75 <= poor ? "fair" : "poor" }
  })
}

// ——— Coming back ———

export type Cohort = { week: number; size: number; back: (number | null)[] }
/** Visitors by the week of their first visit, and the share of them seen again in each week after. */
export function cohorts(visits: readonly Visit[], until: number, weeks = 8): Cohort[] {
  const day = (new Date(until - 1).getDay() + 6) % 7
  const thisWeek = midnight(until - 1, -day)
  const starts = Array.from({ length: weeks }, (_, i) => midnight(thisWeek, -7 * (weeks - 1 - i)))
  const weekOf = (t: number) => {
    for (let i = weeks - 1; i >= 0; i--) if (t >= starts[i]) return i
    return -1
  }
  const first = new Map<string, number>()
  const seen = new Map<string, Set<number>>()
  for (const visit of visits) {
    if (!visit.visitor) continue
    for (const v of visit.views) {
      const w = weekOf(v.ts)
      if (w < 0 || v.ts >= until) continue
      if (v.new_visitor) first.set(visit.visitor, w)
      let s = seen.get(visit.visitor)
      if (!s) seen.set(visit.visitor, (s = new Set()))
      s.add(w)
    }
  }
  const sizes = Array<number>(weeks).fill(0)
  const back = Array.from({ length: weeks }, () => Array<number>(weeks).fill(0))
  for (const [visitor, w] of first) {
    sizes[w]++
    for (const s of seen.get(visitor)!) if (s > w) back[w][s - w]++
  }
  return starts.map((week, w) => ({
    week,
    size: sizes[w],
    back: Array.from({ length: weeks - 1 }, (_, i) => (w + i + 1 < weeks && sizes[w] ? back[w][i + 1] / sizes[w] : null)),
  }))
}

// ——— Accuracy ———

export type Coverage = { bots: { name: string; loads: number }[]; pagesSent: number; pagesCounted: number }
/** Bots, and how many of the pages sent to browsers also reported a view. Whole UTC days, as the Worker counts them. */
export function coverage(loads: readonly Load[], views: readonly View[], since: number, until: number): Coverage {
  const utcDay = (t: number) => new Date(t).toISOString().slice(0, 10)
  const from = utcDay(since)
  const to = utcDay(until - 1)
  const bots = new Map<string, number>()
  const days = new Set<string>()
  let pagesSent = 0
  for (const l of loads) {
    if (l.day < from || l.day > to) continue
    if (l.agent === "browser") {
      pagesSent += l.loads
      days.add(l.day)
    } else bots.set(l.agent, (bots.get(l.agent) ?? 0) + l.loads)
  }
  let pagesCounted = 0
  for (const v of views) if ((v.nav === "load" || v.nav === "reload") && !v.missing && days.has(utcDay(v.ts))) pagesCounted++
  return {
    bots: [...bots].map(([name, n]) => ({ name, loads: n })).sort((a, b) => b.loads - a.loads),
    pagesSent,
    pagesCounted,
  }
}
