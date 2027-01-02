import Link from "next/link"
import { DATA, DESTINATIONS, ORIGINS, REGIONS, cityById, leavePath, originSlug, routePath } from "@/lib/data"
import { fmt, getI18n } from "@/lib/i18n"
import { formatDate, formatHoursText } from "@/lib/format"
import { airportReach, answerFor, countryReach, groupWays, plan, planOut, type Journey, type Reach, type Way } from "@/lib/plan"
import { localePath } from "@/lib/site"
import type { Direction, Locale, Mode, OriginDef, Passport } from "@/lib/types"
import { PassportProvider } from "@/components/passport-state"
import { AnswerLine, OnlyFor, PassportPlates } from "@/components/passport-ui"
import { HomsReisen } from "@/components/homs-reisen"
import { Planner } from "@/components/planner"
import { Provenance } from "@/components/provenance"
import { WaySigns, type Lead } from "@/components/way-signs"
import { WorldMap } from "@/components/world-map"
import { Button } from "@/components/ui/button"

/** A route page: a country and a Syrian city, and which way between them. */
export type PlanProps = { locale: Locale; country: OriginDef; city: string; dir: Direction }

const ALL: Passport[] = ["sy", "voa", "res"]

/** Every way between the country and the city: into Syria from arrivals, out of it from departures. */
export function journeysFor(country: OriginDef, city: string, passport: Passport, dir: Direction = "in") {
  const { entries, roads } = DATA
  return dir === "in"
    ? plan({ arrivals: DATA.arrivals, entries, roads, from: country, dest: city, passport })
    : planOut({ departures: DATA.departures, entries, roads, origin: city, to: country, passport })
}

/**
 * The sentence a route page opens with, for one passport. It is what a search
 * snippet or an AI assistant quotes, so it names the route, the time and the
 * check date in full words rather than leaning on the signs below it.
 */
export function answerText(locale: Locale, country: OriginDef, city: string, journeys: Journey[], dir: Direction = "in") {
  const { m } = getI18n(locale)
  const r = dir === "in" ? m.route : m.routeOut
  const { best, running, total } = answerFor(journeys)
  const vars = { origin: country.name[locale], country: country.name[locale], city: cityById(city)!.name[locale], running, total }
  if (!best || best.totalHours == null) return fmt(r.answerNone, vars)
  return fmt(r.answer, {
    ...vars,
    how: fmt(r.how[best.mode], { entry: best.entryData.name[locale] }),
    hours: formatHoursText(best.totalHours, locale),
    date: formatDate(best.seen, locale),
  })
}

/**
 * The route page, as road signs. The map opens it; the question is a sign; each
 * way is a sign of its own, fastest first, with a plane, a car or both. Into
 * Syria it is rendered once, for a Syrian passport, and what differs by passport
 * (the answer sentence, a Syrians-only crossing, the papers) rides along and is
 * switched on the phone from ?p=, so the passport costs no request and no extra
 * page. Out of Syria there is no passport choice: who may use a crossing is on
 * its sign, and the papers are what to check before leaving.
 */
