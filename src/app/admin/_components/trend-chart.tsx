"use client"

import { useId, useState } from "react"
import { niceScale } from "@/lib/analytics"
import type { Bucket, Metric, Point } from "@/lib/stats"
import { fmtClock, fmtDay, fmtDayLong, fmtMonth, num } from "./format"

const PLOT_H = 224
const NOUN: Record<Metric, string> = { visitors: "visitors", visits: "visits", views: "page views" }

/**
 * One figure over time: this period as a green line, the one before it in grey behind it. The pointer, or the arrow
 * keys, pick a moment and read out both; the table underneath has every number.
 */
export function TrendChart({ points, previous, bucket, metric, now }: { points: Point[]; previous: Point[]; bucket: Bucket; metric: Metric; now: number }) {
  const [active, setActive] = useState<number | null>(null)
  const tableId = useId()
  const n = points.length
  // Buckets that have not begun have no value yet, which is not the same as zero.
  const begun = points.filter((p) => p.t <= now).length
  const values = points.slice(0, begun).map((p) => p[metric])
  const before = previous.slice(0, n).map((p) => p[metric])
  const { top, step } = niceScale(Math.max(0, ...values, ...before))
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)

  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50)
  const y = (v: number) => 100 - (v / top) * 100
  const line = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(3)} ${y(v).toFixed(3)}`).join("")

  // The last bucket is still filling up; drawn solid, every morning would look like a crash.
  const partial = begun > 1 && now < (points[begun]?.t ?? Infinity) && now - points[begun - 1].t < points[1].t - points[0].t
  const solid = partial ? begun - 1 : begun

  const short = (t: number) => (bucket === "hour" ? fmtClock(t) : bucket === "month" ? fmtMonth(t) : fmtDay(t))
  const long = (t: number) =>
    bucket === "hour" ? `${fmtDayLong(t)}, ${fmtClock(t)}` : bucket === "month" ? fmtMonth(t) : bucket === "week" ? `Week from ${fmtDayLong(t)}` : fmtDayLong(t)
  // About six dates along the bottom.
  const every = Math.max(1, Math.ceil(n / 6))

  const cur = active !== null && active < n ? points[active] : null
  const curPrev = active !== null ? previous[active] : undefined

  function onKey(e: React.KeyboardEvent) {
    const i = active ?? begun - 1
    const next =
      e.key === "ArrowLeft" ? Math.max(0, i - 1)
      : e.key === "ArrowRight" ? Math.min(begun - 1, i + 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? begun - 1
      : null
    if (next === null) return
    e.preventDefault()
    setActive(next)
  }

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex">
        <div className="relative w-11 shrink-0 tabular-nums" style={{ height: PLOT_H }} aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute end-2.5 -translate-y-1/2 text-[11px] text-muted-foreground" style={{ top: `${y(t)}%` }}>
              {num(t)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1 pe-3">
          <div
            role="group"
            aria-label={`Chart of ${NOUN[metric]}. Use the arrow keys to read each point.`}
            aria-describedby={tableId}
            tabIndex={0}
            onKeyDown={onKey}
            onFocus={() => setActive((a) => a ?? begun - 1)}
            onBlur={() => setActive(null)}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              setActive(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / box.width) * (n - 1)))))
            }}
            onPointerLeave={() => setActive(null)}
            className="relative touch-pan-y rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            style={{ height: PLOT_H }}
          >
            {ticks.map((t) => (
              <div key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-border" style={{ top: `${y(t)}%` }} />
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
              {before.length > 1 && (
                <path d={line(before)} fill="none" className="stroke-muted-foreground/45" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              )}
              {values.length > 1 && (
                <>
                  <path d={`${line(values)}L${x(begun - 1)} 100L${x(0)} 100Z`} className="fill-primary/10" />
                  <path d={line(values.slice(0, solid))} fill="none" className="stroke-primary" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                  {partial && (
                    <path
                      d={`M${x(begun - 2)} ${y(values[begun - 2])}L${x(begun - 1)} ${y(values[begun - 1])}`}
                      fill="none"
                      className="stroke-primary"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </>
              )}
            </svg>
            {begun > 0 && active === null && <Dot x={x(begun - 1)} y={y(values[begun - 1])} />}
            {cur && active !== null && (
              <>
                <div aria-hidden="true" className="absolute inset-y-0 w-px bg-foreground/30" style={{ left: `${x(active)}%` }} />
                {active < begun && <Dot x={x(active)} y={y(values[active])} />}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 z-10 rounded-lg border bg-popover px-3 py-2 whitespace-nowrap text-popover-foreground"
                  style={{ left: `${x(active)}%`, transform: x(active) > 50 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}
                >
                  {active < begun && (
                    <p className="flex items-center gap-2 text-[15px] font-semibold">
                      <span className="h-0.5 w-3 rounded-full bg-primary" />
                      {num(cur[metric])}
                      <span className="text-xs font-normal text-muted-foreground">
                        {long(cur.t)}
                        {partial && active === begun - 1 ? ", so far" : ""}
                      </span>
                    </p>
                  )}
                  {curPrev && (
                    <p className="flex items-center gap-2 text-sm">
                      <span className="h-0.5 w-3 rounded-full bg-muted-foreground/45" />
                      {num(curPrev[metric])}
                      <span className="text-xs text-muted-foreground">{long(curPrev.t)}</span>
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="relative mt-2 h-4" aria-hidden="true">
            {points.map((p, i) =>
              i % every === 0 ? (
                <span
                  key={p.t}
                  className="absolute text-[11px] whitespace-nowrap text-muted-foreground tabular-nums"
                  style={{ left: `${x(i)}%`, transform: `translateX(${i === 0 ? 0 : x(i) > 94 ? -100 : -50}%)` }}
                >
                  {short(p.t)}
                </span>
              ) : null,
            )}
          </div>
          <p className="sr-only" aria-live="polite">
            {cur && active !== null && active < begun ? `${long(cur.t)}: ${num(cur[metric])} ${NOUN[metric]}` : ""}
          </p>
        </div>
      </div>

      <details className="text-sm">
        <summary className="inline-flex h-11 cursor-pointer items-center text-xs text-muted-foreground hover:text-foreground">Show as table</summary>
        <div className="max-h-72 overflow-auto rounded-lg border">
          <table id={tableId} className="w-full tabular-nums">
            <caption className="sr-only">Visitors, visits and page views over time</caption>
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-medium capitalize">{bucket}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">Visitors</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">Visits</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">Page views</th>
              </tr>
            </thead>
            <tbody>
              {points.slice(0, begun).reverse().map((p) => (
                <tr key={p.t} className="border-t">
                  <td className="px-3 py-1.5">{long(p.t)}</td>
                  <td className="px-3 py-1.5 text-end">{num(p.visitors)}</td>
                  <td className="px-3 py-1.5 text-end">{num(p.visits)}</td>
                  <td className="px-3 py-1.5 text-end">{num(p.views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

const Dot = ({ x, y }: { x: number; y: number }) => (
  <span
    aria-hidden="true"
    className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card"
    style={{ left: `${x}%`, top: `${y}%` }}
  />
)
