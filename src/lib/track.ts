import { userAgentFromString } from "next/dist/server/web/spec-extension/user-agent"
import {
  botName,
  clientIp,
  countryFrom,
  deviceFrom,
  inAppSource,
  isVisitorId,
  localeOfPath,
  normalizePath,
  OWNER_COOKIE,
  referrerPage,
  shortName,
  sourceFrom,
  VISITOR_COOKIE,
  VISITOR_COOKIE_MAX_AGE,
} from "./analytics"
import type { Leave, PageView } from "./beacon"
import type { D1Database, D1PreparedStatement } from "./db"
import { SITE_URL } from "./site"

export type Cf = { country?: string; region?: string; city?: string; asn?: number; asOrganization?: string }

/** One cookie's value from a request, or undefined. */
export function cookieValue(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=")
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return undefined
}

const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null)
/** A whole number inside the limits, or null: the browser's word is never taken for more than it can be. */
const whole = (v: unknown, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), max) : null
const isId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 2 ** 32

const HOUR = 60 * 60 * 1000
const MAX_EVENTS = 20
const EVENT_NAMES = new Set(["ad_click", "contact", "error", "link", "passport", "report_sent", "search", "search_none", "whatsapp"])

/**
 * Records what src/lib/beacon.ts sends: a page view when a page is first seen, then how long it was read and what
 * was clicked when it is left. Always answers 204 so a failure here never shows up on the page. Sets the
 * first-party visitor cookie on the first view, except when the browser sends Global Privacy Control, which gets a
 * view without a visitor id.
 *
 * Plain Request and Response, no Next.js: worker.ts calls it directly so a page view never starts Next (on
 * Workers Free that alone overruns the CPU limit), and app/api/track/route.ts calls it under `next dev` and for
 * a signed-in admin, whose own browsing does not count.
 */
export async function trackView(
  req: Request,
  { db, cf, signedIn }: { db: D1Database | null; cf?: Cf; signedIn: () => Promise<boolean> },
): Promise<Response> {
  const headers = new Headers({ "Cache-Control": "no-store" })
  const done = () => new Response(null, { status: 204, headers })
  const url = new URL(req.url)

  // Only the site's own pages post here. Browsers too old for Sec-Fetch-Site still send Origin on a POST.
  const site = req.headers.get("sec-fetch-site")
  const origin = req.headers.get("origin")
  if (site ? site !== "same-origin" : origin !== url.origin) return done()
  // Headless browsers are scrapers, previews and uptime checks, never a person.
  if (botName(req.headers.get("user-agent"))) return done()
  // The owner's own browsing does not count: while signed in, and afterwards in a browser the dashboard was opened in.
  if (cookieValue(req, OWNER_COOKIE) !== undefined || (await signedIn())) return done()

  // A real message is a few hundred bytes; one with a full set of clicks and searches is still under this.
  if (Number(req.headers.get("content-length") ?? 0) > 16_384) return done()
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return done()
  }
  if (!body || typeof body !== "object" || !db) return done()

  try {
    if (body.t === "leave") {
      const leave = body as Partial<Leave>
      if (!isId(leave.id)) return done()
      // The page was left before its view was known to have arrived, so the view came along. Stored once either way.
      if (leave.view && leave.view.id === leave.id) await storeView(req, url, db, cf ?? {}, leave.view, headers)
      await storeLeave(db, leave.id, leave)
    } else {
      await storeView(req, url, db, cf ?? {}, body as Partial<PageView>, headers)
    }
  } catch (e) {
    console.error("page view not recorded:", e)
  }
  return done()
}

