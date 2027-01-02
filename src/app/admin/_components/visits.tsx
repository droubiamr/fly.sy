"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { EVENT_LABEL, sourceName, type Filter, type Visit } from "@/lib/stats"
import { capital, countryName, duration, fmtClockSeconds, fmtWhen, languageName, num, pathName } from "./format"
import { Empty, Section } from "./panel"

const PAGE = 25

/** Every visit, newest first. Open one to follow it page by page. */
export function Visits({ visits, onFilter }: { visits: Visit[]; onFilter: (f: Filter) => void }) {
  const [shown, setShown] = useState(PAGE)
  return (
    <Section title="Visits" note="Newest first. Open one to follow it page by page.">
      {visits.length === 0 ? (
        <Empty />
      ) : (
        <ul className="flex flex-col">
          {visits.slice(0, shown).map((v) => (
            <VisitRow key={v.key} visit={v} onFilter={onFilter} />
          ))}
        </ul>
      )}
      {visits.length > shown && (
        <button type="button" onClick={() => setShown(shown + PAGE * 2)} className="mt-1 h-11 text-xs font-medium text-muted-foreground hover:text-foreground">
          Show more ({num(visits.length - shown)} left)
        </button>
      )}
    </Section>
  )
}

function VisitRow({ visit, onFilter }: { visit: Visit; onFilter: (f: Filter) => void }) {
  const [open, setOpen] = useState(false)
  const first = visit.views[0]
  const isNew = visit.views.some((v) => v.new_visitor)
  const place = [first.city, first.country && countryName(first.country)].filter(Boolean).join(", ") || "Unknown place"
  const from = visit.source === "Direct" ? "directly" : `from ${visit.source}`
  const length = `${visit.views.length} ${visit.views.length === 1 ? "page" : "pages"}, ${duration(visit.engaged)}`
  return (
    <li className="border-t first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-4 py-2.5 text-start text-sm"
      >
        {/* A phone gets two short lines, a wide screen one row of columns. */}
        <span className="min-w-0 flex-1 md:hidden">
          <span className="flex gap-3">
            <span className="min-w-0 truncate font-medium">{place}</span>
            {isNew && <New />}
            <span className="ms-auto shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">{fmtWhen(visit.start)}</span>
          </span>
          <span className="block truncate"><bdi>{pathName(first.path)}</bdi></span>
          <span className="block truncate text-xs text-muted-foreground">{`${from}, ${capital(first.device)}, ${length}`}</span>
        </span>
        <span className="hidden min-w-0 flex-1 grid-cols-[7.5rem_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.5fr)_7.5rem] gap-x-4 md:grid">
          <span className="text-muted-foreground tabular-nums">{fmtWhen(visit.start)}</span>
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <span className="truncate">{place}</span>
            {isNew && <New />}
          </span>
          <span className="truncate text-muted-foreground">
            {capital(first.device)}
            {first.browser ? `, ${first.browser}` : ""}
          </span>
          <span className="truncate">
            <bdi>{pathName(first.path)}</bdi> <span className="text-muted-foreground">{from}</span>
          </span>
          <span className="text-end text-muted-foreground tabular-nums">{length}</span>
        </span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <Journey visit={visit} onFilter={onFilter} />}
    </li>
  )
}

const New = () => <span className="shrink-0 rounded-md border-[1.5px] border-status-open px-1.5 text-[10px] leading-4 font-bold text-status-open">New</span>

function Journey({ visit, onFilter }: { visit: Visit; onFilter: (f: Filter) => void }) {
  const v = visit.views[0]
  const facts: [string, string | null][] = [
    ["Came from", [visit.source, visit.channel !== visit.source && visit.channel, v.referrer].filter(Boolean).join(", ")],
    ["Campaign", [v.campaign, v.medium, v.term, v.content].filter(Boolean).join(", ") || null],
    ["Region", v.region],
    ["Network", v.as_org],
    ["System", [v.os, v.os_v].filter(Boolean).join(" ") + (v.browser ? `, ${v.browser} ${v.browser_v ?? ""}` : "")],
    ["Screen", v.screen_w ? `${v.screen_w} × ${v.screen_h}` : null],
    ["Browser language", v.language && `${languageName(v.language)} (${v.language})`],
    ["Time zone", v.timezone],
    ["User agent", v.user_agent],
  ]
  return (
    <div className="mb-3 grid gap-5 rounded-lg bg-muted/60 p-4 text-sm lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <ol className="flex flex-col gap-3">
        {visit.views.map((p) => (
          <li key={p.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3">
            <span className="text-xs leading-5 text-muted-foreground tabular-nums">{fmtClockSeconds(p.ts)}</span>
            <div className="min-w-0">
              <p className="truncate font-medium" title={pathName(p.path)}><bdi>{pathName(p.path)}</bdi></p>
              <p className="text-xs text-muted-foreground">
                {[
                  p.engaged_ms !== null ? `read for ${duration(p.engaged_ms)}` : "reading time not known",
                  p.scroll !== null && `saw ${p.scroll}% of the page`,
                  p.nav === "reload" && "reloaded",
                  p.nav === "back" && "came back to it",
                  p.missing && "page not found",
                  p !== v && p.source && `came in again from ${sourceName(p.source)}`,
                ].filter(Boolean).join(", ")}
              </p>
              {visit.events.filter((e) => e.view_id === p.id).map((e) => (
                <p key={e.id} className="mt-1 truncate text-xs" title={e.value ?? ""}>
                  {EVENT_LABEL[e.name] ?? e.name}{e.value ? <>: <bdi className="font-medium">{pathName(e.value)}</bdi></> : null}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <div className="min-w-0">
        <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
          {facts.map(([k, val]) => val && (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="break-words">{val}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex flex-wrap gap-2">
          {visit.visitor && (
            <button type="button" onClick={() => onFilter({ dim: "visitor", value: visit.visitor! })} className="h-11 rounded-lg border bg-card px-3 text-xs font-medium hover:bg-secondary">
              Only this visitor
            </button>
          )}
          {v.ip && (
            <button type="button" onClick={() => onFilter({ dim: "ip", value: v.ip! })} className="h-11 rounded-lg border bg-card px-3 text-xs font-medium hover:bg-secondary">
              Only {v.ip}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
