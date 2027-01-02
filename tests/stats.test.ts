// Daylight saving has to be in play, so the clock is fixed before the first date is made.
process.env.TZ = "Europe/Berlin"
import "./resolve.ts"
import { test } from "node:test"
import assert from "node:assert/strict"
import type { SiteEvent, View } from "../src/lib/stats.ts"

const s = await import("../src/lib/stats.ts")
const MIN = 60_000
const T = new Date(2026, 10, 10, 12, 0).getTime()

let id = 0
const view = (ts: number, visitor: string | null, more: Partial<View> = {}): View => ({
  ...s.toView([]), id: ++id, ts, path: "/", device: "mobile", visitor_id: visitor, new_visitor: 0, ...more,
})
const event = (v: View, name: string, value: string | null = null): SiteEvent => ({ id: ++id, ts: v.ts + 1, view_id: v.id, name, value })
const DAY = { since: new Date(2026, 10, 10).getTime(), until: new Date(2026, 10, 11).getTime() }

test("visits: 30 minutes of silence starts a new one, and time spent reading is not silence", () => {
  const views = [
    view(T, "a", { engaged_ms: 20 * MIN }), view(T + 45 * MIN, "a"), // 25 minutes after the reading ended
    view(T + 76 * MIN, "a"), // 31 minutes after the last page
    view(T + 1, "b"), view(T + 2, null), view(T + 3, null),
  ]
  const visits = s.toVisits([...views].reverse(), [])
  assert.deepEqual(visits.filter((v) => v.visitor === "a").map((v) => v.views.length), [2, 1])
  assert.equal(visits.filter((v) => v.visitor === null).length, 2, "views without an id are never joined")
  const t = s.totals(visits, DAY.since, DAY.until)
  assert.deepEqual([t.views, t.visits, t.visitors, t.noCookie], [6, 3, 2, 2])
})

test("left at once: one page, under ten seconds, nothing clicked; unknown reading time is left out", () => {
  const clicked = view(T, "b", { engaged_ms: 2000 })
  const visits = s.toVisits(
    [view(T, "a", { engaged_ms: 2000 }), clicked, view(T, "c", { engaged_ms: 60_000 }), view(T, "d")],
    [event(clicked, "link", "sana.sy")],
  )
  const t = s.totals(visits, DAY.since, DAY.until)
  assert.equal(t.quickLeaves, 1 / 3)
  assert.equal(t.medianTime, 2000)
})

test("sources: many addresses, one name; channels; old and tagged links", () => {
  for (const [source, name, channel] of [
    ["l.facebook.com", "Facebook", "Social"], ["google.de", "Google", "Search"], ["google.com.tr", "Google", "Search"],
    ["gemini.google.com", "Gemini", "AI assistant"], ["chatgpt.com", "ChatGPT", "AI assistant"], ["org.telegram.messenger", "Telegram", "Messaging"],
    ["mail.google.com", "Gmail", "Email"], ["t.co", "X", "Social"], ["homs-reisen.de", "homs-reisen.de", "Other site"], ["notgoogle.example", "notgoogle.example", "Other site"],
  ] as const) {
    assert.equal(s.sourceName(source), name)
    assert.equal(s.channelOf(source, null), channel, source)
  }
  assert.equal(s.channelOf(null, null), "Direct")
  assert.equal(s.channelOf("google.com", "cpc"), "Paid")
  assert.equal(s.channelOf("newsletter", "email"), "Email")
})

test("filters pick whole visits, and combine", () => {
  const visits = s.toVisits(
    [
      view(T, "a", { source: "google.com", country: "DE" }), view(T + 1, "a", { path: "/en/airlines", country: "DE" }),
      view(T, "b", { path: "/en/airlines", country: "TR" }),
    ],
    [],
  )
  const only = (...f: { dim: string; value: string }[]) => s.applyFilters(visits, f as never).map((v) => v.visitor)
  assert.deepEqual(only({ dim: "page", value: "/en/airlines" }), ["a", "b"])
  assert.deepEqual(only({ dim: "page", value: "/en/airlines" }, { dim: "source", value: "Google" }), ["a"])
  assert.deepEqual(only({ dim: "entry", value: "/en/airlines" }), ["b"])
  const rows = s.breakdown(visits, "page", DAY.since, DAY.until)
  assert.deepEqual(rows.map((r) => [r.key, r.views, r.visitors]), [["/en/airlines", 2, 2], ["/", 1, 1]])
  assert.deepEqual(s.breakdown(visits, "source", DAY.since, DAY.until).map((r) => [r.key, r.visits]), [["Google", 1], ["Direct", 1]])
  assert.equal(s.routeOf("/en/from/turkiye/to/damascus"), "/from/turkiye/to/damascus")
})