async function storeView(req: Request, url: URL, db: D1Database, cf: Cf, view: Partial<PageView>, headers: Headers) {
  const path = normalizePath(view.path)
  if (!path) return
  const ua = userAgentFromString(req.headers.get("user-agent") ?? undefined)

  const gpc = req.headers.get("sec-gpc") === "1"
  const existing = cookieValue(req, VISITOR_COOKIE)
  const visitorId = gpc ? null : isVisitorId(existing) ? existing : crypto.randomUUID()
  const newVisitor = visitorId !== null && visitorId !== existing

  const own = [new URL(SITE_URL).hostname, url.hostname]
  // A page already open when the site was updated still sends utm_source on its own, as a string.
  const utm: Record<string, unknown> = typeof view.utm === "string" ? { source: view.utm } : (view.utm ?? {})
  const arrived = view.nav === undefined || view.nav === "load"
  const source = sourceFrom(view.ref, utm.source, own) ?? (arrived && !view.ref ? inAppSource(ua.ua) : null)
  // An iPad says it is a Mac; no Mac has a touch screen.
  const ipad = ua.os.name === "Mac OS" && typeof view.touch === "number" && view.touch > 1

  const base: [string, unknown][] = [
    ["ts", Date.now()],
    ["path", path],
    ["locale", localeOfPath(path)],
    ["source", source],
    ["ip", clientIp(req.headers)],
    ["country", countryFrom(cf.country ?? req.headers.get("cf-ipcountry"))],
    ["region", cf.region?.slice(0, 80) ?? null],
    ["city", cf.city?.slice(0, 80) ?? null],
    ["asn", typeof cf.asn === "number" ? cf.asn : null],
    ["as_org", cf.asOrganization?.slice(0, 120) ?? null],
    ["user_agent", ua.ua ? ua.ua.slice(0, 500) : null],
    ["device", ipad ? "tablet" : deviceFrom(ua.device.type)],
    ["browser", shortName(ua.browser.name)],
    ["os", ipad ? "iPadOS" : shortName(ua.os.name)],
    ["visitor_id", visitorId],
    ["new_visitor", newVisitor ? 1 : 0],
  ]
  const more: [string, unknown][] = [
    ["nav", ["load", "reload", "back", "app"].includes(view.nav as string) ? view.nav : null],
    ["missing", view.missing ? 1 : null],
    ["referrer", referrerPage(view.ref, own)],
    ["medium", text(utm.medium, 60)?.toLowerCase() ?? null],
    ["campaign", text(utm.campaign, 100)],
    ["term", text(utm.term, 100)],
    ["content", text(utm.content, 100)],
    ["language", text(view.lang, 20)],
    ["timezone", text(view.tz, 50)],
    ["screen_w", whole(view.w, 20_000)],
    ["screen_h", whole(view.h, 20_000)],
    ["browser_v", ua.browser.version?.split(".")[0]?.slice(0, 10) || null],
    ["os_v", ipad ? null : ua.os.version?.slice(0, 20) || null],
  ]
  if (isId(view.id)) more.push(["id", view.id])

  const insert = (columns: [string, unknown][]) =>
    db
      .prepare(`insert or ignore into page_views (${columns.map(([c]) => c).join(", ")}) values (${columns.map(() => "?").join(", ")})`)
      .bind(...columns.map(([, v]) => v))
      .run()
  let stored
  try {
    stored = await insert([...base, ...more])
  } catch (e) {
    // The site was deployed before migration 0003: keep counting the way it did until then.
    if (!beforeMigration(e)) throw e
    stored = await insert(base)
  }

  if (gpc) {
    if (existing) headers.append("Set-Cookie", `${VISITOR_COOKIE}=; Path=/; Max-Age=0`)
  } else if (!newVisitor || stored.meta.changes !== 0) {
    // Refreshed on every view, so it lapses only after 400 days without a visit. A view that was already stored
    // sets no new id: the browser keeps the one that went with the row.
    const secure = url.protocol === "https:" ? "; Secure" : ""
    headers.append("Set-Cookie", `${VISITOR_COOKIE}=${visitorId}; Path=/; Max-Age=${VISITOR_COOKIE_MAX_AGE}; HttpOnly; SameSite=Lax${secure}`)
  }
}

const beforeMigration = (e: unknown) => /no such (column|table)|has no column/i.test(String(e))

async function storeLeave(db: D1Database, id: number, leave: Partial<Leave>) {
  const now = Date.now()
  const v = leave.vitals ?? {}
  const statements: D1PreparedStatement[] = [
    // Sent every time the page is put away, with running totals: the largest wins, and never more than has passed
    // since the page was opened.
    db
      .prepare(
        `update page_views set
           engaged_ms = max(coalesce(engaged_ms, 0), min(?1, ?2 - ts)),
           scroll = max(coalesce(scroll, 0), ?3),
           ad = coalesce(?4, ad),
           lcp = coalesce(?5, lcp), inp = coalesce(?6, inp), cls = coalesce(?7, cls),
           fcp = coalesce(?8, fcp), ttfb = coalesce(?9, ttfb)
         where id = ?10 and ts > ?2 - ${24 * HOUR}`,
      )
      .bind(
        whole(leave.ms, 6 * HOUR) ?? 0,
        now,
        whole(leave.scroll, 100) ?? 0,
        text(leave.ad, 30),
        whole(v.LCP, 600_000),
        whole(v.INP, 600_000),
        typeof v.CLS === "number" && v.CLS >= 0 ? Math.min(Math.round(v.CLS * 1000) / 1000, 100) : null,
        whole(v.FCP, 600_000),
        whole(v.TTFB, 600_000),
        id,
      ),
  ]
  for (const e of Array.isArray(leave.events) ? leave.events.slice(0, MAX_EVENTS) : []) {
    if (!Array.isArray(e) || !EVENT_NAMES.has(e[0])) continue
    statements.push(
      // Only for a view that exists, so a made-up message leaves nothing behind.
      db
        .prepare("insert into events (ts, view_id, name, value) select ?1, id, ?2, ?3 from page_views where id = ?4")
        .bind(now - (whole(e[2], HOUR) ?? 0), e[0], text(e[1], 200), id),
    )
  }
  try {
    await db.batch(statements)
  } catch (e) {
    if (!beforeMigration(e)) throw e
  }
}

/**
 * Counts one page sent by worker.ts, by who asked. Null when it is not a page someone or something opened now: a
 * prefetch, or the owner.
 */
export function loadStatement(req: Request, db: D1Database): D1PreparedStatement | null {
  if (/prefetch|prerender/.test(`${req.headers.get("sec-purpose")} ${req.headers.get("purpose")}`)) return null
  if (cookieValue(req, OWNER_COOKIE) !== undefined) return null
  return db
    .prepare("insert into page_loads (day, agent, loads) values (?, ?, 1) on conflict (day, agent) do update set loads = loads + 1")
    .bind(new Date().toISOString().slice(0, 10), botName(req.headers.get("user-agent")) ?? "browser")
}
