/**
 * The browser side of the site's own analytics, used by <VisitTracker>. First-party, no script from anywhere else.
 *
 * Two messages per page go to /api/track: the view, when the page is first on screen, and a "leave" each time the
 * page is put away (left, closed, or the phone locked), with running totals and whatever was clicked. Nothing here
 * ever throws into the page.
 *
 * To track something new: call trackEvent, and add the name to EVENT_NAMES in track.ts and EVENT_LABEL in stats.ts.
 */
export type Nav = "load" | "reload" | "back" | "app"
export type PageView = {
  id: number
  path: string
  nav: Nav
  ref: string
  utm: Record<string, string>
  missing: boolean
  lang: string
  tz: string
  w: number
  h: number
  touch: number
}
export type EventName = "ad_click" | "contact" | "error" | "link" | "passport" | "report_sent" | "search" | "search_none" | "whatsapp"
export type Leave = {
  t: "leave"
  id: number
  /** Milliseconds on screen and in use. */
  ms: number
  /** Deepest point reached, percent of the page. */
  scroll: number
  ad: string | null
  vitals: Partial<Record<"LCP" | "INP" | "CLS" | "FCP" | "TTFB", number>>
  /** Name, value, and how many milliseconds ago it happened. */
  events: [EventName, string, number][]
  /** The view itself, while it is not known to have arrived. */
  view?: PageView
}

type Current = {
  view: PageView
  arrived: boolean
  since: number
  ms: number
  /** When the page was last known to be in use, or null while it is off screen. */
  mark: number | null
  scroll: number
  ad: string | null
  vitals: Leave["vitals"]
  events: [EventName, string, number][]
  lastSent: string
}

// Reading without touching the screen counts for this long; after that the page is open but nobody is there.
const IDLE = 2 * 60 * 1000
const EVENT_DELAY = 3000
const MAX_ERRORS = 3

let current: Current | null = null
/** The view this document was loaded for. Speed belongs to it, and its last figures come after later views. */
let landing: Current | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let errors = 0
// Views go one after another: the first one's answer sets the visitor cookie the second one needs.
let queue: Promise<unknown> = Promise.resolve()

function post(body: unknown): Promise<Response> {
  return fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  })
}

export function startView(path: string, nav: Nav, missing: boolean) {
  // A 404 reached by a link can show its own tracker beside the layout's.
  if (nav !== "back" && current?.view.path === path && performance.now() - current.since < 500) return
  const first = nav === "load"
  const q = new URLSearchParams(first ? location.search : "")
  const utm: Record<string, string> = {}
  for (const k of ["source", "medium", "campaign", "term", "content"]) {
    const v = q.get(`utm_${k}`)
    if (v) utm[k] = v.slice(0, 100)
  }
  const view: PageView = {
    // 52 random bits with the top one set: no two views meet, and it stays an exact number in JavaScript.
    id: 2 ** 51 + Math.floor(Math.random() * 2 ** 51),
    path,
    nav,
    ref: first ? document.referrer : "",
    utm,
    missing,
    lang: navigator.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    w: screen.width,
    h: screen.height,
    touch: navigator.maxTouchPoints,
  }
  const c: Current = { view, arrived: false, since: performance.now(), ms: 0, mark: performance.now(), scroll: 0, ad: null, vitals: {}, events: [], lastSent: "" }
  current = c
  if (nav !== "app") landing = c
  noteScroll()
  queue = queue
    .then(() => post(view))
    .then((r) => {
      c.arrived = r.ok
    })
    .catch(() => {})
}

/** The reader did something, or the page came back on screen. */
export function noteActivity() {
  if (!current || document.visibilityState !== "visible") return
  const now = performance.now()
  if (current.mark !== null) current.ms += Math.min(now - current.mark, IDLE)
  current.mark = now
}

export function noteScroll() {
  if (!current) return
  const h = document.documentElement.scrollHeight
  if (h > 0) current.scroll = Math.max(current.scroll, Math.min(100, Math.round(((scrollY + innerHeight) / h) * 100)))
}

/** One page can show several ads: they are kept together, as "flights,taxi". */
export function noteAd(offer: string) {
  if (current) current.ad = [...new Set([...(current.ad?.split(",") ?? []), offer])].sort().join(",")
}

/** Speed is measured once per page load, so it belongs to the view the load started. */
export function noteVital(name: string, value: number) {
  if (landing && ["LCP", "INP", "CLS", "FCP", "TTFB"].includes(name)) {
    landing.vitals[name as keyof Leave["vitals"]] = value
  }
}

export function trackEvent(name: EventName, value = "") {
  if (!current || (name === "error" && ++errors > MAX_ERRORS)) return
  current.events.push([name, value.slice(0, 200), Date.now()])
  clearTimeout(timer)
  timer = setTimeout(flush, EVENT_DELAY)
}

/** Sends the running totals of the page on screen, if anything changed since the last time. */
export function flush() {
  const c = current
  if (!c) return
  clearTimeout(timer)
  if (c.mark !== null) {
    const now = performance.now()
    c.ms += Math.min(now - c.mark, IDLE)
    c.mark = now
  }
  send(c)
  if (landing && landing !== c) send(landing)
}

function send(c: Current) {
  const state = JSON.stringify([Math.round(c.ms / 1000), c.scroll, c.ad, c.vitals])
  if (c.events.length === 0 && c.arrived && state === c.lastSent) return
  c.lastSent = state
  const now = Date.now()
  const leave: Leave = {
    t: "leave",
    id: c.view.id,
    ms: Math.round(c.ms),
    scroll: c.scroll,
    ad: c.ad,
    vitals: c.vitals,
    events: c.events.splice(0).map(([name, value, at]) => [name, value, now - at]),
    ...(c.arrived ? {} : { view: c.view }),
  }
  post(leave).catch(() => {})
}

/** Off screen: send what there is and stop the clock until the page is seen again. */
export function pauseView() {
  flush()
  if (current) current.mark = null
}

/** A link on the page was followed. Links inside the site are page views already. */
export function trackLink(a: HTMLAnchorElement) {
  const offer = a.dataset.ad
  if (offer) return trackEvent("ad_click", offer)
  if (a.protocol === "mailto:" || a.protocol === "tel:") return trackEvent("contact", a.protocol === "tel:" ? "phone" : "email")
  if (!/^https?:$/.test(a.protocol) || a.host === location.host) return
  const host = a.hostname.replace(/^www\./, "")
  if (host === "wa.me" || host === "api.whatsapp.com") return trackEvent("whatsapp", a.pathname.slice(1))
  trackEvent("link", host + a.pathname.replace(/\/+$/, ""))
}