export function PlanView({ locale, country, city: dest, dir, heading }: PlanProps & { heading: React.ReactNode }) {
  const { m } = getI18n(locale)
  const out = dir === "out"
  const journeys = Object.fromEntries(ALL.map((p) => [p, journeysFor(country, dest, out ? "sy" : p, dir)])) as Record<Passport, Journey[]>
  const reach = Object.fromEntries(
    ALL.map((p) => [p, airportReach({ arrivals: DATA.arrivals, entries: DATA.entries, from: country, passport: p })]),
  ) as Record<Passport, Record<string, Reach>>
  const answers = Object.fromEntries(ALL.map((p) => [p, answerText(locale, country, dest, journeys[p], dir)])) as Record<Passport, string>
  const ways = groupWays(journeys.sy, dest)
  // For each passport, the way the answer names leads: its sign is the open one marked Fastest, and the papers are
  // that way's. When nothing runs for a passport, the first way open to it is shown open, without the plate.
  const leads = Object.fromEntries(
    ALL.map((p) => {
      const own = groupWays(journeys[p], dest)
      const fastest = own.find((w) => !w.blocked && w.best)
      return [p, { fastest, main: fastest ?? own.find((w) => !w.blocked) }]
    }),
  ) as Record<Passport, { fastest?: Way; main?: Way }>
  const lead = Object.fromEntries(ALL.map((p) => [p, { main: leads[p].main?.entry ?? null, fastest: leads[p].fastest?.entry ?? null }])) as Record<Passport, Lead>
  const needsMode = Object.fromEntries(ALL.map((p) => [p, leads[p].fastest?.mode ?? "air"])) as Record<Passport, Mode>
  const liveEntries = journeys.sy.filter((j) => !j.blocked && j.status !== "closed").map((j) => j.entry)
  const city = cityById(dest)!
  const href = (p: string) => localePath(locale, p)
  const linkClass = "text-primary underline-offset-4 hover:underline"

  return (
    <PassportProvider>
      {/* The band: the map edge to edge on a phone; beside the question on a wide screen.
          Its background is the map's own sea, so the map has no frame. */}
      <section aria-label={m.routes} className="border-b bg-muted dark:bg-background">
        <div className="mx-auto grid max-w-6xl lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-10 lg:px-6 lg:py-6">
          <div className="lg:order-2">
            <WorldMap origin={country} dest={dest} liveEntries={liveEntries} locale={locale} framed={false} out={out} gate={!out} />
          </div>
          <div className="flex flex-col gap-3 px-5 py-4 lg:order-1 lg:px-0">
            <Planner
              dir={dir}
              country={country.id}
              city={dest}
              reach={reach}
              leaveReach={countryReach(DATA.departures, ORIGINS)}
              origins={ORIGINS.map((o) => ({ id: o.id, name: o.name, region: o.region, slug: originSlug(o.id) }))}
              destinations={DESTINATIONS.map((d) => ({ id: d.id, entry: d.entry, name: d.name, city: cityById(d.id)!.name }))}
              regions={REGIONS}
            />
            {!out && <PassportPlates />}
          </div>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 pt-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-10 lg:px-6">
        <div className="flex min-w-0 flex-col gap-4">
          {heading}
          <AnswerLine answers={answers} />
          <WaySigns ways={ways} lead={lead} dest={dest} locale={locale} out={out} />
          <p className="text-xs text-muted-foreground">{m.estimates}</p>
          {/* The taxi runs from Beirut airport to Damascus: shown when that road leads the answer, a ticket otherwise. */}
          <HomsReisen offer={!out && dest === "damascus" && lead.sy.main === "JDE" ? "taxi" : "flights"} locale={locale} />
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          {out ? (
            <>
              <section aria-labelledby="need-h" className="overflow-hidden rounded-[10px] border bg-card">
                <h2 id="need-h" className="bg-secondary px-4 py-2.5 text-[15px] font-bold text-secondary-foreground">
                  {m.leave.title}
                </h2>
                <ul className="flex flex-col px-4 pt-1 pb-2">
                  {DATA.needs.leave.map((n, i) => (
                    <li key={i} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-3 border-b py-3 text-[14px] leading-relaxed last:border-0">
                      <span className="mt-1 size-4 rounded-[4px] border-[1.5px] border-input" aria-hidden="true" />
                      <span>
                        {n.text[locale]}
                        <Provenance source={n.source} locale={locale} m={m} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              <Button asChild className="h-12 w-full text-[15px]">
                <Link href={href("/links#visas")}>{m.leave.visas}</Link>
              </Button>
            </>
          ) : (
            <>
              <section aria-labelledby="need-h" className="overflow-hidden rounded-[10px] border bg-card">
                <h2 id="need-h" className="bg-secondary px-4 py-2.5 text-[15px] font-bold text-secondary-foreground">
                  {m.need}
                </h2>
                {ALL.map((p) => (
                  <OnlyFor key={p} passport={p}>
                    <p className="px-4 pt-3 text-xs font-semibold text-muted-foreground">
                      {m.reports.form.passports[p]} · {m.mode[needsMode[p]]}
                    </p>
                    <ul className="flex flex-col px-4 pb-2">
                      {DATA.needs[needsMode[p]][p].map((n, i) => (
                        <li key={i} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-3 border-b py-3 text-[14px] leading-relaxed last:border-0">
                          <span className="mt-1 size-4 rounded-[4px] border-[1.5px] border-input" aria-hidden="true" />
                          <span>
                            {n.text[locale]}
                            <Provenance source={n.source} locale={locale} m={m} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </OnlyFor>
                ))}
              </section>
              <Button asChild className="h-12 w-full text-[15px]">
                <Link href={href("/documents")}>{m.footer.documents}</Link>
              </Button>
            </>
          )}

          <nav aria-labelledby="od-h" className="flex flex-col gap-2">
            <h2 id="od-h" className="text-[15px] font-bold">
              {out ? fmt(m.routeOut.otherDest, { city: city.name[locale] }) : fmt(m.route.otherDest, { origin: country.name[locale] })}
            </h2>
            {out ? (
              <ul className="grid grid-cols-3 gap-x-4 gap-y-1.5 text-[14px] sm:grid-cols-4">
                {ORIGINS.filter((o) => o.id !== country.id).map((o) => (
                  <li key={o.id} className="min-w-0 truncate">
                    <Link href={href(leavePath(dest, o.id))} className={linkClass}>
                      {o.name[locale]}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px]">
                {DESTINATIONS.filter((d) => d.id !== dest).map((d) => (
                  <li key={d.id}>
                    <Link href={href(routePath(country.id, d.id))} className={linkClass}>
                      {d.name[locale]}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </nav>
          <nav aria-labelledby="oo-h" className="flex flex-col gap-2">
            <h2 id="oo-h" className="text-[15px] font-bold">
              {out ? fmt(m.routeOut.otherOrigin, { country: country.name[locale] }) : fmt(m.route.otherOrigin, { city: city.name[locale] })}
            </h2>
            {out ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px]">
                {DESTINATIONS.filter((d) => d.id !== dest).map((d) => (
                  <li key={d.id}>
                    <Link href={href(leavePath(d.id, country.id))} className={linkClass}>
                      {cityById(d.id)!.name[locale]}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="grid grid-cols-3 gap-x-4 gap-y-1.5 text-[14px] sm:grid-cols-4">
                {ORIGINS.filter((o) => o.id !== country.id).map((o) => (
                  <li key={o.id} className="min-w-0 truncate">
                    <Link href={href(routePath(o.id, dest))} className={linkClass}>
                      {o.name[locale]}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </nav>
        </aside>
      </div>
    </PassportProvider>
  )
}
