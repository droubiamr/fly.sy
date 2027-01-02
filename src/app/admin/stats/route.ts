import type { NextRequest } from "next/server"
import { currentAdmin } from "@/lib/admin-auth"
import { OWNER_COOKIE, VISITOR_COOKIE_MAX_AGE } from "@/lib/analytics"
import { db } from "@/lib/db"
import { readStats } from "@/lib/stats-query"

/** The rows behind the dashboard, a slice at a time. Admin only, like every page under /admin. */
export async function GET(req: NextRequest) {
  if (!(await currentAdmin())) return Response.json({ error: "signedOut" }, { status: 401 })
  const d = db()
  if (!d) return Response.json({ error: "notConfigured" }, { status: 503 })
  const q = req.nextUrl.searchParams
  const num = (k: string) => {
    const n = Number(q.get(k) ?? 0)
    return Number.isSafeInteger(n) && n >= 0 ? n : 0
  }
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    // Whoever opens the dashboard is not a visitor, signed in or not.
    "Set-Cookie": `${OWNER_COOKIE}=1; Path=/; Max-Age=${VISITOR_COOKIE_MAX_AGE}; HttpOnly; SameSite=Lax${req.nextUrl.protocol === "https:" ? "; Secure" : ""}`,
  })
  try {
    const body = await readStats(d, {
      table: q.get("table") === "events" ? "events" : q.get("table") === "loads" ? "loads" : "views",
      from: num("from"),
      to: num("to") || Number.MAX_SAFE_INTEGER,
      afterTs: num("ts"),
      afterId: num("id"),
    })
    return new Response(body, { headers })
  } catch (e) {
    return Response.json({ error: "database", message: e instanceof Error ? e.message : String(e) }, { status: 503 })
  }
}
