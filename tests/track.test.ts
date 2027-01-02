import "./resolve.ts"
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import type { D1Database } from "../src/lib/db.ts"

const { trackView, loadStatement } = await import("../src/lib/track.ts")
const { readStats, PAGE_SIZE } = await import("../src/lib/stats-query.ts")
const { toView, toEvent } = await import("../src/lib/stats.ts")

// The real migrations on a real SQLite, behind the slice of the D1 API the site uses.
function database(migrations = ["0001_reports_and_analytics", "0003_visits_and_events"]) {
  const sqlite = new DatabaseSync(":memory:")
  for (const m of migrations) sqlite.exec(readFileSync(new URL(`../migrations/${m}.sql`, import.meta.url), "utf8"))
  const prepare = (sql: string, args: SQLInputValue[] = []) => ({
    bind: (...a: SQLInputValue[]) => prepare(sql, a),
    all: async () => ({ results: sqlite.prepare(sql).all(...args), meta: {} }),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    run: async () => ({ results: [], meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
  })
  const db = { prepare, batch: async (s: { run(): Promise<unknown> }[]) => Promise.all(s.map((x) => x.run())) } as unknown as D1Database
  return { db, rows: (sql: string) => sqlite.prepare(sql).all() as Record<string, unknown>[] }
}

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36"
const send = (db: D1Database, body: unknown, headers: Record<string, string> = {}) =>
  trackView(
    new Request("https://fly.sy/api/track", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin", "user-agent": CHROME, "cf-connecting-ip": "203.0.113.7", ...headers },
      body: JSON.stringify(body),
    }),
    { db, cf: { country: "DE", city: "Berlin" }, signedIn: async () => false },
  )
const ID = 2 ** 51 + 12345
const view = { id: ID, path: "/en/airlines", nav: "load", ref: "https://www.google.com/", utm: {}, missing: false, lang: "ar", tz: "Europe/Berlin", w: 390, h: 844, touch: 0 }
const cookieOf = (r: Response) => r.headers.get("set-cookie")?.match(/fsy_vid=([^;]*)/)?.[1]

test("a view is stored once however often it is sent, and only the stored one sets the cookie", async () => {
  const { db, rows } = database()
  const first = await send(db, view)
  const again = await send(db, view)
  const all = rows("select id, path, source, country, language, screen_w, visitor_id, new_visitor from page_views")
  assert.equal(all.length, 1)
  assert.equal(all[0].id, ID)
  assert.equal(all[0].source, "google.com")
  assert.equal(all[0].screen_w, 390)
  assert.equal(cookieOf(first), all[0].visitor_id)
  assert.equal(cookieOf(again), undefined, "a second id would make the next visit look like a new person")
  await send(db, { ...view, id: ID + 1, nav: "app", ref: "" }, { cookie: `fsy_vid=${cookieOf(first)}` })
  const second = rows("select visitor_id, new_visitor from page_views order by id")[1]
  assert.equal(second.visitor_id, all[0].visitor_id)
  assert.equal(second.new_visitor, 0)
})

test("leaving: totals only grow, never past the time since the page opened, and events join their view", async () => {
  const { db, rows } = database()
  await send(db, view)
  await send(db, { t: "leave", id: ID, ms: 5_000_000, scroll: 40, ad: "visa", vitals: { LCP: 1234.6, CLS: 0.0512 }, events: [["search", "aleppo", 500], ["hack", "x", 0]] })
  await send(db, { t: "leave", id: ID, ms: 0, scroll: 20, ad: null, vitals: {}, events: [] })
  const [r] = rows("select engaged_ms, scroll, ad, lcp, cls from page_views")
  assert.ok((r.engaged_ms as number) < 5000, "clamped to the time that has really passed")
  assert.deepEqual([r.scroll, r.ad, r.lcp, r.cls], [40, "visa", 1235, 0.051])
  assert.deepEqual(rows("select view_id, name, value from events").map((e) => ({ ...e })), [{ view_id: ID, name: "search", value: "aleppo" }])
  await send(db, { t: "leave", id: ID + 9, ms: 1, scroll: 1, ad: null, vitals: {}, events: [["search", "made up", 0]] })
  assert.equal(rows("select 1 from events").length, 1, "no view, no event")
})

test("a page left before its view arrived brings the view along", async () => {
  const { db, rows } = database()
  const r = await send(db, { t: "leave", id: ID, ms: 0, scroll: 80, ad: null, vitals: {}, events: [], view })
  assert.ok(cookieOf(r))
  assert.equal(rows("select scroll from page_views")[0].scroll, 80)
})

test("not counted: bots, other sites, the owner, rubbish", async () => {
  const { db, rows } = database()
  await send(db, view, { "user-agent": "Googlebot/2.1" })
  await send(db, view, { "sec-fetch-site": "cross-site" })
  await send(db, view, { cookie: "fsy_own=1" })
  await send(db, { ...view, path: "https://evil.example" })
  await send(db, "nonsense")
  assert.equal(rows("select 1 from page_views").length, 0)
})

test("Global Privacy Control: the view counts, without an id, and an old cookie is removed", async () => {
  const { db, rows } = database()
  const r = await send(db, view, { "sec-gpc": "1", cookie: `fsy_vid=${crypto.randomUUID()}` })
  assert.equal(rows("select visitor_id from page_views")[0].visitor_id, null)
  assert.match(r.headers.get("set-cookie") ?? "", /fsy_vid=; .*Max-Age=0/)
})

test("an iPad is a tablet, and an in-app browser without a referrer is its app", async () => {
  const { db, rows } = database()
  await send(db, { ...view, touch: 5 }, { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15" })
  await send(db, { ...view, id: ID + 1, ref: "" }, { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 380.0" })
  const all = rows("select device, os, source from page_views order by id")
  assert.deepEqual({ ...all[0] }, { device: "tablet", os: "iPadOS", source: "google.com" })
  assert.equal(all[1].device, "mobile")
  assert.equal(all[1].source, "instagram.com")
})

test("deployed before the migration, and pages opened before the deploy: views still count", async () => {
  const old = database(["0001_reports_and_analytics"])
  await send(old.db, view)
  await send(old.db, { t: "leave", id: ID, ms: 5, scroll: 5, ad: null, vitals: {}, events: [] })
  assert.equal(old.rows("select 1 from page_views").length, 1)
  const now = database()
  await send(now.db, { path: "/", ref: "", utm: "newsletter" })
  assert.equal(now.rows("select source from page_views")[0].source, "newsletter")
})

test("page loads are counted by who asked; prefetches and the owner are not", async () => {
  const { db, rows } = database()
  const load = (headers: Record<string, string>) => loadStatement(new Request("https://fly.sy/", { headers }), db)
  await load({ "user-agent": CHROME })!.run()
  await load({ "user-agent": CHROME })!.run()
  await load({ "user-agent": "GPTBot/1.2" })!.run()
  assert.equal(load({ "user-agent": CHROME, "sec-purpose": "prefetch" }), null)
  assert.equal(load({ "user-agent": CHROME, cookie: "fsy_own=1" }), null)
  assert.deepEqual(rows("select agent, loads from page_loads order by agent").map((r) => [r.agent, r.loads]), [["OpenAI training", 1], ["browser", 2]])
})

test("reading back: every row exactly once across pages, with equal times and large ids intact", async () => {
  const { db, rows } = database()
  const n = PAGE_SIZE + 500
  rows(`with recursive i(n) as (select 1 union all select n + 1 from i where n < ${n})
        insert into page_views (id, ts, path, locale, device) select ${2 ** 51} + n * 7919 % 100003, 1000 + n / 50, '/', 'ar', 'mobile' from i returning id`)
  const seen = new Set<number>()
  let ts = 0, id = 0, more = true, pages = 0
  while (more) {
    const body = JSON.parse(await readStats(db, { table: "views", from: 0, to: 9e15, afterTs: ts, afterId: id })) as { rows: unknown[][]; more: boolean }
    for (const r of body.rows) seen.add(toView(r).id)
    const last = body.rows[body.rows.length - 1]
    ;[id, ts] = [last[0] as number, last[1] as number]
    more = body.more
    pages++
  }
  assert.equal(seen.size, n)
  assert.equal(pages, 2)
  const none = JSON.parse(await readStats(db, { table: "events", from: 0, to: 9e15, afterTs: 0, afterId: 0 }))
  assert.deepEqual(none, { rows: [], more: false })
  assert.equal(toEvent([1, 2, 3, "search", null]).name, "search")
})
