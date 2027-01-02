"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toEvent, toLoad, toView, type Load, type SiteEvent, type View } from "@/lib/stats"

export type Stats = { views: View[]; events: SiteEvent[]; loads: Load[]; from: number; at: number }
export type Problem = { reason: "notConfigured" | "error" | "signedOut" | "tooMany"; message?: string }

const REFRESH = 60 * 1000
// Reading time, clicks and speed arrive after the view itself, so the last stretch is read again each time.
const LOOK_BACK = 35 * 60 * 1000
/** More rows than this would strain the browser; the page says so instead of quietly leaving some out. */
export const MAX_ROWS = 400_000

class StatsError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.reason)
  }
}

/** Every row of one table in a period, a page at a time. Rows start with their id and time, except daily loads. */
async function readAll(table: "views" | "events" | "loads", from: number, to: number, onRows?: (n: number) => void): Promise<unknown[][]> {
  const rows: unknown[][] = []
  let ts = 0
  let id = 0
  for (;;) {
    const q = new URLSearchParams({ table, from: `${from}`, ts: `${ts}`, id: `${id}` })
    if (to !== Infinity) q.set("to", `${to}`)
    const res = await fetch(`/admin/stats?${q}`, { redirect: "manual" })
    // Cloudflare Access answers with a redirect to its own login once its session has ended.
    if (res.type === "opaqueredirect" || res.status === 401) throw new StatsError({ reason: "signedOut" })
    const body = (await res.json().catch(() => null)) as { rows?: unknown[][]; more?: boolean; error?: string; message?: string } | null
    if (!res.ok || !body?.rows) {
      throw new StatsError({ reason: body?.error === "notConfigured" ? "notConfigured" : "error", message: body?.message ?? `The server answered ${res.status}.` })
    }
    rows.push(...body.rows)
    onRows?.(body.rows.length)
    if (!body.more) return rows
    if (rows.length >= MAX_ROWS) throw new StatsError({ reason: "tooMany" })
    const last = body.rows[body.rows.length - 1]
    id = last[0] as number
    ts = last[1] as number
  }
}

const merge = <T extends { id: number }>(old: readonly T[], fresh: readonly T[]): T[] => {
  const byId = new Map(old.map((x) => [x.id, x]))
  for (const x of fresh) byId.set(x.id, x)
  return [...byId.values()]
}

const mergeLoads = (old: readonly Load[], fresh: readonly Load[]): Load[] => [
  ...new Map([...old, ...fresh].map((l) => [`${l.day} ${l.agent}`, l])).values(),
]

/**
 * The rows from `from` until now, kept in the browser: a longer period only fetches what is missing, a filter
 * fetches nothing, and the newest rows are read again every minute while the page is on screen.
 */
export function useStats(from: number) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [loaded, setLoaded] = useState<number | null>(0)
  const held = useRef<Stats | null>(null)
  const busy = useRef<Promise<void>>(Promise.resolve())

  // One read at a time, each starting from what the one before it left.
  const run = useCallback((wanted: number) => {
    busy.current = busy.current.then(async () => {
      const old = held.current
      const older = !old || wanted < old.from
      const at = Date.now()
      try {
        if (older) setLoaded(0)
        let count = 0
        const progress = (n: number) => setLoaded((count += n))
        const until = old ? old.from : Infinity
        const [views, events, loads, newViews, newEvents, newLoads] = await Promise.all([
          older ? readAll("views", wanted, until, progress) : [],
          older ? readAll("events", wanted, until) : [],
          older ? readAll("loads", wanted, until) : [],
          old ? readAll("views", Math.max(old.from, old.at - LOOK_BACK), Infinity) : [],
          old ? readAll("events", Math.max(old.from, old.at - LOOK_BACK), Infinity) : [],
          old ? readAll("loads", at - LOOK_BACK, Infinity) : [],
        ])
        held.current = {
          views: merge(old?.views ?? [], [...views, ...newViews].map(toView)),
          events: merge(old?.events ?? [], [...events, ...newEvents].map(toEvent)),
          loads: mergeLoads(old?.loads ?? [], [...loads, ...newLoads].map(toLoad)),
          from: Math.min(wanted, old?.from ?? wanted),
          at,
        }
        setStats(held.current)
        setProblem(null)
      } catch (e) {
        setProblem(e instanceof StatsError ? e.problem : { reason: "error", message: "No connection to the server. Trying again every minute." })
      }
      setLoaded(null)
    })
  }, [])

  useEffect(() => {
    run(from)
    const t = setInterval(() => document.visibilityState === "visible" && run(from), REFRESH)
    const onShow = () => {
      if (document.visibilityState === "visible" && Date.now() - (held.current?.at ?? 0) > REFRESH) run(from)
    }
    document.addEventListener("visibilitychange", onShow)
    return () => {
      clearInterval(t)
      document.removeEventListener("visibilitychange", onShow)
    }
  }, [from, run])

  return { stats, problem, loaded }
}
