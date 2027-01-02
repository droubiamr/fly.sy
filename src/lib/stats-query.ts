import type { D1Database } from "./db"
import { EVENT_COLUMNS, VIEW_COLUMNS } from "./stats-columns"

/**
 * Reads the dashboard's rows. D1 bills every row a query touches, each GROUP BY again, and on the free plan stops
 * answering once 5 million are used up in a day. So the database does one plain walk along the time index and
 * packs the rows itself; all counting happens in the owner's browser (stats.ts), which also keeps the Worker
 * inside its CPU limit. One read per row, however many figures the page shows.
 */
export const PAGE_SIZE = 4000

export type StatsQuery = { table: "views" | "events" | "loads"; from: number; to: number; afterTs: number; afterId: number }

// A user agent is long and the same for a whole visit, so only page loads carry it.
const expr = (c: string) => (c === "user_agent" ? "case when nav is null or nav <> 'app' then user_agent end" : c)

/** A JSON body: { rows: [[…], …], more: boolean }. Rows are arrays in the order of stats-columns.ts. */
export async function readStats(d: D1Database, { table, from, to, afterTs, afterId }: StatsQuery): Promise<string> {
  if (table === "loads") {
    const day = (ms: number) => new Date(Math.min(ms, 8.64e15)).toISOString().slice(0, 10)
    const r = await d
      .prepare("select day, agent, loads from page_loads where day >= ? and day <= ? order by day")
      .bind(day(from), to > 8e15 ? "9999-12-31" : day(to))
      .all<{ day: string; agent: string; loads: number }>()
    return JSON.stringify({ rows: r.results.map((x) => [x.day, x.agent, x.loads]), more: false })
  }
  const columns = table === "views" ? VIEW_COLUMNS : EVENT_COLUMNS
  const name = table === "views" ? "page_views" : "events"
  const r = await d
    .prepare(
      `select count(*) as n, json_group_array(json(j)) as rows from (
         select json_array(${columns.map(expr).join(", ")}) as j from ${name}
         where ts >= ?1 and ts < ?2 and (ts > ?3 or id > ?4)
         order by ts, id limit ${PAGE_SIZE})`,
    )
    .bind(Math.max(from, afterTs), to, afterTs, afterId)
    .first<{ n: number; rows: string }>()
  return `{"rows":${r?.rows ?? "[]"},"more":${r?.n === PAGE_SIZE}}`
}
