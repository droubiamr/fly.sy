import {
  DATA,
  DESTINATIONS,
  LINK_GROUPS,
  ORIGINS,
  PASSPORTS,
  airEntries,
  airlinePath,
  arrivalsBy,
  arrivalsVia,
  departuresVia,
  entryPath,
  landEntries,
  leavePath,
  linkUrl,
  routePath,
} from "./data"
import { DATA_FILES, dataFileUrl } from "./open-data"
import { SITE_URL, absoluteUrl } from "./site"
import type { Arrival, Departure, Entry, Route } from "./types"
import { getMessages } from "@/messages"

/*
 * /llms.txt and /llms-full.txt (llmstxt.org): the site described for AI
 * assistants in plain Markdown, written from data/ at build time so it can
 * never disagree with the pages. English, because that is what most assistants
 * reason in; every English page named here has an Arabic twin without /en.
 */

const en = (path: string) => absoluteUrl("en", path)
const m = getMessages("en")
const country = (code: string | undefined) => (code ? ORIGINS.find((o) => o.id === code)?.name.en ?? code : "")
const source = (id: string) => DATA.sources[id]?.name.en ?? id
const hours = (h: number) => `${h} h`
const status = (e: { status: Entry["status"] }) => m.status[e.status].toLowerCase()

function intro(): string[] {
  return [
    "# fly.sy",
    "",
    "> Your way to Syria, and from Syria to the world: every flight and land crossing into Syria and out of it, and the documents to enter, with the source, confidence level and date last checked on every line. Independent and unofficial: not part of any government body, airline or embassy. Its pages carry ads, marked as such, for Homs Reisen, a travel agency linked to the people behind the site; they change nothing about the routes listed.",
    "",
    `Facts last reviewed ${DATA.meta.updated}. Arabic is the main language, at ${SITE_URL}; English is at ${en("/")}. Every English page listed here has an Arabic version at the same path without /en.`,
    "",
    "How to read it:",
    "- Status: operating, conditional (operating with conditions), closed, or unknown.",
    "- Confidence, on every flight and route:",
    `  - verified: ${m.about.lv.verified}`,
    `  - reported: ${m.about.lv.reported}`,
    `  - unconfirmed: ${m.about.lv.unconfirmed}`,
    "- Times are door-to-door estimates in hours: the flight or drive to the entry point, plus fly.sy's own road estimate to the city.",
    "- Where there is no dependable source the site says so instead of guessing. Confirm with the airline or embassy before booking.",
    "- The way out of Syria has pages of its own (from a Syrian city to a country). They list only departures checked on their own: the airports' departure boards and official posts, never an arrival turned around.",
  ]
}

const entryLine = ([id, e]: [string, Entry]) =>
  `- [${e.name.en}](${en(entryPath(id))})${e.country ? `, from ${country(e.country)}` : ""}: ${status(e)}, checked ${e.seen}.${e.syriansOnly ? ` ${m.blockedWhy}` : ""}`

/** The short index: what the site is and where everything lives. */
export function llmsIndex(): string {
  const damascus = DESTINATIONS.find((d) => d.id === "damascus")!
  const others = DESTINATIONS.filter((d) => d.id !== damascus.id).map((d) => d.id)
  return [
    ...intro(),
    "",
    "## Plan a journey",
    "",
    "Each page lists every known route from one country to one Syrian city, those that simply run first and the fastest of them first, with what each passport needs.",
    "",
    ...ORIGINS.map((o) => `- [${o.name.en} to Damascus](${en(routePath(o.id, "damascus"))})`),
    "",
    `Other cities: replace "damascus" in any of these addresses with ${others.join(", ")}.`,
    "",
    "## Leave Syria",
    "",
    "The same pages the other way: every checked way out from one Syrian city to one country, in the same order.",
    "",
    ...ORIGINS.map((o) => `- [Damascus to ${o.name.en}](${en(leavePath("damascus", o.id))})`),
    "",
    `Other cities: replace "damascus" in any of these addresses with ${others.join(", ")}.`,
    "",
    "## Airports",
    "",
    ...airEntries().map(entryLine),
    "",
    "## Land crossings",
    "",
    ...landEntries().map(entryLine),
    "",
    "## Airlines",
    "",
    ...Object.entries(DATA.airlines).map(([code, a]) => {
      const hops = arrivalsBy(code)
      const where = hops.length ? hops.map((h) => `${h.city.en} to ${DATA.entries[h.entry].name.en} (${status(h)})`).join("; ") : "no known route"
      return `- [${a.name.en}](${en(airlinePath(code))}): ${where}`
    }),
    "",
    "## Papers, experiences and method",
    "",
    `- [${m.documents.title}](${en("/documents")}): by air and by land, for Syrian passports, visa on arrival and prior approval`,
    `- [${m.news.title}](${en("/news")}): dated changes to flights and crossings, each with its official source`,
    `- [${m.links.title}](${en("/links")}): the official websites and accounts of the Damascus, Aleppo and Deir ez-Zor airports, the civil aviation authority, Syrian airlines, the foreign ministry and border authorities, and visa-check tools, each checked by hand and dated`,
    `- [${m.reports.title}](${en("/reports")}): moderated reports from people who made the crossing`,
    `- [${m.about.title}](${en("/about")}): sources, confidence levels, how facts are checked, and common questions`,
    "",
    "## Data",
    "",
    `- [Everything on this site as plain text](${SITE_URL}/llms-full.txt)`,
    ...DATA_FILES.map((f) => `- [${f.id}.json](${dataFileUrl(f.id)}): ${f.name.en}`),
    "",
    "## Optional",
    "",
    `- Contact: ${DATA.meta.contact}`,
    "",
  ].join("\n")
}