test("periods are whole days on the reader's clock, across daylight saving, compared up to the same time", () => {
  const now = new Date(2026, 9, 26, 15, 30).getTime() // the day after the clocks go back in Germany
  const p = s.rangePeriod("7d", now)
  assert.equal(p.since, new Date(2026, 9, 20).getTime())
  assert.equal(p.until, new Date(2026, 9, 27).getTime())
  assert.equal(p.prevSince, new Date(2026, 9, 13).getTime())
  assert.equal(p.prevUntil, new Date(2026, 9, 19, 15, 30).getTime())
  assert.equal(s.bucketStarts(p.since, p.until, "day").length, 7)
  const sunday = s.customPeriod(new Date(2026, 9, 25).getTime(), new Date(2026, 9, 25).getTime(), now)
  assert.equal(s.bucketStarts(sunday.since, sunday.until, "hour").length, 25)
  assert.equal(s.rangePeriod("yesterday", now).prevUntil, sunday.since, "a finished period compares with a whole one")
  const all = s.rangePeriod("all", now, new Date(2026, 8, 1).getTime())
  assert.equal(all.prevSince, all.prevUntil, "nothing came before all time")
})

test("the chart adds up to the tiles, for any bucket", () => {
  const views = Array.from({ length: 500 }, (_, i) => view(DAY.since - 40 * 864e5 + i * 7_000_003, `v${i % 37}`))
  const visits = s.toVisits(views, [])
  for (const bucket of ["hour", "day", "week", "month"] as const) {
    const since = new Date(2026, 9, 5).getTime()
    const sum = s.series(visits, since, DAY.until, bucket).reduce((a, p) => [a[0] + p.views, a[1] + p.visits], [0, 0])
    const t = s.totals(visits, since, DAY.until)
    assert.deepEqual(sum, [t.views, t.visits], bucket)
  }
  const grid = s.heatmap(visits, DAY.since - 90 * 864e5, DAY.until)
  assert.equal(grid.flat().reduce((a, b) => a + b), 500)
})

test("ads, speed and returning visitors", () => {
  const a = view(T - 7 * 864e5, "a", { new_visitor: 1, ad: "visa", lcp: 1000 })
  const b = view(T, "a", { ad: "visa", lcp: 5000 })
  const visits = s.toVisits([a, b, view(T - 7 * 864e5, "b", { new_visitor: 1 })], [event(b, "ad_click", "visa")])
  assert.deepEqual(s.adRows(visits, 0, DAY.until), [{ offer: "visa", seen: 2, clicks: 1 }])
  const both = s.toVisits([view(T, "c", { ad: "flights,taxi" }), view(T, "d", { ad: "flights" })], [])
  assert.deepEqual(s.adRows(both, 0, DAY.until), [{ offer: "flights", seen: 2, clicks: 0 }, { offer: "taxi", seen: 1, clicks: 0 }])
  const lcp = s.speed(visits, 0, DAY.until)[0]
  assert.deepEqual([lcp.p75, lcp.samples, lcp.rating], [4000, 2, "fair"])
  const weeks = s.cohorts(visits, T + 1)
  assert.equal(weeks[6].size, 2)
  assert.equal(weeks[6].back[0], 0.5)
  assert.equal(weeks[7].back[0], null, "a week that has not happened is not zero")
})

test("coverage: only days the Worker counted, and no views opened inside the site", () => {
  const at = Date.UTC(2026, 10, 10, 12)
  const c = s.coverage(
    [{ day: "2026-11-10", agent: "browser", loads: 4 }, { day: "2026-11-10", agent: "Google", loads: 9 }],
    [view(at, "a", { nav: "load" }), view(at, "a", { nav: "app" }), view(at, "a", { nav: "reload" }), view(at - 3 * 864e5, "a", { nav: "load" })],
    at - 7 * 864e5, at + 1,
  )
  assert.deepEqual(c, { bots: [{ name: "Google", loads: 9 }], pagesSent: 4, pagesCounted: 2 })
})
