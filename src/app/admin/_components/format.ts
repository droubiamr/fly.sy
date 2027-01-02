const nf = new Intl.NumberFormat("en-GB")
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 0 })
const percent1 = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 })
const signed = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" })

export const num = (n: number) => nf.format(n)
export const big = (n: number) => (n >= 100_000 ? compact.format(n) : nf.format(n))
export const pct = (n: number) => percent.format(n)
/** Small shares keep a decimal: a click rate of 0.4% is not 0%. */
export const pctFine = (n: number) => percent1.format(n)
export const delta = (n: number) => signed.format(n)

/** 8s, 2m 05s, 1h 12m. */
export function duration(ms: number | null): string {
  if (ms === null) return "–"
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`
}

const region = new Intl.DisplayNames(["en"], { type: "region" })
const language = new Intl.DisplayNames(["en"], { type: "language" })
export const countryName = (code: string) => {
  try {
    return region.of(code) ?? code
  } catch {
    return code
  }
}
export const languageName = (code: string) => {
  try {
    return language.of(code) ?? code
  } catch {
    return code
  }
}
/** "Berlin, DE" → "Berlin, Germany". */
export const placeName = (key: string) => {
  const i = key.lastIndexOf(", ")
  return i < 0 ? key : `${key.slice(0, i)}, ${countryName(key.slice(i + 2))}`
}
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** A path as people read it: Arabic letters instead of percent codes. */
export const pathName = (path: string) => {
  try {
    return decodeURI(path)
  } catch {
    return path
  }
}

// The reader's own clock everywhere; the dashboard only renders figures in the browser.
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })
const dayLong = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" })
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" })
const clockSeconds = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
export const fmtDay = (t: number) => day.format(t)
export const fmtDayLong = (t: number) => dayLong.format(t)
export const fmtMonth = (t: number) => month.format(t)
export const fmtClock = (t: number) => clock.format(t)
export const fmtClockSeconds = (t: number) => clockSeconds.format(t)
export const fmtWhen = (t: number) => `${day.format(t)}, ${clock.format(t)}`
/** YYYY-MM-DD on the reader's clock, as a date field wants it. */
export const isoDay = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
export const zoneName = () => Intl.DateTimeFormat().resolvedOptions().timeZone