/** Who runs a route: the airline, or for a row without one, a connection by air or the road. */
const carrier = (r: Route) => (r.airline ? DATA.airlines[r.airline]?.name.en ?? r.airline : r.mode === "air" ? "connecting flights" : "overland")
/** Where a row starts or ends, for a reader who sees it under one entry point: the country it belongs to. */
const end = (id: string) => ORIGINS.find((o) => o.id === id)?.name.en ?? (id === "eu" ? "Europe" : id)
const facts = (r: Route) => `about ${hours(r.hours)}; ${status(r)}; ${r.confidence} (${source(r.source)}, checked ${r.seen}).${r.note ? ` ${r.note.en}` : ""}`

/** "From Istanbul (Türkiye)", "To Beirut (Lebanon; for Europe)"; a connection names itself: "Connecting via Istanbul or the Gulf". */
const line = (word: "From" | "To", r: Route, endId: string) => {
  const place = r.airline || r.mode === "land" ? `${word} ${r.city.en}` : r.city.en.charAt(0).toUpperCase() + r.city.en.slice(1)
  const forEnd = r.country === endId ? "" : `; for ${end(endId)}`
  return `- ${place} (${country(r.country)}${forEnd}), ${carrier(r)}: ${facts(r)}`
}
const arrivalLine = (a: Arrival) => line("From", a, a.from)
const departureLine = (d: Departure) => line("To", d, d.to)

function entryBlock([id, e]: [string, Entry]): string[] {
  const via = arrivalsVia(id)
  const out = departuresVia(id)
  const roads = Object.entries(DATA.roads[id] ?? {}).sort((a, b) => a[1] - b[1])
  const cityName = (c: string) => DATA.cities.find((x) => x.id === c)?.name.en ?? c
  return [
    `### ${e.name.en}${e.kind === "air" ? ` (IATA ${id})` : e.country ? `, from ${country(e.country)}` : ""}: ${status(e)}`,
    "",
    `Checked ${e.seen} against ${source(e.source)}. Page: ${en(entryPath(id))}`,
    ...(e.note ? ["", e.note.en] : []),
    ...(e.syriansOnly ? ["", m.blockedWhy] : []),
    "",
    via.length ? (e.kind === "air" ? "Flights landing here:" : "Routes through here:") : m.entry.viaEmpty,
    ...via.map(arrivalLine),
    ...(out.length ? ["", e.kind === "air" ? "Flights leaving here (from the departures board):" : "Routes out of Syria through here:", ...out.map(departureLine)] : []),
    ...(roads.length ? ["", `Road times from here (fly.sy estimates): ${roads.map(([c, h]) => `${cityName(c)} ${hours(h)}`).join(", ")}.`] : []),
    "",
  ]
}

/** Every fact on the site, with its source and check date, in one file. */
export function llmsFull(): string {
  const needs = (["air", "land"] as const).flatMap((mode) => [
    `### ${m.documents[mode]}`,
    "",
    ...PASSPORTS.flatMap((p) => [
      `#### With ${p.name.en}`,
      "",
      ...DATA.needs[mode][p.id].map((n) => `- ${n.text.en} (source: ${source(n.source)})`),
      "",
    ]),
  ])
  return [
    ...intro(),
    "",
    "## Airports",
    "",
    ...airEntries().flatMap(entryBlock),
    "## Land crossings",
    "",
    ...landEntries().flatMap(entryBlock),
    "## Documents you need",
    "",
    m.documents.warn,
    "",
    ...needs,
    `### ${m.leave.title} (leaving Syria)`,
    "",
    ...DATA.needs.leave.map((n) => `- ${n.text.en} (source: ${source(n.source)})`),
    "",
    "## Official links",
    "",
    `${m.links.how} Page: ${en("/links")}`,
    "",
    ...LINK_GROUPS.flatMap((g) => {
      const cards = DATA.links.filter((r) => r.group === g)
      return cards.length
        ? [
            `### ${m.links.groups[g]}`,
            "",
            ...cards.flatMap((r) => [
              `- ${r.name.en} (checked ${r.seen}): ${r.use.en}`,
              ...r.links.map((l) => `  - ${l.label ? l.label.en : m.links.kinds[l.kind]}: ${linkUrl(l, "en")}`),
            ]),
            "",
          ]
        : []
    }),
    "## News",
    "",
    `${m.news.lede} Newest first; each date is the day the source published it. Page: ${en("/news")}`,
    "",
    ...DATA.news.map((n) => `- ${n.date}: ${n.title.en}. ${n.text.en} (${source(n.source)}${n.url ? `, ${n.url}` : ""}) ${en(`/news#${n.id}`)}`),
    "",
    "## Sources",
    "",
    ...Object.values(DATA.sources).map((s) => {
      const url = s.url ? ` ${s.url.startsWith("/") ? en(s.url) : s.url}` : ""
      return `- ${s.name.en} (${s.kind.en}): ${s.use.en}${url}`
    }),
    "",
    "## Countries covered as starting points",
    "",
    ORIGINS.map((o) => o.name.en).join(", ") + ".",
    "",
  ].join("\n")
}
