import { LIVE_SESSION } from "./admin-auth"
import { db } from "./db"

export type AdminReport = {
  id: string
  created_at: number
  entry: string
  travelled_on: string
  wait_minutes: number | null
  passport: "sy" | "voa" | "res"
  note: string
  contact: string | null
  status: "pending" | "published" | "rejected"
  published_at: number | null
}
export type ReportStatus = AdminReport["status"]

export type ReportQueue =
  | { ok: false; reason: "notConfigured" | "error"; message?: string }
  | { ok: true; reports: AdminReport[]; counts: Record<ReportStatus, number> }

export async function getReports(status: ReportStatus): Promise<ReportQueue> {
  const d = db()
  if (!d) return { ok: false, reason: "notConfigured" }
  try {
    const [list, counts] = await d.batch([
      d
        .prepare(
          "select id, created_at, entry, travelled_on, wait_minutes, passport, note, contact, status, published_at from reports where status = ? order by created_at desc limit 100",
        )
        .bind(status),
      d.prepare("select status, count(*) as n from reports group by status"),
    ])
    const c: Record<ReportStatus, number> = { pending: 0, published: 0, rejected: 0 }
    for (const r of counts.results as { status: ReportStatus; n: number }[]) c[r.status] = r.n
    return { ok: true, reports: list.results as AdminReport[], counts: c }
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message : String(e) }
  }
}

/** The number on the header badge. Zero when there is no database. */
export async function pendingCount(): Promise<number> {
  const d = db()
  if (!d) return 0
  try {
    const r = await d.prepare("select count(*) as n from reports where status = 'pending'").first<{ n: number }>()
    return r?.n ?? 0
  } catch {
    return 0
  }
}

export type AdminSessionRow = {
  id_hash: string
  created_at: number
  last_seen: number
  expires_at: number
  ip: string | null
  country: string | null
  user_agent: string | null
  access_email: string | null
}
export type LoginAttempt = { ts: number; ip: string | null; country: string | null; user_agent: string | null; ok: number; reason: string | null }

/** Live admin sessions (inside their timeouts) and the latest sign-in attempts, for /admin/security. */
export async function getSecurity(): Promise<{ sessions: AdminSessionRow[]; attempts: LoginAttempt[] }> {
  const d = db()
  if (!d) return { sessions: [], attempts: [] }
  const now = Date.now()
  const [sessions, attempts] = await d.batch([
    d
      .prepare(
        `select id_hash, created_at, last_seen, expires_at, ip, country, user_agent, access_email from admin_sessions where ${LIVE_SESSION} order by last_seen desc`,
      )
      .bind(now),
    d.prepare("select ts, ip, country, user_agent, ok, reason from login_attempts order by ts desc limit 50"),
  ])
  return { sessions: sessions.results as AdminSessionRow[], attempts: attempts.results as LoginAttempt[] }
}
